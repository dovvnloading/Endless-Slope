// Drive the shipped simulation at its normal fixed step. Review the same
// moments in gameplay, Photo Studio, and a separate inspection camera.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {createDevServer} from '../tools/serve.mjs';

const scenes=[
 {name:'ski-outside',gear:'ski',rider:'female',steer:1,angle:.64,gameplay:true},
 {name:'board-heel',gear:'board',rider:'male',steer:-1,angle:.95,gameplay:true},
 {name:'board-toe',gear:'board',rider:'female',steer:1,angle:-.72},
 {name:'ski-brake',gear:'ski',rider:'male',steer:-.46,brake:true,angle:-1.04},
 {name:'board-indy',gear:'board',rider:'female',grab:true,angle:1.12},
 {name:'ski-landing',gear:'ski',rider:'male',landing:true,angle:1.25}
];
const basePath=process.env.BASE_URL_PATH||'/',output='artifacts/riding';
const server=await createDevServer(resolve(process.env.STATIC_DIRECTORY||'.'),{basePath});
await mkdir(output,{recursive:true});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
const url='http://127.0.0.1:'+server.address().port+basePath;
let browser;
const errors=[],reports=[];
try{
 browser=await chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1,serviceWorkers:'block'});
 page.on('pageerror',error=>errors.push(String(error)));
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'}));
 await page.goto(url);
 await page.evaluate(async()=>{
  const [{Renderer},{Run,STEP,height,surface},{planCamera},{weatherAt},{lookAt,perspective,mul}]=await Promise.all([
   import('./src/renderer.js'),import('./src/world.js'),import('./src/camera.js'),import('./src/weather.js'),import('./src/math.js')
  ]);
  const canvas=document.querySelector('canvas'),seed=1234;
  const settings={quality:'high',timeOfDay:'day',weather:'clear'};
  const renderer=new Renderer(canvas,settings),gl=renderer.gl;
  const draw=renderer.draw.bind(renderer);
  let frame;
  renderer.draw=f=>{frame=f;draw(f)};
  window.ride=spec=>{
   // Seed only the preview page's particle randomness.
   let random=seed;
   Math.random=()=>((random=Math.imul(random,1664525)+1013904223)>>>0)/4294967296;
   const run=new Run(seed,spec.gear,spec.grab?'park':'zen');
   renderer.reset();renderer.photo=null;renderer.settings({rider:spec.rider,camera:'classic'});
   renderer.render(run,0,false);
   const aspect=renderer.w/renderer.h,views={classic:null,alpine:null};
   // Advance the cameras and spray at 60 Hz, skipping GPU work between captures.
   const dt=STEP*2,last=spec.grab?114:spec.landing?150:116;
   for(let i=0;i<=last;i++){
    const steer=i>=90?spec.steer||0:0,brake=spec.brake&&i>=97;
    const jump=(spec.grab||spec.landing)&&i===90,tuck=spec.grab&&i>90;
    run.tick(STEP,{steer,brake,jump,tuck});run.tick(STEP,{steer,brake,tuck});
    renderer.particlesStep(run,dt,true,run.drain(),weatherAt(run.z,seed,null,settings));
    for(const view of Object.keys(views))views[view]=planCamera(views[view],run,dt,aspect,null,{view});
   }
   const centre=[run.x,height(run.x,run.z,seed)+run.air+1.25,run.z,1];
   const project=vp=>{
    const component=row=>centre.reduce((sum,v,i)=>sum+v*vp[4*i+row],0);
    return [0,1,2].map(k=>component(k)/component(3));
   };
   const cameras={},images={};
   const capture=(name,camera)=>{
    const projected=project(camera.vp);
    // Read immediately, while the WebGL drawing buffer still holds this frame.
    images[name]=canvas.toDataURL().split(',')[1];
    cameras[name]={projected,eye:camera.eye,aim:camera.aim,projection:camera.projectionKind,error:gl.getError()};
   };
   if(spec.gameplay)for(const camera of ['classic','alpine']){
    renderer.settings({camera});renderer.cameraState=views[camera];
    renderer.render(run,0,false);capture(camera,renderer.currentCamera);
   }
   renderer.settings({camera:'alpine'});renderer.cameraState=views.alpine;
   renderer.photo={zoom:1.65,panX:run.x-views.alpine.x,panZ:-10};
   renderer.render(run,0,false);capture('photo',renderer.currentCamera);
   // QA detail only. Reuse the photo's unscaled geometry, shadows and particles.
   const aim=centre.slice(0,3),angle=run.heading+spec.angle,up=[0,1,0];
   const eye=[aim[0]+Math.sin(angle)*6.2,aim[1]+1.25,aim[2]+Math.cos(angle)*6.2];
   const projection=perspective(Math.PI/5,aspect,frame.camera.near,frame.camera.far);
   const vp=mul(projection,lookAt(eye,aim,up));
   const detail={...frame.camera,eye,aim,up,vp,lensScale:projection[5]};
   draw({...frame,camera:detail,post:{...frame.post,focus:project(vp)[2]*.5+.5}});
   capture('detail',detail);
   const {x,z,heading,speed,edge,air,land,brakeBlend,grabCurrent}=run;
   return {images,cameras,seed,settings,x,z,heading,speed,edge,air,land,brakeBlend,grabCurrent,
    surface:surface(x,z,seed),tracks:run.tracks.length,particles:renderer.particles.length,lost:gl.isContextLost()};
  };
 });
 for(const spec of scenes){
  const {images,...report}=await page.evaluate(s=>window.ride(s),spec);
  reports.push({...spec,...report});
  for(const [name,data] of Object.entries(images)){
   await writeFile(output+'/'+spec.name+'-'+name+'.png',Buffer.from(data,'base64'));
  }
  assert.equal(report.lost,false);
  for(const [name,camera] of Object.entries(report.cameras)){
   assert.equal(camera.error,0,spec.name+' '+name+' GL error');
   assert.ok(camera.projected.every(v=>Math.abs(v)<1),spec.name+' '+name+' rider in view');
  }
  if(spec.gameplay){
   assert.equal(report.cameras.classic.projection,'orthographic');
   assert.equal(report.cameras.alpine.projection,'perspective');
   assert.ok(report.tracks>0&&report.particles>0);
  }
  if(spec.brake)assert.ok(report.brakeBlend>0);
  else if(spec.landing)assert.ok(report.land>0&&report.air===0);
  else if(spec.grab)assert.ok(report.grabCurrent==='Indy'&&report.air>0);
  else assert.ok(report.edge*spec.steer>.8);
  console.log(spec.name,report);
 }
 assert.deepEqual(errors,[]);
}finally{
 await browser?.close();
 await new Promise(done=>server.close(done));
 await writeFile(output+'/review.json',JSON.stringify({reports,errors},null,2));
}
