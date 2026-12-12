// Fixed cabin frames using the actual shipped WebGL renderer. The PNGs
// are review artifacts, not fragile platform-specific golden hashes.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {createDevServer} from '../tools/serve.mjs';

const basePath=process.env.BASE_URL_PATH||'/';
const layoutHTML=(await readFile(resolve(process.env.STATIC_DIRECTORY||'.','index.html'),'utf8')).replace(/<script type="module" src="\.\/src\/boot\.js"><\/script>/,'');
const server=await createDevServer(resolve(process.env.STATIC_DIRECTORY||'.'),{basePath});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
const origin='http://127.0.0.1:'+server.address().port,url=origin+basePath;
const fixture='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,canvas{display:block;margin:0;width:100%;height:100%;overflow:hidden}</style></head><body><canvas id="scene"></canvas></body></html>';
const cases=[
 {name:'cabin-day-desktop',width:1280,height:800,timeOfDay:'day',weather:'clear',quality:'medium',gear:'board'},
 {name:'cabin-night-desktop',width:1280,height:800,timeOfDay:'night',weather:'clear',quality:'medium',gear:'board'},
 {name:'cabin-day-compact-desktop',width:1000,height:650,timeOfDay:'day',weather:'clear',quality:'low',gear:'board'},
 {name:'cabin-day-tall-tablet',width:761,height:650,timeOfDay:'day',weather:'clear',quality:'low',gear:'board'},
 {name:'cabin-portrait-tablet',width:600,height:800,timeOfDay:'night',weather:'clear',quality:'low',gear:'board'},
 {name:'cabin-narrow-landscape',width:640,height:480,timeOfDay:'night',weather:'clear',quality:'low',gear:'board'},
 {name:'cabin-night-small-landscape',width:761,height:600,timeOfDay:'night',weather:'clear',quality:'low',gear:'ski'},
 {name:'cabin-compact-phone',width:320,height:568,timeOfDay:'night',weather:'snow',quality:'low',gear:'ski'},
 {name:'cabin-snow-phone',width:390,height:844,timeOfDay:'blue',weather:'snow',quality:'low',gear:'ski'},
 {name:'cabin-night-landscape',width:844,height:390,timeOfDay:'night',weather:'clear',quality:'low',gear:'ski'}
];
const errors=[],summaries=[],failures=[];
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
    const [{Renderer},{weatherAt},{walker,projectPoint,targets,COMPANION},{Run,route}]=await Promise.all([import('./src/renderer.js'),import('./src/weather.js'),import('./src/lodge.js'),import('./src/world.js')]);
    const canvas=document.querySelector('#scene'),renderer=new Renderer(canvas,{quality:spec.quality,fx:true,lens:.45,reduced:true});
    await renderer.prepareLodge();
    const visit={id:'review',time:12,player:walker(),overhead:false,walking:false,gear:spec.gear,weather:weatherAt(0,1234,null,spec),hearts:[]};
    const {gl:g,lodge}=renderer;
    // Inspect actual draws. A static mesh can look correct yet still be
    // submitted to the shadow pass on every frame.
    const casters=new Set(),draws=['drawArrays','drawArraysInstanced'];
    let sampled=false,stoneRed=0;
    function inspectDraw(){
     const shader=g.getParameter(g.CURRENT_PROGRAM),vao=g.getParameter(g.VERTEX_ARRAY_BINDING);
     if(shader===lodge.depth.p)casters.add(vao);
     if(shader!==lodge.house.p||vao!==lodge.parts.interior.vao)return;
     const active=g.getParameter(g.ACTIVE_TEXTURE);
     g.activeTexture(g.TEXTURE0+g.getUniform(shader,lodge.house.u.uLightmap));
     sampled=g.isTexture(lodge.lightmap)&&g.getParameter(g.TEXTURE_BINDING_2D)===lodge.lightmap;
     g.activeTexture(active);
     if(spec.name==='cabin-night-desktop'){
      // Sample the right stone jamb before flame particles and bloom.
      const [u,v]=projectPoint(lodge.camera,[1.16,.78,-3.61]),patch=new Uint8Array(12*12*4);
      g.readPixels(Math.floor(u*canvas.width)-6,Math.floor((1-v)*canvas.height)-6,12,12,g.RGBA,g.UNSIGNED_BYTE,patch);
      stoneRed=0;
      for(let i=0;i<patch.length;i+=4)stoneRed+=patch[i];
     }
    }
    function inspectRoom(){
     for(const method of draws){
      const draw=g[method].bind(g);
      g[method]=(...args)=>{draw(...args);inspectDraw()};
     }
     try{renderer.renderRoom(visit,0)}finally{for(const method of draws)delete g[method]}
    }
    inspectRoom();
    const rgba=new Uint8Array(canvas.width*canvas.height*4);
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
    const inRoom=()=>g.getParameter(g.CURRENT_PROGRAM)===renderer.lodge.finish.p;
    const lit=()=>g.getUniform(renderer.lodge.house.p,renderer.lodge.house.u.uFire);
    const focusPoints=[targets.fire,targets.cat,{position:[COMPANION.x-.13,1.38,COMPANION.z]}].map(({position})=>{
     const [u,v]=projectPoint(renderer.lodge.camera,position);
     return [png.width*u,png.height*v];
    });
    // A doorway can project the right way while the camera is still
    // behind a jamb. Look for actual hot pixels around the projected fire.
    const [hx,hy]=focusPoints[0],radius=Math.ceil(png.height*.052);
    let flames=0;
    for(let y=Math.floor(hy)-radius;y<hy+radius;y++)for(let x=Math.floor(hx)-radius;x<hx+radius;x++){
     const i=((png.height-y-1)*png.width+x)*4;
     if(rgba[i]>220&&rgba[i+1]>74&&rgba[i+2]<146)flames++;
    }
    const {x,z}=visit.player;
    const bootY=png.height*projectPoint(renderer.lodge.camera,[x,0,z+.23])[1];
    const sleeveX=png.width*projectPoint(renderer.lodge.camera,[x-.37,1.19,z+.16])[0];
    const report={bootY,sleeveX,flames,inRoom:inRoom(),fire:lit(),width:png.width,height:png.height,contrast:hi-lo,fingerprint:hash>>>0,error,lost,shellVertices:renderer.lodge.parts.interior.count,focusPoints,png:png.toDataURL('image/png').split(',')[1]};
    report.sampledLightmap=sampled;
    report.staticCasters=['interior','front','roof','ground'].filter(key=>casters.has(lodge.parts[key].vao));
    report.liveShadows=[lodge.parts.cat,lodge.parts[visit.gear],lodge.riders.male.get('torso'),lodge.riders.female.get('seated-torso')].every(mesh=>casters.has(mesh.vao));
    if(spec.name==='cabin-night-desktop'){
     report.stoneRed=stoneRed;
     visit.warmed=true;
     inspectRoom();
     report.warmStoneRed=stoneRed;
     report.warmError=g.getError();
     report.angles={warmed:canvas.toDataURL('image/png').split(',')[1]};
     visit.warmed=false;
     renderer.renderRoom({...visit,walking:true,overhead:true},0);
     report.cutaway=canvas.toDataURL('image/png').split(',')[1];
     report.cutawayError=g.getError();
     // Normal orbit / zoom camera with both seating bays visible. Keep
     // front and side views so clothing, joints and upholstery can be reviewed.
     for(const [label,x,z,yaw,orbit,zoom,rider='male'] of [
      ['rider',-.68,1.117,.25,.03,1.95],
      ['female-rider',-.68,1.117,.25,.03,1.95,'female'],
      ['left-seats',-1.24,-.41,-Math.PI/2,1.45,3.28],
      ['right-seats',1.21,-.43,Math.PI/2,-1.64,3.36],
      ['seated',1.21,-.43,Math.PI/2,-1.64,3.36,'female']
     ]){
      renderer.settings({rider});
      const player={...walker(),x,z,yaw,orbit,zoom};
      renderer.renderRoom({...visit,walking:true,player},0);
      report.angles[label]=canvas.toDataURL('image/png').split(',')[1];
     }
     renderer.renderRoom(visit,0);
     report.angles['female-camp']=canvas.toDataURL('image/png').split(',')[1];
     report.angleError=g.getError();
     const run=new Run(1234,'board','zen');run.z=80;run.x=route(run.z,1234);run.world.ensure(run.z);
     renderer.render(run,0,false);
     report.angles['female-descent']=canvas.toDataURL('image/png').split(',')[1];
     report.downhillError=g.getError();
     report.roomExposureAfterExit=g.getUniform(renderer.scene.p,renderer.scene.u.uRoomExposure);
     report.roomMaterialAfterExit=g.getUniform(renderer.scene.p,renderer.scene.u.uRoomMaterial);
     report.mountainAfterExit=g.getUniform(renderer.scene.p,renderer.scene.u.uMountain);
     renderer.renderRoom(visit,0);
     report.returnRoomError=g.getError();
     report.inRoomAfterReturn=inRoom();
     report.fireAfterReturn=lit();
    }
    return report;
   },spec);
   const {png,cutaway,angles,...summary}=result;summary.name=spec.name;summaries.push(summary);
   await writeFile('artifacts/'+spec.name+'.png',Buffer.from(png,'base64'));
   assert.equal(result.error,0,spec.name+' WebGL error');
   assert.equal(result.lost,false,spec.name+' WebGL context lost');
   assert.ok(result.inRoom,spec.name+' uses its own render pipeline');
   assert.ok(result.sampledLightmap,spec.name+' interior samples the baked lightmap');
   assert.deepEqual(result.staticCasters,[],spec.name+' static geometry stays out of the live shadow pass');
   assert.ok(result.liveShadows,spec.name+' both riders, cat and gear cast live shadows');
   assert.ok(result.fire>0,spec.name+' has live hearth lighting');
   assert.equal(result.width,spec.width);assert.equal(result.height,spec.height);
   assert.ok(result.contrast>35,spec.name+' must not be a blank frame');
   assert.ok(result.flames>0,spec.name+' unobstructed view into the fireplace');
   assert.ok(result.shellVertices>0&&result.shellVertices<400000,spec.name+' mesh budget');
   if(spec.name==='cabin-night-desktop'){
    assert.equal(result.cutawayError,0,'the cutaway renders cleanly');
    await writeFile('artifacts/cabin-cutaway.png',Buffer.from(cutaway,'base64'));
    assert.equal(result.angleError,0,'walking camera renders cleanly');
    for(const [label,data] of Object.entries(angles))await writeFile('artifacts/cabin-'+label+'.png',Buffer.from(data,'base64'));
    assert.equal(result.warmError,0,'warming the room renders cleanly');
    assert.ok(result.warmStoneRed>result.stoneRed,'the same hearth stones brighten after warming up with reduced motion');
    assert.equal(result.downhillError,0,'leaving the room restores downhill rendering');
    assert.equal(result.roomExposureAfterExit,0);assert.equal(result.roomMaterialAfterExit,0);
    assert.equal(result.mountainAfterExit,1,'mountain material active on descent');
    assert.equal(result.returnRoomError,0,'returning to the room renders cleanly');
    assert.ok(result.inRoomAfterReturn,'room pipeline restored');
    assert.ok(result.fireAfterReturn>0,'room lighting restored');
   }
   // Actual production HTML and CSS, layered over the captured game frame.
   // This fixture checks layout/hit testing, not the gameplay state machine.
   const layoutUrl=url+'?cabin-layout';
   await page.route(layoutUrl,route=>route.fulfill({contentType:'text/html',body:layoutHTML}));
   await page.goto(layoutUrl,{waitUntil:'load'});
   await page.evaluate(async ({png,width,height})=>{
    const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
    const canvas=document.querySelector('#world');canvas.width=width;canvas.height=height;
    canvas.getContext('2d').drawImage(img,0,0);
    document.body.dataset.state='home';document.body.dataset.ready='true';document.body.classList.add('reduced');
    document.querySelector('#loading').hidden=true;
    document.querySelector('#home').hidden=false;
    await document.fonts.ready;
   },{png,width:spec.width,height:spec.height});
   await page.screenshot({path:'artifacts/'+spec.name+'-home.png',animations:'disabled'});
   for(const [rider,name] of [['male','Finn'],['female','Mira']]){
    const choice=page.getByRole('button',{name,exact:true});
    assert.equal(await choice.getAttribute('data-rider'),rider);
    assert.equal(await choice.textContent(),name);
    const clear=await choice.evaluate(button=>{
     const rect=button.getBoundingClientRect();
     return rect.width>=40&&rect.height>=40&&button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
    });
    assert.ok(clear,spec.name+' '+name+' selectable');
   }
   assert.ok(result.focusPoints.every(([x,y])=>x>0&&x<spec.width&&y>0&&y<spec.height),spec.name+' hearth, cat and companion in frame');
   const titleTop=await page.locator('#home-title').evaluate(el=>el.getBoundingClientRect().top);
   const railRight=await page.locator('#start').evaluate(el=>el.getBoundingClientRect().right);
   const layout=await page.evaluate(async ({focusPoints})=>{
    document.body.dataset.state='lodge';document.querySelector('#home').hidden=true;
    document.querySelector('#lodge-panel').hidden=false;
    document.querySelector('#lodge-place').textContent='Whispering Pines';
    document.querySelector('#lodge-status').textContent='The fire restores a chance.';
    await document.fonts.ready;
    const rect=document.querySelector('#lodge-panel .camp-menu').getBoundingClientRect(),covers=focusPoints.some(([x,y])=>x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom);
    return {covers,card:{left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom}};
   },{focusPoints:result.focusPoints});
   layout.titleTop=titleTop;
   await page.screenshot({path:'artifacts/'+spec.name+'-layout.png',animations:'disabled'});
   layout.targets=[];
   for(const id of ['lodge-warm','lodge-cocoa','lodge-cat','lodge-gear','lodge-leave']){
    const button=page.locator('#'+id);await button.scrollIntoViewIfNeeded();
    const target=await button.evaluate(el=>{
     const b=el.getBoundingClientRect(),css=getComputedStyle(el),label=el.querySelector('strong')||el,range=document.createRange();
     range.selectNodeContents(label);
     const bounds={left:b.left+parseFloat(css.borderLeftWidth)+parseFloat(css.paddingLeft),right:b.right-parseFloat(css.borderRightWidth)-parseFloat(css.paddingRight),top:b.top+parseFloat(css.borderTopWidth)+parseFloat(css.paddingTop),bottom:b.bottom-parseFloat(css.borderBottomWidth)-parseFloat(css.paddingBottom)};
     const text=[...range.getClientRects()].filter(r=>r.width&&r.height).map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom}));
     return {width:b.width,height:b.height,clear:el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),bounds,text};
    });
    layout.targets.push({id,...target});
   }
   summary.layout=layout;
   // Preserve the complete geometry before assertions, including a failing
   // case, so the corresponding frame can be reviewed without another run.
   await writeFile('artifacts/'+spec.name+'-layout.json',JSON.stringify(summary,null,2)+'\n');
   if(spec.width<=spec.height*1.1)assert.ok(result.bootY<titleTop,spec.name+' boots clear the home title');
   else assert.ok(result.sleeveX>railRight,spec.name+' sleeve clears the home buttons');
   assert.equal(layout.covers,false,spec.name+' panel must not cover the hearth or cat: '+JSON.stringify({card:layout.card,focusPoints:result.focusPoints}));
   for(const target of layout.targets){
    assert.ok(target.width>=40&&target.height>=40&&target.clear,spec.name+' '+target.id+' is usable');
    assert.ok(target.text.length&&target.text.every(r=>r.left>=target.bounds.left-1&&r.right<=target.bounds.right+1),spec.name+' '+target.id+' full label fits horizontally: '+JSON.stringify(target));
    assert.ok(target.text.every(r=>r.top>=target.bounds.top-1&&r.bottom<=target.bounds.bottom+1),spec.name+' '+target.id+' full action label fits vertically: '+JSON.stringify(target));
   }
  }catch(error){
   failures.push({name:spec.name,error:String(error),stack:error.stack});
   console.error(spec.name+':',error);
  }finally{await context.close()}
 }
 const day=summaries.find(s=>s.name==='cabin-day-desktop'),night=summaries.find(s=>s.name==='cabin-night-desktop');
 assert.ok(day&&night,'day and night frames must both be captured');
 assert.notEqual(day.fingerprint,night.fingerprint,'day and night must render differently');
 assert.deepEqual(errors,[]);
 assert.deepEqual(failures,[],'Every cabin fixture must pass');
 console.log('Cabin render fixtures passed:',summaries);
}finally{
 await writeFile('artifacts/cabin-review.json',JSON.stringify({summaries,errors,failures},null,2)+'\n');
 await browser?.close();
 await new Promise(done=>server.close(done));
}
