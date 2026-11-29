import assert from 'node:assert/strict';
import test from 'node:test';
import {planCamera} from '../src/camera.js';
import {height,route,alpineLake} from '../src/world.js';

function project(camera,point){
 const m=camera.vp,[x,y,z]=point,w=m[3]*x+m[7]*y+m[11]*z+m[15];
 return [0,1,2].map(i=>(m[i]*x+m[4+i]*y+m[8+i]*z+m[12+i])/w);
}

test('Alpine camera keeps the rider and upcoming terrain readable across viewports',()=>{
 for(const aspect of [320/568,390/844,1000/650,844/390,3440/1440,5]){
  for(const z of [0,649,1300,1950,2600])for(const seed of [17,1234])for(const speed of [9,29]){
   for(const x of [route(z,seed),-90,90]){
   const run={x,z,speed,seed};
   const view=planCamera(null,run,0,aspect,null,{view:'alpine'});
   assert.equal(view.projectionKind,'perspective');
   assert.ok([...view.vp,...view.eye,...view.aim].every(Number.isFinite));
   for(const ahead of [0,18]){
    const point=[run.x,height(run.x,run.z+ahead,seed)+1,run.z+ahead];
    const clip=project(view,point);
    assert.ok(Math.abs(clip[0])<.9&&Math.abs(clip[1])<.9,`rider and next 18m must fit (${aspect}, ${z}, ${seed}, ${speed}, ${ahead})`);
    assert.ok(clip[2]>-1&&clip[2]<1,'rider must be inside the clipping planes');
   }
   const rider=project(view,[run.x,height(run.x,run.z,seed)+1,run.z]);
   const right=project(view,[run.x+2,height(run.x,run.z,seed)+1,run.z]);
   assert.ok(right[0]>rider[0],'right steering must still move right on screen');
   }
  }
 }
});

test('Alpine perspective exposes a horizon while Classic retains its original composition',()=>{
 const run={x:0,z:0,speed:9,seed:1234};
 const alpine=planCamera(null,run,0,16/9,null,{view:'alpine'});
 const ridge=project(alpine,[0,164,-1000]);
 assert.ok(ridge[1]>.5&&ridge[1]<1,'the broad uphill slope should leave a band of real sky');
 const classic=planCamera(null,run,0,16/9);
 assert.equal(classic.projectionKind,'orthographic');
 assert.deepEqual(classic.eyeOffset,[0,62,29]);
 assert.equal(classic.vh,43);assert.equal(classic.lookZ,8.8);
 assert.equal(classic.far,180);assert.equal(alpine.far,1400);
 for(const aspect of [.2,390/844,16/9,5])for(const x of [-90,0,90]){
  const edge=planCamera(null,{...run,x},0,aspect);
  assert.ok(edge.lookX-edge.halfWidth>=-95-1e-6);
  assert.ok(edge.lookX+edge.halfWidth<=95+1e-6);
  assert.ok(Math.abs(x-edge.lookX)<edge.halfWidth);
 }
});

test('position and speed framing settle consistently at different frame rates',()=>{
 const target={x:12,z:80,speed:29},initial={x:0,z:0,pace:0},options={view:'alpine'};
 const once=planCamera(initial,target,1,16/9,null,options);
 let sixty=initial,oneTwenty=initial;
 for(let i=0;i<60;i++)sixty=planCamera(sixty,target,1/60,16/9,null,options);
 for(let i=0;i<120;i++)oneTwenty=planCamera(oneTwenty,target,1/120,16/9,null,options);
 for(const key of ['x','z','pace','vh','lookZ']){
  assert.ok(Math.abs(once[key]-sixty[key])<1e-10,key);
  assert.ok(Math.abs(once[key]-oneTwenty[key])<1e-10,key);
 }
 const slow=planCamera(initial,{...target,speed:9},0,16/9,null,options);
 const first=planCamera(initial,target,1/60,16/9,null,options);
 assert.ok(first.vh-slow.vh<.1,'acceleration must not snap the framing wider');
 assert.ok(first.pace>0&&first.pace<.03);
});

test('Reduced Motion and rider jumps never introduce camera tilt, roll, or zoom',()=>{
 const run={x:4,z:80,speed:9,air:0};
 const options={view:'alpine'},ordinary=planCamera(null,run,0,16/9,null,options);
 assert.deepEqual(planCamera(null,{...run,air:8,vy:12,land:1,spin:5},0,16/9,null,options),ordinary);
 const reduced=planCamera(null,run,0,16/9,null,{...options,reduced:true});
 const fast=planCamera(reduced,{...run,speed:29,air:4},1,16/9,null,{...options,reduced:true});
 assert.deepEqual(fast,reduced);assert.equal(fast.pace,0);
});

