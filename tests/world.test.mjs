import test from 'node:test';
import assert from 'node:assert/strict';
import {generateChunk,route,Run,STEP,height,obstacleContact} from '../src/world.js';
test('deterministic chunks and obstacle-free center corridor',()=>{
 for(let seed=1;seed<=8;seed++)for(let i=-2;i<40;i++){
  const c=generateChunk(i,seed);assert.deepEqual(c,generateChunk(i,seed));
  for(const o of c.items){assert.ok(Number.isFinite(o.y));if(o.radius)assert.ok(Math.abs(o.x-route(o.z,seed))-o.radius>8)}
 }
});
test('continuous height and finite simulation',()=>{assert.ok(Math.abs(height(1,48-1e-6,8)-height(1,48+1e-6,8))<1e-4);const r=new Run(8,'ski','zen');for(let i=0;i<120*180;i++){const target=route(r.z+12,r.seed);r.tick(STEP,{steer:Math.max(-.8,Math.min(.8,(target-r.x)*.13)),tuck:true,jump:i%480===0});r.drain();assert.ok(r.world.chunks.size<=6);assert.ok(r.tracks.length<=720)}assert.ok(r.distance>1000);assert.ok(Number.isFinite(r.score))});
test('braking, jumping and reset',()=>{let a=new Run(4,'ski','zen'),b=new Run(4,'ski','zen');for(let i=0;i<120;i++){a.tick(STEP,{brake:true});b.tick(STEP,{tuck:true})}assert.ok(a.speed<b.speed);b.tick(STEP,{jump:true});assert.ok(b.air>0);const c=new Run(4);assert.equal(c.score,0);assert.equal(c.distance,0)});

test('world regions, landscape bounds and model references',async()=>{
 const {REGIONS,biome,biomeBlend,surface}=await import('../src/world.js');
 const {createModels}=await import('../src/assets.js');
 const models=createModels();assert.equal(REGIONS.length,5);
 for(const [key,vertices] of models){assert.ok(vertices instanceof Float32Array,key);assert.ok(vertices.length>0&&vertices.length%27===0,key);assert.ok(vertices.every(Number.isFinite),key)}
 for(let seed=1;seed<=12;seed++)for(const k of [-2,0,13,27,40,54,70,100]){
  const c=generateChunk(k,seed);for(const o of c.items){assert.ok(models.has(o.type+o.variant),o.type+o.variant);if(o.radius)assert.ok(Math.abs(o.x-route(o.z,seed))-o.radius>8)}
  assert.ok(REGIONS[biome(k*48)]);assert.ok(biomeBlend(k*48).t>=0&&biomeBlend(k*48).t<=1);assert.ok(['packed','powder','ice'].includes(surface(0,k*48,seed)));
 }
});
test('air tricks award additional score',()=>{const r=new Run(18,'board','zen');r.tick(STEP,{jump:true,steer:1});let trick=false;for(let i=0;i<240;i++){r.tick(STEP,{steer:1});if(r.drain().includes('trick'))trick=true}assert.ok(trick);assert.ok(r.lastTrick>0)});

test('articulated rig and snow stamp strips remain finite',async()=>{
 const {createRiderParts,poseRider}=await import('../src/rider.js');
 const {trackVertices}=await import('../src/tracks.js');const parts=createRiderParts();
 for(const gear of ['ski','board']){
  const r=new Run(45,gear,'zen');for(let i=0;i<240;i++){r.tick(STEP,{steer:Math.sin(i*.05),tuck:i%100<50,jump:i===100});for(const part of poseRider(r)){assert.ok(parts.has(part.key));assert.equal(part.matrix.length,9);assert.ok([...part.matrix,...part.offset].every(Number.isFinite))}}
  const verts=trackVertices(r.tracks,gear,[r.x-39,r.z-39]);assert.ok(verts.length>0&&verts.length%24===0);assert.ok(verts.every(Number.isFinite));
 }
});

