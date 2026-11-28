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
