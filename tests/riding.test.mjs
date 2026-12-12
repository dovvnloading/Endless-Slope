import assert from 'node:assert/strict';
import test from 'node:test';
import {createRiderParts,poseRider,poseWalking} from '../src/rider.js';
import {slopeFrame,placeOnSlope,pressure,RIDER_SCALE} from '../src/riding.js';
import {trackVertices} from '../src/tracks.js';
import {scenicGround} from '../src/world.js';

function point(p,x,y,z){
 return p.offset.map((v,i)=>v+x*p.matrix[i]+y*p.matrix[i+3]+z*p.matrix[i+6]);
}
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

test('both boot soles stay seated as the skis and board roll, spin and flip',()=>{
 for(const gear of ['board','ski'])for(const edge of [-1,0,1])for(const air of [0,1.6])for(const switchRiding of [false,true]){
  const rig=poseRider({gear,edge,air,flip:air,grabBlend:air?1:0,switchRiding,grabCurrent:'Tail grab',speed:24});
  const boots=rig.filter(p=>p.key==='boot'),skis=rig.filter(p=>p.key==='skis');
  assert.equal(skis.length,gear==='ski'?2:0);
  for(const [i,side] of [-1,1].entries()){
   const sole=gear==='ski'?point(skis[i],.20*side,.15,0):point(rig.find(p=>p.key==='board'),0,.14,-.32*side);
   assert.ok(distance(boots[i].offset,sole)<1e-6);
   if(!air&&gear==='ski'){
    assert.ok(Math.abs(point(skis[i],side*.20+edge*(switchRiding?-1:1)*.074,0,0)[1])<1e-6);
   }
  }
  assert.ok(rig.every(part=>[...part.offset,...part.matrix].every(Number.isFinite)));
 }
});

test('ski draw ranges split between the two independent bindings',()=>{
 for(const rider of ['male','female']){
  const skis=createRiderParts({rider}).get('skis');
  assert.equal(skis.length%54,0);
  for(let i=0;i<skis.length;i+=9)assert.equal(Math.sign(skis[i]),i<skis.length/2?-1:1);
 }
});

test('board follows the rendered snow plane and drops its goggles on the descent',()=>{
 const run={seed:29,x:.45,z:11.51,heading:0,gear:'board',air:0,edge:0};
 const slope=slopeFrame(run),pose=placeOnSlope(poseRider(run),slope);
 const board=pose.find(p=>p.key==='board');
 for(const z of [-.60,.60]){
  const [dx,dy,dz]=point(board,0,0,z).map(v=>v*RIDER_SCALE);
  assert.ok(Math.abs(slope.y+dy-scenicGround(run.x+dx,run.z+dz,run.seed))<.024);
 }
 assert.ok(pose.find(p=>p.key==='goggles').offset[1]<pose.find(p=>p.key==='head').offset[1]-.07);
 const indoor=poseWalking({phase:0,speed:0},0);
 assert.deepEqual(indoor.find(p=>p.key==='goggles').offset,indoor.find(p=>p.key==='head').offset);
});

test('ski pressure changes grooves and a board braking skid fans out without changing travel',()=>{
 const mark={x:0,z:0,h:0,turn:1,edge:1,surface:'packed'};
 const tracks=(gear,p)=>trackVertices([p,{...p,z:1}],gear,[-5,-5]);
 const pair=tracks('ski',mark);
 assert.ok(pair[3]>pair[27],'outside ski loads up');
 const glide=tracks('board',mark),skid=tracks('board',{...mark,brakeBlend:1,brakeSide:1});
 assert.ok(skid[4]-skid[0]>glide[4]-glide[0]);
 assert.equal(tracks('ski',{...mark,air:true}).length,0);
 assert.equal(pressure({...mark,grind:{},brakeBlend:1}).bank,0);
});
