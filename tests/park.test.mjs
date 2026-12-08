import test from 'node:test';
import assert from 'node:assert/strict';
import {Run,STEP,route,generateChunk,CHUNK} from '../src/world.js';
import {PARK,KICKERS,RAIL,parkFeatures,parkItems,local,featureLift,kickerRise,railRise,trickPoints,trickName,medalFor} from '../src/park.js';

// Put a rider on the approach to a feature, pointed straight down it.
function approach(seed,o,back,speed=21){
 const r=new Run(seed,'board','park');r.world.ensure(o.z);
 r.x=o.x+Math.sin(o.rot)*back;r.z=o.z+Math.cos(o.rot)*back;r.heading=o.rot;r.speed=speed;
 return r;
}
function ride(r,seconds,input=()=>({}),until=()=>false){
 const events=[];
 for(let i=0;i<Math.ceil(seconds/STEP);i++){r.tick(STEP,input(r));events.push(...r.drain());if(until(r,events))break}
 return events;
}
const first=(seed,type,variant)=>parkFeatures(seed).find(o=>o.type===type&&(variant===undefined||o.variant===variant));

test('the course is the same for a seed, in order, and stays on the cleared trail',()=>{
 for(const seed of [7,1234,424242]){
  const a=parkFeatures(seed),b=parkFeatures(seed);assert.deepEqual(a,b);
  assert.equal(a[0].type,'gate');assert.equal(a.at(-1).type,'gate');assert.equal(a.at(-1).z,PARK.finish);
  assert.ok(a.filter(o=>o.type==='rail').length>=3);assert.ok(a.filter(o=>o.type==='kicker').length>=8);
  for(let i=1;i<a.length;i++)assert.ok(a[i].z>a[i-1].z+18,'features are spaced out');
  for(const o of a){assert.ok(Math.abs(o.x-route(o.z,seed))<=2.6,'feature sits on the trail');assert.equal(o.radius,0)}
  // Every feature appears in exactly one chunk, and a park world carries them in place of trail markers.
  let total=0;for(let i=0;i<=Math.floor(PARK.finish/CHUNK);i++)total+=parkItems(i,seed,CHUNK).length;assert.equal(total,a.length);
 }
 const park=new Run(7,'board','park'),plain=new Run(7,'board','endless');
 const items=[...park.world.chunks.values()].flatMap(c=>c.items);
 assert.ok(items.some(o=>o.type==='gate'));assert.ok(!items.some(o=>o.type==='marker'));
 assert.ok(![...plain.world.chunks.values()].flatMap(c=>c.items).some(o=>['gate','kicker','rail'].includes(o.type)));
 assert.ok(generateChunk(3,7).items.some(o=>o.type==='marker'),'the shared generator is untouched');
});

test('feature shapes are smooth where the rider meets them',()=>{
 for(let v=0;v<3;v++){
  const k=KICKERS[v];assert.equal(kickerRise(v,-k.length),0);assert.ok(Math.abs(kickerRise(v,0)-k.lip)<1e-9);
  for(let z=-k.length;z<-.15;z+=.1)assert.ok(kickerRise(v,z+.1)>=kickerRise(v,z),'a kicker only climbs');
 }
 assert.ok(Math.abs(railRise(-RAIL.length/2-RAIL.ramp))<1e-9);assert.equal(railRise(0),RAIL.top);assert.equal(railRise(RAIL.length/2+.1),0);
 const o=first(7,'kicker',1);assert.equal(featureLift(o,o.x+9,o.z-2,7),0,'no lift beside the deck');
});

test('a kicker lifts the rider up its deck and launches from the lip; speed and a timed jump add height',()=>{
 const o=first(7,'kicker',2);
 const air=(speed,jump)=>{
  const r=approach(7,o,-KICKERS[2].length-3,speed);let top=0,lifted=0;
  const events=ride(r,6,r=>({jump:jump&&r.feature?.id===o.id&&r.featureZ>-2.5&&r.air===0}),(r,e)=>{top=Math.max(top,r.air);lifted=Math.max(lifted,r.lift);return e.includes('land')||e.includes('trick')});
  return {events,top,lifted,time:r.time};
 };
 const slow=air(14,false),fast=air(24,false),popped=air(24,true);
 assert.ok(slow.events.includes('launch'));assert.ok(!slow.events.includes('jump'));
 assert.ok(slow.lifted>1.2,'the rider climbs the deck before the lip');
 assert.ok(fast.top>slow.top+.8,'speed carries higher');
 assert.ok(popped.events.includes('pop'));assert.ok(popped.top>fast.top+.6,'a timed jump adds pop');
 assert.ok(slow.events.includes('land'),'a plain air lands without a trick');
});

