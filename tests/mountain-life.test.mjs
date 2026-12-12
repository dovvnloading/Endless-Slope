import test from 'node:test';
import assert from 'node:assert/strict';
import {restStop,wayBoard,bootPrint,mountainGuest,mountainGuests,mountainTracks,LIFE_TYPES} from '../src/mountain-life.js';
import {generateChunk,route,creekDistance,lakeAt,scenicGround,CHUNK} from '../src/world.js';
import {trackVertices} from '../src/tracks.js';
import {planCamera} from '../src/camera.js';

function checkMesh(mesh,budget){
 assert.ok(mesh instanceof Float32Array&&mesh.length%27===0&&mesh.length>0);
 assert.ok(mesh.length/9<=budget,'bounded startup and render budget');
 for(let i=0;i<mesh.length;i+=9){
  for(let k=0;k<9;k++)assert.ok(Number.isFinite(mesh[i+k]));
  assert.ok(Math.abs(Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5])-1)<.002,'unit normals');
  for(let k=6;k<9;k++)assert.ok(mesh[i+k]>=0&&mesh[i+k]<=1,'physical albedo');
 }
}
test('rest-stop joinery, route maps and guest silhouettes have deterministic bounded meshes',()=>{
 for(let v=0;v<2;v++){
  const near=restStop(v),far=restStop(v,true);checkMesh(near,30000);checkMesh(far,16000);
  assert.ok(far.length<near.length*.57);assert.deepEqual(restStop(v),near);
  assert.notDeepEqual(near,restStop(1-v));
  for(let i=0;i<near.length;i+=9)assert.ok(Math.hypot(near[i],near[i+2])<LIFE_TYPES.rest.extent);
  checkMesh(mountainGuest(v),18000);assert.deepEqual(mountainGuest(v),mountainGuest(v));
 }
 checkMesh(wayBoard(),9000);checkMesh(wayBoard(true),5000);checkMesh(bootPrint(),400);
});
test('human landmarks are reproducible, sparse and clear of the riding line and water',()=>{
 const counts={rest:0,wayboard:0,bootprint:0};let visible=0,landmarks=0;
 for(const seed of [7,42,1234])for(let index=0;index<68;index++){
  const items=generateChunk(index,seed).items,life=items.filter(o=>LIFE_TYPES[o.type]);
  assert.ok(life.length<=17);assert.deepEqual(life,generateChunk(index,seed).items.filter(o=>LIFE_TYPES[o.type]));
  for(const o of life){
   counts[o.type]++;assert.equal(o.radius,0);assert.ok(Object.values(o).filter(v=>typeof v==='number').every(Number.isFinite));
   assert.ok(lakeAt(o.x,o.z,seed)<=.01);assert.ok(Math.abs(o.x-route(o.z,seed))>8.5);
   if(o.type==='bootprint'){assert.ok(Math.abs(o.y-scenicGround(o.x,o.z,seed)-.012)<1e-9);continue;}
   assert.ok(creekDistance(o.x,o.z,seed)>(o.type==='rest'?6.1:3.5));
   assert.ok(o.z>=index*CHUNK&&o.z<(index+1)*CHUNK);
   if(o.type==='rest'){
    const lx=o.variant?2.08:2.14,lz=o.variant?.2:-.25,c=Math.cos(o.rot),s=Math.sin(o.rot),x=o.x+lx*c+lz*s,z=o.z-lx*s+lz*c;
    assert.ok(o.y-.57<=scenicGround(x,z,seed),'parked skis or sled cradle must penetrate the actual snow, never float over a hollow');
   }
   for(const obstacle of items.filter(a=>a.radius))assert.ok(Math.hypot(o.x-obstacle.x,o.z-obstacle.z)>obstacle.radius+(o.type==='rest'?3.4:.8),'no scenery inside obstacles');
   landmarks++;
   // A sign or seat must enter the default mobile view at some point in an
   // ordinary centered descent, not only in a deliberately panned photograph.
   for(let dz=-30;dz<=30;dz+=5){
    const z=o.z+dz,m=planCamera(null,{x:route(z,seed),z,seed,speed:15},0,390/844,null,{view:'classic'}).vp,py=o.y+1.2,w=m[3]*o.x+m[7]*py+m[11]*o.z+m[15];
    if(w>0&&Math.abs((m[0]*o.x+m[4]*py+m[8]*o.z+m[12])/w)<1&&Math.abs((m[1]*o.x+m[5]*py+m[9]*o.z+m[13])/w)<1){visible++;break;}
   }
  }
 }
 assert.ok(counts.rest>=14,'furnished lay-bys are too rare');assert.ok(counts.wayboard>=40);assert.ok(counts.bootprint>=150);
 assert.ok(visible/landmarks>.50,'human landmarks must be visible in the normal mobile descent');
});
test('scenic guests move continuously within the cleared corridor and freeze for reduced motion and photos',()=>{
 for(const seed of [7,42,1234])for(const z of [0,140,800,2100,9000]){
  const run={z,seed,time:24,mode:'zen'},a=mountainGuests(run),b=mountainGuests({...run,time:24+1/120});
  assert.ok(a.length<=3);assert.deepEqual(a,mountainGuests({...run}));
  for(const guest of a){
   assert.ok(Math.abs(guest.x-route(guest.z,seed))<6.1);assert.ok(guest.z>=run.z-150&&guest.z<=run.z+65);
   assert.ok(Math.abs(guest.y-scenicGround(guest.x,guest.z,seed)-.09)<1e-9);
   const next=b.find(p=>p.id===guest.id);if(next)assert.ok(Math.hypot(next.x-guest.x,next.z-guest.z)<.12);
  }
  assert.deepEqual(mountainGuests(run,true),mountainGuests({...run,time:900},true));
  assert.deepEqual(mountainGuests({...run,mode:'park'}),[]);
 }
});
test('old and fresh guest tracks cannot join across trails or overwrite player strength',()=>{
 const run={x:0,z:700,seed:42,time:80,mode:'zen'},marks=mountainTracks(run),copy=mountainTracks({...run});
 assert.deepEqual(marks,copy);assert.ok(marks.length<190);assert.ok(marks.filter(m=>m.air).length>=2);
 const data=trackVertices(marks,'ski',[-39,661]);assert.ok(data.length>0);assert.ok(data.every(Number.isFinite));
 for(let i=3;i<data.length;i+=4)assert.ok(data[i]>.05&&data[i]<.3,'ambient lines remain fainter than player tracks');
 const still=mountainTracks(run,true);assert.deepEqual(still,mountainTracks({...run,time:99},true));assert.notEqual(still.stamp,marks.stamp);
 const player=[{x:0,z:690,h:0,surface:'packed'},{x:0,z:691,h:0,surface:'packed'}];
 const playerData=trackVertices(player,'ski',[-39,661]);assert.ok(playerData[3]>.7);
 assert.deepEqual(mountainTracks({...run,park:true}),[]);
});
