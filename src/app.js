import {Run,STEP,clamp,biome,surface,REGIONS} from './world.js';
import {Renderer} from './renderer.js';
import {Soundscape} from './audio.js';
import {weatherAt,TIME_OF_DAY,WEATHER} from './weather.js';
import {ChunkStream} from './chunk-stream.js';
import {dailyKey,seedForDay,challengeRecord,parseSharedSeed,normalizeRecords} from './challenge.js';
import {nearestCabin,invited,doorOf,walker,targets,nearTarget,approach,stepWalker} from './lodge.js';
import {PARK,MEDALS,medalFor} from './park.js';
import {ParkUI} from './park-ui.js';
import {normalizeParkJournal,recordParkSession} from './park-progress.js';
const $=id=>document.getElementById(id);
const el={canvas:$('world'),loading:$('loading'),home:$('home'),hud:$('hud'),pause:$('pause'),paused:$('pause-panel'),results:$('results'),settings:$('settings-panel'),photo:$('photo-panel'),help:$('help-panel'),lodge:$('lodge-panel')};
const read=(k,d)=>{try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch{return d}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const parkUI=new ParkUI($);let parkJournal=normalizeParkJournal(read('endless-slope.park-journal',{}));
const saved=read('endless-slope.settings',{}),stored=saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{};
const coarse=matchMedia('(pointer: coarse)').matches;
const prefs={rider:stored.rider==='female'?'female':'male',cameraRevision:1,camera:stored.cameraRevision===1&&['alpine','classic'].includes(stored.camera)?stored.camera:'classic',quality:['low','medium','high','ultra'].includes(stored.quality)?stored.quality:coarse?'medium':'high',fx:typeof stored.fx==='boolean'?stored.fx:true,audio:typeof stored.audio==='boolean'?stored.audio:true,reduced:typeof stored.reduced==='boolean'?stored.reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,gear:['ski','board'].includes(stored.gear)?stored.gear:'board',buttons:stored.buttons===true,display:stored.display===true,timeOfDay:TIME_OF_DAY.includes(stored.timeOfDay)?stored.timeOfDay:'auto',weather:WEATHER.includes(stored.weather)?stored.weather:'auto',lens:typeof stored.lens==='number'&&Number.isFinite(stored.lens)?clamp(stored.lens,0,1):.7,musicVolume:typeof stored.musicVolume==='number'&&Number.isFinite(stored.musicVolume)?clamp(stored.musicVolume,0,1):.7,sfxVolume:typeof stored.sfxVolume==='number'&&Number.isFinite(stored.sfxVolume)?clamp(stored.sfxVolume,0,1):.85};
const savedRecord=Number(read('endless-slope.best',0));
const savedPark=Number(read('endless-slope.park',0));let parkBest=Number.isFinite(savedPark)&&savedPark<=Number.MAX_SAFE_INTEGER?Math.max(0,Math.round(savedPark)):0;
let record=Number.isFinite(savedRecord)&&savedRecord<=Number.MAX_SAFE_INTEGER?Math.max(0,Math.round(savedRecord)):0,gear=prefs.gear,mode='endless',state='loading',previousState='home',renderer,run,seed=1234,markerCount=0,lastTime=0,acc=0,hudClock=0,toastUntil=0,shownError=false,settingsReturnFocus=null,helpReturn='home',helpReturnFocus=null;
const stream=new ChunkStream();
const audio=new Soundscape();audio.setEnabled(prefs.audio);audio.setMix(prefs.musicVolume,prefs.sfxVolume);
const keys=new Set(),touch={steer:0,left:false,right:false,brake:false,tuck:false},input={jump:false},touchPointers=new Map(),touchKeyboard=new Set();
let pointer=null,padJump=false,padPause=false,lastIdleRender=0,lastControls={brake:false};
// A visit to a refuge cabin: the descent waits outside while the rider warms up.
let visit=null,lodgeNear=null,lodgeDwell=0,padLodge=false,pictured='base';const rested=new Set();
// Base camp: the menus are laid over the lodge itself, by lantern light unless
// the player has chosen an hour and a sky of their own.
const base={id:'base',player:walker(),walking:false,overhead:false,time:0,gear,weather:null,hearts:[]};
const baseWeather=()=>weatherAt(0,seed,null,{timeOfDay:prefs.timeOfDay==='auto'?'night':prefs.timeOfDay,weather:prefs.weather});
const indoors=()=>state==='home'||(state==='settings'&&previousState==='home')||(state==='help'&&helpReturn==='home');
const format=n=>Math.round(n).toLocaleString('en-US'),
// A running score has one small panel to live in: past a million it is written short (12.34M).
compact=n=>(n=Math.round(n))<1e6?format(n):n<1e9?(Math.floor(n/1e4)/100).toFixed(2)+'M':(Math.floor(n/1e7)/100).toFixed(2)+'B',regionNames=REGIONS;
const weatherIcon=w=>w.night>.2?'#i-moon':w.snow>.7?'#i-snow':'#i-sun';
const sharedSeed=parseSharedSeed(new URLSearchParams(location.search).get('seed'));
const newSeed=()=>sharedSeed||Math.floor(Math.random()*2147483646)+1;
const freshPhoto=()=>({camera:'inherit',zoom:1,panX:0,panZ:0,exposure:0,atmosphere:null,timeOfDay:'inherit',weather:'inherit',lens:prefs.lens});
let dailyDay=dailyKey(),dailyRecords=normalizeRecords(read('endless-slope.daily',{})),photoReturn='paused',photoDrag=null,photoDirty=false,photoOpts=freshPhoto(),lastRegion=-1;
const updateDaily=()=>{const day=dailyKey(),r=dailyRecords[day];$('daily-date').textContent=new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).toUpperCase();$('daily-best').textContent=r?'Best · '+format(r.distance)+' m':''};
function applyPrefs(){document.body.classList.toggle('reduced',!!prefs.reduced);document.body.classList.toggle('buttons',!!prefs.buttons);$('buttons').checked=!!prefs.buttons;document.body.classList.toggle('steady-display',!!prefs.display);$('display').checked=!!prefs.display;$('quality').value=prefs.quality;$('camera').value=prefs.camera;$('fx').checked=!!prefs.fx;$('audio').checked=!!prefs.audio;$('reduced').checked=!!prefs.reduced;$('time-of-day').value=prefs.timeOfDay;$('weather').value=prefs.weather;$('lens').value=String(Math.round(prefs.lens*100));$('lens-value').textContent=Math.round(prefs.lens*100)+'%';$('lens').disabled=!prefs.fx;$('sound').setAttribute('aria-label',prefs.audio?'Mute sound':'Unmute sound');$('sound').querySelector('use').setAttribute('href',prefs.audio?'#i-sound':'#i-mute');$('sound').querySelector('.camp-icon use').setAttribute('href',prefs.audio?'#l-sound':'#l-mute');for(const [id,key] of [['music-volume','musicVolume'],['sfx-volume','sfxVolume']]){$(id).value=String(Math.round(prefs[key]*100));$(id).disabled=!prefs.audio;$(id+'-value').textContent=Math.round(prefs[key]*100)+'%'}audio.setEnabled(prefs.audio);audio.setMix(prefs.musicVolume,prefs.sfxVolume);renderer?.settings(prefs);photoDirty=true;document.body.dataset.timeOfDay=prefs.timeOfDay;document.body.dataset.weather=prefs.weather;document.body.dataset.camera=prefs.camera;base.weather=baseWeather();write('endless-slope.settings',prefs);if(run)updateHUD()}
const riderButtons=document.querySelectorAll('[data-rider]');
function selectRider(rider){
 prefs.rider=rider;
 for(const button of riderButtons)button.setAttribute('aria-pressed',String(button.dataset.rider===rider));
 renderer.settings({rider});
 write('endless-slope.settings',prefs);
}
function selectGear(value){gear=value;prefs.gear=value;for(const b of document.querySelectorAll('[data-gear]')){let active=b.dataset.gear===gear;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active))}if((state==='home'||state==='lodge')&&run)run.gear=gear;if(visit)visit.gear=gear;base.gear=gear;write('endless-slope.settings',prefs)}
function clearInput(){keys.clear();touchPointers.clear();touchKeyboard.clear();photoDrag=null;touch.steer=0;touch.left=false;touch.right=false;touch.brake=false;touch.tuck=false;input.jump=false;$('touch-stick').hidden=true;pointer=null;padJump=!!gamepad()?.buttons[0]?.pressed;document.querySelectorAll('[data-touch]').forEach(b=>b.classList.remove('held'))}
function show(next,focus=false){state=next;
 const room=next==='lodge'?visit:indoors()?base:null;
 el.canvas.setAttribute('aria-label',room?'Inside the ski lodge':'Alpine ski slope');
 walkUI();stopWalkInput();
 el.canvas.style.cursor='';
 document.body.dataset.state=next;el.loading.hidden=next!=='loading';el.lodge.hidden=next!=='lodge';$('lodge-prompt').hidden=true;el.home.hidden=next!=='home';el.hud.hidden=!['playing','paused'].includes(next)&&!(next==='settings'&&previousState==='playing');el.paused.hidden=next!=='paused';el.results.hidden=next!=='results';el.settings.hidden=next!=='settings';el.photo.hidden=next!=='photo';el.pause.hidden=next!=='playing';$('photo').hidden=next!=='playing';clearInput();
 el.help.hidden=next!=='help';document.querySelector('.topbar').inert=['paused','results','settings','help','loading','photo'].includes(next);el.canvas.tabIndex=next==='playing'?0:-1;
 $('play-hint').hidden=next!=='playing';
 // Stepping through a door: when the picture changes place, let it arrive.
 const picture={home:'base',lodge:'room',playing:'slope',paused:'slope',results:'slope',photo:'slope'}[next];
 if(picture&&picture!==pictured){pictured=picture;el.canvas.classList.remove('swap');void el.canvas.offsetWidth;el.canvas.classList.add('swap')}
 audio.setScene(sceneFor(next));
 $('recovery-banner').hidden=next!=='playing'||!(run?.recovery>0);
 if(next==='playing')el.canvas.focus({preventScroll:true});
 if(focus){const id={home:'start',paused:'resume',results:'retry',settings:'quality',photo:'photo-exit',help:'close-help',lodge:'lodge-warm'}[next];if(id)$(id).focus({preventScroll:true})}
}
// The score follows the ride; menus opened during a descent keep its music, softened.
function sceneFor(next){if(next==='playing')return mode;if(next==='results')return 'results';if(next==='paused'||(next==='photo'&&photoReturn!=='home')||(next==='settings'&&['playing','paused'].includes(previousState))||(next==='help'&&helpReturn==='paused'))return 'paused';return next==='loading'?'none':'home'}
function resetRun(newMode,newWorld=true){mode=newMode;document.body.dataset.mode=newMode;parkUI.reset();rested.clear();lodgeNear=null;lodgeDwell=0;visit=null;if(newWorld)seed=newMode==='daily'?seedForDay(dailyDay):newSeed();lastRegion=-1;stream.reset(seed);run=new Run(seed,gear,mode,stream);renderer.reset();markerCount=0;acc=0;hudClock=0;toastUntil=0;$('toast').classList.remove('visible');updateHUD()}
function start(newMode=mode,keepDaily=false){if(newMode==='daily'&&!keepDaily)dailyDay=dailyKey();audio.unlock();audio.ui('start');
 // Riding the park again keeps the same course, so a line can be learned.
 resetRun(newMode,!(newMode==='park'&&keepDaily&&mode==='park'));peekInfo=peekAll=0;peek(true,4200);
 $('play-hint').textContent=newMode==='park'?(coarse?prefs.buttons?'In the air: ◀ ▶ spin · Brake flips · Tuck grabs':'In the air: drag to spin · Pull down to flip · Push up to grab':'Space at the lip · A / D spin · W + direction to grab · release to land'):coarse?prefs.buttons?'Hold ◀ / ▶ to carve · Brake to slow · Jump over low obstacles':'Drag to carve · Up to tuck · Down to brake · Tap to jump':'A / D or ← / → to carve · S / ↓ to brake · Space to jump · Esc to pause';show('playing')}