test('spins, flips and grabs are named, paid and chained; the same trick twice pays less',()=>{
 const o=first(7,'kicker',2);
 const land=(input,r=approach(7,o,-KICKERS[2].length-2,26))=>{const events=ride(r,6,input,(r,e)=>e.includes('trick')||e.includes('bail')||e.includes('land'));return {r,events}};
 const spin=land(r=>({steer:r.air>0&&r.spin<Math.PI*2-.25?1:0}));
 assert.ok(spin.events.includes('trick'));assert.match(spin.r.lastTrickName,/^Frontside (360|540)$/);
 assert.equal(spin.r.score,spin.r.lastTrick);assert.equal(spin.r.chain,1.5);assert.equal(spin.r.tricks,1);
 {const r=approach(7,o,-KICKERS[2].length-2,26);let launched=null;ride(r,6,r=>({steer:r.air>0?1:0}),(r,e)=>{if(e.includes('launch'))launched=r.heading;return e.includes('trick')});assert.equal(r.heading,launched,'spinning does not bend the line of flight')}
 const flip=land(r=>({brake:r.air>0&&r.flip<Math.PI*2-.05,tuck:r.air>0&&r.airTime>.2&&r.airTime<.9}));
 assert.ok(flip.events.includes('trick'),flip.events.join());assert.equal(flip.r.lastTrickName,'Backflip · Indy');
 assert.ok(flip.r.lastTrick>spin.r.lastTrick*.6);
 // A second identical landing in the same run is worth 60% before the chain.
 const again=spin.r;again.x=o.x+Math.sin(o.rot)*(-KICKERS[2].length-2);again.z=o.z+Math.cos(o.rot)*(-KICKERS[2].length-2);again.heading=o.rot;again.speed=26;again.feature=null;
 const before=again.score,firstPoints=again.lastTrick,name=again.lastTrickName;
 ride(again,6,r=>({steer:r.air>0&&r.spin<Math.PI*2-.25?1:0}),(r,e)=>e.includes('trick'));
 assert.equal(again.lastTrickName,name);assert.equal(again.score-before,again.lastTrick);
 assert.ok(Math.abs(again.lastTrick-firstPoints*1.5*.6)<=2,'a stomped chain of 1.5 and a 60% repeat');
});

test('an unfinished flip is a bail: no points, the chain resets and the rider slows',()=>{
 const o=first(7,'kicker',0),r=approach(7,o,-KICKERS[0].length-2,14);r.chain=2.5;r.score=1000;
 const events=ride(r,6,r=>({brake:r.air>0&&r.airTime<.2}),(r,e)=>e.includes('bail')||e.includes('trick'));
 assert.ok(events.includes('bail'));assert.equal(r.score,1000);assert.equal(r.chain,1);assert.equal(r.bails,1);assert.ok(r.speed<10);assert.ok(r.recovery>0);
 assert.equal(r.crashed,false);assert.equal(r.lives,r.maxLives,'the park never spends chances');
});

test('a rail carries the rider along the log and pays by the metre',()=>{
 const o=first(7,'rail'),r=approach(7,o,-RAIL.length/2-RAIL.ramp-4,19);
 let on=0,off=null;
 const events=ride(r,6,()=>({}),(r,e)=>{if(r.grind){on++;const [lx]=local(o,r.x,r.z);assert.ok(Math.abs(lx)<1e-6,'held to the log');assert.ok(r.lift>.2)}if(e.includes('railoff')&&!off)off=local(o,r.x,r.z)[1];return e.includes('trick')});
 assert.ok(events.includes('grind'));assert.ok(events.includes('railoff'));assert.ok(on>40);assert.ok(off>=RAIL.length/2);
 assert.equal(r.lastTrickName,'Rail slide');assert.ok(r.lastTrick>=30+8*(RAIL.length-1));
 // Jumping off early ends the slide and keeps what was earned.
 const early=approach(7,o,-RAIL.length/2-RAIL.ramp-4,19);
 const hop=ride(early,6,r=>({jump:!!r.grind&&local(o,r.x,r.z)[1]>0}),(r,e)=>e.includes('trick'));
 assert.ok(hop.includes('jump'));assert.ok(!hop.includes('railoff'));assert.ok(early.lastTrick<r.lastTrick);
});

test('the run finishes under the arch, and trees only break the chain',()=>{
 const r=new Run(7,'board','park');r.z=PARK.finish-6;r.x=route(r.z,7);r.world.ensure(r.z);
 const events=ride(r,3,()=>({}),(r,e)=>e.includes('finish'));
 assert.ok(events.includes('finish'));assert.equal(r.finished,true);
 const hit=new Run(7,'board','park');hit.chain=2;hit.speed=20;
 const tree={id:'t',type:'tree',x:hit.x,z:hit.z+.06,y:0,scale:1,variant:0,rot:0,radius:.68};tree.y=-1e3;hit.world.nearby=()=>[tree];
 // A solid in the way: the rider is slowed like a Zen rider, never stopped.
 tree.y=-100;hit.tick(STEP,{});
 assert.equal(hit.crashed,false);assert.equal(hit.lives,hit.maxLives);
});

test('points and medals',()=>{
 assert.equal(trickName({}),'Clean air');assert.equal(trickName({spins:4,flips:2,grab:.5,rail:9}),'Rail slide · 720 · Double backflip · Grab');
 assert.ok(trickPoints({spins:4})>trickPoints({spins:2})*2,'bigger spins grow faster than their count');
 assert.ok(trickPoints({spins:2,flips:1})>trickPoints({spins:2})+trickPoints({flips:1}),'combining kinds pays a bonus');
 assert.equal(trickPoints({grab:.2}),0);
 assert.equal(medalFor(0),null);assert.equal(medalFor(3500),'bronze');assert.equal(medalFor(8000),'silver');assert.equal(medalFor(15000),'gold');
});
