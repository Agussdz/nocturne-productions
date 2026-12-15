import {installFocus} from './focus.mjs';
import path from 'node:path';
import {landscape} from './landscape.mjs';
import {installFrameReview} from './world-review.mjs';
import {composeDistrict} from './district.mjs';
import {installLighting} from './lighting.mjs';
import {placeProps} from './props.mjs';
import {installDeviceScreens} from './screens.mjs';
import {installVehicles,evaluateVehicleKinematics} from './vehicles.mjs';
import {injectActorIK,installInteractions,evaluatePhaseEnvelope} from './interaction.mjs';
import {setupSyncedCabinHtml,computeSyncedWorldCameras} from './cabin-sync.mjs';
import {patchStudioLookDev,installLookDev} from './lookdev.mjs';
import {evaluateActorActing} from './acting.mjs';
import {evaluateHorrorEffects,installHorrorDirection} from './horror.mjs';
import {read,bank,root,presets,json,openStudio,catalog,atlasStart} from './bank.mjs';

const studios=catalog();
function source(id){
  if(!Object.hasOwn(studios,id)) throw Error('Studio tidak terdaftar: '+id);
  return read(path.join(bank,studios[id].file));
}

export function actorSource(id){
  const text=source(id);
  const washout="if(key==='washout'){o.visible=washout>0;o.material.opacity=washout;continue}";
  if(id==='ghost'&&!text.includes(washout))throw Error('Adaptor transparansi perlu diperiksa untuk Ghost Studio ini');
  const patched=text.replaceAll('alpha:false,preserveDrawingBuffer:true','alpha:true,preserveDrawingBuffer:true')
    .replace(washout,"if(key==='washout'){o.visible=false;window.actorAlpha=1-Math.min(1,Math.max(0,washout));continue}")
    .replace('requestAnimationFrame(animate);','');
  return injectActorIK(patched)
    .replace('function saveGuide(){',String.raw`
    window.actorReady = data=>{
      if(!renderer) throw Error('WebGL karakter gagal');
      const base=Number.isInteger(data.outfit)?dressed({},data.outfit):{};
      current=valid({...base,...(data.freeHands?{left:-1,prop:-1}:{}),...data.character});
      queue=expandQueue(data.queue,plain(),true);
      if(!queue.length) throw Error('Queue kosong');
      sceneStart=data.sceneStart||'front';
      play(false);
      refresh();
      if(current.ghost) current.ghost.fade=0;
      scene.background=null;
      renderer.setClearColor(0,0);
      window.features=()=>{
        function uv(node,x=0,y=0){
          const point=node.localToWorld(new THREE.Vector3(x,y,0)).project(camera);
          return [(point.x+1)/2,(point.y+1)/2];
        }
        const aspect=canvas.width/canvas.height;
        const rig=activeRig;
        const [x,y]=uv(rig.head,0,23);
        const [rx,ry]=uv(rig.head,18,23);
        const eyes=[];
        const humanEyes=!current.ghost||spectralAmount(current.ghost)<.2;
        if(viewMode!=='back'&&humanEyes){
          for(const eye of rig.headPack.eyes){
            let node=eye.pGrp;
            while(node&&node.visible)node=node.parent;
            if(node||eye.isAlwaysClosed||eye.ap.scale.y<.35)continue;
            const [u,v]=uv(eye.pGrp);
            const [du,dv]=uv(eye.pGrp,eye.pGrp.children[0].geometry.parameters.radius);
            eyes.push([u,v,Math.hypot((du-u)*aspect,dv-v),1]);
          }
        }
        return {head:[x,y,(rx-x)*aspect,ry-y],eyes,front:viewMode==='front'};
      };
      window.actorFrame=t=>{
        window.actorAlpha=1;
        seekScene(t);
        useView(index);
        pose(0);
        return canvas;
      };
    };
    function saveGuide(){`);
}