function toHome(){base.walking=false;base.overhead=false;base.player=walker();resetRun('zen');run.gear=gear;show('home',true);$('home-best').textContent=record?format(record)+' m':'—';updateDaily()}
function pause(){if(state==='playing'){$('pause-title').firstChild.textContent=run.park?'Keep your flow':'Breathe';$('pause-note').textContent=run.park?'Your line is waiting. The chain timer is paused.':"The mountain isn't going anywhere.";$('restart-label').textContent=run.park?'Ride this course again':'Start a new run';peek(true);show('paused',true);audio.update(run,false)}else if(state==='paused'){show('playing');el.canvas.focus?.()}}
const RESULT_LABELS={distance:['DISTANCE','SCORE'],score:['STYLE','BEST TRICK'],time:['TIME','TIME'],markers:['MARKERS','TRICKS'],crashes:['RECOVERIES','BAILS']};
function finish(){if(!['playing','paused'].includes(state))return;const distance=Math.round(run.distance),park=mode==='park';let isRecord=mode==='endless'&&distance>record;
 for(const [id,[plain,parked]] of Object.entries(RESULT_LABELS))$('result-'+id).previousElementSibling.textContent=park?parked:plain;
 const medal=park?medalFor(run.score):null;$('result-medal').toggleAttribute('hidden',!medal);if(medal)$('result-medal').querySelector('use').setAttribute('href','#b-medal-'+medal);el.results.classList.toggle('with-medal',!!medal);
 if(park){isRecord=Math.round(run.score)>parkBest;if(isRecord){parkBest=Math.round(run.score);write('endless-slope.park',parkBest)}}
 if(isRecord&&!park){record=distance;write('endless-slope.best',record)}
 let learned=[];if(park){const saved=recordParkSession(parkJournal,run);parkJournal=saved.journal;learned=saved.newGoals;write('endless-slope.park-journal',parkJournal)}
 parkUI.report(run,parkJournal,learned);$('retry-note').textContent=park?'Same mountain. Find a better line.':'A new line awaits';
 if(mode==='daily'){const result=challengeRecord(dailyRecords,dailyDay,{distance,score:run.score,gear});dailyRecords=result.records;isRecord=result.best;write('endless-slope.daily',dailyRecords)}
 $('record-label').textContent=park?(isRecord?'✦ NEW PARK BEST':medal?medal.toUpperCase()+' MEDAL':run.finished?'COURSE COMPLETE':'PARK RUN'):isRecord?'✦ NEW PERSONAL BEST':'DESCENT COMPLETE';
 if(park){const next=[...MEDALS].reverse().find(([,need])=>run.score<need);$('result-note').textContent=(medal?medal[0].toUpperCase()+medal.slice(1)+' medal. ':'')+(next?next[0][0].toUpperCase()+next[0].slice(1)+' at '+format(next[1])+' points.':'The whole park is yours.')}
 else if(mode==='daily')$('result-note').replaceChildren('Daily mountain · ',Object.assign(document.createElement('span'),{className:'nowrap',textContent:dailyDay+' UTC'}));else $('result-note').textContent=mode==='zen'?'A quiet moment on the mountain.':'Every line leaves a story.';$('result-distance').textContent=park?format(run.score):format(distance)+' m';$('result-score').textContent=park?(run.bestTrick?format(run.bestTrick):'—'):format(run.score);$('result-time').textContent=Math.floor(run.time/60)+':'+String(Math.floor(run.time%60)).padStart(2,'0');$('result-markers').textContent=String(park?run.tricks:markerCount);$('result-crashes').textContent=String(park?run.bails:Math.max(0,run.crashes-Number(run.crashed)));
 $('share-status').textContent='';
 audio.ui(medal?'medal':isRecord?'best':'results',{delay:run.crashed?.65:park?.5:.12});
 updateHUD();show('results',true);audio.update(run,false)
}
function openSettings(){if(state==='loading'||state==='settings')return;previousState=state;settingsReturnFocus=document.activeElement;show('settings',true);audio.update(run,false)}
function closeSettings(){const next=previousState==='playing'?'paused':previousState;show(next,true);if(next==='home'&&settingsReturnFocus instanceof HTMLElement)settingsReturnFocus.focus({preventScroll:true})}
function openHelp(){if(!['home','playing','paused'].includes(state))return;helpReturn=state==='playing'?'paused':state;helpReturnFocus=document.activeElement;show('help',true);audio.update(run,false)}
function closeHelp(){show(helpReturn,true);const panel=helpReturn==='home'?el.home:el.paused;if(helpReturnFocus instanceof HTMLElement&&panel.contains(helpReturnFocus)&&helpReturnFocus.offsetParent!==null)helpReturnFocus.focus({preventScroll:true})}
// Stepping inside: the run is held exactly where it is, and the room takes its
// light from the weather outside.
function heart(at='cat'){
 const room=state==='lodge'&&visit?visit:base;
 room.hearts.push({time:room.time,at,seed:Math.random()});
 if(room.hearts.length>14)room.hearts.shift();
}
function lodgeLabels(){
 $('lodge-gear').querySelector('strong').textContent=gear==='ski'?'Take board':'Take skis';
 $('lodge-gear').querySelector('use').setAttribute('href',gear==='ski'?'#l-board':'#l-ski');
}
function roomHere(){
 return state==='lodge'?visit:state==='home'?base:null;
}
const walkingPointers=new Map();
let stickX=0,stickZ=0,wasInteracting=false;
function stopWalkInput(){
 walkingPointers.clear();stickX=stickZ=0;
 $('walk-stick').hidden=true;
}
function walkUI(){
 const room=roomHere(),on=!!room?.walking;
 $('walk-hud').hidden=!on;document.body.classList.toggle('walking',on);
 if(!room)return;
 const label=room.overhead?'Inside view':'Cutaway';
 $('walk-view').querySelector('span').textContent=label;
 $('walk-menu').textContent=room===base?'Base camp':'Refuge menu';
 el.canvas.setAttribute('aria-label',on?'Walking through the ski lodge':'Inside the ski lodge');
}
function walkMode(room,on){
 if(!room)return;
 clearInput();stopWalkInput();
 room.walking=on;room.overhead=false;
 room.player.route=[];room.player.goal=null;
 room.player.speed=0;
 room.messageUntil=0;$('walk-status').textContent='';
 walkUI();
 if(on)el.canvas.focus({preventScroll:true});
 else $(room===base?'camp-view':'refuge-view').focus({preventScroll:true});
}
function swapAngle(room){
 room.overhead=!room.overhead;
 walkUI();
}
function tell(room,text){
 $('walk-status').textContent=text;room.messageUntil=room.time+2.58;
}
function interact(room,key){
 if(!key)return;
 if(key==='door'){
  if(room===base)walkMode(room,false);else leaveLodge();
  return;
 }
 if(room===base){
  if(key==='gear'){
   selectGear(gear==='ski'?'board':'ski');
   tell(room,gear==='ski'?'Skis ready.':'Board ready.');
  }else{
   if(key==='fire')room.warmed=true;
   if(key==='cocoa')room.cocoa=true;
   heart(key);if(key==='cat')heart(key);
   tell(room,({cat:'Purrrr.',fire:'Toasty, right through to your toes.',cocoa:'Cocoa with marshmallows.'})[key]);
  }
 }else{
  if(key==='fire'&&visit.warmed||key==='cocoa'&&visit.cocoa)return;
  $('lodge-'+(key==='fire'?'warm':key)).click();
  tell(room,$('lodge-status').textContent);
 }
}
function walkTo(room,goal){
 if(!goal)return;
 if(!room.walking)walkMode(room,true);
 if(typeof goal==='string'&&nearTarget(room.player)===goal)interact(room,goal);
 else if(!approach(room.player,goal))tell(room,'Choose a clear spot on the floor.');
}
$('camp-view').onclick=()=>walkMode(base,true);
$('refuge-view').onclick=()=>walkMode(visit,true);
$('walk-menu').onclick=()=>walkMode(roomHere(),false);
$('walk-view').onclick=()=>swapAngle(roomHere());
$('walk-action').onclick=()=>{const room=roomHere();interact(room,nearTarget(room.player))};
function touchRoom(e){
 if(e.pointerType==='mouse'&&e.button!==0)return;
 const room=roomHere(),box=el.canvas.getBoundingClientRect();
 const u=(e.clientX-box.left)/box.width,v=(e.clientY-box.top)/box.height;
 const goal=renderer.lodge.hit(u,v);
 const stick=e.pointerType!=='mouse'&&u<.5;
 walkingPointers.set(e.pointerId,{x:e.clientX,y:e.clientY,goal,stick,drag:false,orbit:room.player.orbit,pitch:room.player.pitch});
 el.canvas.setPointerCapture(e.pointerId);
}
el.canvas.addEventListener('pointermove',e=>{
 const room=roomHere(),input=walkingPointers.get(e.pointerId);if(!room||!input)return;
 const dx=e.clientX-input.x,dy=e.clientY-input.y,d=Math.hypot(dx,dy);
 if(!input.drag&&d<6)return;
 if(!room.walking){
  walkMode(room,true);walkingPointers.set(e.pointerId,input);
 }
 input.drag=true;
 if(input.stick){
  const stick=$('walk-stick');stick.hidden=false;
  stick.style.left=input.x+'px';stick.style.top=input.y+'px';
  stickX=dx/Math.max(39,d);stickZ=dy/Math.max(39,d);
  stick.firstElementChild.style.transform='translate('+stickX*32+'px,'+stickZ*32+'px)';
 }else{
  room.player.orbit=input.orbit-dx*.007;
  room.player.pitch=clamp(input.pitch+dy*.004,.075,.752);
 }
});
function releaseWalk(e){
 const input=walkingPointers.get(e.pointerId),room=roomHere();
 if(!input)return;
 walkingPointers.delete(e.pointerId);
 if(input.stick){stickX=stickZ=0;$('walk-stick').hidden=true}
 if(room&&!input.drag&&e.type==='pointerup')walkTo(room,input.goal);
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])el.canvas.addEventListener(event,releaseWalk);
el.canvas.addEventListener('wheel',e=>{
 const room=roomHere();
 if(!room?.walking||room.overhead)return;
 e.preventDefault();room.player.zoom=clamp(room.player.zoom+e.deltaY*.003,1.22,4.91);
},{passive:false});
const walkKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
function roomKey(e){
 const room=roomHere();if(!room||e.altKey||e.ctrlKey||e.metaKey)return false;
 const k=e.code;
 if(walkKeys.has(k)){
  if(!room.walking)walkMode(room,true);
  keys.add(k);
 }else if(k==='KeyQ'){
  if(!e.repeat){if(!room.walking)walkMode(room,true);swapAngle(room)}
 }else if(k==='Escape'&&room.walking){
  if(!e.repeat)walkMode(room,false);
 }else if(k==='KeyE'&&room.walking){
  if(!e.repeat)interact(room,nearTarget(room.player));
 }else return false;
 e.preventDefault();return true;
}
function walkFrame(room,dt){
 const p=room.player,pad=gamepad(),axis=i=>Math.abs(pad?.axes[i]||0)>.19?pad.axes[i]:0;
 const held=(a,b)=>Number(keys.has(a)||keys.has(b));
 const x=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+stickX+axis(0);
 const z=held('KeyS','ArrowDown')-held('KeyW','ArrowUp')+stickZ+axis(1);
 if(!room.overhead)p.orbit+=axis(2)*dt*2.6;
 const arrived=stepWalker(p,x,z,dt,room.overhead);
 const near=nearTarget(p),action=!!pad?.buttons[0]?.pressed;
 if(arrived||action&&!wasInteracting)interact(room,arrived||near);
 wasInteracting=action;
 if(room!==roomHere()||!room.walking)return;
 const control=$('walk-action');
 control.hidden=!near||room!==base&&(near==='fire'&&room.warmed||near==='cocoa'&&room.cocoa);
 if(!control.hidden){
  const text=near==='door'&&room===base?'Choose descent':near==='gear'?gear==='ski'?'Take board':'Take skis':targets[near].label;
  const label=control.querySelector('span');if(label.textContent!==text)label.textContent=text;
 }
 if(room.time>room.messageUntil&&$('walk-status').textContent)$('walk-status').textContent='';
}
function enterLodge(cabin){
 if(state!=='playing'||!cabin)return;
 const weather=weatherAt(run.z,run.seed,null,prefs),whole=run.mode==='zen'||run.lives>=run.maxLives;
 visit={id:cabin.id,cabin,time:0,player:walker(),walking:true,overhead:false,gear,weather,hearts:[],warmed:false,cocoa:false,pets:0};lodgeNear=null;lodgeDwell=0;
 $('lodge-place').textContent=REGIONS[biome(run.z)];
 $('lodge-warm').querySelector('small').textContent=whole?'Thaw out. There is no hurry.':'Restores one chance';
 $('lodge-cocoa').querySelector('small').textContent='Marshmallows included';
 $('lodge-warm').disabled=false;$('lodge-cocoa').disabled=false;$('lodge-status').textContent=whole?'':'The fire restores a chance.';lodgeLabels();
 show('lodge');walkMode(visit,true);audio.update(run,false);
 tell(visit,whole?'Come in from the cold.':'Warm up to restore a chance.');
}
function leaveLodge(){
 if(state!=='lodge'||!visit)return;
 // Back on the porch, pointed downhill at a gentle pace. One visit per cabin.
 const door=doorOf(visit.cabin);rested.add(visit.cabin.id);visit=null;
 run.x=clamp(door.x,-90,90);run.z=door.z+.8;run.heading=0;run.turn=0;run.edge=0;run.speed=7;run.air=0;run.vy=0;run.spin=0;run.contacts=new Set();run.world.ensure(run.z);
 show('playing');toast('Back to the snow');updateHUD();
}
$('lodge-prompt').onclick=()=>{if(lodgeNear)enterLodge(lodgeNear.cabin)};$('lodge-leave').onclick=leaveLodge;
$('lodge-warm').onclick=()=>{
 if(!visit||visit.warmed)return;visit.warmed=true;visit.warmTime=visit.time;$('lodge-warm').disabled=true;
 const mend=run.mode!=='zen'&&run.lives<run.maxLives;if(mend){run.lives++;run.cleanDistance=0;updateHUD()}
 $('lodge-warm').querySelector('small').textContent=mend?'One chance restored':'Warm to your toes';
 $('lodge-status').textContent=mend?'Toasty. A chance restored.':'Toasty, right through to your toes.';heart('fire');$('lodge-leave').focus({preventScroll:true});
};
$('lodge-cocoa').onclick=()=>{
 if(!visit||visit.cocoa)return;visit.cocoa=true;heart('mug');$('lodge-cocoa').disabled=true;run.score+=60;
 $('lodge-cocoa').querySelector('small').textContent='+60 style';
 $('lodge-status').textContent='Cocoa with marshmallows. +60 style.';$('lodge-leave').focus({preventScroll:true});
};
$('lodge-cat').onclick=()=>{if(!visit)return;visit.pets++;heart();heart();$('lodge-status').textContent=['Purrrr.','A slow, sleepy blink.','The cat leans into your hand.','Purrrrrr. You have a friend now.'][Math.min(visit.pets-1,3)]};
$('lodge-gear').onclick=()=>{if(!visit)return;selectGear(gear==='ski'?'board':'ski');lodgeLabels();$('lodge-status').textContent=gear==='ski'?'Skis by the door, ready when you are.':'Snowboard by the door, ready when you are.'};
$('help').onclick=openHelp;$('pause-help').onclick=openHelp;$('close-help').onclick=closeHelp;$('done-help').onclick=closeHelp;
$('share-run').onclick=async()=>{const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('seed',String(run.seed));try{await navigator.clipboard.writeText(url.href);$('share-status').textContent='Mountain link copied. Anyone with it can ride this seed.'}catch{$('share-status').textContent='Share this mountain: '+url.href}};
function updateHUD(){if(!run)return;const b=biome(run.z),s=surface(run.x,run.z,run.seed),w=weatherAt(run.z,run.seed,null,prefs);{const d=format(run.park?Math.max(0,Math.ceil(PARK.finish-run.z)):run.distance);$('distance').textContent=d;const v=$('distance').parentElement;v.classList.toggle('wide',d.length>7);v.classList.toggle('long',d.length>9)}$('distance').dataset.meters=String(run.distance);$('speed').textContent=format(run.speed*3.6);$('speed-bar').style.width=clamp(run.speed/29*100,0,100)+'%';$('score').textContent=compact(run.score);$('combo').textContent='×'+(run.park?String(run.chain):run.combo.toFixed(1));$('mode-label').textContent=mode==='zen'?'ZEN':mode==='daily'?'DAILY':mode==='park'?'PARK':'ENDLESS';$('region').textContent=run.park?'to the finish':regionNames[b];$('weather-label').textContent=w.label;document.querySelector('.weather-panel use').setAttribute('href',weatherIcon(w));$('surface-label').textContent={ice:'Glazed ice',powder:'Fresh powder',packed:'Packed snow'}[s];$('weather-panel').hidden=run.park;
 const zen=mode==='zen',park=run.park,recovering=run.recovery>0,missing=run.lives<run.maxLives;
 $('resolve-meter').hidden=zen||park;$('resolve-meter').setAttribute('aria-label',run.lives+' of '+run.maxLives+' chances');
 document.querySelectorAll('.resolve-pip').forEach((p,i)=>p.classList.toggle('spent',i>=run.lives));
 const remaining=Math.max(0,Math.ceil(run.recoveryTarget-run.cleanDistance));
 $('resolve-count').textContent=park?'':zen?'No rush.':run.lives+' '+(run.lives===1?'chance':'chances');$('resolve-next').textContent=park?'Chain ×'+run.chain:zen?'Keep riding.':missing?'+1 in '+remaining+' m':'';
 $('resolve-label').title=zen?'Collisions never end a Zen descent.':run.lives+' of '+run.maxLives+' chances remaining'+(missing?'; '+remaining+' metres of clean riding to restore a chance.':'.');
 $('resolve-progress').style.width=(park?clamp(run.z/PARK.finish,0,1)*100:!zen&&missing?clamp(run.cleanDistance/run.recoveryTarget,0,1)*100:0)+'%';
 $('resolve-progress').parentElement.hidden=!park&&(zen||!missing);
 $('recovery-banner').hidden=!recovering||state!=='playing';
 if(recovering){const message=park?(run.lastTrickDetail?.reason==='impact'?'Bail · find clear snow for the landing':'Bail · finish the flip before landing'):zen?'Finding your feet · keep riding':'Back on your feet · protected for a moment';if($('recovery-banner').textContent!==message)$('recovery-banner').textContent=message;$('toast').classList.remove('visible')}
 parkUI.update(run,state);el.canvas.dataset.lives=String(run.lives);el.canvas.dataset.recovery=run.recovery.toFixed(3);el.canvas.dataset.crashes=String(run.crashes);el.canvas.dataset.cleanDistance=run.cleanDistance.toFixed(1);
}
// On a touchscreen the slope is left clear while riding. The figures come back for a moment when
// one of them changes; the buttons come back when the top edge of the screen is touched.
let peekInfo=0,peekAll=0;
function peek(all=false,hold=all?3600:2400){const until=performance.now()+hold;peekInfo=Math.max(peekInfo,until);if(all)peekAll=Math.max(peekAll,until)}
function syncPeek(now){document.body.classList.toggle('peek-info',now<peekInfo);document.body.classList.toggle('peek-all',now<peekAll)}
function toast(text,hold=1450){$('toast').textContent=text;$('toast').classList.add('visible');toastUntil=performance.now()+hold}
// Completed tricks announce once; the visual card shows the unbanked trick
// separately while airborne, so its changing name does not flood screen readers.
function events(ev){for(const e of ev){
 audio.cue(e,run);parkUI.event(e,run);
 if(['stumble','recovered','bail','finish','crash','trick','pop'].includes(e))peek();
 if(e==='collect'){markerCount++;toast('✦  Trail marker +125')}
 else if(e==='land'&&state==='playing'&&!run.park)toast('Clean landing +20');
 else if(e==='trick'){if(!run.park)toast('Air style +'+(20+run.lastTrick));else $('toast').classList.remove('visible')}
 else if(e==='pop')toast(run.takeoffQuality==='perfect'?'Perfect pop!':'Pop!',700);
 else if(e==='bail'){toastUntil=0;updateHUD()}
 else if(e==='near')toast('Close call +45');
 else if(e==='recovered')toast('✦  A chance restored · beautiful riding');
 else if(e==='stumble'){toastUntil=0;updateHUD()}
}}
function openPhoto(){
 if(!['playing','paused','home'].includes(state))return;
 photoReturn=state==='home'?'home':'paused';photoOpts=freshPhoto();renderer.photo=photoOpts;renderer.atmosphere=null;photoDirty=true;
 el.photo.classList.remove('preview');$('photo-preview').textContent='Hide tools';$('photo-preview').setAttribute('aria-pressed','false');
 $('photo-seed').textContent='SEED / '+run.seed;$('photo-location').textContent=REGIONS[biome(run.z)]+' · '+format(run.distance)+' m';$('photo-status').textContent='';syncPhotoControls();show('photo',true);audio.update(run,false);
}
function syncPhotoControls(){$('photo-camera').value=photoOpts.camera;$('photo-zoom').value=String(photoOpts.zoom);$('photo-zoom-value').textContent=photoOpts.zoom.toFixed(2)+'×';$('photo-exposure').value=String(photoOpts.exposure);$('photo-exposure-value').textContent=(photoOpts.exposure>0?'+':'')+photoOpts.exposure.toFixed(2)+' EV';$('photo-atmosphere').value=photoOpts.atmosphere===null?'auto':String(photoOpts.atmosphere);$('photo-time-of-day').value=photoOpts.timeOfDay;$('photo-weather').value=photoOpts.weather;$('photo-lens').value=String(Math.round(photoOpts.lens*100));$('photo-lens-value').textContent=Math.round(photoOpts.lens*100)+'%';$('photo-lens').disabled=!prefs.fx}
function editPhoto(changes){Object.assign(photoOpts,changes);renderer.photo=photoOpts;renderer.atmosphere=photoOpts.atmosphere;syncPhotoControls();photoDirty=true}
function closePhoto(){renderer.photo=null;renderer.atmosphere=null;photoDrag=null;show(photoReturn,true);photoDirty=true}
function savePhoto(){
 if(state!=='photo')return;$('photo-save').disabled=true;$('photo-status').textContent='Preparing your photograph…';
 try{renderer.render(run,0,false);el.canvas.toBlob(blob=>{
  $('photo-save').disabled=false;if(!blob){$('photo-status').textContent='Could not capture this frame.';return}
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='endless-slope-'+run.seed+'-'+Math.round(run.distance)+'m.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  $('photo-status').textContent='Photograph saved.';audio.ui('shutter');document.body.dataset.photoCaptured='true';
 },'image/png')}catch(e){$('photo-save').disabled=false;$('photo-status').textContent='Capture failed. Try again.'}
}
$('photo').onclick=openPhoto;$('pause-photo').onclick=openPhoto;$('photo-exit').onclick=closePhoto;$('photo-save').onclick=savePhoto;
$('photo-preview').onclick=()=>{const hidden=el.photo.classList.toggle('preview');$('photo-preview').textContent=hidden?'Show tools':'Hide tools';$('photo-preview').setAttribute('aria-pressed',String(hidden))};
$('photo-camera').onchange=e=>editPhoto({camera:e.target.value});
$('photo-zoom').oninput=e=>editPhoto({zoom:Number(e.target.value)});$('photo-exposure').oninput=e=>editPhoto({exposure:Number(e.target.value)});$('photo-atmosphere').onchange=e=>editPhoto({atmosphere:e.target.value==='auto'?null:Number(e.target.value)});
$('photo-time-of-day').onchange=e=>editPhoto({timeOfDay:e.target.value});$('photo-weather').onchange=e=>editPhoto({weather:e.target.value});$('photo-lens').oninput=e=>editPhoto({lens:clamp(Number(e.target.value)/100,0,1)});
$('photo-reset').onclick=()=>editPhoto(freshPhoto());
const keyActions=new Set(['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space']);
window.addEventListener('keydown',e=>{
 if(roomKey(e))return;
 if(e.code==='Tab'&&['paused','settings','results','help','photo','lodge'].includes(state)){const panel=state==='lodge'?(visit.walking?$('walk-hud'):el.lodge):state==='paused'?el.paused:state==='settings'?el.settings:state==='help'?el.help:state==='photo'?el.photo:el.results,focusable=[...panel.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),summary,a[href],[tabindex="0"]')].filter(n=>n.getClientRects().length&&!n.closest('[hidden]'));if(focusable.length){const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&(document.activeElement===first||!panel.contains(document.activeElement))){e.preventDefault();last.focus()}else if(!e.shiftKey&&(document.activeElement===last||!panel.contains(document.activeElement))){e.preventDefault();first.focus()}}}
 if(e.code==='KeyH'&&!e.repeat&&['home','playing','paused'].includes(state)){e.preventDefault();openHelp();return}
 if(e.code==='KeyP'&&!e.repeat&&['playing','paused','home'].includes(state)){e.preventDefault();openPhoto();return}
 if(e.code==='KeyE'&&!e.repeat&&state==='playing'&&lodgeNear){e.preventDefault();enterLodge(lodgeNear.cabin);return}
 if(e.code==='Escape'){if(state==='lodge'){e.preventDefault();leaveLodge()}else if(state==='photo'){e.preventDefault();closePhoto()}else if(state==='help'){e.preventDefault();closeHelp()}else if(state==='settings'){e.preventDefault();closeSettings()}else if(state==='playing'||state==='paused'){e.preventDefault();pause()}return}
 if(state!=='playing'||!keyActions.has(e.code))return;if(e.target instanceof Element&&e.target.closest('button,input,select,textarea,a,[contenteditable="true"]'))return;e.preventDefault();if(e.code==='Space'&&!e.repeat)input.jump=true;keys.add(e.code)
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{clearInput();stopWalkInput();if(state==='playing')pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause();audio.setHidden(document.hidden)});
window.addEventListener('resize',()=>{photoDirty=true});
el.canvas.addEventListener('pointerdown',e=>{if(state==='home'||state==='lodge'){touchRoom(e);return}if(state==='photo'){photoDrag={id:e.pointerId,x:e.clientX,y:e.clientY,panX:photoOpts.panX,panZ:photoOpts.panZ};el.canvas.setPointerCapture(e.pointerId);return}if(state!=='playing')return;if(e.pointerType==='mouse'&&e.button!==0)return;
 // A touch on the top edge of the screen brings the buttons and figures back; it is not a ride input.
 if(e.pointerType!=='mouse'&&!prefs.display&&e.clientY<document.querySelector('.top-actions').getBoundingClientRect().bottom+28){peek(true);return}
 // A finger on the snow is the whole controller: sideways carves, up tucks, down brakes, a tap jumps.
 // With one thumb already steering, a touch from the other jumps at once.
 const gesture=e.pointerType!=='mouse'&&!prefs.buttons;
 if(gesture&&pointer?.gesture){input.jump=true;return}
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),moved:false,gesture};el.canvas.setPointerCapture(e.pointerId);touch.steer=0;if(gesture)showStick()});
// The little compass under the thumb: it appears where the finger lands and shows what a push or a pull will do.
function showStick(){const s=$('touch-stick'),z=uiZoom;s.style.left=pointer.x/z+'px';s.style.top=pointer.y/z+'px';s.dataset.act=touch.tuck?'tuck':touch.brake?'brake':'';s.hidden=false}
el.canvas.addEventListener('pointermove',e=>{if(state==='photo'&&photoDrag?.id===e.pointerId){const scale=43/(innerHeight*photoOpts.zoom);editPhoto({panX:clamp(photoDrag.panX-(e.clientX-photoDrag.x)*scale,-12,12),panZ:clamp(photoDrag.panZ-(e.clientY-photoDrag.y)*scale,-12,12)});return}if(pointer?.id===e.pointerId){const reach=Math.min(100,innerWidth*.20);let dx=e.clientX-pointer.x;
  if(pointer.gesture){let dy=e.clientY-pointer.y;
   // The anchor trails a thumb that wanders past full lock, so turning back always answers at once.
   if(Math.abs(dx)>reach){pointer.x+=dx-Math.sign(dx)*reach;dx=Math.sign(dx)*reach}
   if(Math.abs(dy)>STICK_REACH){pointer.y+=dy-Math.sign(dy)*STICK_REACH;dy=Math.sign(dy)*STICK_REACH}
   if(Math.hypot(dx,dy)>12)pointer.moved=true;
   touch.tuck=dy<-STICK_PUSH;touch.brake=dy>STICK_PUSH;showStick()}
  touch.steer=clamp(dx/reach,-1,1)}});
