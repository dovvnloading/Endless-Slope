import assert from 'node:assert/strict';
import test from 'node:test';
import {Run,route} from '../src/world.js';
import {createModels} from '../src/assets.js';
import {poseLodgeGuest,createRiderParts} from '../src/rider.js';
import {PORCH,REACH,THRESHOLD,GENTLE,ROOM,ROOM_SLOPE,doorOf,nearestCabin,invited,createLodge,lodgeCamera,lodgeLamps,lodgeSprites} from '../src/lodge.js';

const finite=data=>{for(const v of data)if(!Number.isFinite(v))return false;return true};
const project=(m,p)=>{const w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];return [(m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w,(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w,(m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14])/w]};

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

test('the lodge is a complete, finite, deterministic place built from the mountain\'s own models',()=>{
 const lodge=createLodge([.2,.3,.7],0),again=createLodge([.2,.3,.7],0),models=createModels();
 for(const key of ['ground','shell','shade','cat']){
  assert.equal(lodge[key].length%9,0,key+' uses the renderer vertex layout');assert.ok(lodge[key].length>0);assert.ok(finite(lodge[key]),key+' is finite');
  assert.deepEqual(lodge[key],again[key],key+' is the same every visit');
 }
 for(let i=0;i<lodge.shell.length;i+=9)assert.ok(Math.abs(Math.hypot(lodge.shell[i+3],lodge.shell[i+4],lodge.shell[i+5])-1)<1e-3,'shell normals are unit length');
 assert.ok(lodge.shell.length/9<400000&&lodge.ground.length/9<120000,'the lodge stays within a sensible vertex budget');
 assert.deepEqual(lodge.surfaceRanges,again.surfaceRanges);
 let first=0;
 for(const [material,range] of lodge.surfaceRanges.entries()){
  assert.equal(range.material,material);assert.equal(range.first,first);
  assert.ok(range.count>0&&range.count%3===0);first+=range.count;
  if(material>0&&material<4)for(let i=range.first*9+6;i<first*9;i+=9)
   assert.ok(Math.max(lodge.shell[i],lodge.shell[i+1],lodge.shell[i+2])<=1,'cloth, glass and leather do not self-illuminate');
 }
 assert.equal(lodge.surfaceRanges.length,5);assert.equal(first,lodge.shell.length/9);
 const structure=lodge.surfaceRanges[4];let floorVertices=0,wallVertices=0;
 for(let i=structure.first*9;i<(structure.first+structure.count)*9;i+=9){
  const [x,y,z]=lodge.shell.subarray(i,i+3);
  if(Math.abs(x)<5&&Math.abs(z)<3&&Math.abs(y-.132)<.002)floorVertices++;
  if(Math.abs(x)<5.5&&z<-3.56&&y>.25&&y<2.8)wallVertices++;
 }
 assert.ok(floorVertices>1000&&wallVertices>1000,'floor and log wall share the indoor finish');
 const {props,lights,glows}=lodge.grounds;
 for(const p of props){
  assert.ok(models.has(p.model),p.model+' is a model the renderer has');
  assert.ok([p.x,p.y,p.z,p.scale,p.rot,p.sway].every(Number.isFinite));
 }
 const trees=props.filter(p=>p.model.startsWith('tree'));
 assert.ok(trees.length>120,'the lodge stands in a forest');
 // Nothing grows through the walls or blocks the door, the yard and the path.
 for(const t of trees)assert.ok(!(Math.abs(t.x)<6.6&&Math.abs(t.z)<4.6),'a tree stands inside the lodge');
 for(const t of trees)assert.ok(!(Math.abs(t.x)<4&&t.z>3.6&&t.z<6.9),'a tree blocks the door');
 assert.ok(props.some(p=>p.model==='lantern0')&&props.some(p=>p.model==='snowman0'));
 assert.ok(lights.length+6<=16,'every lamp fits the light budget');assert.ok(glows.length>=lights.length);
 // A lighter forest for efficient rendering keeps exactly the same layout.
 const lean=createLodge([.2,.3,.7],0,true).grounds.props;
 assert.equal(lean.length,props.length);assert.ok(lean.every(p=>!/^tree\d/.test(p.model)),'the efficient lodge uses distant-detail trees');
 // The windows follow the sky; nothing else changes.
 assert.notDeepEqual(createLodge([.9,.6,.3],1).shell,lodge.shell);
 assert.equal(createLodge([.9,.6,.3],1).shell.length,lodge.shell.length);
});

