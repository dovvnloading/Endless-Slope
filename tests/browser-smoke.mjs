import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const basePath=process.env.BASE_URL_PATH||'/';
const origin='http://127.0.0.1:4173',url=origin+basePath;
const version=JSON.parse(await readFile('package.json','utf8')).version;
const server=spawn(process.execPath,['tools/serve.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'4173'},stdio:'inherit'});
const errors=[],responses=[];
let browser;
const state=page=>page.locator('body').getAttribute('data-state');
const meters=page=>page.locator('#distance').getAttribute('data-meters').then(Number);
// SwiftShader can take seconds per Alpine frame. The game caps its simulation
// step, so wall-clock time to ride a few metres varies with the CI runner.
// Give a moving descent more time without allowing a frozen game to pass.
async function waitForDescentDistance(page,target,label){
 const began=Date.now(),deadline=began+360000;
 let distance=0;
 while(distance<=target){
  const remaining=deadline-Date.now();
  assert.ok(remaining>0,`${label}: did not reach ${target} m in six minutes (last distance ${distance} m)`);
  let handle;
  try{
   handle=await page.waitForFunction(previous=>{
    const {ready,state}=document.body.dataset,meters=Number(document.querySelector('#distance').dataset.meters);
    return ready!=='true'||state!=='playing'||!Number.isFinite(meters)||meters>previous?{ready,state,meters}:false;
   },distance,{polling:250,timeout:Math.min(90000,remaining)});
  }catch(error){throw new Error(`${label}: no observed progress beyond ${distance} m toward ${target} m`,{cause:error})}
  let sample;
  try{sample=await handle.jsonValue()}finally{await handle.dispose()}
  assert.equal(sample.ready,'true',`${label}: graphics startup/rendering failed`);
  assert.equal(sample.state,'playing',`${label}: descent left playing state at ${sample.meters} m`);
  assert.ok(Number.isFinite(sample.meters)&&sample.meters>distance,`${label}: invalid distance ${sample.meters}`);
  distance=sample.meters;
 }
 console.log(`${label}: reached ${distance.toFixed(2)} m in ${Math.round((Date.now()-began)/1000)} s`);
}
// Continuous high-tier SwiftShader frames can starve Chromium's screenshot
// compositor. Pause only the test's animation-frame delivery while capturing
// the already presented production frame; resume immediately afterwards. This
// neither changes rendering quality nor advances/replaces simulation state.
async function capture(page,options){
 await page.evaluate(()=>new Promise(resolve=>{
  const frames=window.__slopeCaptureFrames;
  frames?.resume();
  // A changed panel can precede the matching WebGL frame on a slow runner.
  // Let that state render before freezing animation delivery for capture.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{frames?.pause();resolve()}));
 }));
 try{return await page.screenshot({...options,animations:'disabled'})}
 finally{await page.evaluate(()=>window.__slopeCaptureFrames?.resume())}
}
async function ready(page){
 await page.waitForFunction(()=>['true','error'].includes(document.body.dataset.ready));
 assert.equal(await page.locator('body').getAttribute('data-ready'),'true',await page.locator('#load-message').textContent());
}
function monitor(page){
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)responses.push(r.status()+' '+r.url())});
}
async function settings(context,corrupt=false){
 await context.addInitScript(bad=>{
  const request=window.requestAnimationFrame.bind(window),pending=new Map();
  let paused=false;
  window.requestAnimationFrame=callback=>{
   const id=request(time=>{if(paused)pending.set(id,callback);else callback(time)});
   return id;
  };
  const cancel=window.cancelAnimationFrame.bind(window);
  window.cancelAnimationFrame=id=>{pending.delete(id);cancel(id)};
  window.__slopeCaptureFrames={
   pause(){paused=true},
   resume(){paused=false;const callbacks=[...pending.values()];pending.clear();for(const callback of callbacks)request(callback)}
  };
  if(sessionStorage.getItem('slope-test-initialized'))return;
  localStorage.setItem('endless-slope.settings',JSON.stringify({quality:'low',audio:false,fx:true,reduced:true,gear:'board'}));
  if(bad){localStorage.setItem('endless-slope.daily','"broken old storage"');localStorage.setItem('endless-slope.best','"Infinity"')}
  sessionStorage.setItem('slope-test-initialized','true');
 },corrupt);
}
async function targetInView(page,selector,scroll=false){
 if(scroll)await page.locator(selector).scrollIntoViewIfNeeded();
 const box=await page.locator(selector).boundingBox(),viewport=page.viewportSize();
 assert.ok(box&&box.width>=40&&box.height>=40,selector+' must have a usable target');
 assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1,selector+' must fit the viewport');
 assert.equal(await page.locator(selector).evaluate(e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}),true,selector+' must not be covered');
 return {x:box.x+box.width/2,y:box.y+box.height/2};
}
async function photograph(page,file){
 const pending=page.waitForEvent('download');await page.locator('#photo-save').click();const download=await pending;await download.saveAs(file);
 const png=await readFile(file);
 const pixels=await page.evaluate(async b64=>{
  const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
  const c=document.createElement('canvas');c.width=64;c.height=40;const ctx=c.getContext('2d');ctx.drawImage(image,0,0,64,40);
  const data=ctx.getImageData(0,0,64,40).data;let min=255,max=0,total=0,red=0,blue=0;
  for(let i=0;i<data.length;i+=4){const y=data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722;min=Math.min(min,y);max=Math.max(max,y);total+=y;red+=data[i];blue+=data[i+2]}
  return {width:image.width,height:image.height,range:max-min,mean:total/(data.length/4),red:red/(data.length/4),blue:blue/(data.length/4)};
 },png.toString('base64'));
 return {png,...pixels};
}
try{
 let listening=false;
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok){listening=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
 assert.ok(listening,'Preview server did not start');
 if(process.env.STATIC_DIRECTORY){
  const release=await (await fetch(url+'release.json')).json();
  assert.equal(release.version,version);assert.equal(release.commit,process.env.GITHUB_SHA||null);
  assert.equal((await fetch(origin+'/src/app.js')).status,basePath==='/'?200:404,'Project files must use the Pages prefix');
 }
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 await mkdir('artifacts',{recursive:true});
 const desktop=await browser.newContext({viewport:{width:1000,height:650},deviceScaleFactor:1,permissions:['clipboard-read','clipboard-write']});
 await settings(desktop,true);
 const page=await desktop.newPage();page.setDefaultTimeout(90000);monitor(page);
 await page.goto(url+'?seed=1234',{waitUntil:'domcontentloaded'});await ready(page);
 assert.equal(await state(page),'home');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.settings')).camera),'classic','Existing settings without a camera choice must adopt Classic');
 assert.equal(await page.locator('#home-best').textContent(),'—','Invalid old records must recover');
 await capture(page,{path:'artifacts/home.png'});
 const chosen=page=>page.locator('[data-rider][aria-pressed=true]').getAttribute('data-rider');
 assert.equal(await chosen(page),'male','Existing saves keep their original rider');
 await page.getByRole('button',{name:'Mira',exact:true}).click();
 assert.equal(await chosen(page),'female');
 assert.equal(await page.locator('[data-gear=board]').getAttribute('aria-pressed'),'true');
 await capture(page,{path:'artifacts/home-female.png'});
 await page.locator('#camp-view').click();
 await page.keyboard.down('KeyW');
 try{
  await page.locator('#walk-action').filter({hasText:'Warm up'}).waitFor({state:'visible'});
 }finally{await page.keyboard.up('KeyW')}
 await page.keyboard.press('e');
 assert.match(await page.locator('#walk-status').textContent(),/toasty/i);
 await capture(page,{path:'artifacts/camp-hearth.png'});
 await page.keyboard.press('Escape');
 assert.ok(await page.locator('#start').isVisible());
 await page.locator('#help').click();assert.equal(await state(page),'help');
 await page.locator('#done-help').focus();await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'close-help','Help keyboard focus must wrap');
 await page.keyboard.press('Escape');assert.equal(await state(page),'home');
 await page.locator('[data-gear="ski"]').click();assert.equal(await page.locator('[data-gear="ski"]').getAttribute('aria-pressed'),'true');
 await page.locator('#zen').click();await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>2);
 assert.equal(await state(page),'playing');
 assert.equal(await page.locator('.descent-keys').isVisible(),true,'Zen shows the descent keyboard guide');
 assert.equal(await page.locator('.park-keys').isVisible(),false,'Park keys must not overlap the descent guide');
 const initialX=Number(await page.locator('#world').getAttribute('data-x'));
 await page.keyboard.down('KeyD');
 await page.waitForFunction(x=>Number(document.querySelector('#world').dataset.x)>x+1.5,initialX);
 await page.keyboard.up('KeyD');
 await page.keyboard.press('Space');
 await page.waitForFunction(()=>Number(document.querySelector('#world').dataset.air)>.1);
 await page.waitForFunction(()=>Number(document.querySelector('#world').dataset.air)===0);
 const speed=Number(await page.locator('#speed').textContent());
 await page.keyboard.down('KeyS');
 await page.waitForFunction(s=>Number(document.querySelector('#speed').textContent)<s-3,speed);
 await page.keyboard.up('KeyS');
 console.log('Desktop steering, jumping, braking and control guide passed.');
 await capture(page,{path:'artifacts/descent.png'});
 await page.keyboard.press('KeyH');assert.equal(await state(page),'help');
 await page.keyboard.press('Escape');assert.equal(await state(page),'paused');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'resume','Help from gameplay should return focus to Resume');
 const pausedDistance=await meters(page);await page.waitForTimeout(250);assert.equal(await meters(page),pausedDistance);
 await page.locator('#resume').click();
 // Native keyboard activation still works while gameplay is active.
 await page.locator('#sound').focus();await page.keyboard.press('Space');
 assert.equal(await page.locator('#sound').getAttribute('aria-label'),'Mute sound');
 await page.keyboard.press('Space');assert.equal(await page.locator('#sound').getAttribute('aria-label'),'Unmute sound');
 await page.locator('#settings').click();assert.equal(await state(page),'settings');
 await page.locator('#fx').uncheck({force:true});await page.locator('#camera').selectOption('classic');await page.locator('#done-settings').click();
 assert.equal(await state(page),'paused');await page.locator('#quit').click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.settings')).fx),false);
 await page.reload({waitUntil:'domcontentloaded'});await ready(page);
 assert.equal(await chosen(page),'female','Rider choice persists after changing gear, riding and reloading');
 await page.locator('#settings').click();assert.equal(await page.locator('#fx').isChecked(),false);
 assert.equal(await page.locator('#camera').inputValue(),'classic','Classic camera must persist across a reload');
 await page.locator('#camera').selectOption('alpine');await page.locator('#quality').selectOption('high');await page.locator('#fx').check({force:true});await page.locator('#reduced').uncheck({force:true});
 await page.locator('#time-of-day').selectOption('golden');await page.locator('#weather').selectOption('flurries');
 await page.locator('#lens').focus();await page.keyboard.press('End');assert.equal(await page.locator('#lens-value').textContent(),'100%');await page.locator('#done-settings').click();
 await capture(page,{path:'artifacts/home-high.png'});
 await page.locator('#zen').click();await waitForDescentDistance(page,8,'High-quality Alpine descent');
 await capture(page,{path:'artifacts/descent-high.png'});
 await page.locator('#photo').click();assert.equal(await state(page),'photo');
 const photoDistance=await meters(page);
 await page.locator('#photo-atmosphere').selectOption('4');await page.locator('#photo-exposure').focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
 await capture(page,{path:'artifacts/photo-studio.png'});
 const photo=await photograph(page,'artifacts/postcard.png');
 assert.deepEqual([photo.width,photo.height],[1000,650]);assert.ok(photo.range>35,'Photograph needs rendered detail');assert.equal(await meters(page),photoDistance);
 await page.locator('#photo-reset').click();await page.locator('#photo-time-of-day').selectOption('day');await page.locator('#photo-weather').selectOption('clear');
 const daylight=await photograph(page,'artifacts/alpine-day.png');
 await page.locator('#photo-camera').selectOption('classic');
 const classicPhoto=await photograph(page,'artifacts/classic-photo.png');
 assert.notDeepEqual(classicPhoto.png,daylight.png,'Classic photo framing must visibly differ from Alpine');
 await page.locator('#photo-camera').selectOption('alpine');
 const restoredAlpine=await photograph(page,'artifacts/alpine-return.png');
 assert.deepEqual(restoredAlpine.png,daylight.png,'Returning to Alpine must restore the exact frozen photograph');
 assert.equal(await meters(page),photoDistance,'Switching photo cameras must not advance the run');
 await page.locator('#photo-camera').selectOption('inherit');
 await page.locator('#photo-time-of-day').selectOption('night');
 const night=await photograph(page,'artifacts/moonlit-clear.png');
 assert.ok(night.mean>18&&night.range>45,'Moonlight must keep the terrain visible');
 assert.ok(night.mean<daylight.mean*.85,'Night must visibly differ from daylight');
 assert.ok(night.blue>night.red,'Moonlight should have a cool palette');
 await page.locator('#photo-weather').selectOption('snow');
 const snowyNight=await photograph(page,'artifacts/moonlit-snow.png');
 assert.notDeepEqual(snowyNight.png,night.png,'Frozen Photo Studio must render newly selected snowfall');
 await capture(page,{path:'artifacts/moonlit-studio.png'});
 await page.locator('#photo-time-of-day').selectOption('blue');await photograph(page,'artifacts/blue-hour-snow.png');
 assert.equal(await meters(page),photoDistance,'Changing conditions in Photo Studio must not advance the run');
 await page.setViewportSize({width:900,height:600});await page.waitForFunction(()=>document.querySelector('#world').width===900);
 await page.setViewportSize({width:1000,height:650});await page.waitForFunction(()=>document.querySelector('#world').width===1000);
 await page.locator('#photo-exit').click();assert.equal(await state(page),'paused');await page.locator('#quit').click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.settings')).camera),'alpine','Photo camera overrides must not overwrite the riding camera');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.settings')).timeOfDay),'golden','Photo overrides must not overwrite riding conditions');
 await page.locator('#settings').click();await page.locator('#time-of-day').selectOption('night');await page.locator('#weather').selectOption('snow');
 await page.locator('#done-settings').click();await page.reload({waitUntil:'domcontentloaded'});await ready(page);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.settings')).camera),'alpine','Alpine camera must persist across a reload');
 assert.equal(await page.locator('body').getAttribute('data-time-of-day'),'night');assert.equal(await page.locator('body').getAttribute('data-weather'),'snow');
 await page.locator('#zen').click();await waitForDescentDistance(page,8,'High-quality moonlit descent');
 assert.match(await page.locator('#weather-label').textContent(),/moonlit/i);await capture(page,{path:'artifacts/moonlit-descent.png'});
 await page.keyboard.press('Escape');await page.locator('#quit').click();
 await page.locator('#settings').click();await page.locator('#quality').selectOption('low');await page.locator('#time-of-day').selectOption('auto');await page.locator('#weather').selectOption('auto');await page.locator('#done-settings').click();
 console.log('Preferences, both cameras, frozen photo restoration, day/night/snow, lens controls, photo export and resize passed.',{daylight:daylight.mean,night:night.mean});
 await page.locator('#start').click();await page.keyboard.down('KeyD');
 await page.waitForFunction(()=>Number(document.querySelector('#world').dataset.crashes)>=1);
 await page.keyboard.up('KeyD');assert.equal(await state(page),'playing','The first collision must keep the descent alive');
 assert.equal(await page.locator('#world').getAttribute('data-lives'),'2');assert.equal(await page.locator('#recovery-banner').isVisible(),true);
 assert.equal(await page.locator('.resolve-pip.spent').count(),1);await capture(page,{path:'artifacts/stumble-recovery.png'});
 await page.keyboard.press('Escape');await page.locator('#end-run').click();assert.equal(await page.locator('#result-crashes').textContent(),'1');await page.locator('#result-home').click();
 await page.locator('#start').click();await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>3);
 await page.keyboard.press('Escape');await page.locator('#end-run').click();assert.equal(await state(page),'results');
 assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.best'))>0));
 await page.locator('#share-run').click();await page.waitForFunction(()=>document.querySelector('#share-status').textContent.includes('copied'));
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),url+'?seed=1234');
 await page.locator('#retry').click();assert.equal(await state(page),'playing');await page.keyboard.press('Escape');await page.locator('#quit').click();
 await page.locator('#daily').click();await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>2);
 assert.equal(await page.locator('#mode-label').textContent(),'DAILY');const dailySeed=await page.locator('#world').getAttribute('data-seed');
 await page.keyboard.press('Escape');await page.locator('#end-run').click();
 assert.ok(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('endless-slope.daily'))).length>0));
 await page.locator('#retry').click();await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>1);
 assert.equal(await page.locator('#world').getAttribute('data-seed'),dailySeed);
 await page.keyboard.press('Escape');await page.locator('#quit').click();
 // Ride to a refuge on this mountain, step inside, and come back out.
 const door=await page.evaluate(async()=>{
  const [{Run},{doorOf}]=await Promise.all([import('./src/world.js'),import('./src/lodge.js')]),ride=new Run(1234,'board','zen');ride.world.ensure(166);
  return doorOf(ride.world.nearby(0,166,90).find(o=>o.type==='cabin'&&o.z>100));
 });
 await page.locator('#zen').click();await page.waitForFunction(()=>Number(document.querySelector('#world').dataset.z)<40);
 const held=new Set(),hold=async(key,on)=>{if(on&&!held.has(key)){held.add(key);await page.keyboard.down(key)}else if(!on&&held.has(key)){held.delete(key);await page.keyboard.up(key)}};
 // The door is taken the moment it is offered: the rider is still moving.
 for(const began=Date.now();;){
  const now=await page.evaluate(()=>{
   const w=document.querySelector('#world'),p=document.querySelector('#lodge-prompt'),b=p.getBoundingClientRect();
   return {x:Number(w.dataset.x),z:Number(w.dataset.z),offered:!p.hidden,box:[b.x,b.y,b.width,b.height],clear:!p.hidden&&p.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),view:[innerWidth,innerHeight]};
  });
  if(now.offered){
   const [x,y,width,height]=now.box;
   assert.ok(width>=40&&height>=40&&x>=0&&y>=0&&x+width<=now.view[0]+1&&y+height<=now.view[1]+1&&now.clear,'The cabin door prompt must be a usable, uncovered target: '+JSON.stringify(now.box));
   await page.keyboard.press('KeyE');
   if(await state(page)==='lodge')break;
  }
  assert.ok(!(now.z>door.z+10),'The rider must be offered a cabin door before passing it; reached x '+now.x+', z '+now.z);
  assert.ok(Date.now()-began<300000,'The rider took too long to reach a cabin; reached x '+now.x+', z '+now.z);
  await hold('KeyD',now.x<door.x-1);await hold('KeyA',now.x>door.x+1);await hold('KeyS',now.z>door.z-45);
  await page.waitForTimeout(50);
 }
 for(const key of [...held])await hold(key,false);
 const visitDistance=await meters(page);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'world','Stepping inside enables walking');
 assert.ok(await page.locator('#walk-hud').isVisible());
 await page.keyboard.press('q');
 await capture(page,{path:'artifacts/lodge-cutaway.png'});
 await page.keyboard.press('q');
 await page.keyboard.press('Escape');
 assert.ok(await page.locator('#lodge-warm').isVisible());
 await page.waitForTimeout(300);await capture(page,{path:'artifacts/lodge.png'});
 await page.locator('#lodge-warm').click();assert.equal(await page.locator('#lodge-warm').isDisabled(),true);
 assert.match(await page.locator('#lodge-status').textContent(),/toasty/i);
 await page.locator('#lodge-cat').click();assert.match(await page.locator('#lodge-status').textContent(),/purr/i);
 await page.locator('#lodge-gear').click();assert.match(await page.locator('#lodge-status').textContent(),/by the door/);
 assert.equal(await meters(page),visitDistance,'The descent must wait outside the cabin');
 await page.locator('#lodge-leave').focus();await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>document.querySelector('#lodge-panel').contains(document.activeElement)),true,'Cabin keyboard focus must wrap');
 await page.keyboard.press('Escape');assert.equal(await state(page),'playing');
 await page.waitForFunction(d=>Number(document.querySelector('#distance').dataset.meters)>d+3,visitDistance);
 assert.equal(await page.locator('#lodge-prompt').isVisible(),false,'A cabin is visited once per descent');
 await page.keyboard.press('Escape');await page.locator('#quit').click();
 console.log('Cabin visit, hearth, cat, gear swap and return to the descent passed.');
 console.log('Endless, daily, records and sharing passed. Checking the offline shell.');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const cached=await page.evaluate(async name=>{const cache=await caches.open(name);return (await cache.keys()).map(r=>new URL(r.url).pathname)},'endless-slope-'+version);
 assert.ok(cached.includes(basePath+'src/terrain.worker.js'));assert.ok(cached.includes(basePath+'src/camera.js'));assert.ok(cached.includes(basePath+'src/boot.js'));assert.ok(cached.includes(basePath+'assets/icons/icon-192.png'));
 for(const asset of ['src/lodge-renderer.js','src/lodge-light.js','src/rider-model.js','assets/lodge/lighting.bin','assets/lodge/wood-floor.webp','assets/lodge/dm-sans.woff2'])assert.ok(cached.includes(basePath+asset),asset+' precached');
 assert.ok(cached.includes(basePath+'assets/audio/music/basecamp.mp3'));assert.ok(cached.includes(basePath+'assets/audio/sfx/wind-loop.mp3'));
 // Music streams through media elements, which ask the offline shell for byte ranges.
 assert.deepEqual(await page.evaluate(async path=>{const r=await fetch(path,{headers:{Range:'bytes=100-199'}});return [r.status,r.headers.get('content-range')?.startsWith('bytes 100-199/'),(await r.arrayBuffer()).byteLength]},basePath+'assets/audio/music/zen.mp3'),[206,true,100]);
 assert.equal(await page.evaluate(async ({name,path})=>{const live=await fetch(path),cache=await caches.open(name),saved=await cache.match(path);return (await live.text())===(await saved.text())},{name:'endless-slope-'+version,path:basePath+'src/world.js'}),true);
 await desktop.setOffline(true);await page.reload({waitUntil:'domcontentloaded'});await ready(page);
 await page.locator('#zen').click();await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>2);
 await page.keyboard.press('Escape');await page.locator('#quit').click();await desktop.setOffline(false);
 await desktop.close();
 console.log('Offline reload and moving descent passed.');

 // The tricks course: its own display, a kicker that launches, and a results board of park figures.
 {
  const parkContext=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
  await settings(parkContext);const park=await parkContext.newPage();park.setDefaultTimeout(90000);monitor(park);
  await park.goto(url+'?seed=7',{waitUntil:'domcontentloaded'});await ready(park);
  await park.locator('#park').click();assert.equal(await state(park),'playing');
  assert.equal(await park.locator('.park-keys').isVisible(),true,'Park shows the trick keyboard guide');
  assert.equal(await park.locator('.descent-keys').isVisible(),false,'Descent keys must not overlap the trick guide');
  assert.equal(await park.locator('#mode-label').textContent(),'PARK');assert.match(await park.locator('#resolve-next').textContent(),/^Chain ×1$/);
  assert.equal(await park.locator('#region').textContent(),'to the finish');assert.equal(await park.locator('#resolve-meter').isVisible(),false);
  // Ride straight at the first kicker: the trail is clear to it, and its lip sends the rider up.
  const kicker=await park.evaluate(async()=>{const p=await import('./src/park.js');const o=p.parkFeatures(7).find(f=>f.type==='kicker');return {x:o.x,z:o.z}});
  const deadline=Date.now()+150000;let flown=0;
  while(Date.now()<deadline){
   const at=await park.evaluate(()=>{const c=document.querySelector('#world');return {x:Number(c.dataset.x),z:Number(c.dataset.z),air:Number(c.dataset.air)}});
   flown=Math.max(flown,at.air);if(at.z>kicker.z+30)break;
   const error=kicker.x-at.x;await park.keyboard[error>.4?'down':'up']('KeyD');await park.keyboard[error<-.4?'down':'up']('KeyA');
   await park.waitForTimeout(40);
  }
  await park.keyboard.up('KeyA');await park.keyboard.up('KeyD');
  assert.ok(flown>1.2,'The first kicker launches the rider (highest air '+flown.toFixed(2)+' m)');
  await capture(park,{path:'artifacts/park-descent.png'});
  await park.keyboard.press('Escape');await park.locator('#end-run').click();assert.equal(await state(park),'results');
  assert.deepEqual(await park.locator('.result-stats small').allTextContents(),['SCORE','BEST TRICK','TIME','TRICKS','BAILS']);
  await park.locator('#result-home').click();await park.locator('#start').click();await park.keyboard.press('Escape');await park.locator('#end-run').click();
  assert.deepEqual(await park.locator('.result-stats small').allTextContents(),['DISTANCE','STYLE','TIME','MARKERS','RECOVERIES'],'Other descents keep their own figures');
  await parkContext.close();
  console.log('Tricks course passed.');
 }

 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await settings(mobile);const phone=await mobile.newPage();phone.setDefaultTimeout(90000);monitor(phone);
 await phone.goto(url+'?seed=1234',{waitUntil:'domcontentloaded'});await ready(phone);
 await targetInView(phone,'#start',true);await targetInView(phone,'#daily',true);await targetInView(phone,'#help',true);await phone.locator('#home').evaluate(e=>e.scrollTop=0);
 await capture(phone,{path:'artifacts/mobile-menu.png'});
 await phone.getByRole('button',{name:'Mira',exact:true}).tap();
 assert.equal(await chosen(phone),'female');
 await phone.getByRole('button',{name:'Finn',exact:true}).tap();
 assert.equal(await chosen(phone),'male');
 await phone.locator('#camp-view').tap();
 await phone.locator('#walk-view').tap();
 assert.match(await phone.locator('#walk-view').textContent(),/inside view/i);
 await capture(phone,{path:'artifacts/mobile-cutaway.png'});
 await phone.locator('#walk-menu').tap();
 assert.ok(await phone.locator('#start').isVisible());
 await phone.locator('#zen').tap();await phone.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>1);
 // A phone rides by gesture: no buttons on the snow, only a small compass under the thumb while it is down.
 const cdp=await mobile.newCDPSession(phone);
 const stick=()=>phone.evaluate(()=>{const s=document.querySelector('#touch-stick');return s.hidden?'hidden':s.dataset.act||'idle'});
 assert.equal(await phone.locator('.touch-controls').isVisible(),false,'Touch buttons are off by default');
 // While riding, a phone shows no buttons or figures; touching the top edge brings them back.
 const reveal=()=>phone.touchscreen.tap(60,20);
 await phone.waitForFunction(()=>getComputedStyle(document.querySelector('.top-actions')).opacity==='0'&&getComputedStyle(document.querySelector('.distance-panel')).opacity==='0',null,{timeout:30000});
 assert.equal(await phone.locator('.top-actions').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
 const airBefore=Number(await phone.locator('#world').getAttribute('data-air'));await reveal();
 await phone.waitForFunction(()=>getComputedStyle(document.querySelector('.top-actions')).opacity==='1');
 assert.equal(Number(await phone.locator('#world').getAttribute('data-air')),airBefore,'Touching the top edge is not a jump');
 await targetInView(phone,'#pause');
 const gestureX=Number(await phone.locator('#world').getAttribute('data-x')),thumb={x:195,y:520};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...thumb,id:1}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:thumb.x+70,y:thumb.y+50,id:1}]});
 await phone.waitForFunction(x=>Number(document.querySelector('#world').dataset.x)>x+.5,gestureX);
 assert.equal(await stick(),'brake','Pulling down brakes');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:thumb.x+70,y:thumb.y-40,id:1}]});
 assert.equal(await stick(),'tuck','Pushing up tucks');
 // Interruption clears an active gesture.
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:thumb.x+70,y:thumb.y-40,id:1},{x:60,y:20,id:9}]});
 await phone.locator('#pause').click();assert.equal(await state(phone),'paused');assert.equal(await stick(),'hidden');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await phone.locator('#resume').click();
 await phone.waitForFunction(()=>Number(document.querySelector('#world').dataset.air)===0);
 await phone.touchscreen.tap(thumb.x,thumb.y);await phone.waitForFunction(()=>Number(document.querySelector('#world').dataset.air)>.1);
 assert.equal(await stick(),'hidden');
 await capture(phone,{path:'artifacts/mobile-descent-gestures.png'});
 // Buttons remain a preference.
 await reveal();await phone.locator('#settings').click();await phone.locator('#buttons').scrollIntoViewIfNeeded();await phone.locator('label:has(#buttons)').click();
 await phone.locator('#done-settings').click();await phone.locator('#resume').click();
 const right=await targetInView(phone,'[data-touch="right"]'),brake=await targetInView(phone,'[data-touch="brake"]');
 await reveal();await targetInView(phone,'#pause');
 for(const selector of ['[data-touch="left"]','[data-touch="tuck"]','[data-touch="jump"]'])await targetInView(phone,selector);
 // Steer back toward the middle of the mountain, so the world's edge can never stop the test.
 const mobileX=Number(await phone.locator('#world').getAttribute('data-x')),inward=mobileX>0?await targetInView(phone,'[data-touch="left"]'):right;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...inward,id:1},{...brake,id:2}]});
 await phone.waitForFunction(x=>(Number(document.querySelector('#world').dataset.x)-x)*(x>0?-1:1)>.5,mobileX);
 assert.equal(await phone.locator('.touch-controls .held').count(),2);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await phone.locator('.touch-controls .held').count(),0);
 await phone.locator('[data-touch="jump"]').tap();await phone.waitForFunction(()=>Number(document.querySelector('#world').dataset.air)>.1);
 await capture(phone,{path:'artifacts/mobile-descent.png'});
 // Interruption clears an active pointer; returning to play cannot leave it held.
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...right,id:1},{x:60,y:20,id:9}]});
 await phone.locator('#pause').click();assert.equal(await state(phone),'paused');
 assert.equal(await phone.locator('.touch-controls .held').count(),0);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await phone.locator('#quit').click();
 for(const viewport of [{width:320,height:568},{width:844,height:390}]){
  await phone.setViewportSize(viewport);await phone.waitForFunction(w=>document.querySelector('#world').width===w,viewport.width);
  await targetInView(phone,'#start',true);await targetInView(phone,'#daily',true);await targetInView(phone,'#help',true);await phone.locator('#home').evaluate(e=>e.scrollTop=0);
  assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Menu cannot scroll horizontally');
  await capture(phone,{path:'artifacts/menu-'+viewport.width+'x'+viewport.height+'.png'});
  await phone.locator('#settings').click();
  for(const selector of ['#quality','#camera','#time-of-day','#weather','#lens','#done-settings'])await targetInView(phone,selector,true);
  await phone.locator('#time-of-day').selectOption('night');await phone.locator('#weather').selectOption('snow');
  assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Preferences cannot scroll horizontally');
  await phone.locator('#time-of-day').scrollIntoViewIfNeeded();await capture(phone,{path:'artifacts/settings-'+viewport.width+'x'+viewport.height+'.png'});
  await phone.locator('#done-settings').click();
  await phone.locator('#zen').click();await phone.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>1);
  await reveal();await targetInView(phone,'#pause');
  for(const selector of ['[data-touch="left"]','[data-touch="right"]','[data-touch="brake"]','[data-touch="tuck"]','[data-touch="jump"]'])await targetInView(phone,selector);
  await capture(phone,{path:'artifacts/play-'+viewport.width+'x'+viewport.height+'.png'});
  await reveal();await phone.locator('#photo').click();assert.equal(await state(phone),'photo');
  for(const selector of ['#photo-camera','#photo-time-of-day','#photo-weather','#photo-atmosphere','#photo-lens','#photo-save'])await targetInView(phone,selector,true);
  await phone.locator('#photo-time-of-day').selectOption('blue');await phone.locator('#photo-time-of-day').scrollIntoViewIfNeeded();
  assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Photo tools cannot scroll horizontally');
  await capture(phone,{path:'artifacts/studio-'+viewport.width+'x'+viewport.height+'.png'});
  await phone.locator('#photo-exit').click();await phone.locator('#quit').click();
 }
 await mobile.close();
 console.log('Touch, multitouch and responsive portrait/landscape checks passed.');

 // Recovery checks use fresh contexts, so the installed offline shell cannot mask failures.
 const recovery=await browser.newContext({viewport:{width:1000,height:650}});
 await settings(recovery);const broken=await recovery.newPage();broken.setDefaultTimeout(90000);
 await broken.route('**/src/app.js',r=>r.abort());await broken.goto(url,{waitUntil:'domcontentloaded'});
 await broken.waitForFunction(()=>document.body.dataset.ready==='error');assert.equal(await broken.locator('#reload-game').isVisible(),true);
 await broken.unroute('**/src/app.js');await broken.locator('#reload-game').click();await ready(broken);await recovery.close();

 const noGraphics=await browser.newContext({viewport:{width:1000,height:650}});
 await settings(noGraphics);
 await noGraphics.addInitScript(()=>{
  if(sessionStorage.getItem('tested-no-webgl'))return;sessionStorage.setItem('tested-no-webgl','true');
  const getContext=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:getContext.call(this,type,...args)};
 });
 const fallback=await noGraphics.newPage();fallback.setDefaultTimeout(90000);await fallback.goto(url,{waitUntil:'domcontentloaded'});
 await fallback.waitForFunction(()=>document.body.dataset.ready==='error');
 assert.match(await fallback.locator('#reload-game').textContent(),/low graphics/);
 await fallback.locator('#reload-game').click();await ready(fallback);
 assert.equal(await fallback.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.settings')).quality),'low');
 await noGraphics.close();
 assert.deepEqual(responses,[],'Runtime requests failed: '+responses.join('; '));
 assert.deepEqual(errors,[],'Unexpected browser errors: '+errors.join('; '));
 console.log('Chromium release checks passed: Pages subpath, desktop input, touch/multitouch, three responsive layouts, pause/focus, all modes, saved records, same-seed sharing, photo export/resize, complete offline play, and startup recovery.');
}finally{await browser?.close();server.kill()}
