// Frame boundaries are absolute. A short phrase may share a shot with its neighbour.
const tokens = text => String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const weights = beats => beats.map(b => Math.max(1,tokens(b.text).length));
function align(beats, vo, fps, warnings) {
  if (!vo?.audioAvailable) {
    let t=0;
    return [0,...beats.map((beat,i)=>{
      const duration=beat.seconds ?? vo?.phrases?.[i]?.estimatedSeconds ?? Math.max(1.5,tokens(beat.text).length/2.4+.45);
      if (!(duration>0 && Number.isFinite(duration))) throw Error('Durasi tidak valid');
      t+=duration;
      return Math.round(t*fps);
    })];
  }
  const phrases=vo.phrases || [];
  const total=Math.round(vo.duration*fps);
  if (!Number.isSafeInteger(total)||total<beats.length) throw Error('Durasi VO terlalu singkat untuk jumlah beat');
  const words=vo.words || [];
  const storyWords=beats.flatMap(b=>tokens(b.text));
  const spoken=words.flatMap(w=>tokens(w.word).map(word=>({word,start:w.start})));
  const matches=spoken.length===storyWords.length && spoken.every((w,i)=>w.word===storyWords[i]);
  const counts=weights(beats);
  const sum=counts.reduce((a,b)=>a+b,0);
  let cursor=0;
  const boundaries=[0];
  if(!matches && phrases.length===beats.length && phrases.some((p,i)=>p.text && tokens(p.text).join('')!==tokens(beats[i].text).join('')))
    warnings.push('Teks subtitle dan beat berbeda. Periksa batas kata serta urutan narasi.');
  if (!matches && phrases.length!==beats.length) warnings.push('Frasa berbeda dari naskah. Batas diperkirakan dari proporsi kata, periksa sebelum produksi.');
  for(let i=1;i<beats.length;i++){
    cursor+=counts[i-1];
    const time=beats[i].start ?? (matches ? spoken[cursor]?.start :
      phrases.length===beats.length ? phrases[i].start : vo.duration*cursor/sum);
    if(!Number.isFinite(time)||time<0||time>vo.duration)throw Error('Timestamp VO tidak valid pada '+beats[i].id);
    const frame=Math.round(time*fps);
    if(frame<boundaries.at(-1)-1)throw Error('Timestamp VO tidak berurutan');
    boundaries.push(Math.min(total-beats.length+i,Math.max(boundaries.at(-1)+1,frame)));
  }
  return [...boundaries,total];
}

function coverage(beat) {
  const line=beat.text||'';
  if(beat.shotType)return [beat.shotType];
  if(beat.isClimax||beat.isTwist)return ['reveal','closeUp','medium'];
  if(/\b(lift|elevator)\b/i.test(line))return ['insert','tilt','wide','closeUp','lowAngle'];
  if(/\b(lari|berlari|mengejar|kabur)\b/i.test(line))return ['tracking','lowAngle','closeUp','overTheShoulder','wide'];
  if(/\b(mobil|motor|berkendara|melaju)\b/i.test(line))return ['wide','tracking','lowAngle','pov','pan'];
  if(/menekan|menyentuh|membuka|membaca|ponsel|layar|menggenggam/i.test(line))return ['insert','overTheShoulder','closeUp'];
  if(/menoleh|terkejut|tersentak/i.test(line)||beat.emotion==='shock')return ['reaction','pov','medium'];
  if(/mendengar|terdengar|suara/i.test(line))return ['pan','medium','closeUp'];
  if(/berjalan|melangkah/i.test(line))return ['overTheShoulder','tracking','lowAngle','medium'];
  if(beat.intentionalStillness)return ['wide'];
  return ['medium','dolly','wide','pan'];
}

export function planTimeline(story,vo,opts,grammar){
  const fps=opts.fps??30, beats=story.beats||[], warnings=[];
  if(!beats.length||!Number.isInteger(fps)||fps<1)throw Error('Cek beat dan fps');
  const bounds=align(beats,vo,fps,warnings);
  const shots=[];
  const timingSource=vo?.audioAvailable ? vo.timingSource||'audio' : 'estimated_no_audio';
  for(let i=0;i<beats.length;i++){
    const beat=beats[i],start=bounds[i],group=[beat];
    const canJoin=b=>!b.isTwist&&!b.isClimax&&!b.intentionalStillness&&!b.shotType&&!b.cut&&!b.speaker;
    while(i+1<beats.length && bounds[i+1]-start<2*fps && bounds[i+2]-start<=5*fps &&
      canJoin(beat)&&canJoin(beats[i+1]) && beat.location===beats[i+1].location &&
      beat.emotion===beats[i+1].emotion && !opts.keepBeats) group.push(beats[++i]);
    const frames=bounds[i+1]-start;
    const count=beat.intentionalStillness||frames<=6.5*fps?1:Math.ceil(frames/(4.5*fps));
    const line=group.map(b=>b.text).join(' ');
    const angles=coverage({...beat,text:line});
    if(count>1&&beat.shotType){
      const alternatives=coverage({...beat,text:line,shotType:null});
      angles.push(...alternatives.filter(t=>t!==beat.shotType));
    }
    for(let j=0;j<count;j++){
      const a=start+Math.round(j*frames/count),b=start+Math.round((j+1)*frames/count);
      let type=angles[j%angles.length];
      if(!beat.shotType&&type===shots.at(-1)?.shotType)type=angles[(j+1)%angles.length];
      if(!Object.hasOwn(grammar,type))throw Error('Jenis shot tidak dikenal '+type);
      const detail=/\b(lift|elevator)\b/i.test(line)&&/insert|closeUp/.test(type)?'Indikator lantai lift':line;
      shots.push({id:'SH_'+String(shots.length+1).padStart(2,'0'),beatId:beat.id,beatIds:group.map(x=>x.id),
        line,location:beat.location,emotion:beat.emotion,shotType:type,purpose:detail,
        cause:beat.cause,effect:group.at(-1).effect,characters:beat.characters,props:beat.props,
        sceneStart:type==='tracking'?'side':type==='overTheShoulder'?'back':'front',
        intentionalStillness:!!beat.intentionalStillness,startFrame:a,frames:b-a,start:a/fps,seconds:(b-a)/fps,
        segment:[(a-start)/frames,(b-start)/frames],timingSource});
    }
  }
  return {title:story.title,fps,timingSource,audioAvailable:!!vo?.audioAvailable,totalFrames:bounds.at(-1),
    totalSeconds:bounds.at(-1)/fps,warnings,shots};
}
