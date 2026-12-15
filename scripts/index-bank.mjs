import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {bank,read,presets,launch,openStudio,atlasStart} from './bank.mjs';

const out=process.argv[2];
if(!out) throw Error('Berikan folder katalog keluaran');
fs.mkdirSync(out,{recursive:true});
const save=(name,data)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(data,null,2)+'\n');
const studios={};
const browser=await launch();
try{
  for(const dir of ['1. Character Studio','2. Environtment Studio']){
    for(const file of fs.readdirSync(path.join(bank,dir)).filter(f=>f.endsWith('.html'))){
      const id=file.replace(/(?:[-_ ]Studio)?\.html$/i,'').replace(/[_ ]/g,'-').toLowerCase();
      const html=read(path.join(bank,dir,file));
      const entry=studios[id]={file:dir+'/'+file,sha256:createHash('sha256').update(html).digest('hex'),
        title:html.match(/<title>(.*?)</i)?.[1].replaceAll('&amp;','&'),
        api:[...html.matchAll(/window\.(\w+Studio|Props)\s*=/g)].map(m=>m[1])};
      if(dir.startsWith('1')){
        const source=html.replace(/download\(new Blob\(\[JSON\.stringify\(guide,.*$/m,'window.characterGuide=guide;')
          .replace('requestAnimationFrame(animate);','saveGuide();');
        const page=await openStudio(browser,source,1024,640);
        await page.waitForFunction(()=>window.characterGuide,null,{timeout:15000});
        const guide=await page.evaluate(()=>window.characterGuide);
        entry.counts={outfits:guide.setPakaian.length,motions:guide.gerakan.length,acting:guide.narasi.preset.length,ghosts:guide.supernatural?.presets.length};
        save(id,guide);
        await page.close();
      }else if(id==='nocturne-317'){
        if(!html.includes(atlasStart)) throw Error('Periksa versi Atlas 317');
        const source=html.replace(atlasStart,'window.locations=ids.map(config);');
        const page=await openStudio(browser,source,1024,640);
        const locations=await page.evaluate(()=>window.locations);
        await page.close();
        const list=locations.map(({idx:id,name,cat:category,kind,inside,seed,props,sign})=>
          ({id,name,category,kind,inside,seed,props,sign}));
        entry.count=list.length;
        entry.controls=Object.keys(locations[0]);
        entry.interiors=list.filter(row=>row.inside).length;
        const byProp=new Map();
        for(const row of list){
          for(const tag of new Set(row.props)){
            if(!byProp.has(tag)) byProp.set(tag,[]);
            byProp.get(tag).push(row.id);
          }
        }
        save('atlas-props',Object.fromEntries([...byProp].sort()));
        save(id,list);
      }else{
        let list=presets(html).map(({preset,name,seed})=>({id:preset,name,seed}));
        const lines=key=>html.split('<script id='+key+' type=text/plain>')[1].split('</script>')[0].trim().split(/\r?\n/);
        if(id==='vehicle-interior'){
          for(const m of html.matchAll(/^series\([^\n]*?,'([^']+)','([^']+)'/gm)){
            for(const item of m[2].split('|')) list.push({id:list.length,name:item.split('/')[0],layout:m[1]});
          }
        }
        if(id==='interior-anthology'){
          let category;
          for(const line of lines('data')){
            const [name,details]=line.split('|');
            if(details) list.push({id:'INT-'+String(list.length+1).padStart(3,'0'),name,category});
            else category=name;
          }
        }
        if(id==='universal-props'){
          let category,prefix,n;
          for(const line of lines('bank')){
            const [code,...words]=line.split(' ');
            if(code===code.toUpperCase()){category=words.join(' ');prefix=code;n=0;continue;}
            for(const name of words.join(' ').split(','))list.push({id:prefix+'-'+String(++n).padStart(3,'0'),name,category});
          }
        }
        entry.count=list.length;
        entry.controls=Object.keys(presets(html)[0]||{});
        save(id,list);
      }
      console.log(id,entry.counts||entry.count);
    }
  }
  save('studios',studios);
}finally{await browser.close();}
