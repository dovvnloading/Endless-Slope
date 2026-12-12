import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK,HALF,route,biome,height,alpineLake,creekDistance,surfaceWeights,snowLandform,graniteLandform} from '../src/world.js';
import {terrainSample} from '../src/terrain.js';
import {landscapeSample,landscape} from '../src/landscape.js';

const seeds=[1,17,45,1234,2147483646];
const joint=(x,z,seed)=>graniteLandform(x,z,seed)+snowLandform(x,z,seed);
function meshError(f,x,z,dx,dz){
 const x0=Math.floor(x/dx)*dx,z0=Math.floor(z/dz)*dz,u=(x-x0)/dx,v=(z-z0)/dz;
 const h=(a,b)=>f(x0+a,z0+b);
 const approx=v>=u?(1-v)*h(0,0)+(v-u)*h(0,dz)+u*h(dx,dz):(1-u)*h(0,0)+(u-v)*h(dx,0)+v*h(dx,dz);
 return Math.abs(f(x,z)-approx);
}

test('seeded geology is strongest in Granite Pass and remains broad, signed and bounded',()=>{
 const regions=Array.from({length:5},()=>({sum:0,count:0,min:0,max:0}));
 for(const seed of seeds)for(let cycle=0;cycle<2;cycle++)for(let r=0;r<5;r++){
  for(let z=cycle*3250+r*650+50;z<cycle*3250+r*650+470;z+=29)for(let x=-90;x<=90;x+=6){
   const h=graniteLandform(x,z,seed),region=regions[r];
   assert.equal(h,graniteLandform(x,z,seed));
   assert.ok(Number.isFinite(h)&&h>=-2.2&&h<=5.0);
   region.sum+=Math.abs(h);region.count++;region.min=Math.min(region.min,h);region.max=Math.max(region.max,h);
  }
 }
 const mean=r=>regions[r].sum/regions[r].count;
 assert.ok(regions[3].max>3&&regions[3].min<-1.2);
 assert.ok(mean(3)>mean(0)*1.7&&mean(3)>mean(1)*3,'Granite Pass should read as a distinct landform');
 assert.ok([-68,-52,52,68].some(x=>graniteLandform(x,2220,1)!==graniteLandform(x,2220,1234)));
});

test('rock relief leaves the established line, creek, lake apron and outer edge untouched',()=>{
 for(const seed of seeds){
  for(let z=-96;z<=6600;z+=29){
   for(const d of [-26.9,-12,0,12,26.9])assert.equal(graniteLandform(route(z,seed)+d,z,seed),0);
   for(let d=8;d<=34;d++){
    const x=route(z,seed)+d;
    if(creekDistance(x,z,seed)<=4)assert.equal(graniteLandform(x,z,seed),0);
   }
   for(const x of [-HALF-1,-HALF,HALF,HALF+1])assert.equal(graniteLandform(x,z,seed),0);
  }
  for(const cycle of [0,1,8]){
   const lake=alpineLake(cycle*3250+1500,seed);
   for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++)
    assert.equal(graniteLandform(lake.x+i*.2*lake.rx,lake.z+j*.2*lake.rz,seed),0);
  }
  for(const z of [650,1300,1950,2600,3250,6500,48000,480000])for(const x of [-90,-50,50,90]){
   assert.ok(Math.abs(graniteLandform(x,z-.00001,seed)-graniteLandform(x,z+.00001,seed))<.0001);
   assert.ok(Number.isFinite(height(x,z,seed)));
  }
 }
});

test('the combined forms agree with both physical and transition mesh resolutions',()=>{
 for(const seed of seeds)for(let z=-95;z<=6500;z+=23)for(let x=-HALF+1;x<HALF;x+=5){
  const rock=(x,z)=>graniteLandform(x,z,seed),both=(x,z)=>joint(x,z,seed);
  const gx=(rock(x+.25,z)-rock(x-.25,z))/.5,gz=(rock(x,z+.25)-rock(x,z-.25))/.5;
  assert.ok(Math.hypot(gx,gz)<.52,'no steep added fault faces');
  assert.ok(meshError(rock,x,z,2,2)<.085,'physical rock relief is well resolved');
  assert.ok(meshError(rock,x,z,6,4)<.45,'transition rock relief is well resolved');
  assert.ok(meshError(both,x,z,2,2)<.20,'combined physical relief is well resolved');
  assert.ok(meshError(both,x,z,6,4)<1.0,'combined transition relief is bounded');
 }
});

test('stone stays neutral and off the trail; frozen surfaces retain their ice signature',()=>{
 let exposed=0;
 for(const seed of seeds)for(let z=0;z<6500;z+=37)for(let x=-HALF;x<=HALF;x+=6){
  const v=terrainSample(x,z,seed),d=Math.abs(x-route(z,seed)),m=surfaceWeights(x,z,seed);
  assert.ok(v.every(Number.isFinite));
  assert.ok(Math.abs(Math.hypot(...v.slice(3,6))-1)<1e-6);
  assert.ok(v.slice(6).every(c=>c>=0&&c<=1));
  if(v[6]<.60){
   assert.ok(d>20&&v[8]-v[6]<.06,'dark granite cannot be classified as blue ice');
   if(biome(z)===3)exposed++;
  }
  if(m.ice>.99)assert.ok(v[8]-v[6]>.10,'full ice keeps its blue colour');
 }
 assert.ok(exposed>100,'Granite Pass contains visible rock faces');
});

test('foothill material and normal blend is continuous on both world edges',()=>{
 for(const seed of seeds)for(let z=0;z<=6500;z+=79)for(const sign of [-1,1]){
  const x=sign*HALF,a=landscapeSample(x,z,seed),b=landscapeSample(x+sign*.00001,z,seed);
  assert.deepEqual(a,terrainSample(x,z,seed));
  for(let i=1;i<9;i++)assert.ok(Math.abs(a[i]-b[i])<.0001,'outer edge position, normal or colour');
 }
});

test('the denser rear transition is world anchored and retains the scenery budget',()=>{
 for(const index of [0,1,34,35,1000]){
  const back=(index-2)*CHUNK,mesh=landscape(index,1234),rows=new Set();
  assert.ok(mesh.length/9<30000);
  for(let i=0;i<mesh.length;i+=9)if(Math.abs(mesh[i])<=HALF&&mesh[i+2]>=back-CHUNK&&mesh[i+2]<=back)rows.add(mesh[i+2]);
  for(let z=back-CHUNK;z<=back;z+=4)assert.ok(rows.has(z),'missing world-anchored transition row');
 }
});
