import {spawn} from 'node:child_process';
import {once} from 'node:events';

// Flag local A-B-A luminance changes for inspection, including sub-second material flicker.
export async function inspectFlicker(file,video){
  const width=Math.min(960,video.width);
  const height=Math.round(width*video.height/video.width);
  const size=width*height;
  const columns=Math.ceil(width/32);
  const [n,d]=video.avg_frame_rate.split('/').map(Number);
  const frames=[Buffer.alloc(size),Buffer.alloc(size),Buffer.alloc(size)];
  const proc=spawn('ffmpeg',['-nostdin','-v','error','-i',file,'-map','0:'+video.index,
    '-vf','scale='+width+':'+height,'-pix_fmt','gray','-fps_mode','passthrough','-f','rawvideo','pipe:1'],
    {windowsHide:true,stdio:['ignore','pipe','inherit']});
  const exit=once(proc,'close');
  let used=0,count=0;
  const candidates=[];
  for await(const chunk of proc.stdout){
    let offset=0;
    while(offset<chunk.length){
      const c=frames[count%3];
      const copied=chunk.copy(c,used,offset,offset+Math.min(chunk.length-offset,size-used));
      used+=copied;
      offset+=copied;
      if(used!==size)continue;
      used=0;
      count++;
      if(count<3)continue;
      const a=frames[count%3],b=frames[(count+1)%3];
      const tiles=new Uint16Array(columns*Math.ceil(height/32));
      let peak=0,region=0;
      for(let i=0;i<size;i++){
        if(Math.abs(a[i]-c[i])>10||Math.abs(a[i]-b[i])<42||Math.abs(b[i]-c[i])<42)continue;
        // Reject edges that moved a few pixels between frames (grass, hair, tracking shots).
        const px=i%width;
        let moving=false;
        for(let dy=-2;dy<=2&&!moving;dy++){
          for(let dx=-2;dx<=2;dx++){
            if(px+dx<0||px+dx>=width)continue;
            const j=i+dy*width+dx;
            if(j<0||j>=size)continue;
            if(Math.abs(a[j]-b[i])<18||Math.abs(c[j]-b[i])<18){
              moving=true;
              break;
            }
          }
        }
        if(moving)continue;
        const k=Math.floor(i/(width*32))*columns+Math.floor((i%width)/32);
        tiles[k]++;
        if(tiles[k]>peak){peak=tiles[k];region=k;}
      }
      if(peak>=48)candidates.push({frame:count-2,seconds:(count-2)*d/n,
        x:Math.round(region%columns*32*video.width/width),
        y:Math.round(Math.floor(region/columns)*32*video.height/height),peak});
    }
  }
  const [status]=await exit;
  if(status!==0||used||!count)throw Error('Gagal membaca frame video');
  return {frames:count,flagged:candidates.length,candidates,strongest:candidates.sort((a,b)=>b.peak-a.peak).slice(0,25)};
}