function setupWorld(shot){
  let text=source(shot.studio);
  if(shot.landscape)text=composeDistrict(text,source('hotel'),landscape,shot.landscape);
  if(shot.studio==='interior-anthology'){
    const preset=shot.preset??24;
    if(!Number.isInteger(preset)||preset<0||preset>=studios[shot.studio].count){
      throw Error('Preset Interior Anthology tidak valid: '+preset);
    }
    const overrides=JSON.stringify({id:preset,quality:3,ratio:1,...(shot.settings||{})}).replaceAll('<','\\u003c');
    const hideUi='<style>aside,nav,#open,dialog,#toast,#grid{display:none!important}#view,canvas{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}</style>';
    const anthHook=`
      Object.assign(S,${overrides});
      build();
      renderer.setPixelRatio(1);
      renderer.setSize(innerWidth,innerHeight,false);
      cam.aspect=innerWidth/innerHeight;cam.fov=S.fov;cam.updateProjectionMatrix();
      const _anthViews=[opener(),[0,1.59,d-.32,0,-.04],[-w+.51,2.17,d-.61,.73,-.12],[.34,1.58,d*.64,0,0],[0,.52,d*.71,.08,.31],[1,Math.min(h-.7,3.6),d*.75,-.21,-.46],[-w+.42,1.34,1,1.04,.04],[w-.56,1.53,d-.63,-.67,-.02],[0,1.39,d-.4,0,-.1],[.41,1.37,1.77,-.23,-.37],[.07,1.78,-d+.74,pi,-.1],[w-.51,Math.min(h-.63,4),d-.58,-.68,-.45]];
      window.filmWorld={T,scene,cam,renderer,views:_anthViews,F:S,dims:{w,d,h},ground:()=>0,frame(t,pose){
        updateMotion(t*1000);
        for(const m of movers)m.position.y=-t%(S.weather==1?1.2:.38);
        if(pose.length===5){
          cam.position.set(pose[0],pose[1],pose[2]);
          cam.rotation.set(pose[4],-pose[3],0,'YXZ');
        }else{
          const [tx,ty,tz,a,e,dist]=pose;
          cam.position.set(tx+dist*Math.cos(e)*Math.sin(a),ty+dist*Math.sin(e),tz+dist*Math.cos(e)*Math.cos(a));
          cam.lookAt(tx,ty,tz);
        }
        cam.aspect=innerWidth/innerHeight;cam.fov=S.fov;cam.updateProjectionMatrix();
        renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight,false);
        renderer.render(scene,cam);
        return renderer.domElement;
      }};
    `;
    return text.replace('</style>',hideUi+'</style>')
      .replace('build();requestAnimationFrame(animate)',anthHook);
  }
  const atlas=shot.studio==='nocturne-317';
  const customInterior=(shot.studio==='house-interior'||shot.studio==='interior-hospital')&&text.includes('function animate()');
  if(!text.includes('window.sceneAPI={') || (!text.includes('function advance(dt)') && !customInterior)){
    throw Error('Perlu adaptor khusus untuk '+shot.studio+' / '+shot.preset);
  }
  if(atlas){
    if(!text.includes(atlasStart)||!Number.isInteger(shot.preset)||shot.preset<0||shot.preset>=studios[shot.studio].count){
      throw Error('Periksa versi dan ID Atlas 317');
    }
    const overrides=JSON.stringify(shot.settings||{}).replaceAll('<','\\u003c');
    text=text.replace("function tree(x,z,H,W,L,near=false){",
      "function tree(x,z,H,W,L,near=false){if(indoors&&abs(x)<9&&abs(z)<11)return;")
      .replace("function flora(x,z,H,near){",
        "function flora(x,z,H,near){if(indoors&&abs(x)<9&&abs(z)<11)return;")
      .replace("at(x,.031,z0,a,()=>prop(D[n]))",
        "if(D[n]=='lift'){if(n==0){x=0;z0=-d+.18;a=0}else{const side=n==2?1:-1;x=side*(w-.18);z0=-d*.72;a=-side*pi/2}}at(x,.031,z0,a,()=>prop(D[n]))")
      .replace("if(sign)label(0,h-.56,.171,2.3,.4,sign)", "if(sign&&!(D[0]=='lift'&&D.includes('sign')))label(0,h-.56,.171,2.3,.4,sign)")
      .replace("label(0,2.425,.14,.5,.166,'03')","label(0,2.425,.18,.5,.166,F.liftNumber??'03')");
    const fullscreen="Object.assign($('world').style,{position:'fixed',inset:'0',width:'100vw',height:'100vh'});";
    text=text.replace(atlasStart,()=>`${fullscreen}f=Object.assign(config(${shot.preset}),${overrides});build();`);
  }else{
    const preset=presets(text).find(p=>p.preset===shot.preset);
    if(!preset) throw Error('Preset tidak tersedia di '+shot.studio);
    const config={...preset,...shot.settings};
    if(shot.landscape)config.world=shot.landscape;
    text=text.replace(/(<script id="start"[^>]*>)[^<]*/,(_,tag)=>tag+JSON.stringify(config).replaceAll('<','\\u003c'));
  }
  const hook=customInterior
    ? "window.filmWorld={T,scene,cam,renderer,views,F,ground:()=>0,frame(t,pose){"+
      'state=pose.slice();goal=state.slice();clock=t*(F.pace??100)/100;renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight,false);animate();draw();return el;}};'
    : "window.filmWorld={T,scene,cam,renderer,views,F,ground:F.inside?()=>.44:typeof cityFloor==='function'?cityFloor:typeof height==='function'?height:null,frame(t,pose){"+
      'state=pose.slice();goal=state.slice();clock=targetClock=F.hour;'+
      'worldTime=sec=windPhase=cloudFlow=0;playing=true;advance(t);draw();return el;}};';
  const worldHook=atlas?hook.replace('renderer,views,F','renderer,views:poses,F'):hook;
  const wired=text.replace('function tick(t){','function tick(t){return;')
    .replace('window.sceneAPI={',worldHook+'window.sceneAPI={')
    .replace('renderer.setPixelRatio(resolution())','renderer.setPixelRatio(1)');
  return shot.lookdev?.rawStudio?wired:patchStudioLookDev(wired);
}

function setupCabin(){
  return setupSyncedCabinHtml(source('vehicle-interior'));
}

