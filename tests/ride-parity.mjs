// Replay the same inputs against a separate checkout of the published game.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

assert.ok(process.env.BASELINE_DIR,'Set BASELINE_DIR to the reference checkout');
const baseline=pathToFileURL(resolve(process.env.BASELINE_DIR,'src/world.js'));
const live=await import(baseline),candidate=await import('../src/world.js');
assert.notEqual(live.Run,candidate.Run,'The reference must be a separate checkout');
assert.equal(candidate.STEP,live.STEP);
const {parkFeatures,RAIL,KICKERS}=await import(new URL('./park.js',baseline));

// Leave rendering data (such as the track strips) out of this comparison.
const fields=`x z heading speed edge turn tuck air vy lift land distance score combo
 contacts collected nearMisses lives crashes crashed finished recovery recoverySteer cleanDistance
 spin spinVelocity flip switchRiding grab grabCurrent grabStyle grabHold grabHeld airTime
 takeoffQuality landingQuality railBalance railStyle railMetres railSlip chain chainTime
 bails tricks bestTrick lastTrick lastTrickDetail trickPreview parkStats`.split(/\s+/);
function state(r){
 return [...fields.map(key=>r[key]),r.feature?.id,r.grind?.id,r.drain()];
}
let ticks=0;
function replay(mode,gear,seconds,setup,input){
 const [a,b]=[live,candidate].map(({Run})=>new Run(7,gear,mode));
 for(const r of [a,b])setup?.(r);
 const events=new Set();
 for(let i=0;i<seconds/live.STEP&&!a.crashed&&!a.finished;i++){
  const controls=input(a,i);
  a.tick(live.STEP,{...controls});
  b.tick(live.STEP,{...controls});
  const expected=state(a);
  assert.deepEqual(state(b),expected,gear+' '+mode+' diverged at tick '+i);
  for(const event of expected.at(-1))events.add(event);
  ticks++;
 }
 console.log(gear,mode,[...events]);
 return events;
}
const course=parkFeatures(7);
function approach(type){
 const o=course.find(f=>f.type===type&&(type==='rail'||f.variant===2));
 const back=-2-(type==='rail'?RAIL.length/2+RAIL.ramp:KICKERS[o.variant].length);
 return r=>{
  r.world.ensure(o.z);r.heading=o.rot;r.speed=type==='rail'?19:23;
  r.x=o.x+Math.sin(o.rot)*back;r.z=o.z+Math.cos(o.rot)*back;
 };
}
for(const gear of ['ski','board']){
 for(const mode of ['endless','zen']){
  replay(mode,gear,12,null,(_,i)=>({
   steer:.79*Math.sin(i*.018),brake:i%480>380,tuck:i%480<180,jump:i%360===240
  }));
 }
 // Place a tree on the starting line, then let the rider recover on a clear trail.
 const recovery=replay('daily',gear,25,r=>{
  const tree={id:'tree',type:'tree',x:r.x,z:r.z+.06,y:live.height(r.x,r.z+.06,r.seed),scale:1,rot:0,radius:.68};
  r.world.nearby=()=>r.crashes?[]:[tree];
 },()=>({tuck:true}));
 assert.ok(recovery.has('stumble')&&recovery.has('recovered'));
 const rail=replay('park',gear,4,approach('rail'),r=>({tuck:!!r.grind}));
 assert.ok(rail.has('grind'));
 const air=replay('park',gear,4,approach('kicker'),r=>({
  steer:r.air>0&&r.airTime<.55?1:0,tuck:r.air>0&&r.vy>0
 }));
 assert.ok(air.has('launch'));
}
console.log('Identical gameplay across',ticks,'fixed steps');
