// Extract only the architectural primitives of Hotel Studio; keep the host's ink pipeline.
function slice(source,start,end){
  const a=source.indexOf(start);
  const b=source.indexOf(end,a+start.length);
  if(a<0||b<0)throw Error('Periksa versi studio di '+start);
  return source.slice(a,b);
}
function inside(fn){
  const source=fn.toString();
  return source.slice(source.indexOf('{')+1,source.lastIndexOf('}'));
}

// These builders run inside the Road Studio closure with its native materials and batching.
function district(){
  const deep=0x402724,wood=0x704224,ivory=0xf1d6a1;
  const poly=face;
  function bay(x,y,z,wide,door,lit){
    const h=door?2.32:1.53;
    const mid=y+h/2;
    B(x,mid,z,wide+.21,h+.21,.11,deep,'wood');
    B(x,mid,z+.072,wide,h,.07,lit?0xffbc54:0x39474a,'shopglass');
    for(const s of [-1,1]){
      B(x+s*(wide/2+.045),mid,z+.14,.092,h+.11,.096,wood);
      if(!door)B(x+s*(wide/2+.27),mid,z+.073,.29,h,.078,0x456050,'cedar');
    }
    B(x,mid,z+.138,.065,h,.065,deep);
    B(x,y+h*.71,z+.14,wide,.07,.08,deep);
    B(x,y+h+.15,z+.1,wide+.48,.145,.29,ivory);
    B(x,y-.08,z+.14,wide+.33,.14,.31,wood);
    if(door)B(x+.12,y+.87,z+.2,.039,.29,.044,gold);
  }
  function lodge(x,z,angle,bays,floors,hotel){
    const y=route.grade(z);
    const main=hotel!=null;
    const pitch=main?2.35:r(1.58,1.88);
    const w=bays*pitch/2,d=main?3.45:2.04,h=floors*3.12;
    const plaster=main?(hotel.wall??0xead4a0):pick([0xb88156,0xcca86e,0xb7bf9a,0xe4c29b,0xb56b4d]);
    const tile=main?(hotel.tile??0x9c4430):pick([0x984029,0x674135,0xb55935,0x785951]);
    loc(x,y,z,angle);
    B(0,-.23,0,2*w+.18,1.25,d*2+.15,0x6a6256,'stone');
    B(0,h/2+.35,0,w*2,h,d*2,plaster,main?'lime':pick(['board','cedar','lime']));
    for(let level=0;level<floors;level++){
      const floor=.35+level*3.12;
      B(0,floor,0,w*2+.32,.21,d*2+.35,deep,'wood');
      for(let j=0;j<bays;j++){
        const a=(j-(bays-1)/2)*pitch;
        const door=level===0&&j===Math.floor(bays/2);
        bay(a,floor+(door?.07:.78),d+.04,door?1.36:1.01,door,door||r()<.61);
        if(main)B(a-pitch/2,floor+1.52,d+.12,.23,3,.28,ivory);
      }
      for(const s of [-1,1])for(let k=-1;k<=1;k++){
        B(s*(w+.059),floor+1.53,k*d*.59,.118,1.52,.91,deep,'wood');
        B(s*(w+.13),floor+1.53,k*d*.59,.04,1.32,.77,k?0x57433c:0xffbc54,'shopglass');
      }
    }
    roof(0,h+.47,0,w+.51,d+.53,main?2.47:r(1.17,2.13),tile,main?1.27:r(.08,1.48));
    const portico=main?3.42:1.58;
    const reach=main?2.55:1.29;
    B(0,.2,d+reach*.5,2*portico+.23,.41,reach+.33,0x9b805e,'stone');
    for(let j=0;j<3;j++)B(0,.31-.12*j,d+reach+.28+j*.29,portico*1.78,.16,.31,0xb69e7a,'stone');
    for(const s of [-1,1]){
      const a=s*(portico-.21);
      B(a,1.74,d+reach-.12,main?.34:.15,2.83,main?.34:.15,main?ivory:wood);
      for(const b of [.57,2.91])B(a,b,d+reach-.12,.49,.28,.49,main?ivory:deep);
      if(main)lamp(s*1.88,2.95,d+.42);
    }
    B(0,3.08,d+reach*.5,portico*2+.35,.24,reach+.41,wood);
    if(main){
      gable(0,3.27,d+reach,portico+.19,1.48,ivory);
      sign(hotel.name,0,3.19,d+reach+.29,5.48,.76,'#243634','#ffe0a0');
      bench(-w+1.42,.37,d+.41,1.8);
      for(const s of [-1,1]){
        const end=s*(w-.34);
        if(floors>1){
          B(s*w*.53,3.53,d+.63,w*.94,.19,1.2,wood);
          B(s*w*.53,4.42,d+1.16,w*.94,.11,.118,deep);
          for(let k=0;k<18;k++)B(s*w*(.08+.052*k),3.96,d+1.16,.073,.79,.075,ivory);
        }
        for(let k=0;k<floors;k++){
          B(end,k*3.12+1.91,d+1.08,.32,3.14,.34,ivory);
          for(const y of [.52,3.19])B(end,k*3.12+y,d+1.08,.53,.26,.56,wood);
        }
        B(s*w*.54,h+.34,d+.64,w*.96,.18,1.24,deep);
        if(w>5)lamp(s*(w-1.65),3.23,d+.8);
      }
      if(hotel.tower){
        const top=h+4.31;
        B(0,h+1.82,0,3.58,4.81,3.62,plaster);
        clockface(0,h+2.95,1.86,.97);
        const hands=[.51,.77].map((length,i)=>{
          const hand=new T.Group();
          const needle=new T.Mesh(new T.BoxGeometry(i?.042:.076,length,.028),new T.MeshBasicMaterial({color:0x30201a}));
          needle.position.y=length/2;
          hand.position.set(x,y+h+2.95,z+1.91+i*.04);
          hand.add(needle);
          scene.add(hand);
          return hand;
        });
        window.setDial=hour=>{
          hands[0].rotation.z=-tau*hour/12;
          hands[1].rotation.z=-tau*hour;
        };
        roof(0,top,0,2.26,2.24,2.63,tile,1.95);
        post(0,top+2.56,0,1.34,gold);
      }
    }else{
      roof(0,3.22,d+.75,portico+.24,1,.54,tile);
      if(r()<.57)for(const s of [-1,1]){
        B(s*2.12,.42,d+2,1.7,.11,.12,deep);
        for(let j=0;j<5;j++)B(s*(1.45+j*.34),.39,d+2,.21,r(.81,1.02),.064,wood,'board');
      }
      if(r()<.47)bench(-1.86,.04,d+1.02,1.17);
    }
    loc();
  }

  const hotel=F.world.hotel;
  if(hotel){
    lodge(route.hx,route.goal,0,hotel.bays,hotel.floors,hotel);
    for(const side of [-1,1])for(let k=0;k<10;k++){
      const x=route.hx+side*(5.1+.66*k),z=route.goal+5.06+r(-.34,.34);
      bush(x,height(x,z)+.31,z,1.18,r(.83,1.48),k%4);
      for(let j=0;j<4;j++)tuft(x+r(-.48,.48),z+.69,r(.52,.85),r(.45,.87),j);
    }
  }
  if(F.world.settlement?.style==='city')village();
  else for(const p of route.plots){
    lodge(p.x,p.z,-p.side*pi/2,3,r()<.17?2:1,null);
    flush();
  }
  const used=[];
  for(const prop of F.world.props||[]){
    const {type,x,z,yaw=0}=prop;
    const y=height(x,z);
    used.push([x,z]);
    if(type==='house')lodge(x,z,yaw,3,prop.floors===2?2:1,null);
    if(type==='tree')tree(x,z,prop.height||6,.26,.26,true);
    if(type==='banana')banana(x,z,prop.height||2.4);
    if(type==='stone')rock(x,y-.07,z,1,.56,.83,true);
    loc(x,y,z,yaw);
    if(type==='bench')bench(0,0,0,1.8);
    if(type==='lamp'){post(0,0,0,3,deep);lamp(0,3,.21)}
    if(type==='sign'){
      post(0,0,0,2.3,wood,.123);
      sign(prop.text||'JALAN',0,1.88,.14,2.4,.68);
    }
    loc();
  }
  if(F.world.settlement){
    for(const {x,z,side,row} of route.plots){
      if(row)continue;
      const X=x-side*3.74;
      if(r()<.52)banana(X,z+3.27,2.14);
      else tree(X,z+3.29,r(3.2,5.4),.127,.24,false);
      for(let j=0;j<6;j++)tuft(X+r(-.4,.4),z+r(2.4,3.8),.84,r(.26,.75),j%4);
    }
  }
  for(let z=-route.half-8;z<=route.half+12;z+=.85){
    for(const side of [-1,1]){
      const verge=curbX(side,z);
      for(let k=0;k<4;k++){
        const x=verge+side*r(.36,2.31);
        if(route.reserved(x,z))continue;
        tuft(x,z,r(.34,.96),r(.19,.67),k);
        if(k===0&&r()<.27)rock(x,height(x,z)-.06,z,r(.12,.42),r(.09,.36),.37,true);
      }
      if(r()<.064&&!route.reserved(verge+side*1.35,z))banana(verge+side*1.35,z,1.95);
      for(let j=0;j<3;j++){
        const x=verge+side*r(2.1,13.9);
        if(!route.reserved(x,z))bush(x,height(x,z)+.18,z,r(.81,2.81),r(.63,1.96),j);
      }
      for(let k=0;k<2;k++){
        if(r()>.33*F.world.trees)continue;
        const x=verge+side*r(1.65,15);
        if(route.reserved(x,z)||used.some(p=>(p[0]-x)**2+(p[1]-z)**2<6))continue;
        used.push([x,z]);
        const h=r(4.1,9.45);
        if(F.tree==='Kelapa')palm(x,z,h,r(-.7,.7));
        else tree(x,z,h,h*r(.027,.047),r(-.5,.5),abs(x-verge)<4.6);
        loc();
        if(used.length%12===0)flush();
      }
    }
  }
  const coverage={eligible:0,planted:0,empty:[]};
  const sectors=new Map();
  // Isolated-seed dense ground-cover pass (anti-bald terrain!) so tree seeds & camera sightlines stay 100% deterministic!
  {
    const savedSeed=seed;
    seed=(F.seed+77713)>>>0;
    // Stagger the rows like Agriculture Studio. Keep the native animated Road tufts.
    const density=F.world.coverDensity??1;
    if(density>0){
      for(let z=-route.half-4;z<route.half+4;z+=.78){
        for(const side of [-1,1]){
          for(let d=.68;d<23;d+=d<9?.72:1.23){
            const pz=z+r(-.34,.34);
            const x=curbX(side,pz)+side*(d+r(-.2,.2));
            if(route.groundClear(x,pz))continue;
            const sector=[side,Math.floor(d/6),Math.floor(pz/6)].join('/');
            if(!sectors.has(sector))sectors.set(sector,{eligible:0,planted:0});
            const area=sectors.get(sector);
            area.eligible++;
            coverage.eligible++;
            const patch=.5+.25*sin(x*1.6+pz*.48)+.25*cos(pz*.89-x*.39);
            const urban=F.world.city||route.plots.length>0;
            if(r()>density*(.68+.31*patch)*(d>12?.7:1))continue;
            const short=urban||route.inClearing(x,pz)||d<1.4;
            const h=(short?.18:.44)*(.58+patch)*r(.78,1.25);
            area.planted++;
            coverage.planted++;
            tuft(x,pz,r(.52,1.05),h,Math.floor(r(0,4)));
            if(r()<.036)rock(x,height(x,pz)-.045,pz,.14,.095,.18,true);
          }
        }
      }
    }
    // Extra verge grass & mossy pebbles right along road shoulders & clearings
    for(let z=-route.half-8;z<=route.half+12;z+=.65){
      for(const side of [-1,1]){
        const verge=curbX(side,z);
        for(let k=0;k<4;k++){
          const x=verge+side*r(.26,4.85);
          if(route.groundClear(x,z))continue;
          const low=route.inClearing(x,z);
          tuft(x,z,low?r(.32,.72):r(.36,.95),low?r(.16,.38):r(.22,.64),k%4);
          if(k===0&&r()<.24)rock(x,height(x,z)-.06,z,r(.12,.36),r(.08,.24),.32,true);
        }
      }
    }
    // Carpet every clearing with lush low grass tufts & mossy pebbles (never tall bushes that block cameras!)
    for(const c of F.world.clearings||[]){
      const count=Math.min(240,Math.max(70,Math.round(c.radius*c.radius*4.0)));
      for(let i=0;i<count;i++){
        const ang=i*2.39996;
        const rad=sqrt((i+.5)/count)*c.radius*1.06;
        const x=c.x+cos(ang)*rad+r(-.28,.28);
        const z=c.z+sin(ang)*rad+r(-.28,.28);
        if(route.groundClear(x,z))continue;
        tuft(x,z,r(.34,.76),r(.18,.40),i%4);
        if(i%12===0)rock(x,height(x,z)-.06,z,r(.14,.36),r(.08,.22),r(.14,.34),true);
      }
    }
    // Full 360-degree lush lakeshore dressing (including foreground bank!)
    if(F.world.pond){
      for(let i=0;i<540;i++){
        const angle=i*2.39996;
        const radius=r(5.8,9.8);
        const x=-13+radius*.81*cos(angle),z=radius*1.37*sin(angle);
        if(route.bank(x,z)<.16||route.groundClear(x,z))continue;
        const nearFront=z>1.5&&x>-11;
        if(i%6===0)rock(x,height(x,z)-.12,z,nearFront?r(.22,.58):r(.3,1.15),nearFront?r(.14,.30):r(.24,.62),nearFront?r(.22,.56):r(.4,1.1),true);
        else tuft(x,z,nearFront?r(.36,.74):r(.42,1.22),nearFront?r(.20,.46):r(.32,.95),i%4);
      }
    }
    seed=savedSeed;
  }
  for(const side of [-1,1]){
    for(let z=-route.half-26;z<route.half+26;z+=1.7){
      for(const row of [0,1,2]){
        const x=side*(16+row*9+r(0,3))+roadOffset(z);
        if(!route.reserved(x,z))bush(x,height(x,z)+1.8+row,z,r(5,9),r(4,8),pick([0,1,3]));
      }
    }
    for(let x=-36;x<=36;x+=1.4){
      const z=side*(route.half+14+r(0,4));
      bush(x,height(x,z)+1.32,z,r(5,9),r(5,9),pick([0,1,3]));
    }
  }
  for(let z=-route.half+23;z<route.half;z+=16){
    const side=z%32<16?1:-1;
    if(!route.reserved(curbX(side,z),z))roadLamp(side,z);
  }
  loc();flush();
  for(const [sector,area] of sectors){
    if(area.eligible>=12&&area.planted===0)coverage.empty.push(sector);
  }
  window.districtStats={coverage,trees:used.length,plots:route.plots.length,hotel:hotel?.name};
}

