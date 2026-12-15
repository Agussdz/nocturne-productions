// Use the actual Universal Props factory in an isolated document. Retain native
// meshes, material maps, hierarchy and anchors when transferring to the host scene.
// Upgraded in P3.1 to PBR MeshStandardMaterial (metallic/glass/wood reflections via scene.environment)
// with full dynamic castShadow/receiveShadow + grounded ambient contact shadow!
export async function placeProps({html,items}){
  const frame=document.createElement('iframe');
  frame.style.cssText='position:fixed;left:-2500px;width:1024px;height:720px;top:0';
  const ready=new Promise(resolve=>frame.onload=resolve);
  frame.srcdoc=html;
  document.body.append(frame);
  await ready;
  const api=frame.contentWindow.Props;
  const {T,scene,ground}=window.production;
  window.sceneProps=window.sceneProps||new Map();
  const placed=new Map();
  const buffers=new Map(),materials=new Map();
  const hasPBR=typeof T.MeshStandardMaterial==='function';

  // Reusable soft contact shadow texture for grounded furniture/props
  const shC=document.createElement('canvas');shC.width=shC.height=128;
  const sctx=shC.getContext('2d');
  const sg=sctx.createRadialGradient(64,64,8,64,64,62);
  sg.addColorStop(0,'rgba(8,6,12,0.58)');sg.addColorStop(1,'rgba(8,6,12,0)');
  sctx.fillStyle=sg;sctx.fillRect(0,0,128,128);
  const contactTex=new T.CanvasTexture(shC);

  function bindToHost(node){
    if(!node.geometry||!node.material||node.isSprite)return;
    if(!buffers.has(node.geometry)){
      const g=new T.BufferGeometry();
      for(const [name,attr] of Object.entries(node.geometry.attributes)){
        const arr=attr.array instanceof Uint16Array?new Uint16Array(attr.array):
          attr.array instanceof Uint32Array?new Uint32Array(attr.array):new Float32Array(attr.array);
        g.setAttribute(name,new T.BufferAttribute(arr,attr.itemSize,attr.normalized));
      }
      if(node.geometry.index)g.setIndex(Array.from(node.geometry.index.array));
      g.computeVertexNormals?.();
      buffers.set(node.geometry,g);
    }
    node.geometry=buffers.get(node.geometry);
    const m=node.material;
    if(!materials.has(m)){
      let local;
      if(node.isLine){
        local=new T.LineBasicMaterial({color:m.color,transparent:true,opacity:0.82});
      }else if(hasPBR){
        // Preserve metalness/roughness from Universal Props and reflect scene.environment!
        const metal=m.metalness??0.06;
        const rough=m.roughness??(metal>0.2?0.28:0.72);
        local=new T.MeshStandardMaterial({
          color:m.color,map:m.map||null,side:T.DoubleSide,
          roughness:Math.max(0.10,rough),
          metalness:metal>0.2?Math.min(0.88,metal*2.1):metal,
          envMapIntensity:metal>0.2?1.25:0.42,
          emissive:m.emissive||0,emissiveIntensity:m.emissiveIntensity??1,
          transparent:!!m.transparent,opacity:m.opacity??1,
          polygonOffset:true,polygonOffsetUnits:1,polygonOffsetFactor:1
        });
      }else{
        local=new T.MeshPhongMaterial({
          color:m.color,map:m.map||null,side:T.DoubleSide,
          emissive:m.emissive||0,emissiveIntensity:m.emissiveIntensity??1,
          transparent:!!m.transparent,opacity:m.opacity??1,
          shininess:24,polygonOffset:true,polygonOffsetUnits:1,polygonOffsetFactor:1
        });
      }
      materials.set(m,local);
    }
    node.material=materials.get(m);
    if(!node.isLine){
      node.castShadow=!m.transparent;
      node.receiveShadow=true;
    }
  }

  api.clear();
  for(const item of items){
    const {id,x=0,z=0,y,scale=1,yaw=0,pitch=0,roll=0,on=true,open=false,condition=0}=item;
    if(![x,z,scale,yaw,pitch,roll,condition].every(Number.isFinite)||scale<=0)throw Error('Periksa ukuran dan posisi '+id);
    const handle=api.spawn(id,{x,z,scale,ry:yaw*180/Math.PI,on,open,condition},false);
    const obj=handle.object();
    if(pitch||roll){
      obj.rotation.order='YXZ';
      obj.rotation.x=pitch;
      obj.rotation.z=roll;
      obj.updateMatrixWorld(true);
    }
    if(item.onTop){
      const parent=placed.get(item.onTop);
      if(!parent)throw Error('Properti penopang tidak ditemukan '+item.onTop);
      const support=parent.object();
      const top=support.position.y+support.userData.surface*support.scale.y;
      const bottom=new T.Box3().setFromObject(obj).min.y;
      obj.position.set(support.position.x+x,top-bottom+.001,support.position.z+z);
      obj.updateMatrixWorld(true);
    }else{
      const bottom=new T.Box3().setFromObject(obj).min.y;
      const level=y??ground?.(x,z);
      if(!Number.isFinite(level-bottom))throw Error('Periksa ketinggian '+id);
      obj.position.y+=level-bottom;
      obj.updateMatrixWorld(true);
    }
    if(item.key){
      if(placed.has(item.key))throw Error('Nama properti ganda '+item.key);
      placed.set(item.key,handle);
      window.sceneProps.set(item.key,obj);
    }
    obj.traverse(bindToHost);
    scene.add(obj);

    // Add subtle grounded ambient occlusion contact shadow underneath every floor-standing prop!
    if(!item.onTop&&item.contactShadow!==false){
      const box=new T.Box3().setFromObject(obj);
      const sz=box.getSize(new T.Vector3());
      const ctr=box.getCenter(new T.Vector3());
      if(sz.x>0.08&&sz.z>0.08){
        const ao=new T.Mesh(
          new T.PlaneGeometry(sz.x*1.28,sz.z*1.28),
          new T.MeshBasicMaterial({map:contactTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
        );
        ao.rotation.x=-Math.PI/2;
        ao.position.set(ctr.x,box.min.y+0.006,ctr.z);
        scene.add(ao);
      }
    }

    const rotor=obj.getObjectByName('rotor');
    const flames=[];
    if(on&&/Lilin|Api|Obor/.test(obj.name))obj.traverse(child=>{
      if(child.isLight)flames.push(child);
    });
    window.propTracks.push(time=>{
      if(on&&rotor)rotor.rotation.z=time*4;
      for(const light of flames)light.intensity=1.36+.25*Math.sin(time*14);
    });
  }
}