test('meshes have matching adjacent chunk boundary positions and normals',async()=>{
 const {terrain}=await import('../src/terrain.js');
 const a=terrain(0,42),b=terrain(1,42);const collect=(arr,z)=>{const m=new Map();for(let i=0;i<arr.length;i+=9)if(Math.abs(arr[i+2]-z)<1e-5)m.set(arr[i],Array.from(arr.subarray(i,i+9)));return m};
 const left=collect(a,48),right=collect(b,48);assert.equal(left.size,97);assert.deepEqual(left,right);
});
test('worker prefetch ignores stale generation messages and stays bounded',async()=>{
 const {ChunkStream}=await import('../src/chunk-stream.js');const sent=[];const w={postMessage(d){sent.push(d)},terminate(){}};const s=new ChunkStream(()=>w);s.reset(5);s.prepare(0,new Map());assert.ok(s.pending.size<=6);
 const old=sent[0];s.reset(6);s.prepare(0,new Map());s.receive({...old,chunk:{index:old.index},mesh:new Float32Array(9)});assert.equal(s.ready.size,0);
 const current=sent.find(x=>x.seed===6);s.receive({...current,chunk:{index:current.index},mesh:new Float32Array(9)});assert.equal(s.ready.size,1);assert.ok(s.take(current.index).mesh);assert.equal(s.hits,1);
});

test('daily seed is reproducible and records preserve best runs',async()=>{
 const {dailyKey,seedForDay,challengeRecord,parseSharedSeed}=await import('../src/challenge.js');
 const day=dailyKey(new Date('2026-11-28T23:59:59Z'));assert.equal(day,'2026-11-28');assert.equal(seedForDay(day),seedForDay(day));assert.notEqual(seedForDay(day),seedForDay('2026-11-29'));
 const first=challengeRecord({},day,{distance:100,score:50,gear:'ski'});assert.ok(first.best);const second=challengeRecord(first.records,day,{distance:99,score:1000,gear:'board'});assert.equal(second.best,false);assert.equal(second.records[day].distance,100);assert.equal(parseSharedSeed('1234'),1234);assert.equal(parseSharedSeed('-2'),null);
});

test('starter clearing gives both gear types time to learn the controls',()=>{
 for(const gear of ['ski','board'])for(let seed=1;seed<=64;seed++){
  const r=new Run(seed,gear);
  for(let i=0;i<120*5;i++){r.tick(STEP,{});r.drain()}
  assert.equal(r.crashed,false,'immediate spawn collision: '+gear+' seed '+seed);
  assert.equal(r.crashes,0,'the starter glade must not spend composure');
  assert.equal(r.lives,3);
  assert.ok(r.distance>45,'the clearing must still be a moving descent');
 }
});

test('log and cabin collision follows the rendered rotation and solid footprint',()=>{
 const log={type:'log',x:0,z:0,scale:1,rot:0,radius:2.16};
 assert.ok(obstacleContact(log,1,0).distance>.36,'passing beside a thin log should be safe');
 assert.ok(obstacleContact(log,0,1.5).distance<0,'the solid log must still collide');
 const rotated={...log,rot:Math.PI/2};
 assert.ok(obstacleContact(rotated,1.5,0).distance<0);
 assert.ok(obstacleContact(rotated,0,1).distance>.36);
 const cabin={type:'cabin',x:0,z:0,scale:1,rot:0,radius:3};
 assert.ok(obstacleContact(cabin,0,2.5).distance>.36,'the old circular cabin boundary was too wide');
 assert.ok(obstacleContact(cabin,0,1.9).distance<0);
});

function obstacleRun(type,scale=1,mode='endless'){
 const r=new Run(12,'board',mode);r.x=0;r.z=20;
 const o={id:'0:test',type,x:0,z:20.06,y:height(0,20.06,12),scale,rot:0,variant:0,radius:scale*(type==='log'?2.16:type==='stump'?.43:.79)};
 r.world.nearby=()=>[o];return {r,o};
}
test('jump clearance respects obstacle height and scale; Zen resolves overlap',()=>{
 const small=obstacleRun('stump',.7);small.r.air=.8;small.r.tick(STEP);assert.equal(small.r.crashed,false);
 const large=obstacleRun('rock',1.8);large.r.air=1.1;large.r.tick(STEP);assert.equal(large.r.lives,2,'large boulders cannot be jumped through');
 const grounded=obstacleRun('log');grounded.r.tick(STEP);assert.equal(grounded.r.lives,2);
 const zen=obstacleRun('log',1,'zen');zen.r.tick(STEP);assert.equal(zen.r.crashed,false);
 assert.ok(obstacleContact(zen.o,zen.r.x,zen.r.z).distance>=.36,'Zen should move the rider out of the solid footprint');
});

