import assert from 'node:assert/strict';
import test from 'node:test';
import {Run,route} from '../src/world.js';
import {createModels} from '../src/assets.js';
import {PORCH,REACH,THRESHOLD,GENTLE,doorOf,nearestCabin,invited,walker,stepWalker,approach,
 lodgeCamera,projectPoint,floorPoint,firelight,targets,nearTarget,furniture,canStand,COMPANION,FOOTSTOOL} from '../src/lodge.js';
import {createLodge} from '../src/lodge-model.js';
import {poseWalking,poseRider,poseSeated,createRiderParts} from '../src/rider.js';

test('a cabin offers its door from the porch, and only to a rider who arrives gently',()=>{
 const run=new Run(1234,'board','zen');run.world.ensure(166);
 const cabins=run.world.nearby(route(166,1234),166,90).filter(o=>o.type==='cabin');
 assert.ok(cabins.length>0,'the first stretch of every mountain has a refuge');
 for(const cabin of cabins){
  const door=doorOf(cabin),spacing=Math.hypot(door.x-cabin.x,door.z-cabin.z);
  assert.ok(Math.abs(spacing-PORCH*(cabin.scale||1))<1e-9,'the porch stands in front of the door');
  const found=nearestCabin(run.world,door.x,door.z);
  assert.equal(found.cabin.id,cabin.id);assert.ok(found.distance<1e-9);
  assert.equal(invited(found,GENTLE-.1),true);assert.equal(invited(found,GENTLE+4),false,'passing at speed is not a visit');
  // Within reach the door is offered, but walking in takes a slow arrival.
  const near=nearestCabin(run.world,door.x+REACH-.5,door.z);
  assert.equal(near.cabin.id,cabin.id);assert.equal(invited(near,2),REACH-.5<=THRESHOLD);
  assert.equal(nearestCabin(run.world,door.x+REACH+25,door.z+REACH+25),null,'far from every porch there is nothing to offer');
 }
 assert.equal(invited(null,0),false);
});

test('the rider can reach every object on foot from every other stop',()=>{
 for(const from of [null,...Object.keys(targets)])for(const goal of Object.keys(targets)){
  const p=walker();
  if(from)[p.x,p.z]=targets[from].stop;
  assert.ok(canStand(p.x,p.z));
  assert.ok(approach(p,goal),'no route from '+from+' to '+goal);
  let result;
  for(let frame=0;frame<600&&!result;frame++){
   result=stepWalker(p,0,0,frame%3===0?.091:1/60);
   assert.ok(canStand(p.x,p.z),'route clipped furniture');
  }
  assert.equal(result,goal);assert.equal(nearTarget(p),goal);
 }
});

test('collision, manual steering, orbit, and the articulated walk cycle',()=>{
 const p=walker(),meshes=createRiderParts();
 for(const [x,z] of furniture)assert.equal(canStand(x,z),false);
 assert.equal(approach(p,[0,-.52]),false);
 assert.ok(approach(p,'gear'));
 const start=p.z;
 for(let i=0;i<100;i++)stepWalker(p,0,-1,.05);
 assert.equal(p.goal,null);assert.equal(p.route.length,0);
 assert.ok(p.z<start-3&&p.z>=-3.2&&canStand(p.x,p.z));
 p.orbit=Math.PI*.5;stepWalker(p,0,1,.05);
 assert.ok(p.x>-1.19);
 for(const moving of [false,true]){
  p.speed=+moving;
  for(const part of poseWalking(p,2.7)){
   assert.ok(meshes.has(part.key));
   assert.ok(!['board','skis','pole'].includes(part.key));
   assert.ok([...part.offset,...part.matrix].every(Number.isFinite));
  }
 }
});

test('cutaway and moving camera agree with world-space taps, even at a wall',()=>{
 const player=walker();
 for(const aspect of [.42,.75,1,1.12,1.6,1.778,2.33,3.56])for(const overhead of [true,false]){
  for(const [x,z] of [[-1.19,1.39],[0,4.34],[.68,-2.43],[0,-3.18]]){
   player.x=x;player.z=z;
   const camera=lodgeCamera(aspect*800,800,{player,walking:true,overhead});
   assert.ok([...camera.vp,...camera.inv,...camera.eye].every(Number.isFinite));
   const [u,v]=projectPoint(camera,[x,0,z]);
   assert.ok(u>0&&u<1&&v>0&&v<1,'boots are in view');
   const pos=floorPoint(camera,u,v);
   assert.ok(Math.hypot(pos[0]-x,pos[1]-z)<.003);
  }
 }
});

