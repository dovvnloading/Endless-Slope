import test from 'node:test';
import assert from 'node:assert/strict';
import {Run,STEP,height,route,generateChunk,obstacleContact,RECOVERY_SECONDS,RECOVERY_DISTANCE} from '../src/world.js';

function obstacle(r,id,type='tree',scale=1){
 const radius=scale*(type==='cabin'?3:type==='log'?2.16:type==='rock'?.79:.68);
 const z=r.z+.06;
 return {id,type,x:r.x,z,y:height(r.x,z,r.seed),scale,variant:0,rot:0,radius};
}
function collide(r,id,type='tree'){
 const o=obstacle(r,id,type);r.world.nearby=()=>[o];r.tick(STEP,{});
 return {o,events:r.drain()};
}
function coast(r,seconds){
 r.world.nearby=()=>[];
 const events=[];
 for(let i=0;i<Math.ceil(seconds/STEP);i++){
  r.tick(STEP,{steer:Math.max(-.7,Math.min(.7,(route(r.z+12,r.seed)-r.x)*.13))});
  events.push(...r.drain());
 }
 return events;
}

test('Endless and Daily survive two impacts and end only on the third',()=>{
 for(const mode of ['endless','daily']){
  const r=new Run(42,'board',mode);r.speed=22;r.combo=3;
  const first=collide(r,'first');
  assert.deepEqual(first.events,['stumble']);assert.equal(r.lives,2);assert.equal(r.crashes,1);
  assert.equal(r.crashed,false);assert.equal(r.recovery,RECOVERY_SECONDS);assert.equal(r.combo,1);
  assert.ok(r.speed<12);assert.ok(obstacleContact(first.o,r.x,r.z).distance>=.36);
  coast(r,RECOVERY_SECONDS+.05);
  const second=collide(r,'second','log');
  assert.deepEqual(second.events,['stumble']);assert.equal(r.lives,1);assert.equal(r.crashes,2);assert.equal(r.crashed,false);
  coast(r,RECOVERY_SECONDS+.05);
  assert.deepEqual(collide(r,'third').events,['crash']);assert.equal(r.lives,0);assert.equal(r.crashes,3);assert.equal(r.crashed,true);
  const stopped={x:r.x,z:r.z,time:r.time,distance:r.distance,score:r.score};
  r.tick(STEP,{steer:1,jump:true});assert.deepEqual({x:r.x,z:r.z,time:r.time,distance:r.distance,score:r.score},stopped);
 }
});

test('obstacle clusters and sustained contact cannot drain multiple chances during recovery',()=>{
 const r=new Run(7);const objects=[obstacle(r,'one'),obstacle(r,'two','rock')];
 r.world.nearby=()=>objects;r.tick(STEP);assert.equal(r.lives,2);assert.deepEqual(r.drain(),['stumble']);
 // A contact that persists past the grace window must be exited before it can
 // count as a fresh impact; this covers being pinned by overlapping geometry.
 for(let i=0;i<120*4;i++){
  for(const o of objects){o.x=r.x;o.z=r.z+.06;o.y=height(o.x,o.z,r.seed)}
  r.tick(STEP);assert.deepEqual(r.drain(),[]);
 }
 assert.equal(r.lives,2);assert.equal(r.crashes,1);assert.equal(r.recovery,0);assert.equal(r.cleanDistance,0);
 coast(r,.05);assert.deepEqual(collide(r,'fresh').events,['stumble']);assert.equal(r.lives,1);
});

test('recovery grace suppresses a separate impact but player input can override steer-away assist',()=>{
 const r=new Run(15);collide(r,'first');const assistedHeading=r.heading;
 coast(r,.2);const remaining=r.recovery;
 assert.deepEqual(collide(r,'second').events,[]);assert.equal(r.lives,2);assert.equal(r.crashes,1);
 assert.ok(r.recovery<remaining,'a protected collision must not restart the timer');
 r.world.nearby=()=>[];
 for(let i=0;i<30;i++)r.tick(STEP,{steer:-Math.sign(assistedHeading)});
 assert.ok(Math.sign(r.heading)===-Math.sign(assistedHeading),'deliberate steering overrides the neutral-input assist');
});

test('neutral controls escape front-on trees, logs, rocks and cabins after a stumble',()=>{
 for(const type of ['tree','cabin','log','rock']){
  const r=new Run(12);r.x=0;r.z=200;r.speed=20;
  const scale=type==='cabin'?1.05:1.5,o=obstacle(r,type,type,scale);
  o.z=200+(type==='cabin'?2.5:type==='log'?3.2:o.radius+.2);o.y=height(0,o.z,r.seed);
  r.world.nearby=()=>[o];const events=[];
  for(let i=0;i<120*5;i++){r.tick(STEP);events.push(...r.drain())}
  assert.deepEqual(events,['stumble'],type);assert.equal(r.lives,2);assert.equal(r.crashes,1);
  assert.ok(r.z>o.z+20,type+' must not pin the rider');assert.ok(obstacleContact(o,r.x,r.z).distance>.36);
 }
});

