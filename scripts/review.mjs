import {prepareDirection} from './direction-plan.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {json} from './bank.mjs';
import {inspectFlicker} from './flicker.mjs';

const [file,dir,planFile]=process.argv.slice(2);
if(!dir)throw Error('review.mjs media output [plan.json]');
const run=(cmd,args)=>{
  const p=spawnSync(cmd,['-hide_banner','-nostdin',...args].filter(a=>cmd!=='ffprobe'||a!=='-nostdin'),
    {encoding:'utf8',windowsHide:true,maxBuffer:32*1024*1024});
  if(p.status!==0) throw p.error||Error(p.stderr);
  return p;
};
fs.mkdirSync(dir,{recursive:true});
const info=JSON.parse(run('ffprobe',['-v','error','-of','json','-show_streams','-show_format',file]).stdout);
const video=info.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
const audio=info.streams.find(s=>s.codec_type==='audio');
const duration=Number(info.format.duration);
const report={file,duration,width:video?.width,height:video?.height,rate:video?.avg_frame_rate,audio:audio?.codec_name};
if(planFile){
  const plan=prepareDirection(json(planFile),path.dirname(path.resolve(planFile)));
  let frames=0;
  report.cuts=plan.shots.map(s=>{
    const start=frames;
    frames+=Math.round(s.seconds*plan.fps);
    return {id:s.id,start,endExclusive:frames};
  });
  report.deltaSeconds=duration-frames/plan.fps;
}
if(audio){
  const result=run('ffmpeg',['-i',file,'-vn','-af','silencedetect=noise=-35dB:d=0.15','-f','null','-']);
  report.silence=result.stderr.split(/\r?\n/).filter(s=>s.includes('silence_')).map(s=>s.split('] ').at(-1));
}
if(video){
  report.flicker=await inspectFlicker(file,video);
  const result=run('ffmpeg',['-y','-i',file,'-an','-vf',
    'blackdetect=d=0.08:pix_th=0.06,freezedetect=n=-55dB:d=0.5,fps=4,scale=384:216,tile=4x4:padding=2',
    '-fps_mode','passthrough','-q:v','2',path.join(dir,'motion-%04d.jpg')]);
  report.inspect=result.stderr.split(/\r?\n/).filter(s=>/freeze_(start|end)|black_start/.test(s));
}
fs.writeFileSync(path.join(dir,'review.json'),JSON.stringify(report,null,2));
console.log(report);
