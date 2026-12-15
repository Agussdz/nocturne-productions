import path from 'node:path';
import fs from 'node:fs';
import {analyzeNarrative} from './narrative.mjs';
import {directEpisodePlan,composeShotCamera} from './director.mjs';
import {buildVoTimeline,deriveSyncTracks} from './vo-sync.mjs';

function interpolate(a,b,u){
  return a.map((v,i)=>v+(b[i]-v)*u);
}

export function auditContinuity(shots){
  const state=new Map(),axes=new Map(),last=new Map();
  const warnings=[];
  for(const shot of shots){
    const continuity=shot.continuity||{};
    if(continuity.reset){state.clear();axes.clear();last.clear()}
    for(const [key,value] of Object.entries(continuity.requires||{})){
      if(state.get(key)!==value)throw Error(shot.id+' prasyarat gagal '+key);
    }
    for(const [key,value] of Object.entries(continuity.set||{}))state.set(key,value);
    if(continuity.axis && shot.from?.length===6){
      const [a,b]=continuity.axis;
      const key=continuity.space||shot.location||shot.world||shot.studio;
      for(const [x,,z,yaw,e,d] of [shot.from,shot.to||shot.from]){
        const side=(b[0]-a[0])*(z+d*Math.cos(e)*Math.cos(yaw)-a[1])-
          (b[1]-a[1])*(x+d*Math.cos(e)*Math.sin(yaw)-a[0]);
        if(Math.abs(side)<.001)continue;
        if(axes.has(key)&&axes.get(key)!==Math.sign(side)&&!continuity.crossAxis)
          throw Error(shot.id+' kamera berpindah sisi sumbu tanpa transisi');
        axes.set(key,Math.sign(side));
      }
    }
    for(const actor of shot.actors||[]){
      if(!actor.castId||!actor.at)continue;
      const prev=last.get(actor.castId);
      const space=continuity.space||shot.location||shot.world||shot.studio;
      if(prev?.space===space && !continuity.cutaway){
        if(Math.hypot(...actor.at.map((x,i)=>x-prev.pos[i]))>.4)
          warnings.push(shot.id+' cek perpindahan '+actor.castId);
        if(prev.view && actor.sceneStart && prev.view!==actor.sceneStart &&
           prev.yaw!=null && Math.cos(prev.yaw-shot.from?.[3])>.9 && !continuity.turn)
          warnings.push(shot.id+' cek perubahan arah '+actor.castId);
      }
      last.set(actor.castId,{space,pos:actor.end||actor.at,view:actor.sceneStart,yaw:(shot.to||shot.from)?.[3]});
    }
  }
  return warnings;
}