test('stumbles escape a world-edge obstacle and resolve a narrow overlapping cluster',()=>{
 const edge=new Run(1);edge.x=90;edge.z=200;edge.speed=20;
 const tree={id:'edge',type:'tree',x:89.8,z:200.2,y:height(89.8,200.2,1),scale:1.5,variant:0,rot:0,radius:1.02};
 edge.world.nearby=()=>[tree];
 for(let i=0;i<120*4;i++)edge.tick(STEP);
 assert.equal(edge.lives,2);assert.ok(edge.z>tree.z+12);assert.ok(edge.x<89,'recovery must steer away from the world boundary');
 const cluster=new Run(3);cluster.x=0;cluster.z=200;cluster.speed=5;
 const objects=[-.9,.9].map((x,i)=>({id:String(i),type:'tree',x,z:200.04,y:height(x,200.04,3),scale:1.5,variant:0,rot:0,radius:1.02}));
 cluster.world.nearby=()=>objects;cluster.tick(STEP);
 assert.equal(cluster.lives,2);for(const o of objects)assert.ok(obstacleContact(o,cluster.x,cluster.z).distance>=.36);
 assert.ok(cluster.distance<.1,'depenetration must not grant free downhill distance');
});

test('300 clean metres restore one chance, impacts reset progress, and the meter stops at full composure',()=>{
 const r=new Run(24,'ski');collide(r,'first');coast(r,RECOVERY_SECONDS+.1);
 r.cleanDistance=RECOVERY_DISTANCE-.1;
 const restored=coast(r,.1);assert.deepEqual(restored,['recovered']);assert.equal(r.lives,3);assert.equal(r.cleanDistance,0);
 coast(r,1);assert.equal(r.cleanDistance,0);assert.equal(r.crashes,1,'restoring composure does not erase the run history');
 collide(r,'second');coast(r,RECOVERY_SECONDS+.1);r.cleanDistance=210;
 assert.deepEqual(collide(r,'third').events,['stumble']);assert.equal(r.lives,1);assert.equal(r.cleanDistance,0);
 assert.ok(r.recovery>0);coast(r,1);assert.equal(r.cleanDistance,0,'the grace period is not clean-riding progress');
 coast(r,RECOVERY_SECONDS);r.cleanDistance=RECOVERY_DISTANCE-.1;assert.deepEqual(coast(r,.1),['recovered']);assert.equal(r.lives,2);
});

test('a complete clean descent restores composure at 300 measured metres',()=>{
 const r=new Run(31);collide(r,'first');coast(r,RECOVERY_SECONDS+.05);
 const start=r.distance-r.cleanDistance;let recovered=0;
 for(let i=0;i<120*40&&r.lives<r.maxLives;i++){
  const previous=r.cleanDistance;r.tick(STEP,{steer:Math.max(-.7,Math.min(.7,(route(r.z+12,r.seed)-r.x)*.13))});
  const events=r.drain();
  if(events.includes('recovered')){recovered++;assert.ok(previous<RECOVERY_DISTANCE)}
 }
 assert.equal(recovered,1);assert.equal(r.lives,3);
 assert.ok(r.distance-start>=RECOVERY_DISTANCE&&r.distance-start<RECOVERY_DISTANCE+.3);
});

test('Zen never spends composure or ends, and a new run resets the recovery state',()=>{
 const zen=new Run(2,'board','zen');
 for(let i=0;i<8;i++){
  const {o,events}=collide(zen,String(i));assert.deepEqual(events,[]);
  assert.equal(zen.crashed,false);assert.equal(zen.lives,3);assert.ok(obstacleContact(o,zen.x,zen.z).distance>=.36);
  coast(zen,.1);
 }
 assert.equal(zen.crashes,0);assert.equal(zen.cleanDistance,0);
 const fresh=new Run(2);assert.equal(fresh.maxLives,3);assert.equal(fresh.lives,3);assert.equal(fresh.recovery,0);
 assert.equal(fresh.recoveryTarget,300);assert.equal(fresh.crashes,0);assert.equal(fresh.cleanDistance,0);
});

test('seeded lanterns, signs and cairns are cosmetic and remain beside the trail',()=>{
 let lanterns=0,signs=0,cairns=0;
 for(const seed of [1,1234,2147483646])for(let index=0;index<15;index++){
  const chunk=generateChunk(index,seed);assert.deepEqual(chunk,generateChunk(index,seed));
  const decoration=chunk.items.filter(o=>['lantern','sign','cairn'].includes(o.type));
  for(const o of decoration){assert.equal(o.radius,0);assert.equal(o.variant,0);assert.ok(Number.isFinite(o.y));assert.ok(Math.abs(o.x-route(o.z,seed))>8,'decorations must stay off the riding line')}
  lanterns+=decoration.filter(o=>o.type==='lantern').length;signs+=decoration.filter(o=>o.type==='sign').length;cairns+=decoration.filter(o=>o.type==='cairn').length;
 }
 assert.ok(lanterns>=90&&lanterns<=220);assert.ok(signs>0);assert.ok(cairns>0);
});
