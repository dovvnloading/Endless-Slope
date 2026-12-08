// Real keyboard riding and persistence, then deterministic production-UI
// stress cases over a real park frame. No game-state hooks ship in the app.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {createDevServer} from '../tools/serve.mjs';

const root=resolve(process.env.STATIC_DIRECTORY||'.'),basePath=process.env.BASE_URL_PATH||'/';
const server=await createDevServer(root,{basePath});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
const url='http://127.0.0.1:'+server.address().port+basePath;
const layoutHTML=(await readFile(resolve(root,'index.html'),'utf8')).replace(/<script type="module" src="\.\/src\/boot\.js"><\/script>/,'');
assert.ok(!layoutHTML.includes('src="./src/boot.js"'),'The layout fixture must not boot a second game');
const errors=[],summaries=[];
let browser;
const state=page=>page.locator('body').getAttribute('data-state');
function monitor(page){
 page.on('pageerror',error=>errors.push(String(error)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 page.on('response',r=>{if(r.url().startsWith(url)&&r.status()>=400)errors.push(r.status()+' '+r.url())});
}
async function ready(page){
 await page.waitForFunction(()=>['true','error'].includes(document.body.dataset.ready));
 assert.equal(await page.locator('body').getAttribute('data-ready'),'true',await page.locator('#load-message').textContent());
}
async function usable(page,selector){
 const e=page.locator(selector);await e.scrollIntoViewIfNeeded();
 const b=await e.evaluate(el=>{const b=el.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom,clear:el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),vw:innerWidth,vh:innerHeight}});
 assert.ok(b.w>=40&&b.h>=40&&b.x>=-1&&b.y>=-1&&b.right<=b.vw+1&&b.bottom<=b.vh+1&&b.clear,selector+' must be an uncovered touch target: '+JSON.stringify(b));
}
await mkdir('artifacts',{recursive:true});
try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const desktop=await browser.newContext({viewport:{width:1000,height:650},deviceScaleFactor:1,serviceWorkers:'block'});
 await desktop.addInitScript(()=>{
  if(sessionStorage.getItem('park-review-initialized'))return;
  localStorage.setItem('endless-slope.settings',JSON.stringify({quality:'low',cameraRevision:1,camera:'classic',audio:false,fx:false,reduced:true,display:true,gear:'board'}));
  localStorage.setItem('endless-slope.best','123456');localStorage.removeItem('endless-slope.park');localStorage.removeItem('endless-slope.park-journal');
  sessionStorage.setItem('park-review-initialized','true');
 });
 const page=await desktop.newPage();page.setDefaultTimeout(90000);monitor(page);
 await page.goto(url+'?seed=7',{waitUntil:'domcontentloaded'});await ready(page);
 await page.locator('#park').click();assert.equal(await state(page),'playing');
 await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>1);
 assert.equal(await page.locator('body').getAttribute('data-mode'),'park');
 assert.equal(await page.locator('#park-guide').isVisible(),true);
 assert.match(await page.locator('#park-chapter').textContent(),/WARM-UP/);
 assert.match(await page.locator('#park-medal').textContent(),/Bronze/);
 assert.equal(await page.locator('#chain-meter').isVisible(),true);
 const seed=await page.locator('#world').getAttribute('data-seed');
 const kicker=await page.evaluate(async()=>{const {parkFeatures}=await import('./src/park.js');const f=parkFeatures(7).find(o=>o.type==='kicker');return {x:f.x,z:f.z}});
 const held=new Set(),hold=async(key,on)=>{if(on&&!held.has(key)){held.add(key);await page.keyboard.down(key)}else if(!on&&held.has(key)){held.delete(key);await page.keyboard.up(key)}};
 let peak=0,previousAir=0,preview=false,grabbed=false,landed=false;
 const began=Date.now();
 while(Date.now()-began<240000){
  const at=await page.evaluate(()=>{const c=document.querySelector('#world'),card=document.querySelector('#trick-card');return {x:Number(c.dataset.x),z:Number(c.dataset.z),air:Number(c.dataset.air),phase:document.querySelector('#trick-phase').textContent,points:document.querySelector('#trick-points').textContent,card:!card.hidden,score:Number(document.querySelector('#score').textContent.replace(/,/g,''))}});
  peak=Math.max(peak,at.air);preview||=at.card&&at.phase==='IN THE AIR'&&at.points.includes('pending');
  if(at.air>.1){
   await hold('KeyA',false);await hold('KeyD',false);
   const spotting=at.air<previousAir-.01&&at.air<Math.max(1.1,peak*.45);
   if(!spotting&&!grabbed)await hold('KeyW',true);
   if(spotting){grabbed=true;await hold('KeyW',false)}
  }else{
   await hold('KeyW',false);
   if(peak>1.2&&at.score>0){landed=true;break}
   if(at.z<kicker.z+2){const offset=kicker.x-at.x;await hold('KeyD',offset>.45);await hold('KeyA',offset<-.45)}
  }
  assert.ok(at.z<kicker.z+55,'A real trick must be scored from the first kicker');
  previousAir=at.air;await page.waitForTimeout(45);
 }
 for(const key of [...held])await hold(key,false);
 assert.ok(peak>1.2,'The first kicker must create visible airtime');assert.ok(preview,'The live pending trick must appear during the jump');assert.ok(landed,'A keyboard grab must land and bank points');
 assert.match(await page.locator('#trick-announcer').textContent(),/points/);
 await page.keyboard.press('Escape');await page.locator('#end-run').click();assert.equal(await state(page),'results');
 assert.equal(await page.locator('#park-report').isVisible(),true);
 assert.deepEqual(await page.locator('.result-stats small').allTextContents(),['SCORE','BEST TRICK','TIME','TRICKS','BAILS']);
 const saved=await page.evaluate(()=>({best:JSON.parse(localStorage.getItem('endless-slope.best')),park:JSON.parse(localStorage.getItem('endless-slope.park')),journal:JSON.parse(localStorage.getItem('endless-slope.park-journal'))}));
 assert.equal(saved.best,123456,'A new park score must never overwrite the endless distance record');
 assert.ok(saved.park>0);assert.equal(saved.journal.runs,1);assert.equal(saved.journal.lastSeed,7);assert.ok(saved.journal.goals.includes('first-tracks'));
 assert.ok(saved.journal.bestByGear.board>0);assert.equal(saved.journal.bestByGear.ski,0);
 await page.locator('#retry').focus();await page.keyboard.press('Shift+Tab');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'park-report-goals','The journal must be reachable by keyboard within the results dialog');
 await page.keyboard.press('Enter');assert.equal(await page.locator('#park-report-details').getAttribute('open'),'');
 assert.equal(await page.locator('#park-goals li').count(),6);
 assert.match(await page.locator('#park-report-records').textContent(),/Board best .*Ski best/);
 await page.screenshot({path:'artifacts/park-keyboard-results.png',animations:'disabled'});
 await page.locator('#retry').click();await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>1);
 assert.equal(await page.locator('#world').getAttribute('data-seed'),seed,'Replay must retain the learned course');
 await page.keyboard.press('Escape');await page.locator('#quit').click();
 await page.reload({waitUntil:'domcontentloaded'});await ready(page);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.park-journal'))),saved.journal,'The riding journal survives reloading');
 assert.equal(await page.locator('#home-best').textContent(),'123,456 m');
 await page.locator('#start').click();await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>1);
 assert.equal(await page.locator('#park-guide').isVisible(),false);assert.equal(await page.locator('#trick-card').isVisible(),false);
 await page.keyboard.press('Escape');await page.locator('#end-run').click();assert.equal(await page.locator('#park-report').isVisible(),false);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.best'))),123456);
 summaries.push({name:'keyboard-riding',peak,preview,score:saved.park,seed,journal:saved.journal});
 await desktop.close();
 console.log('Park keyboard grab, pending display, landing, record isolation, same-seed replay and journal persistence passed.');

 for(const viewport of [{width:1280,height:800},{width:390,height:844},{width:320,height:568},{width:844,height:390}]){
  const name='park-layout-'+viewport.width+'x'+viewport.height,context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:viewport.width<900,hasTouch:viewport.width<900,serviceWorkers:'block'});
  try{
   const p=await context.newPage();p.setDefaultTimeout(90000);monitor(p);
   const fixtureUrl=url+'?park-layout';await p.route(fixtureUrl,r=>r.fulfill({contentType:'text/html',body:layoutHTML}));await p.goto(fixtureUrl,{waitUntil:'load'});
   const rendering=await p.evaluate(async()=>{
    const [{Renderer},{Run,route},{ParkUI}]=await Promise.all([import('./src/renderer.js'),import('./src/world.js'),import('./src/park-ui.js')]);
    const canvas=document.querySelector('#world'),run=new Run(7,'board','park');run.z=180;run.x=route(run.z,7);run.time=42;run.distance=180;run.air=1.8;run.world.ensure(run.z);
    const renderer=new Renderer(canvas,{quality:'low',camera:'classic',timeOfDay:'golden',weather:'clear',fx:true,reduced:true});renderer.render(run,0,false);
    const gl=renderer.gl,bytes=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    let lo=255,hi=0;for(let i=0;i<bytes.length;i+=4){const value=bytes[i]*.2126+bytes[i+1]*.7152+bytes[i+2]*.0722;lo=Math.min(lo,value);hi=Math.max(hi,value)}
    const picture=document.createElement('canvas');picture.id='world';picture.width=canvas.width;picture.height=canvas.height;
    const pixels=new Uint8ClampedArray(bytes.length),stride=canvas.width*4;
    for(let y=0;y<canvas.height;y++)pixels.set(bytes.subarray((canvas.height-1-y)*stride,(canvas.height-y)*stride),y*stride);
    picture.getContext('2d').putImageData(new ImageData(pixels,picture.width,picture.height),0,0);canvas.replaceWith(picture);
    document.body.dataset.state='playing';document.body.dataset.mode='park';document.body.dataset.ready='true';document.body.classList.add('reduced','steady-display','buttons','peek-all','peek-info');
    document.querySelector('#loading').hidden=true;document.querySelector('#home').hidden=true;document.querySelector('#hud').hidden=false;document.querySelector('#weather-panel').hidden=true;
    document.querySelector('#pause').hidden=false;document.querySelector('#photo').hidden=false;document.querySelector('#play-hint').hidden=true;
    document.querySelector('#mode-label').textContent='PARK';document.querySelector('#distance').textContent='1,234';document.querySelector('#region').textContent='to the finish';document.querySelector('#resolve-meter').hidden=true;
    document.querySelector('#resolve-count').textContent='4 tricks';document.querySelector('#resolve-next').textContent='Chain ×3';
    document.querySelector('#score').textContent='123,456';document.querySelector('#combo').textContent='×3.0';
    const ui=new ParkUI(id=>document.getElementById(id)),view={...run,park:true,chain:3,chainTime:7,bestChain:3,grind:{},railBalance:.8,railStyle:'Boardslide',featureHint:{type:'rail',name:'Skyline log rail',distance:22},trickPreview:{name:'Switch Backflip 720 + Melon + Boardslide',points:123456,landing:'clean'},parkStats:{stomped:4,clean:3,unique:5,longestCombo:7},bestTrickName:'Switch Backflip 720 + Melon + Boardslide',tricks:7};
    ui.update(view,'playing');window.parkLayout={ui,view};
    await document.fonts.ready;
    return {error:gl.getError(),lost:gl.isContextLost(),contrast:hi-lo};
   });
   assert.equal(rendering.error,0,name+' WebGL error');assert.equal(rendering.lost,false);assert.ok(rendering.contrast>35,name+' scene must contain visible detail');
   await p.screenshot({path:'artifacts/'+name+'-rail.png',animations:'disabled'});
   const geometry=await p.evaluate(()=>{
    const rect=id=>{const e=document.querySelector(id),b=e.getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height,overflow:e.scrollWidth>e.clientWidth+1}};
    return {card:rect('#trick-card'),guide:rect('#park-guide'),name:rect('#trick-name'),distance:rect('.distance-panel'),horizontal:document.documentElement.scrollWidth>innerWidth,view:{w:innerWidth,h:innerHeight}};
   });
   await writeFile('artifacts/'+name+'-geometry.json',JSON.stringify(geometry,null,2));
   for(const [label,b] of [['card',geometry.card],['guide',geometry.guide]])assert.ok(b.x>=-1&&b.y>=-1&&b.right<=viewport.width+1&&b.bottom<=viewport.height+1,name+' '+label+' fits: '+JSON.stringify(b));
   assert.equal(geometry.name.overflow,false,name+' long trick name wraps');assert.equal(geometry.horizontal,false);
   assert.ok(geometry.guide.x>=geometry.distance.right-1||geometry.guide.y>=geometry.distance.bottom-1,name+' course guide does not overlap distance: '+JSON.stringify({guide:geometry.guide,distance:geometry.distance}));
   assert.ok(geometry.card.y>=geometry.guide.bottom-1||geometry.card.right<=geometry.guide.x+1||geometry.card.x>=geometry.guide.right-1,name+' pending trick stays clear of the course guide: '+JSON.stringify({card:geometry.card,guide:geometry.guide}));
   assert.equal(await p.locator('#rail-balance').getAttribute('aria-valuenow'),'80');assert.equal(await p.locator('#rail-balance').getAttribute('data-danger'),'true');
   for(const selector of ['#pause','[data-touch="left"]','[data-touch="right"]','[data-touch="jump"]'])if(await p.locator(selector).isVisible())await usable(p,selector);
   await p.evaluate(()=>{const {ui,view}=window.parkLayout;view.air=0;view.grind=null;view.trickPreview=null;view.lastTrickName='Switch Backflip 720 + Melon + Boardslide';view.lastTrick=123456;view.lastTrickDetail={quality:'stomped',switch:true,variety:1.2};ui.event('trick',view);ui.update(view,'playing')});
   assert.equal(await p.locator('#trick-card').getAttribute('data-quality'),'stomped');assert.equal(await p.locator('#rail-balance').isVisible(),false);assert.match(await p.locator('#trick-announcer').textContent(),/Stomped landing/);
   await p.screenshot({path:'artifacts/'+name+'-landing.png',animations:'disabled'});
   await p.evaluate(()=>{const {ui,view}=window.parkLayout;document.body.dataset.state='results';document.querySelector('#hud').hidden=true;document.querySelector('#results').hidden=false;ui.report(view,{goals:['first-tracks','flow-state']},['first-tracks']);document.querySelector('#park-report-details').open=true});
   assert.equal(await p.locator('#park-goals li').count(),6);
   for(const selector of ['#retry','#share-run','#result-home'])await usable(p,selector);
   await p.locator('#park-report').scrollIntoViewIfNeeded();await p.screenshot({path:'artifacts/'+name+'-report.png',animations:'disabled'});
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+' report cannot overflow horizontally');
   summaries.push({name,...rendering,geometry});
  }finally{await context.close()}
 }
 assert.deepEqual(errors,[],'Park browser errors: '+errors.join('; '));
 await writeFile('artifacts/park-review.json',JSON.stringify(summaries,null,2));
 console.log('Park production markup, long trick names, rail balance, landing announcements and results passed in four desktop/touch layouts.');
}finally{await browser?.close();await new Promise(done=>server.close(done))}