test('the lodge camera frames every room on any screen, with snow under the whole view',()=>{
 const lodge=createLodge(),ground=lodge.ground;let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(let i=0;i<ground.length;i+=9){minX=Math.min(minX,ground[i]);maxX=Math.max(maxX,ground[i]);minZ=Math.min(minZ,ground[i+2]);maxZ=Math.max(maxZ,ground[i+2])}
 for(const aspect of [.42,.46,.56,.75,1,1.33,1.6,1.78,2.33,3.56]){
  for(const look of [[0,0],[1,1],[-1,-1]]){
   const camera=lodgeCamera(aspect,3,look,false);
   assert.equal(camera.projectionKind,'orthographic');assert.ok(finite(camera.vp)&&finite(camera.eye));
   // Floor corners, the hearth, the cat and the door all stay in frame.
   for(const p of [[-5.6,0,-3.6],[5.6,0,-3.6],[-5.6,0,3.6],[5.6,0,3.6],ROOM.fire,ROOM.cat,ROOM.seat,[0,2,3.7]]){
    const s=project(camera.vp,p);assert.ok(Math.abs(s[0])<1&&Math.abs(s[1])<1&&Math.abs(s[2])<1,'aspect '+aspect+' loses '+p);
   }
   // The corners of the view land on the snow that was laid for it.
   const half=camera.vh/2,sin=Math.hypot(camera.eyeOffset[1],camera.eyeOffset[2])/camera.eyeOffset[1];
   assert.ok(camera.aim[0]-half*aspect>minX&&camera.aim[0]+half*aspect<maxX,'aspect '+aspect+' sees past the snow sideways');
   assert.ok(camera.aim[2]-half*sin>minZ&&camera.aim[2]+half*sin<maxZ,'aspect '+aspect+' sees past the snow up or down');
  }
 }
 assert.deepEqual(lodgeCamera(1.6,5,[0,0],true).aim,lodgeCamera(1.6,90,[0,0],true).aim,'reduced motion holds the frame still');
 assert.deepEqual(lodgeCamera(NaN).vh,lodgeCamera(1).vh,'a missing aspect ratio falls back safely');
});

test('lamps and sprites are bounded, deterministic and keep the weather outside',()=>{
 const {grounds}=createLodge(),{lamps,flicker,glows}=lodgeLamps(grounds,12.5,false);
 assert.ok(lamps.length<=16&&lamps.length>=8);assert.ok(lamps.every(l=>l.length===4&&l.every(Number.isFinite)));
 assert.ok(flicker>.6&&flicker<1.1);assert.equal(lodgeLamps(grounds,12.5,true).flicker,1,'reduced motion steadies the fire');
 const hearts=[{time:10,x:1,y:1,z:-2,seed:.3}],a=lodgeSprites(11,flicker,hearts,1,glows),b=lodgeSprites(11,flicker,hearts,1,glows);
 assert.deepEqual(a,b,'a moment in the lodge always draws the same');
 for(const list of [a.soft,a.glow]){assert.equal(list.length%12,0);assert.ok(finite(list))}
 const count=(sprites,kind)=>{let n=0;for(let i=0;i<sprites.length;i+=12)if(sprites[i+8]===kind)n++;return n};
 assert.equal(count(a.glow,4),1,'a fresh heart floats up');
 assert.equal(count(lodgeSprites(13,flicker,hearts,1,glows).glow,4),0,'and fades away');
 assert.equal(count(lodgeSprites(9,flicker,hearts,1,glows).glow,4),0,'a heart cannot appear before it is given');
 // Flakes drift down outside; none of them is ever drawn over the rooms.
 for(const time of [0,3.7,41,600]){
  const {soft}=lodgeSprites(time,1,[],1,glows);
  for(let i=0;i<soft.length;i+=12){
   if(soft[i+3]>.07||soft[i+7]<=0)continue;
   const covers=soft[i+2]-soft[i+1]*ROOM_SLOPE,inside=Math.abs(soft[i])<5.6&&covers>-3.6&&covers<3.6;
   if(inside)assert.ok(soft[i+1]<2.2,'snow is falling into the lodge at '+time);
  }
 }
});

