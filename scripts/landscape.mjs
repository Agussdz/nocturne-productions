// Shared route model. The studio injects this same function into its isolated page.
export function landscape(spec){
  const {length,width,curve,climb,seed,settlement,hotel,branch}=spec;
  const half=length/2;
  const phase=seed*.017;
  const smooth=x=>{
    const t=Math.max(0,Math.min(1,x));
    return t*t*(3-2*t);
  };
  const bend=z=>curve*(Math.sin(z*.093+phase)+.31*Math.sin(.19*z+phase*.5));
  const center=z=>hotel?bend(goal)+(bend(z)-bend(goal))*smooth((z-goal-9)/14):bend(z);
  const grade=z=>.33+climb*smooth((half*.5-z)/(half*1.14));
  const goal=-half+10;
  const hx=center(goal);
  const fork=(x,z)=>branch!=null&&x>center(z)+width*.4&&Math.abs(z-branch)<2.75;
  const bank=(x,z)=>spec.pond?Math.hypot((x+13)*1.24,z*.73)-6+.36*Math.sin(z*1.6):100;
  const courtyard=(x,z)=>hotel&&Math.abs(z-goal)<9&&Math.abs(x-hx)<hotel.bays*1.2+7;
  function elevation(x,z){
    const d=Math.abs(x-center(z))-width/2;
    const h=grade(z);
    if(d<0||fork(x,z)||courtyard(x,z))return h;
    const shore=bank(x,z);
    const swell=Math.sin(x*.31+phase)*.38+Math.cos(z*.24)*.37+Math.sin(x*.81+z*.55)*.12;
    const verge=smooth((d-.36)/4);
    const rise=smooth((d-2)/17)*(3.7+2.9*Math.sin(z*.12+phase));
    const town=settlement?smooth((settlement.start-z)/6)+smooth((z-settlement.end)/6):1;
    const apron=hotel?smooth((Math.abs(z-goal)-9)/6):1;
    return h-.78*smooth((1-shore)/2)+verge*(rise+swell)*town*apron*smooth((shore-1)/8);
  }
  const plots=[];
  if(settlement){
    const {start,end,rows,style}=settlement;
    for(let z=start;z<=end;z+=8.4){
      if(branch!=null&&Math.abs(z-branch)<5.8)continue;
      for(const side of [-1,1])for(let row=0;row<rows;row++){
        const x=center(z)+side*(width/2+5+row*9);
        if(!courtyard(x,z))plots.push({x,z,side,row,style});
      }
    }
  }
  const reserved=(x,z)=>courtyard(x,z)||fork(x,z)||bank(x,z)<.5||
    spec.clearings?.some(c=>Math.hypot(x-c.x,z-c.z)<c.radius)||
    spec.items?.some(o=>!o.onTop&&Math.hypot(o.x-x,o.z-z)<1.82)||
    spec.props?.some(o=>Math.hypot(o.x-x,o.z-z)<(o.type==='house'?4.7:1.38))||
    (hotel&&z<goal+20&&z>goal&&Math.abs(x-hx)<6.7)||
    plots.some(p=>Math.abs(p.x-x)<4&&Math.abs(p.z-z)<3.95);
  const inClearing=(x,z)=>!!spec.clearings?.some(c=>Math.hypot(x-c.x,z-c.z)<c.radius);
  const groundClear=(x,z)=>Math.abs(x-center(z))<width/2+.16||courtyard(x,z)||fork(x,z)||bank(x,z)<.16||
    spec.items?.some(o=>!o.onTop&&Math.hypot(o.x-x,o.z-z)<.54)||
    spec.props?.some(o=>Math.hypot(o.x-x,o.z-z)<(o.type==='house'?3.6:.46))||
    (hotel&&z<goal+16&&z>goal&&Math.abs(x-hx)<5.2)||
    plots.some(p=>Math.abs(p.x-x)<3.2&&Math.abs(p.z-z)<3.1);
  function view(z,lane=0,eye=1.6,look=10,aim=1.6){
    const x=center(z)+lane,y=grade(z)+eye;
    const tx=center(z-look)+lane,ty=grade(z-look)+aim;
    return [tx,ty,z-look,Math.atan2(x-tx,look),Math.atan2(y-ty,Math.hypot(x-tx,look)),Math.hypot(x-tx,look,y-ty)];
  }
  return {center,grade,elevation,plots,reserved,groundClear,inClearing,goal,hx,half,view,bank};
}

