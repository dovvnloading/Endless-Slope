// Fixed cabin frames using the actual shipped WebGL renderer. The PNGs
// are review artifacts, not fragile platform-specific golden hashes.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {createDevServer} from '../tools/serve.mjs';

const basePath=process.env.BASE_URL_PATH||'/';
const server=await createDevServer(resolve(process.env.STATIC_DIRECTORY||'.'),{basePath});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
const origin='http://127.0.0.1:'+server.address().port,url=origin+basePath;
const fixture='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,canvas{display:block;margin:0;width:100%;height:100%;overflow:hidden}</style></head><body><canvas id="scene"></canvas></body></html>';
const cases=[
 {name:'cabin-day-desktop',width:1280,height:800,timeOfDay:'day',weather:'clear',quality:'medium',gear:'board'},
 {name:'cabin-night-desktop',width:1280,height:800,timeOfDay:'night',weather:'clear',quality:'medium',gear:'board'},
 {name:'cabin-snow-phone',width:390,height:844,timeOfDay:'blue',weather:'snow',quality:'low',gear:'ski'},
 {name:'cabin-night-landscape',width:844,height:390,timeOfDay:'night',weather:'clear',quality:'low',gear:'ski'}
];
const errors=[],summaries=[];
let browser;
await mkdir('artifacts',{recursive:true});
try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 for(const spec of cases){
  const context=await browser.newContext({viewport:{width:spec.width,height:spec.height},deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   const page=await context.newPage();page.setDefaultTimeout(90000);
   page.on('pageerror',e=>errors.push(spec.name+': '+String(e)));
   page.on('console',m=>{if(m.type()==='error')errors.push(spec.name+': '+m.text())});
   page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)errors.push(spec.name+': '+r.status()+' '+r.url())});
   await page.route(url,route=>route.fulfill({contentType:'text/html',body:fixture}));
   await page.goto(url,{waitUntil:'load'});
   const result=await page.evaluate(async spec=>{
    const [{Renderer},{weatherAt}]=await Promise.all([import('./src/renderer.js'),import('./src/weather.js')]);
    const canvas=document.querySelector('#scene'),renderer=new Renderer(canvas,{quality:spec.quality,fx:true,lens:.45,reduced:true});
    const visit={id:'review',time:12,look:[0,0],gear:spec.gear,weather:weatherAt(0,1234,null,spec),hearts:[]};
    renderer.renderRoom(visit,0);
    const g=renderer.gl,rgba=new Uint8Array(canvas.width*canvas.height*4);
    g.bindFramebuffer(g.FRAMEBUFFER,null);g.readPixels(0,0,canvas.width,canvas.height,g.RGBA,g.UNSIGNED_BYTE,rgba);
    const error=g.getError(),lost=g.isContextLost();
    let lo=255,hi=0,hash=2166136261;
    for(let i=0;i<rgba.length;i+=4){
     const y=rgba[i]*.2126+rgba[i+1]*.7152+rgba[i+2]*.0722;
     lo=Math.min(lo,y);hi=Math.max(hi,y);
     for(let k=0;k<3;k++)hash=Math.imul(hash^rgba[i+k],16777619);
    }
    const png=document.createElement('canvas');png.width=canvas.width;png.height=canvas.height;
    const stride=png.width*4,pixels=new Uint8ClampedArray(rgba.length);
    for(let y=0;y<png.height;y++)pixels.set(rgba.subarray((png.height-1-y)*stride,(png.height-y)*stride),y*stride);
    png.getContext('2d').putImageData(new ImageData(pixels,png.width,png.height),0,0);
    return {width:png.width,height:png.height,contrast:hi-lo,fingerprint:hash>>>0,error,lost,shellVertices:renderer.room.shell.count,png:png.toDataURL('image/png').split(',')[1]};
   },spec);
   const {png,...summary}=result;summaries.push({name:spec.name,...summary});
   await writeFile('artifacts/'+spec.name+'.png',Buffer.from(png,'base64'));
   assert.equal(result.error,0,spec.name+' WebGL error');
   assert.equal(result.lost,false,spec.name+' WebGL context lost');
   assert.equal(result.width,spec.width);assert.equal(result.height,spec.height);
   assert.ok(result.contrast>35,spec.name+' must not be a blank frame');
   assert.ok(result.shellVertices>0&&result.shellVertices<400000,spec.name+' mesh budget');
  }finally{await context.close()}
 }
 assert.notEqual(summaries[0].fingerprint,summaries[1].fingerprint,'day and night must render differently');
 assert.deepEqual(errors,[]);
 console.log('Cabin render fixtures passed:',summaries);
}finally{
 await writeFile('artifacts/cabin-review.json',JSON.stringify({summaries,errors},null,2)+'\n');
 await browser?.close();
 await new Promise(done=>server.close(done));
}