// First mesh surface hit by a horizontal ray facing the back wall.
function frontSurface(mesh,x,y,zMin,zMax){
 let front=-Infinity;
 for(let i=0;i<mesh.length;i+=27){
  const ax=mesh[i],ay=mesh[i+1],az=mesh[i+2],bx=mesh[i+9],by=mesh[i+10],bz=mesh[i+11],
   cx=mesh[i+18],cy=mesh[i+19],cz=mesh[i+20];
  if(Math.max(az,bz,cz)<zMin||Math.min(az,bz,cz)>zMax)continue;
  const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
  if(Math.abs(det)<1e-9)continue;
  const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det,v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det,w=1-u-v;
  if(u>=0&&v>=0&&w>=0){
   const z=u*az+v*bz+w*cz;
   if(z>=zMin&&z<=zMax)front=Math.max(front,z);
  }
 }
 return front;
}
test('the cutaway exposes the entry, open shelves and a readable interior',()=>{
 const {shell}=createLodge();
 let lip=-Infinity,sideFront=-Infinity,sideBack=-Infinity;
 for(let i=0;i<shell.length;i+=9){
  const [x,y,z]=shell.subarray(i,i+3);
  if(x>2.2&&x<4.75&&z>3.55&&z<4.08)lip=Math.max(lip,y);
  if(Math.abs(x)>5.53&&Math.abs(x)<5.94){
   if(z>2.5&&z<3.3)sideFront=Math.max(sideFront,y);
   // The last, tallest exposed log terminates here.
   if(z>-1&&z<-.50)sideBack=Math.max(sideBack,y);
  }
 }
 assert.ok(lip>.9&&lip<1.25,'the foreground cutaway remains low');
 assert.ok(sideFront<1.4&&sideBack>2,'the side walls step down toward the entrance');
 const shelf=frontSurface(shell,-1.85,1.05,-3.56,-2.9);
 assert.ok(shelf>-3.56&&shelf<-3.40,'the shelf has real open depth');
 const firebox=frontSurface(shell,0,.91,-3.57,-2.5);
 assert.ok(firebox>-3.57&&firebox<-3.25,'the hearth remains open to its dark back wall');
 assert.ok(frontSurface(shell,.96,.91,-3.57,-2.5)>-3.0,'the masonry jambs stand in front of the firebox');
 const camera=lodgeCamera(16/9,0,[0,0],true);
 const left=project(camera.vp,[-5.6,0,0])[0],right=project(camera.vp,[5.6,0,0])[0];
 assert.ok((right-left)/2>.45,'the lodge fills the desktop picture');
 assert.ok((left+right)/2>.30,'the lodge stays right of the action panel');
 assert.ok(Math.abs(camera.eyeOffset[2]/camera.eyeOffset[1]-ROOM_SLOPE)<1e-9,'the snow mask matches the camera');
 const phone=lodgeCamera(390/844,0,[0,0],true),[x,y]=project(phone.vp,[0,.13,0]);
 assert.ok(Math.abs(x)<.05&&y>.32,'the portrait room sits above the controls');
});

test('the indoor guest stands on the floor, with mittens toward the hearth',()=>{
 const models=createRiderParts(),pose=poseLodgeGuest(4,false),still=poseLodgeGuest(0,true);
 assert.deepEqual(still,poseLodgeGuest(99,true));
 assert.ok(pose.every(p=>models.has(p.key)&&finite(p.offset)&&finite(p.matrix)));
 assert.equal(pose.filter(p=>p.key==='boot').length,2);
 assert.ok(pose.filter(p=>p.key==='boot').every(p=>p.offset[1]===0));
 assert.equal(pose.filter(p=>p.key==='forearm').length,2);
 assert.ok(!pose.some(p=>['board','skis','pole'].includes(p.key)));
});
