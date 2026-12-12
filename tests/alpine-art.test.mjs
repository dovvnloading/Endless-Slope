import assert from 'node:assert/strict';
import test from 'node:test';
import {spruce,boulder} from '../src/scenery.js';
import {createRiderParts,poseRider,poseWalking} from '../src/rider.js';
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

test('rider meshes and joints stay valid in boots, on skis and on a board',()=>{
 const parts=createRiderParts(),female=createRiderParts({rider:'female'});
 for(const model of [parts,female])for(const mesh of model.values())validate(mesh);
 assert.deepEqual([...parts.keys()],[...female.keys()]);
 for(const gear of ['ski','board'])for(const edge of [-.9,0,.9]){
  const pose=poseRider({edge,gear,air:0,time:.55,tuck:.87,land:0});
  const feet=pose.filter(p=>p.key==='boot'),hips=pose.filter(p=>p.key==='thigh').map(p=>p.offset.map((value,i)=>value+.43*p.matrix[3+i]));
  const axis=gear==='ski'?0:2;
  for(let k=0;k<2;k++){
   assert.ok((feet[k].offset[axis]-feet[1-k].offset[axis])*(hips[k][axis]-hips[1-k][axis])>0,'left and right legs uncrossed');
  }
 }
 for(const at of ['cat','fire','mug']){
  const pose=poseWalking({speed:0,phase:0},.6,false,{at,amount:1});
  assert.equal(pose.filter(p=>p.key==='boot'&&p.offset[1]<.005).length,2);
  assert.ok(pose.every(p=>parts.has(p.key)&&[...p.matrix,...p.offset].every(Number.isFinite)));
 }
});
