import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK,HALF,route,biome,height,alpineLake,creekDistance,snowLandform} from '../src/world.js';
import {terrain,terrainSample} from '../src/terrain.js';

const seeds=[1,17,45,1234,2147483646];

test('wind deposition is seeded, varied across all regions, and bounded',()=>{
 const ranges=Array.from({length:5},()=>({min:0,max:0}));
 for(const seed of seeds)for(let z=-96;z<=6600;z+=31)for(let x=-HALF;x<=HALF;x+=6){
  const h=snowLandform(x,z,seed),range=ranges[biome(z)];
  assert.equal(h,snowLandform(x,z,seed));
  assert.ok(Number.isFinite(h)&&h>=-1.2&&h<=4.7,'bounded snow relief');
  range.min=Math.min(range.min,h);range.max=Math.max(range.max,h);
 }
 for(const range of ranges){
  assert.ok(range.max>1.5,'each region has substantial deposition');
  assert.ok(range.min<-.15,'each region has scoured hollows');
 }
});

test('the original riding line, creek, lake apron and world edges receive no relief',()=>{
 for(const seed of seeds){
  for(let z=-96;z<=6600;z+=23){
   for(const d of [-18.9,-12,0,12,18.9])assert.equal(snowLandform(route(z,seed)+d,z,seed),0);
   for(let d=8;d<=32;d++){
    const x=route(z,seed)+d;
    if(creekDistance(x,z,seed)<=4)assert.equal(snowLandform(x,z,seed),0);
   }
   for(const x of [-HALF-1,-HALF,HALF,HALF+1])assert.equal(snowLandform(x,z,seed),0);
   for(const x of [-HALF+.01,HALF-.01])assert.ok(Math.abs(snowLandform(x,z,seed))<.0001);
  }
  for(const cycle of [0,1,8]){
   const lake=alpineLake(cycle*3250+1500,seed);
   for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++)
    assert.equal(snowLandform(lake.x+i*.2*lake.rx,lake.z+j*.2*lake.rz,seed),0);
  }
 }
});

test('deposition varies smoothly enough for the two metre physical mesh',()=>{
 for(const seed of seeds)for(let z=-95;z<=6500;z+=17)for(let x=-HALF+1;x<HALF;x+=5){
  const h=(dx,dz)=>snowLandform(x+dx,z+dz,seed);
  const gx=(h(.25,0)-h(-.25,0))/.5,gz=(h(0,.25)-h(0,-.25))/.5;
  assert.ok(Math.hypot(gx,gz)<.75,'no sharp added banks');
  const x0=2*Math.floor(x/2),z0=2*Math.floor(z/2),u=(x-x0)/2,v=(z-z0)/2;
  const at=(dx,dz)=>snowLandform(x0+dx,z0+dz,seed);
  const mesh=v>=u?(1-v)*at(0,0)+(v-u)*at(0,2)+u*at(2,2):(1-u)*at(0,0)+(u-v)*at(2,0)+v*at(2,2);
  assert.ok(Math.abs(h(0,0)-mesh)<.18,'added geometry agrees with the heightfield');
 }
});

test('relief, normals and colour share the same deterministic chunk seam',()=>{
 const seed=1234;
 for(const index of [5,20,45,63]){
  const z=(index+1)*CHUNK;
  const seam=mesh=>{
   const out=new Map();
   for(let i=0;i<mesh.length;i+=9)if(mesh[i+2]===z)out.set(mesh[i],Array.from(mesh.subarray(i,i+9)));
   return out;
  };
  const a=seam(terrain(index,seed)),b=seam(terrain(index+1,seed));
  assert.equal(a.size,97);assert.deepEqual([...a],[...b]);
  for(const [x,sample] of a){
   const exact=terrainSample(x,z,seed);
   assert.equal(sample[1],Math.fround(height(x,z,seed)));
   assert.deepEqual(sample,exact.map(Math.fround));
  }
 }
});
