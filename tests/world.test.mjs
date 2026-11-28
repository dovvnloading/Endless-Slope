import test from 'node:test';
import assert from 'node:assert/strict';
import {generateChunk,route,Run,STEP,height} from '../src/world.js';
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
