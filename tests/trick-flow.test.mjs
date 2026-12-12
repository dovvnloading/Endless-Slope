import test from 'node:test';
import assert from 'node:assert/strict';
import {Run,STEP,height} from '../src/world.js';
import {PARK,CHAIN_WINDOW,KICKERS,RAIL,parkFeatures,parkChapter,local,landingGrade,grabName} from '../src/park.js';
import {poseRider} from '../src/rider.js';

const course=parkFeatures(7),kicker=course.find(o=>o.type==='kicker'&&o.variant===2),rail=course.find(o=>o.type==='rail');
function approach(o,speed=23,back=o.type==='rail'?-RAIL.length/2-RAIL.ramp-2:-KICKERS[o.variant].length-2){
 const r=new Run(7,'board','park');r.world.ensure(o.z);r.x=o.x+Math.sin(o.rot)*back;r.z=o.z+Math.cos(o.rot)*back;r.heading=o.rot;r.speed=speed;return r;
}
function ride(r,seconds,input=()=>({}),stop=()=>false){
 const events=[];
 for(let i=0;i<Math.ceil(seconds/STEP);i++){r.tick(STEP,input(r));const latest=r.drain();events.push(...latest);if(stop(r,latest))break}
 return events;
}
function empty(){const r=new Run(7,'board','park');r.world.nearby=()=>[];r.world.ensure=()=>{};return r}

test('a buffered jump crosses a landing once, while a held button never auto-hops',()=>{
 const r=empty();r.air=.09;r.vy=-1.5;r.airTime=.7;
 const events=ride(r,2,()=>({jump:true}));
 assert.equal(events.filter(e=>e==='jump').length,1);
 assert.equal(r.air,0,'the held button must not trigger another jump');
 const early=empty();early.air=2;early.vy=1;early.airTime=.2;
 const missed=ride(early,2,(_,i)=>({jump:true}));
 assert.equal(missed.filter(e=>e==='jump').length,0,'a stale mid-air press expires before landing');
});

test('a precisely timed pop is strongest and a late press is accepted only once',()=>{
 function launch(timeBefore){const r=approach(kicker);let pressed=false;const events=ride(r,3,r=>{const jump=!pressed&&r.feature?.type==='kicker'&&-r.featureZ/r.speed<=timeBefore;if(jump)pressed=true;return {jump}},(_,e)=>e.includes('pop')||e.includes('launch'));return {r,events}}
 const perfect=launch(.09),good=launch(.25),natural=launch(-1);
 assert.equal(perfect.r.takeoffQuality,'perfect');assert.equal(good.r.takeoffQuality,'good');assert.equal(natural.r.takeoffQuality,'natural');
 assert.ok(perfect.r.vy>good.r.vy+.5&&good.r.vy>natural.r.vy+1);
 assert.equal(perfect.r.parkStats.perfectPops,1);
 const r=natural.r;ride(r,.05);const before=r.vy;r.tick(STEP,{jump:true});
 assert.ok(r.drain().includes('pop'));assert.equal(r.takeoffQuality,'late');assert.ok(r.vy>before+1);
 r.tick(STEP,{});r.drain();r.tick(STEP,{jump:true});assert.ok(!r.drain().includes('pop'),'the grace window is not a double jump');
});

test('aerial trick inputs preserve the readable line of flight and speed',()=>{
 const a=empty(),b=empty();for(const r of [a,b]){r.air=9;r.vy=4;r.speed=22;r.heading=.3}
 for(let i=0;i<45;i++){a.tick(STEP,{});b.tick(STEP,{steer:1,tuck:true,brake:true})}
 assert.equal(a.x,b.x);assert.equal(a.z,b.z);assert.equal(a.speed,b.speed);assert.equal(a.air,b.air);assert.equal(a.heading,b.heading);
 assert.ok(b.flip>1&&b.spin>1&&b.grab>.3);
});