const STICK_PUSH=30,STICK_REACH=64,TAP_MS=260;
function stopPointer(e){if(photoDrag?.id===e.pointerId)photoDrag=null;if(pointer?.id===e.pointerId){if(pointer.gesture){if(e.type==='pointerup'&&!pointer.moved&&performance.now()-pointer.t<TAP_MS&&state==='playing')input.jump=true;touch.brake=false;touch.tuck=false;$('touch-stick').hidden=true}pointer=null;touch.steer=0}}el.canvas.addEventListener('pointerup',stopPointer);el.canvas.addEventListener('pointercancel',stopPointer);el.canvas.addEventListener('lostpointercapture',stopPointer);
for(const b of document.querySelectorAll('[data-touch]')){const action=b.dataset.touch;
 const updateHeld=()=>{const held=touchKeyboard.has(action)||[...touchPointers.values()].includes(action);b.classList.toggle('held',held);if(action!=='jump')touch[action]=held};
 b.addEventListener('pointerdown',e=>{e.preventDefault();if(state!=='playing'||(e.pointerType==='mouse'&&e.button!==0))return;b.setPointerCapture(e.pointerId);touchPointers.set(e.pointerId,action);b.classList.add('held');if(action==='jump')input.jump=true;else touch[action]=true});
 const up=e=>{touchPointers.delete(e.pointerId);updateHeld()};
 b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up);
 b.addEventListener('keydown',e=>{if(state!=='playing'||!['Space','Enter'].includes(e.code))return;e.preventDefault();if(e.repeat)return;touchKeyboard.add(action);if(action==='jump')input.jump=true;updateHeld()});
 b.addEventListener('keyup',e=>{if(!['Space','Enter'].includes(e.code))return;e.preventDefault();touchKeyboard.delete(action);updateHeld()});
 b.addEventListener('blur',()=>{touchKeyboard.delete(action);updateHeld()});
 b.addEventListener('click',e=>{if(state==='playing'&&e.detail===0&&action==='jump')input.jump=true});
}
function gamepad(){try{return [...navigator.getGamepads()].find(x=>x?.connected)}catch{return null}}
function controls(){const left=keys.has('KeyA')||keys.has('ArrowLeft'),right=keys.has('KeyD')||keys.has('ArrowRight');let steer=Number(right)-Number(left),brake=keys.has('KeyS')||keys.has('ArrowDown')||touch.brake,tuck=keys.has('KeyW')||keys.has('ArrowUp')||touch.tuck;
 const p=gamepad();if(p){let axis=p.axes[0]||0;if(Math.abs(axis)>.12)steer=axis;brake||=!!p.buttons[6]?.pressed;tuck||=!!p.buttons[7]?.pressed;const j=!!p.buttons[0]?.pressed;if(j&&!padJump)input.jump=true;padJump=j}else padJump=false;
 if(touch.left||touch.right)steer=Number(touch.right)-Number(touch.left);
 return {steer:Math.abs(touch.steer)>.03?touch.steer:steer,brake,tuck,jump:input.jump}
}
for(const b of riderButtons)b.addEventListener('click',()=>selectRider(b.dataset.rider));
for(const b of document.querySelectorAll('[data-gear]'))b.addEventListener('click',()=>selectGear(b.dataset.gear));
$('start').onclick=()=>start('endless');$('zen').onclick=()=>start('zen');$('park').onclick=()=>start('park');$('daily').onclick=()=>start('daily');$('end-run').onclick=finish;$('pause').onclick=pause;$('resume').onclick=pause;$('restart').onclick=()=>start(mode,true);$('retry').onclick=()=>start(mode,true);$('quit').onclick=toHome;$('result-home').onclick=toHome;$('settings').onclick=openSettings;$('close-settings').onclick=closeSettings;$('done-settings').onclick=closeSettings;
$('sound').onclick=()=>{prefs.audio=!prefs.audio;applyPrefs();if(prefs.audio)audio.unlock()};
// Browsers start sound only after a gesture; the first one at base camp starts the score.
const firstGesture=()=>{if(state==='loading')return;removeEventListener('pointerdown',firstGesture,true);removeEventListener('keydown',firstGesture,true);audio.unlock()};
addEventListener('pointerdown',firstGesture,true);addEventListener('keydown',firstGesture,true);
const startsDescent=new Set(['start','zen','park','daily','retry','restart']);
document.addEventListener('click',e=>{const b=e.target instanceof Element&&e.target.closest('button');if(b&&!b.dataset.touch&&!startsDescent.has(b.id))audio.ui('click')});
for(const [id,key] of [['music-volume','musicVolume'],['sfx-volume','sfxVolume']])$(id).oninput=e=>{prefs[key]=clamp(Number(e.target.value)/100,0,1);applyPrefs()};
$('camera').onchange=e=>{prefs.camera=e.target.value;applyPrefs()};
$('quality').onchange=e=>{prefs.quality=e.target.value;applyPrefs()};for(const id of ['fx','audio','reduced','buttons','display'])$(id).onchange=e=>{prefs[id]=e.target.checked;applyPrefs();if(id==='audio'&&prefs.audio)audio.unlock()};
$('time-of-day').onchange=e=>{prefs.timeOfDay=e.target.value;applyPrefs()};$('weather').onchange=e=>{prefs.weather=e.target.value;applyPrefs()};$('lens').oninput=e=>{prefs.lens=clamp(Number(e.target.value)/100,0,1);applyPrefs()};
// The interface is drawn in art pixels. Scale it so one of them covers the
// same whole number of screen pixels as a pixel of the picture, never fewer
// than two CSS pixels, and never so large that the menus stop fitting.
let fitted='',uiZoom=1;
function fitInterface(){
 const dpr=window.devicePixelRatio||1,width=el.canvas.clientWidth,height=el.canvas.clientHeight,key=[dpr,width,height,renderer?.pixel].join();
 if(key===fitted||!width||!height)return;fitted=key;
 const scene=(renderer?.pixel||2)*dpr/Math.min(dpr,2),art=Math.max(scene,Math.ceil(2*dpr-1e-6));
 const zoom=clamp(Math.min(art/(2*dpr),width/320,height/480),1,3);
 uiZoom=Math.round(zoom*1000)/1000;document.documentElement.style.setProperty('--zoom',String(uiZoom));
}
function fail(err){if(shownError)return;shownError=true;audio.update(run,false);console.error(err);show('loading');el.loading.classList.add('error');el.loading.querySelector('h1').textContent='A little frost on the lens.';$('load-message').textContent='The graphics engine needs a fresh start. Retry with low graphics, or use a recent browser with hardware acceleration enabled.';$('reload-game').querySelector('strong').textContent='Try low graphics';$('reload-game').querySelector('small').textContent='A lighter view of the same mountain';$('reload-game').hidden=false;document.body.dataset.ready='error'}
$('reload-game').onclick=()=>{prefs.quality='low';prefs.fx=false;write('endless-slope.settings',prefs);location.reload()};
el.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('Graphics context lost; refresh to restart.'))});
function frame(now){if(shownError)return;try{
 const dt=lastTime?Math.min(.10,(now-lastTime)/1000):0;lastTime=now;const pressed=!!gamepad()?.buttons[9]?.pressed;if(pressed&&!padPause&&['playing','paused'].includes(state))pause();padPause=pressed;
 const north=!!gamepad()?.buttons[3]?.pressed;if(north&&!padLodge){if(state==='lodge')leaveLodge();else if(state==='playing'&&lodgeNear)enterLodge(lodgeNear.cabin)}padLodge=north;const active=state==='playing',ev=[];
 if(active){acc=Math.min(acc+dt,.20);const c=controls();lastControls=c;let first=true;
 while(acc>=STEP){run.tick(STEP,{...c,jump:first&&c.jump});if(first&&state==='playing')input.jump=false;first=false;ev.push(...run.drain());acc-=STEP;if(run.crashed||run.finished)break}
 if(state==='playing')events(ev);if((run.crashed||run.finished)&&state==='playing'){renderer.render(run,dt,true,ev);finish();requestAnimationFrame(frame);return}
 }else acc=0;
 const room=state==='lodge'?visit:indoors()?base:null;
 if(room){
  room.time+=dt;
  if(room.walking&&room===roomHere())walkFrame(room,dt);
  if(state!=='playing')renderer.renderRoom(room,dt);
  lastIdleRender=now;
 }
 else if(active||photoDirty||(state!=='photo'&&now-lastIdleRender>150)){renderer.render(run,active?dt:0,active,ev);lastIdleRender=now;photoDirty=false}
 if(state==='home'||state==='playing'){hudClock+=dt;if(hudClock>.075){if(state==='playing'){const b=biome(run.z);if(lastRegion>=0&&b!==lastRegion){toast('Entering '+REGIONS[b]);audio.ui('region');peek()}lastRegion=b;updateHUD()}else{const w=base.weather;$('postcard-region').textContent=REGIONS[biome(run.z)];$('postcard-weather').textContent=w.label.toUpperCase();document.querySelector('.postcard-head use').setAttribute('href',weatherIcon(w).replace('#i-','#l-'))}hudClock=0;const stats=stream.snapshot();document.body.dataset.worker=String(stats.worker);document.body.dataset.streamReady=String(stats.ready);document.body.dataset.streamHits=String(stats.hits)}}
 if(state==='playing'){
  // A cabin within reach offers its door; gliding gently onto the porch walks in.
  const found=nearestCabin(run.world,run.x,run.z),open=found&&!rested.has(found.cabin.id)&&!run.crashed&&mode!=='park'?found:null;
  lodgeNear=open;$('lodge-prompt').hidden=!open;lodgeDwell=open&&invited(open,run.speed)?lodgeDwell+dt:0;
  if(lodgeDwell>.3)enterLodge(open.cabin);
 }
 if(state==='playing'){$('play-hint').hidden=run.time>8||toastUntil>now||run.recovery>0||!!lodgeNear;el.canvas.dataset.x=run.x.toFixed(3);el.canvas.dataset.z=run.z.toFixed(2);el.canvas.dataset.air=run.air.toFixed(3);el.canvas.dataset.seed=String(run.seed);if(run.recovery>0)$('toast').classList.remove('visible')}
 if(toastUntil&&now>toastUntil){$('toast').classList.remove('visible');toastUntil=0}
 fitInterface();syncPeek(now);
 audio.update(run,state==='playing',{hearth:room ? clamp(1.27-.142*Math.hypot(room.player.x,room.player.z+3.91),.19,1) : 0,surface:run.tracks.at(-1)?.surface,brake:state==='playing'&&lastControls.brake});requestAnimationFrame(frame)
 }catch(e){fail(e)}}
