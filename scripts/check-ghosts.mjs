import path from 'node:path';
import {root,json,launch,openStudio} from './bank.mjs';
import {actorSource} from './studio.mjs';

const ghosts=json(path.join(root,'catalogs/ghost.json')).supernatural.presets;
const browser=await launch();
try{
  const page=await openStudio(browser,actorSource('ghost'),1080,680);
  const result=await page.evaluate(presets=>{
    const overlay=document.createElement('canvas');
    overlay.width=overlay.height=128;
    const ctx=overlay.getContext('2d',{willReadFrequently:true});
    const issues=[];
    let samples=0,hidden=0;
    for(const ghost of presets){
      window.actorReady({character:ghost.character,queue:[
        {motion:0,seconds:2,manifestFrom:0,manifestTo:100,ease:'smooth'}
      ]});
      for(const t of [0,.8,1,1.2,1.99]){
        const canvas=window.actorFrame(t);
        const alpha=window.actorAlpha;
        ctx.clearRect(0,0,128,128);
        ctx.drawImage(canvas,0,0,128,128);
        const pixels=ctx.getImageData(0,0,128,128).data;
        let white=0,opaque=0;
        for(let i=0;i<pixels.length;i+=4){
          if(pixels[i+3]<100)continue;
          opaque++;
          if(Math.min(pixels[i],pixels[i+1],pixels[i+2])>248)white++;
        }
        if(!Number.isFinite(alpha)||alpha<0||alpha>1||white>128*128*.15||opaque===0){
          issues.push({name:ghost.name,t,alpha,white,opaque});
        }
        if(alpha<.01)hidden++;
        samples++;
      }
    }
    return {presets:presets.length,samples,hidden,issues};
  },ghosts);
  console.log(JSON.stringify(result,null,2));
  if(result.issues.length)process.exitCode=1;
}finally{await browser.close()}