test('releasing tuck slows the rider smoothly instead of snapping to cruise speed',()=>{
 const r=new Run(1,'board','zen');r.speed=29;r.tick(STEP,{});
 assert.ok(r.speed>28.5&&r.speed<29);
 for(let i=0;i<120;i++)r.tick(STEP,{});
 assert.ok(r.speed<26&&r.speed>20);
});

test('long descents stay traversable and bounded across regions and chunk boundaries',()=>{
 for(const gear of ['ski','board'])for(const seed of [1,1234,2147483646]){
  const r=new Run(seed,gear);
  for(let i=0;i<120*240;i++){
   r.tick(STEP,{steer:Math.max(-.8,Math.min(.8,(route(r.z+12,r.seed)-r.x)*.13))});r.drain();
   if(r.crashed)assert.fail('center route became impassable: '+gear+' seed '+seed+' at '+r.z);
  }
  assert.ok(r.distance>4000);assert.ok(Number.isFinite(r.score));
  assert.equal(r.crashes,0,'following the center route must not consume composure');
  assert.equal(r.lives,3);
  assert.ok(r.world.chunks.size<=6);assert.ok(r.tracks.length<=720);assert.ok(r.collected.size<=240);
 }
});

test('daily records recover from malformed storage and compare displayed units',async()=>{
 const {normalizeRecords,challengeRecord}=await import('../src/challenge.js');
 const day='2026-11-28',good={distance:100,score:50,gear:'ski'};
 assert.deepEqual(normalizeRecords(null),{});assert.deepEqual(normalizeRecords('bad'),{});assert.deepEqual(normalizeRecords([good]),{});
 const records=normalizeRecords({[day]:good,'2026-11-29':{distance:NaN,score:10},'2026-11-30':{distance:10,score:Infinity},'2026-02-30':good,unexpected:good});
 assert.deepEqual(records,{[day]:good});
 const equal=challengeRecord(records,day,{distance:100.2,score:50.2,gear:'board'});
 assert.equal(equal.best,false);assert.deepEqual(equal.records[day],good);
 const improved=challengeRecord(records,day,{distance:100.4,score:51.2,gear:'board'});
 assert.equal(improved.best,true);assert.equal(improved.records[day].score,51);
 assert.equal(challengeRecord(records,day,{distance:Infinity,score:100,gear:'ski'}).best,false);
 const many={};for(let i=1;i<=60;i++){const d=new Date(Date.UTC(2026,8,i)).toISOString().slice(0,10);many[d]=good}
 const retained=normalizeRecords(many);assert.equal(Object.keys(retained).length,35);
 assert.equal(Object.keys(retained).sort().at(-1),'2026-10-30');
});

test('camera keeps terrain visible at world edges and preserves frozen photo framing',async()=>{
 const {planCamera}=await import('../src/renderer.js');
 for(const aspect of [.2,390/844,1000/650,3440/1440,5])for(const x of [-90,0,90]){
  const target={x,z:500};const view=planCamera(null,target,0,aspect);
  assert.equal(view.x,x);assert.equal(view.z,500,'first frame centers immediately');
  assert.ok(view.lookX-view.halfWidth>=-95-1e-6);assert.ok(view.lookX+view.halfWidth<=95+1e-6);
  assert.ok(Math.abs(x-view.lookX)<view.halfWidth,'rider remains in view while playing');
  for(const panX of [-12,12])for(const zoom of [.82,1.65]){
   const photo=planCamera(view,target,0,aspect,{panX,panZ:12,zoom});
   assert.ok(photo.lookX-photo.halfWidth>=-95-1e-6);assert.ok(photo.lookX+photo.halfWidth<=95+1e-6);
  }
 }
 const moving=planCamera({x:0,z:0},{x:5,z:15},1/60,1000/650);
 const frozen=planCamera(moving,{x:5,z:15},0,1000/650,{panX:2,panZ:3,zoom:1.2});
 for(let i=0;i<60;i++)assert.deepEqual(planCamera(frozen,{x:5,z:15},0,1000/650,{panX:2,panZ:3,zoom:1.2}),frozen);
 assert.equal(frozen.lookX,frozen.x+2);assert.equal(frozen.lookZ,frozen.z+8.8+3);
});