test('grabs require a continuous hold, choose equipment-specific names, and reach the equipment',()=>{
 for(const [gear,steer,name] of [['board',0,'Indy'],['board',-1,'Melon'],['board',1,'Tail grab'],['ski',0,'Safety'],['ski',-1,'Japan'],['ski',1,'Tail grab']]){
  assert.equal(grabName(gear,steer),name);
  const r=empty();r.gear=gear;r.air=10;r.vy=0;
  for(let i=0;i<50;i++)r.tick(STEP,{tuck:i%2===0,steer});
  assert.ok(r.grab<.02,'taps must not accumulate into a valid grab');
  for(let i=0;i<45;i++)r.tick(STEP,{tuck:true,steer});
  assert.equal(r.grabStyle,name);assert.ok(r.grab>=.3);assert.equal(r.grabActive,true);
  const side=name==='Melon'||name==='Japan'?-1:1;
  const rig=poseRider({gear,air:2,edge:0,tuck:1,land:0,time:1,grabBlend:1,grabCurrent:name});
  const arm=rig.filter(p=>p.key==='forearm')[side===-1?0:1],hand=arm.offset.map((v,i)=>v+arm.matrix[3+i]*.325);
  // Compare in deck coordinates. The deck comes up to meet the hand.
  const ski=gear==='ski',deck=rig.find(p=>ski?p.key==='skis'&&p.half===(side+1)/2:p.key==='board');
  const [x,y,z]=[0,3,6].map(k=>hand.reduce((sum,v,i)=>sum+(v-deck.offset[i])*deck.matrix[k+i],0));
  assert.ok(y>.055&&y<.115,'the mitten is within a palm radius of the topsheet');
  if(name==='Tail grab')assert.ok(z<-.68&&z>-.79&&Math.abs(x-(ski?.2:0))<.04);
  else if(ski)assert.ok(x*side>.2&&x*side<.27&&side*z>.30&&side*z<.46,'outside edge clear of the binding');
  else assert.ok(x*side>.15&&x*side<.19&&Math.abs(z)<.15,'between bindings, Indy toe-side and Melon heel-side');
  assert.ok(rig.every(p=>[...p.offset,...p.matrix].every(Number.isFinite)));
 }
});

test('landing quality rewards release and spotting without making yaw a fatal mistake',()=>{
 for(let spin=0;spin<Math.PI*8;spin+=.11)assert.notEqual(landingGrade({spin}),'bail');
 assert.equal(landingGrade({flip:Math.PI}),'bail');assert.equal(landingGrade({spin:Math.PI*2}),'stomped');
 const score=held=>{const r=empty();r.spin=Math.PI*2;r.grab=.6;r.grabStyle='Indy';r.grabHeld=held;r.airTime=1;r.touchDown();return r};
 const released=score(false),held=score(true);
 assert.equal(released.landingQuality,'stomped');assert.equal(held.landingQuality,'sketchy');assert.ok(released.lastTrick>held.lastTrick*1.5);
 assert.equal(released.chain,1.5);assert.equal(held.chain,1);
 assert.equal(released.lastTrickDetail.name,'Frontside 360 · Indy');
 const switchRun=empty();switchRun.spin=Math.PI;switchRun.airTime=1;switchRun.touchDown();assert.equal(switchRun.switchRiding,true);
 switchRun.beginTrick();switchRun.spin=Math.PI*2;switchRun.airTime=1;switchRun.touchDown();assert.match(switchRun.lastTrickName,/^Switch /);
});

test('rail style rewards the actual styled distance and balance errors have a recoverable exit',()=>{
 const plain=approach(rail,19),styled=approach(rail,19);
 ride(plain,6,()=>({}),(_,e)=>e.includes('trick'));
 const styleEvents=ride(styled,6,r=>({tuck:!!r.grind}),(_,e)=>e.includes('trick'));
 assert.ok(styleEvents.includes('railstyle'));assert.equal(styled.lastTrickName,'Boardslide');assert.ok(styled.lastTrick>plain.lastTrick);
 assert.ok(styled.parkStats.railMetres>RAIL.length-1);
 const slip=approach(rail,8),slipEvents=ride(slip,8,r=>({steer:r.grind?1:0}),(_,e)=>e.includes('trick'));
 assert.ok(slipEvents.includes('railslip'));assert.equal(slip.landingQuality,'sketchy');assert.equal(slip.bails,0);assert.ok(slip.lastTrick>0);
 const steady=approach(rail,8),steadyEvents=ride(steady,8,r=>({steer:r.grind?1:0,brake:!!r.grind}),(_,e)=>e.includes('trick'));
 assert.ok(!steadyEvents.includes('railslip'),'brake makes a rail easier to balance');assert.ok(steadyEvents.includes('railoff'));
});