test('Photo Studio freezes follow and speed framing, including with a nonzero render dt',()=>{
 const run={x:5,z:50,speed:29};
 for(const view of ['classic','alpine']){
  const options={view};
  const moving=planCamera({x:0,z:40,pace:.4},run,1/60,16/9,null,options);
  const photo={zoom:1.2,panX:2,panZ:-3};
  const frozen=planCamera(moving,run,0,16/9,photo,options);
  for(let i=0;i<60;i++)assert.deepEqual(planCamera(frozen,run,1/60,16/9,photo,options),frozen);
  const unzoomed=planCamera(frozen,run,0,16/9,{...photo,zoom:.82},options);
  assert.equal(unzoomed.snowSpan,frozen.snowSpan);
  assert.equal(unzoomed.pace,frozen.pace);assert.equal(unzoomed.lookZ,frozen.lookZ);
  assert.ok(unzoomed.vh>frozen.vh);
 }
});

test('temporary photo camera changes leave the retained gameplay camera untouched',()=>{
 const run={x:5,z:50,speed:29,seed:1234},options={view:'alpine'};
 const base=planCamera({x:0,z:40,pace:.4},run,1/60,16/9,null,options);
 const retained=structuredClone(base),photo={zoom:1.1,panX:2,panZ:3};
 const original=planCamera(base,run,0,16/9,photo,options);
 const classic=planCamera(base,run,0,16/9,{zoom:.82,panX:-12,panZ:12},{view:'classic'});
 assert.equal(classic.pace,0);
 assert.deepEqual(base,retained,'photo planning must never mutate the retained gameplay state');
 assert.deepEqual(planCamera(base,run,0,16/9,photo,options),original,'returning to the Alpine photograph must restore its exact pose');
 assert.deepEqual(planCamera(base,run,1/60,16/9,null,options),planCamera(retained,run,1/60,16/9,null,options),'resuming must continue from the original gameplay camera');
});

function assertSightline(camera,run){
 const [ex,ey,ez]=camera.eye,head=height(run.x,run.z,run.seed)+1.65;
 assert.ok(ey-height(ex,ez,run.seed)>=2.49,'the camera eye must remain above the terrain');
 // Denser than the camera's own samples: this catches gaps between probes.
 for(let i=1;i<120;i++){
  const t=i/120,x=ex+(run.x-ex)*t,z=ez+(run.z-ez)*t,y=ey+(head-ey)*t;
  assert.ok(y-height(x,z,run.seed)>.1,'terrain must not hide the grounded rider head');
 }
 assert.ok(camera.lift>=0&&camera.lift<=32);
 assert.ok([...camera.eye,...camera.aim,...camera.vp].every(Number.isFinite));
}

test('camera clears granite ridges, submerged-eye regressions, and steep lake shores',()=>{
 const lake=alpineLake(1500,25),options={view:'alpine'};
 const regressions=[
  {x:-90,z:2100,seed:45,speed:29,needsLift:true},
  {x:route(2000,26)+45,z:2000,seed:26,speed:29,needsLift:true},
  {x:lake.x-lake.rx*.4,z:lake.z+lake.rz*.65,seed:25,speed:29}
 ];
 for(const run of regressions)for(const aspect of [320/568,16/9,5]){
  for(const lag of [null,{x:run.x-4,z:run.z-5,pace:1},{x:run.x+4,z:run.z-5,pace:1}]){
   const camera=planCamera(lag,run,1/60,aspect,null,options);
   assertSightline(camera,run);
   if(run.needsLift)assert.ok(camera.lift>0,'granite regression must exercise the safety correction');
   for(const ahead of [0,18]){
    const clip=project(camera,[run.x,height(run.x,run.z+ahead,run.seed)+1.65,run.z+ahead]);
    assert.ok(Math.abs(clip[0])<.9&&Math.abs(clip[1])<.9,'lifting must preserve the rider and upcoming foreground');
   }
  }
  const retained=planCamera(null,run,0,aspect,null,options),photo={zoom:1,panX:0,panZ:0};
  const original=planCamera(retained,run,0,aspect,photo,options);
  for(const panX of [-12,12])for(const panZ of [-12,12])assertSightline(planCamera(retained,run,0,aspect,{...photo,panX,panZ},options),run);
  assert.deepEqual(planCamera(retained,run,0,aspect,photo,options),original,'a panned photograph must restore the exact retained safety offset');
 }
});

test('safe trails keep their composition, while a previous safety lift releases gently',()=>{
 const options={view:'alpine',reduced:true};
 for(const seed of [1,17,45,1234,2147483646])for(let z=0;z<=6500;z+=100)for(const offset of [-7,0,7]){
  const run={x:route(z,seed)+offset,z,seed,speed:29};
  const view=planCamera(null,run,0,16/9,null,options);
  assert.equal(view.lift,0,'the cleared trail must not acquire a new camera movement');
 }
 const run={x:route(0,1234),z:0,seed:1234,speed:9};
 const safe=planCamera(null,run,0,16/9,null,options),lifted={...safe,lift:10};
 const paused=planCamera(lifted,run,0,16/9,null,options);assert.equal(paused.lift,10);
 let next=planCamera(lifted,run,1/60,16/9,null,options);
 assert.ok(next.lift>9.5&&next.lift<10,'the safety lift cannot disappear in one frame');
 for(let i=0;i<120;i++){
  const previous=next;next=planCamera(previous,run,1/60,16/9,null,options);
  assert.ok(next.lift<=previous.lift&&next.lift>=0);
 }
 assert.ok(next.lift<.2,'the view should settle after returning to clear terrain');
});
