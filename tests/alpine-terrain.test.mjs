import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK,route,height,corridor,surfaceWeights,alpineLake,lakeAt,generateChunk} from '../src/world.js';
import {terrain} from '../src/terrain.js';

test('glacial lakes have level frozen cores, clear shores and a protected riding line',()=>{
 for(const seed of [1,45,1234,2147483646])for(const cycle of [0,1,8]){
  const lake=alpineLake(cycle*3250+1500,seed);
  assert.deepEqual(lake,alpineLake(lake.z,seed));
  const water=height(lake.x,lake.z,seed);
  for(const dx of [-4,0,4])for(const dz of [-4,0,4]){
   assert.equal(lakeAt(lake.x+dx,lake.z+dz,seed),1);
   assert.equal(surfaceWeights(lake.x+dx,lake.z+dz,seed).ice,1);
   assert.ok(Math.abs(height(lake.x+dx,lake.z+dz,seed)-water)<1e-9,'ice must form a level surface');
  }
  for(let z=lake.z-lake.rz-8;z<lake.z+lake.rz+8;z+=4){
   for(const offset of [-12,0,12])assert.ok(lakeAt(route(z,seed)+offset,z,seed)<1e-12);
  }
  assert.equal(lakeAt(lake.x+lake.rx*2,lake.z,seed),0);
  assert.equal(lakeAt(lake.x,lake.z+lake.rz*2,seed),0);
  for(let k=Math.floor((lake.z-lake.rz)/CHUNK);k<=Math.floor((lake.z+lake.rz)/CHUNK);k++){
   for(const item of generateChunk(k,seed).items)assert.ok(lakeAt(item.x,item.z,seed)<=.08,'props must not grow out of lake ice');
  }
 }
});

test('regional shoulders and surfaces join continuously while the trail keeps gentle grades',()=>{
 for(const seed of [1,1234,2147483646]){
  for(let edge=650;edge<=6500;edge+=650)for(const x of [-90,-45,0,45,90]){
   const a=edge-.00001,b=edge+.00001;
   assert.ok(Math.abs(height(x,a,seed)-height(x,b,seed))<.001,'height seam at '+edge);
   assert.ok(Math.abs(corridor(a,seed)-corridor(b,seed))<.001,'clearing seam at '+edge);
   const ma=surfaceWeights(x,a,seed),mb=surfaceWeights(x,b,seed);
   for(const material of ['ice','powder'])assert.ok(Math.abs(ma[material]-mb[material])<.001,'material seam at '+edge);
  }
  for(let z=0;z<6500;z+=17)for(const offset of [-7,0,7]){
   const x=route(z,seed)+offset;
   const grade=(height(x,z-.25,seed)-height(x,z+.25,seed))/.5;
   assert.ok(Number.isFinite(grade)&&Math.abs(grade)<.5,'scenic ridges must stay outside the trail');
  }
 }
});

test('lake ice stays level while its snowy apron avoids cliff-like shore gradients',()=>{
 // Include the old submerged-camera lake and the largest measured shoreline
 // gradient. Test the physical heightfield, not just its material mask.
 for(const seed of [1,16,25,56,78,99,1234]){
  const lake=alpineLake(1500,seed);let iceSamples=0,shoreSamples=0;
  for(let dx=-lake.rx*2.4;dx<=lake.rx*2.4;dx+=4)for(let dz=-lake.rz*2.4;dz<=lake.rz*2.4;dz+=6){
   const x=lake.x+dx,z=lake.z+dz;
   const gx=(height(x+.25,z,seed)-height(x-.25,z,seed))/.5;
   const gz=(height(x,z+.25,seed)-height(x,z-.25,seed))/.5;
   const grade=Math.hypot(gx,gz);
   assert.ok(Number.isFinite(grade)&&grade<1.5,'shore must not create a cliff: seed '+seed);
   if(lakeAt(x,z,seed)>.05){
    iceSamples++;
    assert.ok(grade<.10,'visible lake ice must stay on its level shelf');
   }else shoreSamples++;
  }
  assert.ok(iceSamples>10&&shoreSamples>100,'sample both ice and the broad snow apron');
 }
});

test('frozen basin meshes share exact chunk seams and retain normalized terrain normals',()=>{
 const seed=1234,lake=alpineLake(1500,seed),index=Math.floor(lake.z/CHUNK),edge=(index+1)*CHUNK;
 const collect=mesh=>{
  const seam=new Map();
  for(let i=0;i<mesh.length;i+=9){
   assert.ok(Array.from(mesh.subarray(i,i+9)).every(Number.isFinite));
   assert.ok(Math.abs(Math.hypot(...mesh.subarray(i+3,i+6))-1)<1e-5);
   if(mesh[i+2]===edge)seam.set(mesh[i],Array.from(mesh.subarray(i,i+9)));
  }
  return seam;
 };
 const a=collect(terrain(index,seed)),b=collect(terrain(index+1,seed));
 assert.equal(a.size,97);assert.deepEqual(a,b);
});

test('meadows open the forest and granite exposure stays off the riding corridor',()=>{
 let forest=0,meadow=0,forestWidth=0,meadowWidth=0;
 for(const seed of [1,45,1234])for(let i=0;i<4;i++){
  const a=200+i*48,b=850+i*48;
  forest+=generateChunk(Math.floor(a/CHUNK),seed).items.filter(o=>o.type==='tree').length;
  meadow+=generateChunk(Math.floor(b/CHUNK),seed).items.filter(o=>o.type==='tree').length;
  forestWidth+=corridor(a,seed);meadowWidth+=corridor(b,seed);
 }
 assert.ok(meadow<forest*.45,'meadows need a visibly open tree canopy');
 assert.ok(meadowWidth>forestWidth*1.5,'the broad powder line must be wider than the pine trail');
 const mesh=terrain(46,1234);let exposed=0;
 for(let i=0;i<mesh.length;i+=9)if(mesh[i+6]<.60){
  exposed++;
  assert.ok(Math.abs(mesh[i]-route(mesh[i+2],1234))>20,'exposed granite must stay off the riding line');
  assert.ok(mesh[i+8]-mesh[i+6]<.06,'granite must not share the blue ice material');
 }
 assert.ok(exposed>100,'Granite Pass should expose rock on its steep shoulders');
});