async function attachActor(page,actor,inCabin=false,shotOffset=0){
  if(!['human','ghost'].includes(actor.studio)) throw Error('Studio aktor tidak dikenal');
  const data={...actor};
  if(actor.ghostId!=null){
    const ghost=json(path.join(root,'catalogs/ghost.json')).supernatural.presets.find(p=>p.id===actor.ghostId);
    if(!ghost) throw Error('Wujud tidak dikenal');
    data.character=actor.character?{...actor.character,ghost:{...ghost.character.ghost,...actor.character.ghost}}:ghost.character;
  }
  await page.evaluate(async ({html,actor,inCabin,shotOffset,actingFnSource})=>{
    const evalActing=actingFnSource?new Function('return '+actingFnSource)():null;
    const frame=document.createElement('iframe');
    frame.style.cssText='position:fixed;width:1440px;height:960px;left:-3000px;top:0';
    const loaded=new Promise(resolve=>frame.onload=resolve);
    frame.srcdoc=html;
    document.body.append(frame);
    await loaded;
    const win=frame.contentWindow;
    win.actorReady(actor);
    const canvas=win.actorFrame(actor.scaleAt??0);
    const prod=inCabin?window.cabinAPI:window.production;
    const {T,scene}=prod;
    const tex=new T.CanvasTexture(canvas);
    tex.colorSpace=T.SRGBColorSpace;
    const probe=document.createElement('canvas');
    probe.width=canvas.width;
    probe.height=canvas.height;
    const pixels=probe.getContext('2d',{willReadFrequently:true});
    function bounds(){
      pixels.clearRect(0,0,probe.width,probe.height);
      pixels.drawImage(canvas,0,0);
      const data=pixels.getImageData(0,0,probe.width,probe.height).data;
      let top=probe.height,bottom=-1;
      for(let i=3;i<data.length;i+=4){
        if(data[i]<100)continue;
        const y=Math.floor(i/4/probe.width);
        top=Math.min(top,y);
        bottom=Math.max(bottom,y);
      }
      if(bottom<=top)throw Error('Siluet kosong saat kalibrasi');
      return {fraction:(bottom-top+1)/probe.height,foot:(bottom+1)/probe.height-.5};
    }
    const baseline=bounds();
    const units=window.unitsPerMeter||1;
    const height=actor.heightMeters?actor.heightMeters*units/baseline.fraction:actor.planeHeight;
    if(!Number.isFinite(height)||height<=0)throw Error('Tentukan heightMeters atau planeHeight yang positif');
    const cardWidth=height*canvas.width/canvas.height;
    const foot=actor.foot??baseline.foot;
    const material=new T.MeshPhongMaterial({map:tex,transparent:true,alphaTest:.015,
      specular:0x000000,emissiveMap:tex,emissive:0xffffff,emissiveIntensity:actor.fill??.36,
      depthWrite:false,color:actor.tint||'#ffffff'});
    const updateFeatures=window.lightActor?window.lightActor(material,actor,canvas):()=>{};
    const card=new T.Mesh(new T.PlaneGeometry(cardWidth,height),material);
    card.receiveShadow=true;
    card.castShadow=!inCabin;
    material.shadowSide=T.DoubleSide;
    card.customDepthMaterial=new T.MeshDepthMaterial({
      depthPacking:T.RGBADepthPacking,map:tex,alphaTest:.45,side:T.DoubleSide
    });
    card.renderOrder=actor.order??2;
    scene.add(card);

    let shade=null,vertices=null;
    const floorAt=!inCabin&&actor.followGround?prod.ground:null;
    if(!inCabin&&actor.followGround&&!floorAt)throw Error('Permukaan studio tidak tersedia, tentukan tinggi pijakan');
    if(!inCabin&&actor.shadow!==false){
      const mask=document.createElement('canvas');
      mask.width=mask.height=128;
      const ctx=mask.getContext('2d');
      const grad=ctx.createRadialGradient(64,64,0,64,64,64);
      grad.addColorStop(0,'rgba(13,9,17,.75)');
      grad.addColorStop(1,'rgba(13,9,17,0)');
      ctx.fillStyle=grad;
      ctx.fillRect(0,0,128,128);
      const [span,depth]=actor.shadowSize||[height*.39,height*.21];
      const patch=new T.PlaneGeometry(span,depth,12,8);
      shade=new T.Mesh(patch,
        new T.MeshBasicMaterial({map:new T.CanvasTexture(mask),transparent:true,depthWrite:false,
          polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
      shade.rotation.x=-Math.PI/2;
      scene.add(shade);
      vertices=patch.attributes.position;
    }

    const actorId=actor.castId||actor.id||('actor_'+window.performers.length);
    const entry={id:actorId,actor,win,card,height,width:cardWidth,foot};
    window.actorBindings=window.actorBindings||new Map();
    window.actorBindings.set(actorId,entry);
    window.footTelemetry=window.footTelemetry||{};
    window.footTelemetry[actorId]=[];

    const contactLayers=new Map();
    function placeContacts(plan,joints){
      for(const layer of contactLayers.values())layer.mesh.visible=false;
      const layers=[];
      const camera=prod.cam;
      if(!camera?.isPerspectiveCamera || !plan || !joints)return;
      for(const foot of [false,true]){
        const targets=foot?plan.footTargetsWorld:plan.handTargetsWorld;
        for(const [key,target] of Object.entries(targets||{})){
          if(!(target.weight>0))continue;
          const index=Number(key);
          const channel=1+index+(foot?2:0);
          let layer=contactLayers.get(channel);
          if(!layer){
            const buffer=document.createElement('canvas');
            buffer.width=canvas.width;buffer.height=canvas.height;
            const map=new T.CanvasTexture(buffer);
            map.colorSpace=T.SRGBColorSpace;
            const skin=new T.MeshPhongMaterial({map,alphaTest:.02,transparent:true,depthWrite:false,emissiveMap:map,emissive:0xffffff,specular:0});
            const mesh=new T.Mesh(card.geometry,skin);
            mesh.renderOrder=card.renderOrder+1;
            mesh.receiveShadow=true;
            scene.add(mesh);
            layer={mesh,canvas:buffer,channel,index,foot};
            contactLayers.set(channel,layer);
          }
          const {mesh}=layer;
          const uv=(foot?joints.feet:joints.hands)[index].uv;
          const palm=window.actorRigToWorld(entry,uv);
          const eye=camera.getWorldPosition(new T.Vector3());
          const direction=camera.getWorldDirection(new T.Vector3());
          const depth=palm.clone().sub(eye).dot(direction);
          if(depth<=.01)continue;
          const gap=target.pos.clone().sub(palm).dot(direction);
          const scale=1+Math.max(-.8,Math.min(.8,gap))*target.weight/depth;
          if(scale<=.05)continue;
          // Scale about the optical center to preserve the projected wrist seam.
          mesh.position.copy(eye).lerp(card.position,scale);
          mesh.quaternion.copy(card.quaternion);
          mesh.scale.setScalar(scale);
          mesh.updateMatrixWorld(true);
          mesh.visible=card.visible;
          mesh.material.emissiveIntensity=material.emissiveIntensity;
          mesh.material.opacity=material.opacity;
          mesh.material.color.copy(material.color);
          mesh.material.map.needsUpdate=true;
          layer.point=mesh.localToWorld(new T.Vector3((uv[0]-.5)*cardWidth,(uv[1]-.5)*height,0));
          layers.push(layer);
        }
      }
      if(layers.length)win.renderContactLayers(layers);
    }
    const startTint=new T.Color(actor.tint||'#ffffff');
    const endTint=new T.Color(actor.tintEnd||actor.tint||'#ffffff');

    // Resolve seat coordinates inside Vehicle Interior Studio when actor.seat is set
    function cabinSeatPos(seatName){
      const {driver,L}=window.cabinAPI.dims;
      const seatY=actor.seatY??0.44;
      if(seatName==='driver')return [driver,seatY,1.22];
      if(seatName==='passenger')return [-driver,seatY,1.22];
      if(seatName==='rearRight')return [driver,seatY,Math.min(L-0.55,2.08)];
      if(seatName==='rearLeft')return [-driver,seatY,Math.min(L-0.55,2.08)];
      return actor.at||[0,seatY,1.22];
    }

    window.performers.push((t,u,yaw)=>{
      const planOv=window.actorPosePlan?.get(actorId)||null;
      const basePos=inCabin&&actor.seat?cabinSeatPos(actor.seat):
        (actor.at||[0,0,0]).map((v,i)=>v+u*((actor.end||actor.at||[0,0,0])[i]-v));
      let x=basePos[0],y=basePos[1],z=basePos[2];
      let cardYaw=actor.yaw!=null?actor.yaw:(inCabin?(actor.cabinYaw??0):yaw);
      let cardRoll=actor.roll||0;
      let floor=floorAt?floorAt(x,z):y;

      // Apply vehicle mount (e.g., riding motorcycle or sitting inside exterior car)
      let hipMounted=false,seatTargetY=null;
      if(planOv?.mount){
        const m=planOv.mount;
        const sideOff=m.sideOffset||0;
        const vehYaw=window.vehicles?.get(m.vehicleId)?.state?.yaw||0;
        x=m.position.x+Math.cos(vehYaw)*sideOff;
        y=m.position.y;
        z=m.position.z-Math.sin(vehYaw)*sideOff;
        floor=y;
        cardYaw=actor.faceCamera?yaw:m.yaw;
        cardRoll=m.roll||0;
        hipMounted=m.anchorMode==='hip';
        seatTargetY=m.seatY;
      } else if(actor.vehicle&&window.vehicles?.has(actor.vehicle)){
        const v=window.vehicles.get(actor.vehicle);
        const anchorPos=v.worldAnchor(actor.seat||'driverSeat');
        x=anchorPos.x; y=anchorPos.y; z=anchorPos.z;
        floor=y;
        cardYaw=actor.faceCamera?yaw:(v.state?.yaw||0);
        cardRoll=(v.state?.roll||0)*0.8;
        hipMounted=true;
        seatTargetY=y;
      }

      if(planOv?.stepFollow){
        const sf=planOv.stepFollow;
        x=x+(sf.x-x)*sf.weight;
        z=z+(sf.z-z)*sf.weight;
        floor=floorAt?floorAt(x,z):y;
      }
      if(!Number.isFinite(floor))throw Error('Tinggi lantai tidak valid');
      // Actor-local boarding track. The door must be open throughout crossing.
      let seatBlend=1;
      if(actor.boarding){
        const track=actor.boarding;
        const vehicle=window.vehicles.get(actor.vehicle);
        const door=track.door??'fr';
        const u=Math.min(1,Math.max(0,(t-track.start)/track.seconds));
        const outside=track.action==='exit'?u:1-u;
        if(outside>0 && outside<1 && !(vehicle.state.doors[door]>.55))throw Error('Pintu tertutup saat melintas '+actorId);
        if(outside>0 && outside<1 && Math.abs(vehicle.state.speed)>.12)throw Error('Kendaraan masih bergerak '+actorId);
        const step=outside*outside*(3-2*outside);
        const side=door.endsWith('r')?1:-1;
        const destination=vehicle.root.localToWorld(new T.Vector3(side*(vehicle.dimensions.width/2+.58),0,door.startsWith('r')?.98:.14));
        x+=(destination.x-x)*step;
        z+=(destination.z-z)*step;
        floor=floorAt?floorAt(x,z):destination.y;
        seatBlend=1-Math.max(0,Math.min(1,(outside-.32)/.68));
        if(outside>0 && planOv){
          planOv.handTargetsWorld=null;
          planOv.qaTarget=null;
          planOv.bobY*=seatBlend;
          for(const foot of planOv.feet||[])if(foot)foot.weight=seatBlend;
        }
      }
      if(planOv?.seated){
        const seat=planOv.seated;
        x+=(seat.x-x)*seat.weight;
        z+=(seat.z-z)*seat.weight;
        hipMounted=true;
        seatTargetY=seat.y;
      }
      // Position card first; for hipMounted, align exact live hip UV to seatTargetY!
      card.position.set(x,floor+height*foot+(actor.lift||0),z);
      card.rotation.set(0,cardYaw,cardRoll,'YXZ');
      card.updateMatrixWorld(true);

      // Build final pose override (converting world 3D anchors -> exact 2D rig IK targets!)
      let finalOv=null;
      if(planOv){
        win.setActorPoseOverride?.({bobY:planOv.bobY,lean:planOv.lean,feet:planOv.feet});
        win.actorFrame(t+(actor.offset||0));
        if(hipMounted&&seatTargetY!=null){
          const j0=win.getActorJoints?.();
          if(j0?.hip&&window.actorRigToWorld){
            const hipW0=window.actorRigToWorld(entry,j0.hip.uv);
            card.position.y+=(seatTargetY-hipW0.y+(actor.seatOffsetY||0))*(planOv.seated?.weight??1)*seatBlend;
            card.updateMatrixWorld(true);
          }
        }
        finalOv={
          bobX:planOv.bobX,bobY:planOv.bobY,lean:planOv.lean,headTilt:planOv.headTilt,
          gazeX:planOv.gazeX,gazeY:planOv.gazeY,browY:planOv.browY,browRot:planOv.browRot,
          eyeOpen:planOv.eyeOpen,talkOpen:planOv.talkOpen,
          hands:[...(planOv.hands||[null,null])],
          feet:[...(planOv.feet||[null,null])]
        };
        if(planOv.handTargetsWorld&&window.worldToActorRig){
          for(const [idxStr,tgt] of Object.entries(planOv.handTargetsWorld)){
            const idx=Number(idxStr);
            const proj=window.worldToActorRig(entry,tgt.pos);
            if(proj)finalOv.hands[idx]={x:proj.rigX,y:proj.rigY,weight:tgt.weight,front:tgt.front};
          }
        }
        if(planOv.footTargetsWorld&&window.worldToActorRig){
          for(const [idxStr,tgt] of Object.entries(planOv.footTargetsWorld)){
            const idx=Number(idxStr);
            const proj=window.worldToActorRig(entry,tgt.pos);
            if(proj)finalOv.feet[idx]={x:proj.rigX,y:Math.max(-28,proj.rigY-5),weight:tgt.weight,rot:tgt.rot??0};
          }
        }
      } else if(inCabin&&actor.seat){
        // Seated pose inside Vehicle Interior Studio (plus steering hands for driver!)
        const steerZ=window.cabinAPI?.parts?.wheel?.rotation?.z||0;
        finalOv={
          bobY:-16,
          lean:actor.seat==='driver'?-0.04:0.02,
          gazeX:actor.gazeX,gazeY:actor.gazeY,
          feet:[{x:-7,y:16,weight:1},{x:7,y:16,weight:1}],
          hands:actor.seat==='driver'?[
            {x:-15+Math.sin(steerZ)*7,y:68+Math.cos(steerZ)*4,weight:1,front:true},
            {x:15+Math.sin(steerZ)*7,y:68-Math.cos(steerZ)*4,weight:1,front:true}
          ]:[null,null]
        };
      }

      // Merge P4 Character Acting Engine (natural blink, gaze, eyebrows, mouth/VO lip-sync, breathing, recoil)
      if(actor.acting&&evalActing){
        const act=evalActing(actor.acting,t,t+shotOffset);
        if(!finalOv)finalOv={hands:[null,null],feet:[null,null]};
        for(const ch of ['browY','browRot','browBias','eyeOpen','pupilScale','gazeX','gazeY','talkOpen','curve','round','clench','lipShake','headTilt','headX','glanceAmt','shock','chest','tears','sweat','squeeze']){
          if(finalOv[ch]==null&&act[ch]!=null)finalOv[ch]=act[ch];
        }
        if(finalOv.bobY==null&&act.bobY!=null)finalOv.bobY=act.bobY;
        if(finalOv.bobX==null&&act.bobX!=null)finalOv.bobX=act.bobX;
        if(finalOv.lean==null&&act.lean!=null)finalOv.lean=act.lean;
      }

      win.setActorPoseOverride?.(finalOv);
      win.actorFrame(t+(actor.offset||0));
      // Correct the wrist-to-palm offset from the actual rendered joints.
      if(planOv?.handTargetsWorld && finalOv?.hands){
        for(let pass=0;pass<3;pass++){
          const current=win.getActorJoints();
          const {dx,dy}=current.uvBasis;
          let changed=false;
          for(const [index,target] of Object.entries(planOv.handTargetsWorld)){
            const hand=finalOv.hands[index];
            if(!hand || hand.weight<.99)continue;
            const goal=window.worldToActorRig(entry,target.pos);
            if(!goal)continue;
            const uv=current.hands[index].uv;
            const shiftX=(goal.uv[0]-uv[0])/dx;
            const shiftY=(goal.uv[1]-uv[1])/dy;
            if(Math.hypot(shiftX,shiftY)<.1)continue;
            hand.x+=Math.max(-6,Math.min(6,shiftX*.86));
            hand.y+=Math.max(-6,Math.min(6,shiftY*.86));
            changed=true;
          }
          if(!changed)break;
          win.setActorPoseOverride(finalOv);
          win.actorFrame(t+(actor.offset||0));
        }
      }
      if(hipMounted&&seatTargetY!=null&&!planOv){
        const j0=win.getActorJoints?.();
        if(j0?.hip&&window.actorRigToWorld){
          const hipW0=window.actorRigToWorld(entry,j0.hip.uv);
          card.position.y+=(seatTargetY-hipW0.y+(actor.seatOffsetY||0))*seatBlend;
          card.updateMatrixWorld(true);
        }
      }
      updateFeatures(win.features());
      tex.needsUpdate=true;
      material.opacity=win.actorAlpha;
      card.visible=material.opacity>.015;
      card.castShadow=!inCabin&&actor.castShadow!==false&&material.opacity>.45;

      // Post-IK prop attachment & QA telemetry!
      const joints=win.getActorJoints?.();
      placeContacts(planOv,joints);
      const palmPoint=i=>{
        const layer=contactLayers.get(i+1);
        return layer?.mesh.visible?layer.point.clone():window.actorRigToWorld(entry,joints.hands[i].uv);
      };
      if(joints&&window.actorRigToWorld){
        if(planOv?.attachPropToHand){
          const {prop,handIdx,aimYaw,aimPitch,sway}=planOv.attachPropToHand;
          const hWorld=palmPoint(handIdx);
          if(prop.type==='flashlight')prop.attachWorld(hWorld,aimYaw??cardYaw,aimPitch??-0.06);
          else if(prop.type==='bag')prop.attachWorld(hWorld,cardYaw,sway||0);
          else prop.attachWorld?.(hWorld);
        }
        if(planOv?.attachScreenToHand){
          const {screen,handIdx}=planOv.attachScreenToHand;
          const hWorld=palmPoint(handIdx);
          screen.root.position.copy(hWorld);
        }
        // Record interaction QA metrics
        if(planOv?.qaTarget&&window.interactionTelemetry){
          const qt=planOv.qaTarget;
          let contactError=null,seatError=null,penetration=false,timingDelta=null;
          let screenError=0;
          function measure(point,target){
            const camera=prod.cam;
            if(camera){
              const a=point.clone().project(camera), b=target.clone().project(camera);
              screenError=Math.max(screenError,Math.hypot((a.x-b.x)*960,(a.y-b.y)*540));
            }
            return point.distanceTo(target);
          }
          if(qt.anchor&&qt.handIdx!=null){
            const hw=palmPoint(qt.handIdx);
            contactError=measure(hw,qt.anchor);
          }else if(qt.anchorL&&qt.anchorR){
            const hl=palmPoint(0);
            const hr=palmPoint(1);
            contactError=Math.max(measure(hl,qt.anchorL),measure(hr,qt.anchorR));
          }
          if(seatTargetY!=null&&joints.hip){
            const hipW=window.actorRigToWorld(entry,joints.hip.uv);
            seatError=Math.abs(hipW.y-seatTargetY-(actor.seatOffsetY||0));
          }
          if(qt.responseAt!=null&&qt.contactAt!=null){
            timingDelta=qt.responseAt-qt.contactAt;
          }
          window.interactionTelemetry.push({
            t:+t.toFixed(4),actor:actorId,id:qt.id||qt.action,action:qt.action,
            phase:qt.phase||'active',contactActive:!!qt.contactActive,
            screenError,contactError:contactError!=null?+contactError.toFixed(4):null,
            seatError:seatError!=null?+seatError.toFixed(4):null,
            penetration,timingDelta:timingDelta!=null?+timingDelta.toFixed(4):null
          });
        }
        // Record foot position telemetry for foot-slide detection
        const footW=window.actorRigToWorld(entry,joints.feet[0].uv);
        const isMoving=!!actor.end&&actor.end.some((v,i)=>Math.abs(v-actor.at[i])>0.01)||hipMounted||inCabin;
        window.footTelemetry[actorId].push({
          t:+t.toFixed(4),x:+footW.x.toFixed(4),y:+footW.y.toFixed(4),z:+footW.z.toFixed(4),
          planted:!hipMounted&&!inCabin,moving:isMoving
        });
      }

      if(shade){
        shade.visible=(!hipMounted||seatBlend<.3)&&card.visible;
        shade.material.opacity=material.opacity*(actor.contact??1);
        if(floorAt&&vertices){
          for(let i=0;i<vertices.count;i++){
            vertices.setZ(i,floorAt(x+vertices.getX(i),z-vertices.getY(i))-floor);
          }
          vertices.needsUpdate=true;
        }
        shade.position.set(x,floor+.009*units,z);
      }
      material.color.copy(startTint).lerp(endTint,u);
      material.emissive.copy(material.color);
    });
  },{html:actorSource(actor.studio),actor:data,inCabin,shotOffset,actingFnSource:actor.acting?evaluateActorActing.toString():null});
}

export async function openShot(browser,shot,width,height,context={}){
  const cabin=shot.studio==='vehicle-interior';
  const syncedCabin=cabin&&!!shot.cabinSync;
  if(cabin&&!syncedCabin&&shot.actors?.length) {
    // Allow actors in standalone cabin too now that P3 supports cabin seating!
  }

  let worldPage=null,syncMeta=null;
  if(syncedCabin){
    const cs=shot.cabinSync;
    const worldSpec=context.worlds?.[cs.world];
    if(!worldSpec)throw Error('cabinSync dunia tidak ditemukan: '+cs.world);
    const vehicleSpec=cs.vehicleSpec||context.vehicles?.get(cs.vehicle);
    if(!vehicleSpec)throw Error('cabinSync kendaraan tidak ditemukan: '+cs.vehicle);
    // Build a linked exterior world shot (same seed, same route, same hotel/village/city/weather, excluding ego car mesh)
    const extShot={
      id:shot.id+'_ext',
      studio:'road-highway',
      preset:17,
      seed:worldSpec.seed??14797,
      landscape:worldSpec,
      settings:{
        weather:'Cerah',hour:16,fog:48,mist:22,wind:75,smoke:false,lantern:true,
        pitch:'Basalt',stripes:'Putus-putus',insects:62,birds:true,drift:true,tree:'Rimba',shadows:true,flow:true,current:75,
        ...worldSpec.settings,...(cs.worldSettings||{}),
        seed:worldSpec.seed??14797,objects:(worldSpec.seed??14797)+4,
        townSeed:(worldSpec.seed??14797)+9,flora:(worldSpec.seed??14797)+22,radius:(worldSpec.width??6)/2
      },
      from:[0,2,0,0,0,10],
      vehicles:(cs.otherVehicles||[]),
      items:(worldSpec.items||[])
    };
    worldPage=await openStudio(browser,setupWorld(extShot),width,height,extShot.seed);
    await worldPage.waitForFunction(()=>document.getElementById('world')?.contentWindow?.filmWorld,null,{timeout:60000});
    await worldPage.evaluate(cfg=>{
      const world=document.getElementById('world').contentWindow.filmWorld;
      window.production=world;
      window.propTracks=[];
      const track=cfg.landscape?.atmosphere||[];
      if(track.length){
        const frame=document.getElementById('world').contentWindow;
        const channels=new Set(track.flatMap(k=>Object.keys(k)));channels.delete('at');
        const base={...world.F};
        window.atmosphere=time=>{
          const next={};
          for(const channel of channels){
            let last={at:0,[channel]:base[channel]};
            for(const key of track){
              if(!(channel in key))continue;
              if(key.at<=time){last=key;continue;}
              if(channel!=='weather'){
                const u=(time-last.at)/(key.at-last.at);
                next[channel]=last[channel]+u*(key[channel]-last[channel]);
              }
              break;
            }
            next[channel]??=last[channel];
          }
          frame.sceneAPI.settings(next);
        };
      }
      // Prepare downscaled rear-view mirror capture buffer
      window._mirCanvas=document.createElement('canvas');
      window._mirCanvas.width=384;window._mirCanvas.height=128;
      window._mirCtx=window._mirCanvas.getContext('2d');
      window.renderSyncedExterior=(t,frontPose,rearPose,fov)=>{
        window.atmosphere?.(t);
        for(const u of (window.vehicleTracks||[]))u(t);
        for(const u of (window.propTracks||[]))u(t);
        world.cam.fov=fov;world.cam.updateProjectionMatrix();
        // 1. Rear-view mirror frame
        const rearEl=world.frame(t,rearPose);
        window._mirCtx.drawImage(rearEl,0,0,384,128);
        const rearUrl=window._mirCanvas.toDataURL('image/jpeg',0.85);
        // 2. Main windshield/side-window exterior frame
        const frontEl=world.frame(t,frontPose);
        const frontUrl=frontEl.toDataURL('image/jpeg',0.95);
        return {frontUrl,rearUrl};
      };
    },extShot);
    if(extShot.vehicles.length){
      await worldPage.evaluate(installVehicles,{shot:extShot,kinematicsFnSource:evaluateVehicleKinematics.toString()});
    }
    await worldPage.evaluate(installLookDev,extShot);
    syncMeta={worldSpec,vehicleSpec,dash:cs.dashboard||null};
  }

  const page=await openStudio(browser,cabin?setupCabin():setupWorld(shot),width,height,shot.seed);
  try {
    if(!cabin) await page.waitForFunction(()=>document.getElementById('world')?.contentWindow?.filmWorld||window.filmWorld,null,{timeout:60000});
    const gpu=await page.evaluate(cfg=>{
      window.performers=[];
      window.propTracks=[];
      window.vehicleTracks=[];
      window.screenTracks=[];
      window.interactionTelemetry=[];
      window.footTelemetry={};
      window.cabinSyncFrames=0;
      let renderer;
      if(cfg.studio==='vehicle-interior'){
        window.cabinInit(cfg);
        window.production=window.cabinAPI;
        window.unitsPerMeter=cfg.unitsPerMeter??1;
        const canvas=window.cabinFrame(0,!!cfg.cabinSync);
        renderer={getContext:()=>canvas.getContext('webgl2')};
      }else{
        const world=document.getElementById('world')?.contentWindow?.filmWorld||window.filmWorld;
        window.production=world;
        const track=cfg.landscape?.atmosphere||[];
        if(track.length){
          const frame=document.getElementById('world').contentWindow;
          const channels=new Set(track.flatMap(k=>Object.keys(k)));
          channels.delete('at');
          const base={...world.F};
          window.atmosphere=time=>{
            const next={};
            for(const channel of channels){
              let last={at:0,[channel]:base[channel]};
              for(const key of track){
                if(!(channel in key))continue;
                if(key.at<=time){last=key;continue;}
                if(channel!=='weather'){
                  const u=(time-last.at)/(key.at-last.at);
                  next[channel]=last[channel]+u*(key[channel]-last[channel]);
                }
                break;
              }
              next[channel]??=last[channel];
            }
            frame.sceneAPI.settings(next);
          };
        }
        window.unitsPerMeter=cfg.unitsPerMeter??1;
        if(!(window.unitsPerMeter>0))throw Error('unitsPerMeter harus positif');
        const near=cfg.near??Math.max(.08,world.cam.near);
        const far=cfg.far??world.cam.far;
        if(!(near>0&&far>near))throw Error('Rentang kedalaman kamera tidak valid');
        world.cam.near=near;
        world.cam.far=far;
        world.cam.updateProjectionMatrix();
        const overlays=new Set(cfg.decalNames||[]);
        world.scene.traverse(obj=>{
          if(!obj.isMesh||!overlays.has(obj.name))return;
          const offset=base=>{
            const mat=base.clone();
            mat.polygonOffset=true;
            mat.polygonOffsetFactor=-1;
            mat.polygonOffsetUnits=-2;
            return mat;
          };
          obj.material=Array.isArray(obj.material)?obj.material.map(offset):offset(obj.material);
        });
        renderer=world.renderer;
        if(cfg.cameraPath){
          const keys=cfg.cameraPath;
          if(!Array.isArray(keys)||keys.length<2||keys[0].u!==0||keys.at(-1).u!==1)
            throw Error('Lintasan kamera perlu batas 0 dan 1');
          for(const [i,key] of keys.entries()){
            if(!Number.isFinite(key.u)||key.pose?.length!==6||!key.pose.every(Number.isFinite)||
               key.pose[5]<=0||(i&&keys[i-1].u>=key.u))throw Error('Kunci kamera tidak valid');
          }
          window.renderPose=u=>{
            const i=keys.findIndex(k=>k.u>=u);
            if(i<=0)return keys[0].pose;
            const a=keys[i-1],b=keys[i],t=(u-a.u)/(b.u-a.u);
            const k=b.ease==='linear'?t:t*t*(3-2*t);
            return a.pose.map((value,j)=>value+(b.pose[j]-value)*k);
          };
        }else if(cfg.cameraFollow){
          const cf=cfg.cameraFollow;
          window.renderPose=(u,t)=>{
            const v=window.vehicles?.get(cf.vehicle);
            const k=v?.state;
            if(!k)return cfg.from||world.views[0];
            const dist=cf.distance??6.5;
            const elev=cf.elev??0.18;
            const relYaw=cf.relYaw??(cf.mode==='side'?Math.PI/2:cf.mode==='front'?Math.PI:cf.mode==='threeQuarter'?0.65:0);
            const yaw=k.yaw+relYaw+(cf.yawSweep||0)*u;
            const aimY=k.y+(cf.aimHeight??1.05);
            const tx=k.x+(cf.aimOffset?.[0]||0);
            const tz=k.z+(cf.aimOffset?.[2]||0);
            return [tx,aimY,tz,yaw,elev,dist+(cf.distDelta||0)*u];
          };
        }else{
          const from=cfg.from||world.views[cfg.cam??world.F.cam??0];
          if(!from || (from.length!==6 && from.length!==5))throw Error('Pose kamera tidak valid');
          if(cfg.travel){
            const route=document.getElementById('world').contentWindow.route;
            const {start,end,lane,eye,look,aim}=cfg.travel;
            window.renderPose=u=>route.view(start+(end-start)*u,lane,eye,look,aim);
          }else window.renderPose=u=>from.map((v,i)=>v+u*((cfg.to||from)[i]-v));
        }
      }
      const gl=renderer.getContext();
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    },shot);

    await page.evaluate(installLookDev,shot);
    await page.evaluate(installLighting,shot);
    await page.evaluate(installDeviceScreens,shot);
    if(!cabin){
      if(shot.landscape)await page.evaluate(installFrameReview);
      if(shot.vehicles?.length){
        await page.evaluate(installVehicles,{shot,kinematicsFnSource:evaluateVehicleKinematics.toString()});
      }
      if(shot.interactions?.length||shot.interactiveProps?.length){
        await page.evaluate(installInteractions,{shot,phaseFnSource:evaluatePhaseEnvelope.toString()});
      }
      const items=[...(shot.landscape?.items||[]),...(shot.items||[])];
      if(items.length){
        const html=source('universal-props').replace('function tick(t){requestAnimationFrame(tick);','function tick(t){return;');
        await page.evaluate(placeProps,{html,items});
      }
      if(shot.horror?.rackFocus)await page.evaluate(installFocus,shot.horror.rackFocus);
      if(shot.horror){
        await page.evaluate(installHorrorDirection,{shot,evalFnSource:evaluateHorrorEffects.toString()});
      }
    }else if(shot.interactions?.length){
      await page.evaluate(installInteractions,{shot,phaseFnSource:evaluatePhaseEnvelope.toString()});
    }
    for(const actor of shot.actors||[]) {
      const mergedActor = (shot.acting?.[actor.castId || actor.id] && !actor.acting)
        ? { ...actor, acting: shot.acting[actor.castId || actor.id] }
        : actor;
      const interacting=shot.interactions?.some(i=>i.actor===(actor.castId||actor.id));
      await attachActor(page,{freeHands:!!interacting||!!actor.seat,...mergedActor},cabin,shot.offset||0);
    }

    // Attach helper handles on page object for synchronized cabin capture & QA telemetry
    page._worldPage=worldPage;
    page._syncMeta=syncMeta;
    page._isSyncedCabin=syncedCabin;
    return {page,gpu};
  } catch(error) {
    if(worldPage)await worldPage.close();
    await page.close();
    throw error;
  }
}

export async function closeShot(page){
  try {
    await page.evaluate(() => {
      try { window.production?.renderer?.dispose?.(); } catch {}
      try { window.cabinAPI?.renderer?.dispose?.(); } catch {}
    });
  } catch {}
  if(page._worldPage){
    try { await page._worldPage.evaluate(() => { try { window.production?.renderer?.dispose?.(); } catch {} }); } catch {}
    await page._worldPage.close();
  }
  await page.close();
}

export async function collectP3Telemetry(page){
  return page.evaluate(()=>({
    vehicles:Object.fromEntries([...(window.vehicleTelemetry?.entries()||[])]),
    interactions:window.interactionTelemetry||[],
    feet:window.footTelemetry||{},
    cabinSyncFrames:window.cabinSyncFrames||0
  }));
}

export async function capture(page,t,progress,width,height,offset,check=false){
  if(page._isSyncedCabin&&page._worldPage){
    const {worldSpec,vehicleSpec,dash}=page._syncMeta;
    const cabinCam=await page.evaluate(()=>window.cabinAPI.getCameraTransform());
    const synced=computeSyncedWorldCameras(vehicleSpec,worldSpec,cabinCam,t+offset);
    const {frontUrl,rearUrl}=await page._worldPage.evaluate(
      ({wt,frontPose,rearPose,fov})=>window.renderSyncedExterior(wt,frontPose,rearPose,fov),
      {wt:t+offset,frontPose:synced.frontPose,rearPose:synced.rearPose,fov:synced.fov}
    );
    const data=await page.evaluate(async ({t,progress,offset,width,height,frontUrl,rearUrl,k,extLight,dash})=>{
      async function loadImg(src){const img=new Image();img.src=src;await img.decode();return img;}
      const [frontImg,rearImg]=await Promise.all([loadImg(frontUrl),loadImg(rearUrl)]);
      window.cabinAPI.setMirrorCanvas(rearImg);
      window.cabinAPI.applyVehicleState(k,dash);
      window.cabinAPI.setExternalLight(extLight);
      window.updateLighting?.(t);
      for(const u of (window.screenTracks||[]))u(t+offset);
      window.updateInteractions?.(t);
      for(const animate of window.performers)animate(t,progress,0);
      const cabinCanvas=window.cabinFrame(t+offset,true);

      // Composite: real procedural exterior world -> transparent cabin + passengers -> optional hand insert
      if(!window._compCanvas){
        window._compCanvas=document.createElement('canvas');
        window._compCtx=window._compCanvas.getContext('2d');
      }
      window._compCanvas.width=width;window._compCanvas.height=height;
      const ctx=window._compCtx;
      ctx.drawImage(frontImg,0,0,width,height);
      ctx.drawImage(cabinCanvas,0,0,width,height);
      if(window.handInsertState&&window.drawHandInsert){
        window.drawHandInsert(ctx,width,height,window.handInsertState);
      }
      window.cabinSyncFrames=(window.cabinSyncFrames||0)+1;
      return window._compCanvas.toDataURL('image/jpeg',0.96);
    },{t,progress,offset,width,height,frontUrl,rearUrl,k:synced.kinematics,extLight:synced.externalLight,dash});
    if(page.shaderFailure)throw Error(page.shaderFailure);
    return Buffer.from(data.split(',')[1],'base64');
  }

  const data=await page.evaluate(({t,progress,width,height,offset,check})=>{
    const u=progress*progress*(3-2*progress);
    let canvas;
    if(window.production&&!window.cabinAPI){
      window.atmosphere?.(t+offset);
      for(const update of (window.vehicleTracks||[]))update(t+offset);
      for(const update of window.propTracks)update(t+offset);
      for(const update of (window.screenTracks||[]))update(t+offset);
      window.updateInteractions?.(t);
      window.updateHorrorDirection?.(t);
      const pose=window.renderPose(u,t+offset);
      window.updateLighting(t);
      const cam=window.production.cam;
      if(pose.length===6){
        const [x,y,z,a,e,d]=pose;
        cam.position.set(x+d*Math.cos(e)*Math.sin(a),y+d*Math.sin(e),z+d*Math.cos(e)*Math.cos(a));
        cam.lookAt(x,y,z);
      }else if(pose.length===5){
        cam.position.set(...pose.slice(0,3));
        cam.rotation.set(pose[4],-pose[3],0,'YXZ');
      }
      cam.updateMatrixWorld(true);
      const camYaw=pose.length===5?-pose[3]:pose[3];
      for(const animate of window.performers)animate(t,progress,camYaw);
      canvas=window.production.frame(t+offset,pose);
      if(window.focusFrame)canvas=window.focusFrame(canvas,window.horrorPostState?.rackFocus);
      if(check)window.sceneChecks.push({t,...window.inspectFrame()});
    }else{
      window.updateLighting?.(t);
      for(const update of (window.screenTracks||[]))update(t+offset);
      window.updateInteractions?.(t);
      window.updateHorrorDirection?.(t);
      for(const animate of window.performers)animate(t,progress,0);
      canvas=window.cabinFrame(t+offset,false);
    }
    if(canvas.width!==width||canvas.height!==height) throw Error('Ukuran kanvas '+canvas.width+'x'+canvas.height);
    if(canvas.getContext('webgl2')?.isContextLost())throw Error('WebGL context hilang');
    const needPost=(window.horrorPostState&&window.drawHorrorPost)||(window.handInsertState&&window.drawHandInsert);
    if(needPost){
      if(!window._insCanvas){window._insCanvas=document.createElement('canvas');window._insCtx=window._insCanvas.getContext('2d');}
      window._insCanvas.width=width;window._insCanvas.height=height;
      window._insCtx.drawImage(canvas,0,0,width,height);
      if(window.horrorPostState&&window.drawHorrorPost){
        window.drawHorrorPost(window._insCtx,width,height,window.horrorPostState);
      }
      if(window.handInsertState&&window.drawHandInsert){
        window.drawHandInsert(window._insCtx,width,height,window.handInsertState);
      }
      return window._insCanvas.toDataURL('image/jpeg',.96);
    }
    return canvas.toDataURL('image/jpeg',.96);
  },{t,progress,width,height,offset,check});
  if(page.shaderFailure)throw Error(page.shaderFailure);
  return Buffer.from(data.split(',')[1],'base64');
}
