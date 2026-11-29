import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK,HALF,height} from '../src/world.js';
import {terrainSample} from '../src/terrain.js';
import {landscape,mountainHeight,distantTrees,distantPine} from '../src/landscape.js';

const edgeKey=(a,b)=>[a[0]+','+a[2],b[0]+','+b[2]].sort().join('|');

test('distant landscape is deterministic, finite, bounded and leaves physical terrain unobstructed',()=>{
 for(const [index,seed] of [[0,1234],[34,78],[35,1],[1000,2147483646]]){
  const mesh=landscape(index,seed),back=(index-2)*CHUNK,front=(index+4)*CHUNK;
  assert.deepEqual(mesh,landscape(index,seed));
  assert.ok(mesh.length>0&&mesh.length%27===0);
  assert.ok(mesh.length/9<30000,'distant mesh budget must not grow with descent distance');
  for(let i=0;i<mesh.length;i+=27){
   const a=mesh.subarray(i,i+9),b=mesh.subarray(i+9,i+18),c=mesh.subarray(i+18,i+27),triangle=[a,b,c];
   for(const v of triangle){
    assert.ok(Array.from(v).every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(...v.subarray(3,6))-1)<1e-5);
   }
   assert.ok(triangle.every(v=>v[0]<=-HALF)||triangle.every(v=>v[0]>=HALF)||triangle.every(v=>v[2]<=back)||triangle.every(v=>v[2]>=front),'scenery must not overlap the physical playing area');
   const area=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
   assert.ok(area<0,'stitched terrain must be an upward-facing heightfield, without vertical skirts');
  }
 }
});

test('every physical 2m edge joins one scenery triangle with exactly shared positions, normals and materials',()=>{
 // These two lake shores differ from an 8m interpolated boundary by more than
 // four metres; a fixed-depth skirt cannot reliably bridge either one.
 for(const [index,seed] of [[0,1234],[34,78],[35,1]]){
  const mesh=landscape(index,seed),back=(index-2)*CHUNK,front=(index+4)*CHUNK,edges=new Map();
  const boundary=v=>(Math.abs(v[0])===HALF&&v[2]>=back&&v[2]<=front)||((v[2]===back||v[2]===front)&&Math.abs(v[0])<=HALF);
  for(let i=0;i<mesh.length;i+=27){
   const triangle=[mesh.subarray(i,i+9),mesh.subarray(i+9,i+18),mesh.subarray(i+18,i+27)];
   for(let j=0;j<3;j++){
    const a=triangle[j],b=triangle[(j+1)%3];
    if(!boundary(a)||!boundary(b))continue;
    for(const v of [a,b])assert.deepEqual(Array.from(v),terrainSample(v[0],v[2],seed).map(Math.fround));
    const key=edgeKey(a,b);edges.set(key,(edges.get(key)||0)+1);
   }
  }
  for(let z=back;z<front;z+=2)for(const x of [-HALF,HALF])assert.equal(edges.get(edgeKey([x,0,z],[x,0,z+2])),1,'missing side stitch');
  for(let x=-HALF;x<HALF;x+=2)for(const z of [back,front])assert.equal(edges.get(edgeKey([x,0,z],[x+2,0,z])),1,'missing front/rear stitch');
 }
});

test('mountain extension meets the shared world and far forest storage stays bounded',()=>{
 for(const seed of [1,1234])for(const z of [0,1600,2200,48000])for(const x of [-HALF,0,HALF])assert.equal(mountainHeight(x,z,seed),height(x,z,seed));
 for(const index of [-2,0,34,68,1000]){
  const trees=distantTrees(index,1234);
  assert.deepEqual(trees,distantTrees(index,1234));
  assert.ok(trees.length%8===0&&trees.length/8<=7*48*12);
  for(let i=0;i<trees.length;i+=8){
   const t=trees.subarray(i,i+8);
   assert.ok(Array.from(t).every(Number.isFinite));
   assert.ok(Math.abs(t[0])<=HALF&&t[2]>=(index-9)*CHUNK&&t[2]<(index-2)*CHUNK);
   assert.ok(t[3]>0&&t[3]<3);assert.ok(Math.abs(Math.hypot(t[4],t[5])-1)<1e-5);
   assert.equal(t[7],0,'far silhouettes must not allocate wind animation state');
  }
 }
 const pine=distantPine();assert.ok(pine.length/9<100);assert.ok(pine.every(Number.isFinite));
});