async function boot(){try{renderer=new Renderer(el.canvas,prefs);if(sharedSeed)seed=sharedSeed;await Promise.all([stream.prime(seed),renderer.prepareLodge()]);
 run=new Run(seed,gear,'zen',stream);fitInterface();applyPrefs();selectRider(prefs.rider);selectGear(gear);
 renderer.renderRoom(base);$('home-best').textContent=record?format(record)+' m':'—';document.body.dataset.ready='true';updateDaily();show('home');requestAnimationFrame(frame)}catch(e){fail(e)}}
requestAnimationFrame(boot);

if('serviceWorker' in navigator&&isSecureContext){
 // A new release installs in the background and then waits for every copy of the game to close.
 // An installed app can stay open for days, so base camp offers the waiting build instead.
 const sw=navigator.serviceWorker;let pending=null,reloading=false;
 const offer=worker=>{if(!worker||!sw.controller)return;pending=worker;$('update').hidden=false};
 const watch=reg=>{offer(reg.waiting);reg.addEventListener('updatefound',()=>{const next=reg.installing;next?.addEventListener('statechange',()=>{if(next.state==='installed')offer(next)})});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{})})};
 $('update').onclick=()=>{if(!pending)return;reloading=true;$('update').disabled=true;pending.postMessage('activate')};
 sw.addEventListener('controllerchange',()=>{if(reloading)location.reload()});
 const register=()=>sw.register('./sw.js').then(watch).catch(()=>{});
 // The recoverable bootstrap imports this module asynchronously. It can arrive
 // after window.load, so registration must handle an already loaded document.
 if(document.readyState==='complete')register();else window.addEventListener('load',register,{once:true});
}