test('a spin onto a rail survives into its combo, while an upside-down catch bails',()=>{
 const onto=approach(rail,18,0);onto.air=.5;onto.vy=-1;onto.airTime=.5;onto.spin=Math.PI;
 onto.ridePark(.1);assert.equal(onto.grind?.id,rail.id);assert.equal(onto.switchRiding,true);
 const events=ride(onto,5,()=>({}),(_,e)=>e.includes('trick'));
 assert.ok(events.includes('trick'));assert.match(onto.lastTrickName,/180 on · Rail slide/);assert.equal(onto.railEntrySpin,0);
 const upside=approach(rail,18,0);upside.air=.5;upside.vy=-1;upside.airTime=.5;upside.flip=Math.PI;upside.ridePark(.1);
 assert.ok(upside.drain().includes('bail'));assert.equal(upside.grind,null);assert.equal(upside.score,0);
});

test('variety looks back across the chain, and its timer pauses during a trick',()=>{
 const r=empty();
 const land=direction=>{r.beginTrick();r.spin=direction*Math.PI*2;r.airTime=1;r.chain=1;r.touchDown();return r.lastTrick};
 const first=land(1),fresh=land(-1),repeat=land(1);
 assert.ok(fresh>first&&repeat<first);assert.equal(r.lastTrickDetail.repeat,true);assert.equal(r.parkStats.unique,2);assert.equal(r.parkStats.longestCombo,3);
 assert.equal(r.chainTime,CHAIN_WINDOW);
 r.chain=2;r.chainTime=.1;r.score=1234;r.air=3;r.vy=0;ride(r,.2);assert.equal(r.chainTime,.1,'airtime cannot expire a chain');assert.ok(r.trickPreview);
 r.air=0;r.vy=0;r.beginTrick();const events=ride(r,.2);assert.ok(events.includes('chainlost'));assert.equal(r.chain,1);assert.equal(r.score,1234,'banked points survive expiry');
});

test('the course has a deliberate difficulty progression and useful distance hints',()=>{
 for(const seed of [7,1234,424242]){
  const features=parkFeatures(seed);
  assert.ok(features.filter(o=>o.type==='kicker'&&o.z<440).every(o=>o.variant<=1));
  assert.ok(features.filter(o=>o.type==='kicker'&&o.z>=870).every(o=>o.variant>=1));
  assert.deepEqual(features.map(o=>o.chapter),features.map(o=>parkChapter(o.z).name));
 }
 const r=new Run(7,'board','park');r.tick(STEP,{});assert.equal(r.featureHint.name,'Roller kicker');assert.ok(r.featureHint.distance>100);assert.equal(r.featureHint.chapter,'Warm-up');
 r.z=PARK.finish-2;r.world.ensure(r.z);r.updateParkReadout();assert.equal(r.featureHint.type,'gate');assert.equal(r.featureHint.distance,2);
 r.finished=true;const before=[r.x,r.z,r.score,r.time];r.tick(STEP,{jump:true});assert.deepEqual([r.x,r.z,r.score,r.time],before);
});

test('landing into a solid obstacle bails before points or a clean-trick record are banked',()=>{
 const r=empty();r.air=.005;r.vy=-1;r.spin=Math.PI*2;r.airTime=.8;r.score=100;
 const tree={id:'landing:tree',type:'tree',x:r.x,z:r.z+.1,y:height(r.x,r.z,7),radius:.68,scale:1,variant:0,rot:0};
 r.world.nearby=()=>[tree];r.tick(STEP,{});const events=r.drain();
 assert.equal(r.score,100);assert.equal(r.tricks,0);assert.equal(r.bestTrick,0);assert.equal(r.bails,1);
 assert.ok(events.includes('bail'));assert.ok(!events.includes('trick'));
});

test('repeated tricks preserve a chain but cannot farm a higher multiplier',()=>{
 const r=empty(),land=direction=>{r.beginTrick();r.spin=direction*Math.PI*2;r.airTime=1;r.touchDown()};
 land(1);assert.equal(r.chain,1.5);
 for(let i=0;i<8;i++)land(1);
 assert.equal(r.chain,1.5);assert.equal(r.bestChain,1.5);assert.equal(r.parkStats.unique,1);
 land(-1);assert.equal(r.chain,2,'a fresh direction can build the multiplier');
 land(1);assert.equal(r.chain,2,'an older trick still in the four-trick window cannot build it');
 r.bail();land(1);assert.equal(r.chain,1,'bailing cannot wash a recent trick out of the freshness window');
 r.chainTime=.01;r.comboCount=4;const score=r.score;ride(r,.03);assert.equal(r.comboCount,0,'expiry also resets consecutive counts at the base multiplier');assert.equal(r.score,score);
});