test('both riders can walk, ride and take the sofa without a pack or trailing scarf',()=>{
 const male=createRiderParts(),female=createRiderParts({rider:'female'});
 assert.notEqual(male.get('head').length,female.get('head').length);
 const seated=poseSeated(0);
 for(const model of [male,female]){
  assert.ok(model.get('seated-torso').length<model.get('torso').length);
  for(const pose of [poseWalking(walker(),0),seated,poseSeated(2.49),...['board','ski'].map(gear=>poseRider({gear,edge:.3,air:0,time:2}))]){
   for(const part of pose){
    assert.ok(model.has(part.key));
    assert.ok([...part.matrix,...part.offset].every(Number.isFinite));
   }
  }
 }
 assert.ok(!seated.some(p=>['scarf','torso','pole','board','skis'].includes(p.key)));
 assert.deepEqual(poseSeated(0,true),poseSeated(6,true));
 const [x,z,w,d]=FOOTSTOOL,c=Math.cos(COMPANION.yaw),s=Math.sin(COMPANION.yaw);
 const boots=seated.filter(p=>p.key==='boot');
 assert.equal(boots.length,2);
 for(const {offset:[u,y,v]} of boots){
  assert.ok(Math.abs(COMPANION.x+.834*(u*c+v*s)-x)<w);
  assert.ok(Math.abs(COMPANION.z+.834*(v*c-u*s)-z)<d);
  assert.ok(Math.abs(.036+.834*y-.184)<.001);
 }
 assert.equal(canStand(x,z),false);
 assert.equal(canStand(1.21,z),true);
});

test('the menu portrait includes both riders and the cat on a phone',()=>{
 const player=walker();
 for(const [w,h] of [[320,568],[360,840],[390,844],[430,932],[768,1024]]){
  const camera=lodgeCamera(w,h,{player,walking:false});
  for(const point of [targets.cat.position,[COMPANION.x+.22,1.7,COMPANION.z+.2]]){
   const [u,v]=projectPoint(camera,point);
   assert.ok(u>0&&u<1&&v>0&&v<1,'visible in '+w+'×'+h);
  }
  for(const dx of [-.42,.42])for(const y of [0,1.9]){
   const [u,v]=projectPoint(camera,[player.x+dx,y,player.z]);
   assert.ok(u>0&&u<1&&v>0&&v<1,'visible in '+w+'×'+h);
  }
 }
});

test('structural meshes, doors, material attributes and dynamic props are valid',()=>{
 const {parts,lights,halos}=createLodge();
 for(const key of ['interior','ground','front','roof','cat','ski','board']){
  const mesh=parts[key];
  assert.ok(mesh.length>0&&mesh.length%30===0,key);
  assert.ok(mesh.every(Number.isFinite));
  for(let i=0;i<mesh.length;i+=10){
   const l=Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5]);
   assert.ok(Math.abs(l-1)<.001,key+' normal '+l);
   assert.ok(Number.isInteger(mesh[i+9])&&mesh[i+9]>=0&&mesh[i+9]<=20);
  }
 }
 assert.ok(lights.length>0&&lights.length<=24&&halos.length+900<1536);
 assert.ok([...lights,...halos].every(p=>p.every(Number.isFinite)));
 assert.notEqual(firelight(0),firelight(.5));assert.equal(firelight(12,true),1);
 const cabin=createModels().get('cabin0');
 let front=-Infinity,lit=false,stack=false;
 for(let i=0;i<cabin.length;i+=9){
  front=Math.max(front,cabin[i+2]);
  if(cabin[i+6]>1&&cabin[i+2]>2)lit=true;
  if(cabin[i+1]>5&&Math.hypot(cabin[i]-1.12,cabin[i+2]+.77)<.45)stack=true;
 }
 assert.ok(front<PORCH&&lit&&stack);
});
