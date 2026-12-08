import assert from 'node:assert/strict';
import test from 'node:test';
import {WILD_TYPES,WILD_BUILDERS,wildSupport} from '../src/alpine-wilds.js';
import {createModels} from '../src/assets.js';
import {generateChunk,route,lakeAt,creekDistance,scenicGround,obstacleContact,CHUNK} from '../src/world.js';
import {planCamera} from '../src/camera.js';

test('six hand-directed wildlife and deadfall families have deterministic rich near meshes and bounded LODs',()=>{
 for(const [type,build] of Object.entries(WILD_BUILDERS))for(let v=0;v<2;v++){
  const near=build(v),far=build(v,true),spec=WILD_TYPES[type];
  assert.deepEqual(near,build(v),type+' must be deterministic');
  assert.notDeepEqual(near,build(1-v),type+' pose variant must differ');
  assert.ok(far.length<near.length*.72,type+' distance mesh should be cheaper');
  for(const mesh of [near,far]){
   assert.ok(mesh instanceof Float32Array&&mesh.length%27===0&&mesh.length>0);
   assert.ok(mesh.every(Number.isFinite),type+' contains non-finite data');
   assert.ok(mesh.length/9<30000,type+' vertex budget exceeded');
   const colours=new Set();let minY=Infinity,maxY=-Infinity;
   for(let i=0;i<mesh.length;i+=9){
    assert.ok(Math.abs(Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5])-1)<.002,type+' invalid normal');
    assert.ok(Math.hypot(mesh[i],mesh[i+2])<spec.extent+.08,type+' exceeds placement footprint');
    minY=Math.min(minY,mesh[i+1]);maxY=Math.max(maxY,mesh[i+1]);
    assert.ok(mesh[i+1]>-.45&&mesh[i+1]<spec.height+.16,type+' vertical bounds');
    for(let k=6;k<9;k++)assert.ok(mesh[i+k]>=0&&mesh[i+k]<=1,type+' material range');
    colours.add([mesh[i+6],mesh[i+7],mesh[i+8]].map(c=>Math.round(c*255)).join(','));
   }
   assert.ok(maxY-minY>.36,type+' collapsed silhouette');
   assert.ok(colours.size>24,type+' lacks material variation');
  }
 }
 const map=createModels();
 for(const type of Object.keys(WILD_TYPES))for(let v=0;v<2;v++){
  assert.ok(map.has(type+v));assert.ok(map.has(type+'LOD'+v));
 }
});

test('seeded ecology covers every family and stays outside corridor, water and refuge clearings',()=>{
 const counts=Object.fromEntries(Object.keys(WILD_TYPES).map(t=>[t,0]));
 let populated=0;
 for(const seed of [7,42,1234])for(let index=0;index<68;index++){
  const chunk=generateChunk(index,seed),wild=chunk.items.filter(o=>WILD_TYPES[o.type]);
  assert.ok(wild.length<=4);assert.ok(wild.filter(o=>!o.radius).length<=1);
  assert.equal(new Set(wild.map(o=>o.type)).size,wild.length,'repeated family in one chunk');
  assert.deepEqual(wild,generateChunk(index,seed).items.filter(o=>WILD_TYPES[o.type]));
  if(wild.length)populated++;
  for(const o of wild){
   const spec=WILD_TYPES[o.type],extent=spec.extent*o.scale;
   counts[o.type]++;
   assert.equal(o.radius,spec.radius*o.scale);
   if(!o.radius)assert.ok(Math.abs(o.x-route(o.z,seed))<=9.1+extent+3.81,'wildlife must stay in the visible shoulder band');
   assert.ok(Math.abs(o.x-route(o.z,seed))-extent>=9);
   assert.ok(lakeAt(o.x,o.z,seed)<=.08);
   assert.ok(creekDistance(o.x,o.z,seed)>=2.5+extent);
   assert.ok(o.z>=index*CHUNK+7&&o.z< (index+1)*CHUNK-7);
   if(!o.radius||o.type==='branch'||o.type==='rootplate'){
    const c=Math.cos(o.rot),s=Math.sin(o.rot),ground=wildSupport(o.type,o.variant).map(([x,z])=>scenicGround(o.x+(x*c+z*s)*o.scale,o.z+(-x*s+z*c)*o.scale,seed));
    assert.ok(Math.abs(o.y-Math.min(...ground)-(!o.radius?.008:.025)*o.scale)<1e-8,'model not seated on rendered grid');
    assert.ok(Math.max(...ground)-Math.min(...ground)<=(!o.radius?.115:.23));
   }
   for(const b of chunk.items.filter(b=>b.id!==o.id&&WILD_TYPES[b.type]))assert.ok(Math.hypot(b.x-o.x,b.z-o.z)>=extent+WILD_TYPES[b.type].extent*b.scale);
   for(const b of chunk.items.filter(b=>b.type==='cabin'))assert.ok(Math.hypot(b.x-o.x,b.z-o.z)>=7.5+extent);
  }
 }
 assert.ok(populated>130,'ecology too sparse');
 for(const [type,count] of Object.entries(counts))assert.ok(count>8,type+' too rare: '+count);
 assert.ok(counts.sapling<.32*Object.values(counts).reduce((a,b)=>a+b,0),'saplings dominate the ecology');
 assert.ok(counts.fox>25&&counts.hare>25,'wildlife too rare');
});

test('solid wood uses narrow rotated contact and wildlife remains scenery',()=>{
 const branch={type:'branch',x:0,z:0,y:0,scale:1,rot:Math.PI/2,radius:WILD_TYPES.branch.radius};
 assert.ok(obstacleContact(branch,1.2,0).distance<0);
 assert.ok(obstacleContact(branch,0,1.2).distance>.36);
 assert.equal(obstacleContact(branch,0,0).height,WILD_TYPES.branch.height);
 for(const type of ['snag','sapling','rootplate']){
  const o={type,x:0,z:0,y:0,scale:1,rot:0,radius:WILD_TYPES[type].radius};
  assert.ok(obstacleContact(o,0,0).distance<0);
  assert.equal(obstacleContact(o,0,0).height,WILD_TYPES[type].height);
 }
 for(const type of ['fox','hare'])assert.equal(WILD_TYPES[type].radius,0);
});

// A dense world can still look empty if all its new props sit off-screen.
test('inner-shoulder scenery can be seen from the narrow Classic mobile camera',()=>{
 let wood=0,visible=0;
 for(const seed of [7,42,1234])for(let index=0;index<68;index++)for(const o of generateChunk(index,seed).items){
  const art=WILD_TYPES[o.type];if(!art?.radius)continue;wood++;
  for(let dz=-35;dz<=35;dz+=5){
   const z=o.z+dz,x=route(z,seed),m=planCamera(null,{x,z,seed,speed:15},0,390/844,null,{view:'classic'}).vp;
   const px=o.x,py=o.y+art.height*o.scale*.5,pz=o.z,w=m[3]*px+m[7]*py+m[11]*pz+m[15];
   if(w>0&&Math.abs((m[0]*px+m[4]*py+m[8]*pz+m[12])/w)<.96&&Math.abs((m[1]*px+m[5]*py+m[9]*pz+m[13])/w)<.96){visible++;break}
  }
 }
 assert.ok(visible/wood>.25,'wood landmarks are mostly invisible on a centered mobile ride');
});
