import {landscape} from './landscape.mjs';
import {createHash} from 'node:crypto';

export function reviewRoute(shot){
  const spec=shot.landscape;
  if(!spec)return;
  const route=landscape(spec);
  const warnings=new Set();
  const points=[];
  for(let i=0;i<=60;i++){
    const t=i/60;
    const u=t*t*(3-2*t);
    let pose;
    if(shot.cameraFollow){
      if(i===0)points.push([0,0,0]);
      continue;
    }
    if(shot.travel){
      const {start,end,lane,eye,look,aim}=shot.travel;
      pose=route.view(start+(end-start)*u,lane,eye,look,aim);
    }else pose=shot.from.map((v,k)=>v+u*((shot.to||shot.from)[k]-v));
    if(pose.length!==6||!pose.every(Number.isFinite)||pose[5]<=0)throw Error('Pose tidak valid '+shot.id);
    const [tx,ty,tz,a,e,d]=pose;
    const x=tx+d*Math.cos(e)*Math.sin(a),z=tz+d*Math.cos(e)*Math.cos(a),y=ty+d*Math.sin(e);
    if(Math.abs(z)>route.half+15||Math.abs(x-route.center(z))>50)throw Error('Kamera di luar set: '+shot.id);
    if(y<route.elevation(x,z)+.15)warnings.add('Kamera menyentuh tanah');
    if(route.plots.some(p=>Math.abs(p.x-x)<2.7&&Math.abs(p.z-z)<3&&y<route.grade(z)+6))warnings.add('Kamera mungkin menembus rumah');
    if(spec.hotel&&Math.abs(route.hx-x)<spec.hotel.bays*1.18&&Math.abs(z-route.goal)<3.5&&y<route.grade(z)+spec.hotel.floors*3.12+2)
      warnings.add('Kamera di dalam massa fasad');
    if(Math.abs(tz)>route.half||Math.abs(tx)>32)warnings.add('Periksa batas set pada arah tatapan');
    if(i%15===0)points.push([x,y,z].map(v=>+v.toFixed(3)));
  }
  const sources=[...spec.items||[],...shot.items||[]];
  for(const obj of sources){
    if(obj.onTop)continue;
    if(Math.abs(obj.x-route.center(obj.z))<spec.width/2)warnings.add('Benda dalam lajur '+obj.id);
    if(route.bank(obj.x,obj.z)<0)warnings.add('Benda di air '+obj.id);
  }
  return {world:shot.world,signature:createHash('sha256').update(JSON.stringify(spec)).digest('hex').slice(0,16),
    offset:shot.offset,seed:spec.seed,plots:route.plots.length,camera:points,warnings:[...warnings]};
}

// Coarse flags for a human or visual model to inspect. Ignore sky in the top third.
export function installFrameReview(){
  window.sceneChecks=[];
  window.inspectFrame=function(){
  const world=window.production;
  const canvas=document.createElement('canvas');
  canvas.width=144;
  canvas.height=81;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(world.renderer.domElement,0,0,144,81);
  const data=ctx.getImageData(0,0,144,81).data;
  let flat=0,repeated=0;
  const rows=[];
  for(let y=27;y<=72;y+=9){
    const row=[];
    for(let x=0;x<=132;x+=12){
      let sum=0,squares=0;
      for(let j=0;j<9;j++)for(let k=0;k<12;k++){
        const p=4*((y+j)*144+x+k);
        const v=(data[p]+2*data[p+1]+data[p+2])/4;
        sum+=v;
        squares+=v*v;
      }
      row.push(sum/108);
      if(squares/108-(sum/108)**2<12)flat++;
    }
    rows.push(row);
  }
  for(const shift of [2,3,4]){
    let match=0;
    for(let x=0;x<12-shift;x++){
      if(rows.every(row=>Math.abs(row[x]-row[x+shift])<5))match++;
    }
    repeated=Math.max(repeated,match);
  }
  return {flat,repeated};
  };
}