export function composeDistrict(html,hotelSource,landscape,spec){
  const src=hotelSource.replaceAll('\\n','\n');
  const roof=slice(src,'function roof(x,y,z,w,d,h,c,hip=0){','function pot(x,y,z)')
    .replace('stroke(p(0,0),p(10,.51),.026);stroke(p(0,0),p(2,.71),.021)','');
  const start=html.indexOf('template="')+'template='.length;
  const end=html.indexOf('";',html.indexOf('<\\/html>',start))+1;
  if(start<10||end<=start)throw Error('Template Road Studio berubah');
  let engine=JSON.parse(html.slice(start,end));
  function splice(a,b,body){
    const before=slice(engine,a,b);
    engine=engine.replace(before,()=>body+'\n');
  }
  splice('function roadOffset(z){','function cityFloor(x,z)',`
    const route=(${landscape})(F.world);
    const lots=route.plots,plots=lots.map(p=>[p.x,p.z,-p.side*pi/2]);
    const height=route.elevation,reserved=route.reserved,bank=route.bank;
    let painting=true;
    function roadOffset(z){return painting?0:route.center(z)}
    function radiusAt(){return R}
  `);
  engine=engine.replace('paintRoad();','paintRoad();painting=false;')
    .replace('dry=![0,4,11,15,23].includes(F.preset)','dry=!F.world.pond')
    .replace("if(id===14||id===17||id===11){","if(false){")
    .replace("lots.length||R>=4?'#9b896d':'#747946'","lots.length?'#787158':'#56673b'")
    .replace(/if\(id===11\|\|id===2\|\|id===17\)for\(let x=-R\/2[^]*?c\.restore\(\)\s*}/,'')
    .replace('let x=curbX(s,z)+s*.43','let x=curbX(s,z)+s*.79')
    .replace('let x=((i*43.13+t*1.1)%26)-13,z=(i*23.19)%23-10,y=13-(t*10+i*21.4847)%13;',
      'let x=cam.position.x+((i*43.13+t*1.1)%26)-13,z=cam.position.z+(i*23.19)%23-16,y=cam.position.y+8-(t*10+i*21.4847)%16;')
    .replace('let x=r(-8,8),z=r(-5,9);motes.push','let z=r(-route.half,route.half),x=roadOffset(z)+r(-8,8);motes.push')
    .replace('return [r(-9,8),r(-4,9),','const z=r(-route.half,route.half);return [roadOffset(z)+r(-9,8),z,')
    .replace('new T.MeshLambertMaterial({side:T.DoubleSide}),38','new T.MeshLambertMaterial({side:T.DoubleSide}),Math.ceil(route.half*4)')
    .replace('sun.color.copy(lighting);','window.setDial?.(F.world.hotel?.clock??h);sun.target.position.copy(cam.position);sun.target.position.y=route.grade(cam.position.z);sun.position.add(sun.target.position);sun.color.copy(lighting);')
    .replace('const focusX=',`
      for(let z=-route.half;z<route.half;z+=5){
        const x=route.center(z)+r(-6,6), y=route.grade(z)+r(.26,1.34);
        const a=sprite(fogTex,x,y,z,r(10,28),r(1.3,3.5),.31);
        a.material.blending=T.NormalBlending;
        mist.push([a,x,y,r(.2,.48)]);
      }
      const focusX=`)
    .replace('vec2 p=streetPoint.xz;',`
      vec2 p=streetPoint.xz;
      float dx=(vUv.x-.5)*32.;
      float fork=1.-smoothstep(1.87,2.1,abs(p.y-(${(spec.branch??1000).toFixed(3)})));
      float apron=(1.-smoothstep(5.6,6.15,abs(dx)))*(1.-smoothstep(9.,11.,abs(p.y-(${spec.hotel?(10-spec.length/2).toFixed(2):'1000.'}))));
      float junction=max(apron,fork*smoothstep(1.1,2.2,dx));
      vec2 paving=vec2(.54+.026*sin(p.x*1.14),p.y*.018+p.x*.003);
      diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,paving).rgb,junction);
    `)
    .replace('function shadow(x,z,w,d,a=0){','function shadow(x,z,w,d,a=0){x-=roadOffset(z);')
    .replace("let tex=map('asphalt',land,false);","let tex=map('asphalt',land);tex.wrapT=T.MirroredRepeatWrapping;")
    .replace('a=160,b=236','a=200,b=Math.ceil((F.world.length+64)*3)')
    .replace('let z=(j/b-.5)*64,x=(i/a-.5)*32;',`
      let z=(j/b-.5)*(F.world.length+64);
      let dx=(i/a-.5)*40;
      if(abs(dx)>13)dx+=Math.sign(dx)*(abs(dx)-13)**2;
      let x=route.center(z)+dx;
    `)
    .replace('UV.push((x+16)/32,1-(z+32)/64)',`
      const lateral=abs(dx)<=15?dx:Math.sign(dx)*(10+5*cos((abs(dx)-15)*.25));
      UV.push((lateral+16)/32,1-(z+32)/64)`)
    .replace('seed=F.townSeed+id*936+i*712;loc(x,.34,z,a)','seed=F.townSeed+id*936+i*712;loc(x,height(x,z)+.01,z,a)')
    .replace('loc(x,0,z);shadow(x,z,.57,.53)','loc(x,height(x,z)-.33,z);shadow(x,z,.57,.53)')
    .replace('abs(z)>18)throw', 'abs(z)>route.half)throw')
    .replace('abs(x)>18||abs(z)>18','abs(x)>45||abs(z)>route.half')
    .replace('mirrorCam.position.y=.655-cam.position.y','mirrorCam.position.y=2*route.grade(cam.position.z)-cam.position.y')
    .replace('X=sin(a)*(48+10*j),Z=-cos(a)*(48+10*j)','X=sin(a)*(53+10*j),Z=-cos(a)*(route.half+40+10*j)')
    .replace('window.sceneAPI={','window.route=route;window.sceneAPI={');
  splice('switch(id){','seed=F.seed;\nfor(let j=0;j<4;j++){','{'+roof+inside(district)+'}');
  return html.slice(0,start)+JSON.stringify(engine).replaceAll('</','<\\/')+html.slice(end);
}