export function prepareDirection(plan,base='.'){
  if(!plan.direction)return plan;
  const {story,scenes,wordTimestamps}=plan.direction;
  const bible=analyzeNarrative(story);
  const fps=plan.fps??30;
  const file=name=>name && path.resolve(base,name);
  const subtitlesPath=file(plan.audio?.subtitles);
  if(subtitlesPath&&!fs.existsSync(subtitlesPath))throw Error('Subtitle hilang '+subtitlesPath);
  const vo=buildVoTimeline({audioPath:file(plan.audio?.vo),subtitlesPath,wordTimestamps,
    transcript:bible.beats.map(b=>b.text)});
  const tracks=deriveSyncTracks(vo,{fps});
  if(wordTimestamps?.length&&vo.audioAvailable){
    const normalize=text=>text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    const expected=bible.beats.map(b=>normalize(b.text)).join('');
    const actual=vo.words.map(w=>normalize(w.word)).join('');
    if(expected!==actual)throw Error('Urutan kata VO berbeda dari naskah');
  }
  for(const beat of bible.beats){
    // Dedicated scene bindings own their cut. Shared location bindings may group short phrases.
    if(scenes?.[beat.id])beat.cut=true;
  }
  const schedule=directEpisodePlan(bible,vo,{fps,keepBeats:plan.direction.keepBeats});
  const beats=new Map(bible.beats.map(b=>[b.id,b]));
  if(beats.size!==bible.beats.length)throw Error('ID beat ganda');
  const shots=schedule.shots.map(cut=>{
    const beat=beats.get(cut.beatId);
    const binding=scenes?.[beat.id]||scenes?.[beat.location];
    if(!binding)throw Error('Adegan belum diikat ke studio '+beat.id);
    const [u,v]=cut.segment;
    const scene=structuredClone({...binding,...binding.angles?.[cut.shotType]});
    delete scene.angles;
    const shot={...scene,...cut,offset:cut.start,label:scene.label||cut.purpose};
    const local=u*cut.seconds/(v-u);
    // Resolve only cues explicitly attached to spoken words by the director.
    const origin=cut.start-local;
    const end=origin+cut.seconds/(v-u);
    function cueTime(cue, fallback){
      if(!cue.word)return fallback;
      const matches=vo.words.filter(w=>w.start>=origin-.5/fps&&w.start<end-.5/fps &&
        w.word.toLowerCase()===cue.word.toLowerCase());
      const match=matches[(cue.occurrence??1)-1];
      if(!match)throw Error('Kata pemicu hilang '+beat.id+' '+cue.word);
      return match.start-origin+(cue.delay??0);
    }
    for(const [name,effect] of Object.entries(shot.horror||{})){
      if(effect?.word)effect[name==='rackFocus'?'shiftAt':'start']=cueTime(effect);
    }
    for(const interaction of shot.interactions||[]){
      if(interaction.word){
        const contact=(interaction.duration??2.4)*(interaction.phases?.motion??.5);
        interaction.start=cueTime(interaction)-contact;
      }
    }
    for(const actor of shot.actors||[]){
      if(actor.at&&actor.end){
        const {at,end}=actor;
        actor.at=interpolate(at,end,u);
        actor.end=interpolate(at,end,v);
      }
      actor.offset=(actor.offset??0)+local;
      const seed=Array.from(actor.castId||'').reduce((n,c)=>(n*31+c.codePointAt(0))%997,17);
      const acting={seed,emotion:actor.studio==='ghost'?'stillHorror':beat.emotion,...actor.acting};
      if(acting.cues)acting.cues=acting.cues.map(c=>({...c,at:cueTime(c,c.at??0)-local}));
      if(beat.speaker&&actor.castId===beat.speaker){
        acting.speaking=true;
        acting.mouthTrack=tracks.mouthTrack.filter(w=>w.end>cut.start&&w.start<cut.start+cut.seconds);
      }
      actor.acting=acting;
    }
    if(shot.travel){
      const {start,end}=shot.travel;
      shot.travel.start=start+(end-start)*u;
      shot.travel.end=start+(end-start)*v;
    }
    if(shot.autoCamera){
      const subject=shot.actors?.find(a=>a.castId===shot.autoCamera.castId);
      const at=shot.autoCamera.target||subject?.at;
      if(!at)throw Error('Tentukan target kamera '+cut.id);
      const opts={endSubjectPos:subject?.end,...shot.autoCamera};
      if(subject && opts.yaw==null && subject.end){
        const dx=subject.end[0]-at[0],dz=subject.end[2]-at[2];
        if(Math.hypot(dx,dz)>.001){
          const forward=Math.atan2(dx,dz);
          opts.yaw=forward+(cut.sceneStart==='side'?-Math.PI/2:cut.sceneStart==='back'?Math.PI:0);
        }
      }
      if(cut.shotType==='lowAngle'&&/lari|melangkah/i.test(cut.line))opts.aimHeight??=.34;
      const camera=composeShotCamera(cut.shotType,at,opts);
      shot.from=camera.from;
      shot.to=cut.intentionalStillness?camera.from:camera.to;
      shot.settings={...shot.settings,fov:camera.fov};
      if(subject)subject.sceneStart=shot.autoCamera.sceneStart||camera.sceneStart;
      if(camera.rackFocus)shot.horror={rackFocus:camera.rackFocus,...shot.horror};
    }
    if(shot.continuity){
      if(u>0)delete shot.continuity.requires;
      if(v<1)delete shot.continuity.set;
    }
    if(local>0){
      for(const interaction of shot.interactions||[])interaction.start=(interaction.start??0)-local;
    }
    shot.effectOffset=local;
    return shot;
  });
  if(schedule.warnings.length&&!plan.direction.allowEstimatedCuts)
    throw Error(schedule.warnings.join(' '));
  const warnings=[...schedule.warnings,...auditContinuity(shots)];
  return {...plan,fps,shots,directionReport:{warnings,totalFrames:schedule.totalFrames,
    timingSource:schedule.timingSource,wordTiming:wordTimestamps?.length?'supplied':'estimated',
    shots:schedule.shots,pauses:vo.pauses,actionCues:tracks.actionCues}};
}
