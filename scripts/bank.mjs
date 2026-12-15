import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

export const root = fileURLToPath(new URL('../',import.meta.url));
const embeddedBank = path.join(root,'assets','bank');
const originalBank = path.join(os.homedir(),'Videos','1. Animasi Horror','Bank Style');
export const bank = process.env.NOCTURNE_BANK || (fs.existsSync(embeddedBank) ? embeddedBank : originalBank);
export const atlasStart = 'build(ids.includes(+location.hash.slice(1))?+location.hash.slice(1):0);';
export const read = file => fs.readFileSync(file,'utf8');
export const json = file => JSON.parse(read(file));
export const catalog = () => json(path.join(root,'catalogs','studios.json'));

export function presets(html) {
  const start = html.indexOf('presets=[{');
  if(start < 0) return [];
  let level = 0, quoted = false;
  const from = start + 'presets='.length;
  for(let i=from;i<html.length;i++){
    const c = html[i];
    if(quoted && c==='\\') {i++; continue;}
    if(c==='"') quoted = !quoted;
    if(quoted) continue;
    if(c==='[') level++;
    if(c===']' && --level===0) return JSON.parse(html.slice(from,i+1));
  }
  throw Error('Array preset terpotong');
}

export async function launch(){
  const get = createRequire(path.resolve('package.json'));
  let chromium;
  const local=path.join(os.homedir(),'AppData','Local');
  const testedCache=path.join(local,'npm-cache','_npx','e41f203b7505f1fb','node_modules','playwright-core');
  const candidates=[process.env.NOCTURNE_PLAYWRIGHT,'playwright','playwright-core'];
  if(process.platform==='win32'&&fs.existsSync(testedCache)){
    candidates.push(testedCache);
    if(fs.existsSync(path.join(local,'ms-playwright'))) process.env.PLAYWRIGHT_BROWSERS_PATH??=path.join(local,'ms-playwright');
  }
  for(const name of candidates.filter(Boolean)){
    try {chromium=get(name).chromium; break;} catch(e){if(e.code!=='MODULE_NOT_FOUND') throw e;}
  }
  if(!chromium) throw Error('Sediakan playwright di proyek atau NOCTURNE_PLAYWRIGHT');
  return chromium.launch({headless:true,executablePath:process.env.NOCTURNE_BROWSER,
    args:['--use-angle='+ (process.env.NOCTURNE_ANGLE || (process.platform==='win32'?'d3d11':'default')),
          '--enable-gpu','--force_high_performance_gpu','--disable-background-timer-throttling']});
}

export async function openStudio(browser, html, width, height, seed=1){
  const page = await browser.newPage({viewport:{width,height},serviceWorkers:'block'});
  page.on('pageerror',err=>console.error(err.message.slice(0,250)));
  page.on('console',msg=>{
    if(msg.type()!=='error')return;
    const detail=msg.text().slice(0,1200);
    if(/shader error|shader is not compiled|VALIDATE_STATUS false/i.test(detail))page.shaderFailure=detail;
    console.error(detail);
  });
  await page.addInitScript(n=>{
    let state=n>>>0;
    Math.random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  },seed);
  await page.route('**/*',route=>route.request().url()==='https://nocturne.invalid/index.html'?
    route.fulfill({contentType:'text/html; charset=utf-8',body:html}):route.abort());
  await page.goto('https://nocturne.invalid/index.html',{timeout:90000});
  return page;
}