export function resolveWorlds(plan){
  let frame=0;
  for(const shot of plan.shots){
    const offset=frame/plan.fps;
    frame+=Math.round(shot.seconds*plan.fps);
    if(!shot.world)continue;
    const data=plan.worlds?.[shot.world];
    if(!data)throw Error('Dunia belum didefinisikan: '+shot.world);
    const spec={length:100,width:6,curve:3,climb:0,seed:14797,trees:1,...data};
    const {length,width,curve,climb,settlement,hotel,branch,seed,trees}=spec;
    if(![length,width,curve,climb,seed,trees].every(Number.isFinite)||length<60||length>360||
       width<4||width>8||Math.abs(curve)>6||Math.abs(climb)>length*.13||trees<0||trees>2)
      throw Error('Periksa dimensi dunia '+shot.world);
    if(settlement){
      const {start,end,rows,style}=settlement;
      if(!Number.isInteger(rows)||rows<1||rows>3||!Number.isFinite(start)||!Number.isFinite(end)||
        start>end||Math.max(Math.abs(start),Math.abs(end))>length/2||!['village','city'].includes(style))
        throw Error('Periksa batas dan jenis permukiman');
    }
    if(hotel&&(!Number.isInteger(hotel.bays)||hotel.bays<3||hotel.bays>11||hotel.bays%2===0||
        !Number.isInteger(hotel.floors)||hotel.floors<1||hotel.floors>5||!hotel.name))
      throw Error('Hotel memerlukan 3–11 bentang ganjil, 1–5 lantai dan nama');
    if(branch!=null&&(!Number.isFinite(branch)||Math.abs(branch)>length/2))throw Error('Cabang di luar medan');
    const track=spec.atmosphere||[];
    for(const [i,key] of track.entries()){
      if(!Number.isFinite(key.at)||key.at<0||(i&&key.at<=track[i-1].at))throw Error('Urutkan detik atmosphere');
      for(const [k,v] of Object.entries(key)){
        if(k==='at')continue;
        if(!['hour','fog','mist','lamp','sky','wind','insects','weather'].includes(k))throw Error('Kontrol atmosfer asing: '+k);
        if(k==='weather'?!['Cerah','Mendung','Hujan','Badai','Kabut','Horor','Gaib'].includes(v):
          !Number.isFinite(v)||v<0||v>(k==='hour'?24:220))throw Error('Nilai atmosfer: '+k);
      }
    }
    const route=landscape(spec);
    for(const c of spec.clearings||[])if(![c.x,c.z,c.radius].every(Number.isFinite)||c.radius<=0)throw Error('Periksa area bebas vegetasi');
    if(spec.pond&&(climb||settlement||curve>2||curve< -2))throw Error('Kolam membutuhkan jalur datar terpisah, curve hingga 2');
    if(hotel&&branch!=null&&branch<route.goal+12)throw Error('Cabang memotong halaman hotel');
    if(settlement&&Math.abs(climb)>0)throw Error('Buat teras datar untuk bangunan permukiman');
    if(spec.props)for(const prop of spec.props){
      if(!['bench','lamp','sign','stone','tree','banana','house'].includes(prop.type)||
         ![prop.x,prop.z].every(Number.isFinite)||Math.abs(prop.z)>route.half||
         Math.abs(prop.x-route.center(prop.z))<width/2+.26)throw Error('Periksa nama, posisi atau jarak properti dari jalan');
    }
    shot.studio='road-highway';
    shot.preset=17;
    shot.landscape=spec;
    shot.seed=seed;
    shot.offset??=offset;
    shot.settings={weather:'Cerah',hour:16,fog:48,mist:22,wind:75,smoke:false,lantern:true,
      pitch:'Basalt',stripes:'Putus-putus',insects:62,birds:true,drift:true,tree:'Rimba',shadows:true,flow:true,current:75,
      ...spec.settings,...shot.settings,seed,objects:seed+4,townSeed:seed+9,flora:seed+22,radius:width/2,
      lineup:route.plots.map((_,i)=>(i*7+Math.abs(Math.trunc(seed)))%25+1)};
    if(shot.travel){
      const {start,end,lane=0,eye=1.6,look=10,aim=1.6}=shot.travel;
      if(![start,end,lane,eye,look,aim].every(Number.isFinite)||Math.max(Math.abs(start),Math.abs(end))>route.half||
          look<1||eye<=0||Math.abs(lane)>width/2)throw Error('Kamera keluar rute '+shot.id);
      shot.from=route.view(start,lane,eye,look,aim);
      shot.to=route.view(end,lane,eye,look,aim);
    }
    if(shot.groundRelative&&shot.from){
      shot.from=[shot.from[0],shot.from[1]+route.elevation(shot.from[0],shot.from[2]),shot.from[2],shot.from[3],shot.from[4],shot.from[5]];
      if(shot.to)shot.to=[shot.to[0],shot.to[1]+route.elevation(shot.to[0],shot.to[2]),shot.to[2],shot.to[3],shot.to[4],shot.to[5]];
    }
    if(!shot.from&&!shot.cameraFollow)throw Error('Pilih from, travel atau cameraFollow pada '+shot.id);
    if(shot.samples?.some((x,i,a)=>i>0&&x<a[i-1]))throw Error('Urutkan samples');
  }
}
