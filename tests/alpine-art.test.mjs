import assert from 'node:assert/strict';
import test from 'node:test';
import {spruce,boulder} from '../src/voxel-art.js';
import {createRiderParts} from '../src/rider.js';
function validate(mesh){
 assert.ok(mesh instanceof Float32Array&&mesh.length>0&&mesh.length%27===0);
 assert.ok(mesh.every(Number.isFinite));
 for(let i=0;i<mesh.length;i+=9){
  const length=Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5]);
  assert.ok(Math.abs(length-1)<.001,'mesh normals must be normalized');
 }
}
test('sculpted scenery is deterministic, bounded and cheaper at distance',()=>{
 for(let v=0;v<6;v++){
  const near=spruce(v),far=spruce(v,true);
  validate(near);validate(far);
  assert.deepEqual(near,spruce(v));
  assert.ok(far.length<near.length*.6);
  assert.ok(near.length/9<6000);
  for(let i=0;i<near.length;i+=9){
   assert.ok(Math.abs(near[i])<2.5&&Math.abs(near[i+2])<2.5);
   assert.ok(near[i+1]>-.2&&near[i+1]<6.4);
  }
 }
 for(let v=0;v<4;v++){const mesh=boulder(v);validate(mesh);assert.deepEqual(mesh,boulder(v))}
});
test('contoured gear and helmet remain finite and use sloped surfaces',()=>{
 const parts=createRiderParts();
 for(const key of ['board','skis','head']){
  const mesh=parts.get(key);validate(mesh);
  let sloped=false;
  for(let i=0;i<mesh.length;i+=9)if(Math.abs(mesh[i+4])>.05&&Math.abs(mesh[i+4])<.99)sloped=true;
  assert.ok(sloped,key+' must include curved or sloped surfaces');
 }
});
