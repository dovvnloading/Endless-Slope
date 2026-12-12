// The same porch is used for offering the door and setting off again.
import {lookAt,mul,perspective,invert} from './math.js';
import {clamp} from './world.js';

// The porch is the patch of snow in front of the door, in cabin-local metres.
export const PORCH=3.7,REACH=17,THRESHOLD=3.3,GENTLE=8.5;
export function doorOf(cabin){
 const s=cabin.scale||1,r=cabin.rot||0;
 return {x:cabin.x+Math.sin(r)*PORCH*s,z:cabin.z+Math.cos(r)*PORCH*s};
}
// The closest cabin whose porch is within reach of the rider.
export function nearestCabin(world,x,z,range=REACH){
 let best=null;
 for(const o of world.nearby(x,z,range+8)){
  if(o.type!=='cabin')continue;
  const door=doorOf(o),distance=Math.hypot(door.x-x,door.z-z);
  if(distance<=range&&(!best||distance<best.distance))best={cabin:o,door,distance};
 }
 return best;
}
// Gliding slowly onto the porch is an invitation; passing at speed is not.
export function invited(found,speed){return !!found&&found.distance<=THRESHOLD&&speed<=GENTLE}


// Metres. The front steps face +Z. The same dimensions drive the mesh,
// navigation, camera and the screen-space prompts.
export const WALL_X=6.6,WALL_Z=4.6,RADIUS=.293;
export const SOFAS=[-2.42,2.42],TABLE_Z=-.52;
// Far cushion of the right sofa. Keep the footstool out of the main aisle.
export const COMPANION={x:SOFAS[1]-.202,z:-1.27,yaw:-Math.PI/2+.227};
export const FOOTSTOOL=[1.74,-1.16,.197,.313];
export const targets={
 fire:{position:[0,.74,-3.98],stop:[0,-2.53],range:2.36,label:'Warm up'},
 cocoa:{position:[.52,.69,-.31],stop:[.5,.53],range:1.25,label:'Sip cocoa'},
 cat:{position:[1.63,.42,-2.83],stop:[.68,-2.43],range:1.3,label:'Pet the cat'},
 gear:{position:[2.26,1.02,4.27],stop:[2.18,3.45],range:1.62,label:'Change gear'},
 door:{position:[0,1.26,4.59],stop:[0,3.88],range:1.43,label:'Head back out'}
};
export const furniture=[
 // centre x,z and half extents of the footprints
 [0,-4,1.59,.81],[-1.99,-4.06,.41,.47],[-3.2,-3.66,.76,.77],
 [1.63,-2.83,.64,.43],...SOFAS.map(x=>[x,-.5,.55,1.53]),FOOTSTOOL,
 [0,TABLE_Z,.83,.53],[-5.28,-3.03,1.02,1.49],[-6.29,-.04,.32,1.21],
 [-4.83,.15,.61,.62],[-5.86,1.72,.56,.53],[-5.06,4.2,1.39,.4],
 [4.67,-4.1,1.93,.5],[4.88,-.38,1.39,1.43],[5.4,4.12,1.08,.47],
 [2.42,4.31,1.2,.29],[-2.48,4.26,1.23,.35]
];
export function walker(){
 return {x:-1.19,z:1.39,yaw:Math.PI,phase:0,speed:0,orbit:0,pitch:.31,zoom:3.25,route:[],goal:null};
}
export function canStand(x,z){
 if(Math.abs(x)>WALL_X-RADIUS||Math.abs(z)>WALL_Z-RADIUS)return false;
 return !furniture.some(([u,v,w,d])=>Math.hypot(Math.max(0,Math.abs(x-u)-w),Math.max(0,Math.abs(z-v)-d))<RADIUS);
}
export function nearTarget(p){
 let best=null,d=Infinity;
 for(const [key,t] of Object.entries(targets)){
  const dist=Math.hypot(p.x-t.position[0],p.z-t.position[2]);
  if(dist<=t.range&&dist<d){best=key;d=dist}
 }
 return best;
}
// Walk to a tapped floor tile or prop, routing around the furniture. A
// line-of-sight pass removes corners that are unnecessary for the boots.
function clear(a,b){
 const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.075);
 for(let i=1;i<=n;i++)if(!canStand(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n))return false;
 return true;
}
export function pathTo(p,end){
 const start=[p.x,p.z];
 if(clear(start,end))return [end];
 if(!canStand(...end))return [];
 const step=.2,queue=[start],parent=new Map([[start,null]]),seen=new Set();
 for(let i=0;i<queue.length;i++){
  const a=queue[i];
  if(Math.hypot(a[0]-end[0],a[1]-end[1])<.32&&clear(a,end)){
   const result=[end];let last=a,ahead=a;
   while(last){
    if(!clear(last,result[0]))result.unshift(ahead);
    ahead=last;last=parent.get(last);
   }
   return result;
  }
  const x=Math.round(a[0]/step),z=Math.round(a[1]/step);
  for(const [u,v] of [[x,z+1],[x,z-1],[x+1,z],[x-1,z]]){
   const k=u*100+v,b=[u*step,v*step];
   if(seen.has(k)||!clear(a,b))continue;
   seen.add(k);queue.push(b);parent.set(b,a);
  }
 }
 return [];
}
export function approach(p,goal){
 const route=pathTo(p,typeof goal==='string'?targets[goal].stop:goal);
 p.route=route;p.goal=route.length&&typeof goal==='string'?goal:null;
 return !!route.length;
}
export function stepWalker(p,dx,dz,dt,overhead=false){
 let turn=overhead?0:p.orbit,x=dx*Math.cos(turn)+dz*Math.sin(turn),z=dz*Math.cos(turn)-dx*Math.sin(turn);
 let stride=1.77*dt;
 if(Math.hypot(x,z)>.08){p.route=[];p.goal=null}
 else if(p.route.length){
  const [u,v]=p.route[0];x=u-p.x;z=v-p.z;
  stride=Math.min(stride,Math.hypot(x,z));
 }
 const length=Math.hypot(x,z);
 const oldX=p.x,oldZ=p.z;
 if(length>.00001){
  x/=length;z/=length;
  const steps=Math.max(1,Math.ceil(stride/.05));
  for(let i=0;i<steps;i++){
   const u=p.x+x*stride/steps,v=p.z+z*stride/steps;
   if(canStand(u,v)){p.x=u;p.z=v}
   else if(canStand(u,p.z))p.x=u;
   else if(canStand(p.x,v))p.z=v;
  }
  const delta=Math.atan2(x,z)-p.yaw;p.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*17));
 }
 const dist=Math.hypot(p.x-oldX,p.z-oldZ);
 p.phase+=dist*5.10;p.speed+=(Math.min(1,dist/Math.max(.001,1.68*dt))-p.speed)*(1-Math.exp(-dt*19));
 if(p.route.length){
  const [u,v]=p.route[0];
  if(Math.hypot(p.x-u,p.z-v)<.028)p.route.shift();
  else if(dt>0&&dist<1e-5){p.route=[];p.goal=null}
 }
 if(!p.route.length&&p.goal){
  const key=p.goal,t=targets[key];p.goal=null;
  p.yaw=Math.atan2(t.position[0]-p.x,t.position[2]-p.z);
  if(Math.hypot(t.position[0]-p.x,t.position[2]-p.z)<=t.range)return key;
 }
 return null;
}

const cameraBlocks=[
 [0,4.65,6.65,.435],[0,-4.08,1.77,.82],[-3.27,-3.56,.69,.68],
 [-6.29,-.04,.46,1.32],[-2.52,4.28,1.26,.33],
 [0,-4.62,6.65,.49],[-6.61,0,.47,4.64],[6.61,0,.47,4.64]
];
export function lodgeCamera(width,height,room,cssHeight=height){
 const p=room.player,aspect=width>0&&height>0?width/height:1;
 const menu=!room.walking,stack=menu&&aspect<=1.1,wide=menu&&!stack;
 // Allow for the menu's minimum control sizes in CSS pixels, even on a
 // high-density screen. At tablet widths the left rail crowds the rider.
 const compact=clamp((670-cssHeight)/100,0,1);
 const tablet=wide?clamp((1.5-aspect)/.4,0,1):0;
 const narrow=wide?clamp((760-aspect*cssHeight)/220,0,1):0;
 let eye,aim,fov;
 if(room.overhead){
  const dist=Math.max(19.4,(wide?22:17.4)/aspect);
  eye=[.001,dist*.795,dist*.618+2.25];aim=[0,0,2.25];fov=.935;
 }else{
  const a=p.orbit,pitch=menu?.30:p.pitch;
  const sx=Math.sin(a),sz=Math.cos(a);
  let distance=menu?3.3:p.zoom;
  // Keep the camera inside the four walls when backing into a corner.
  for(const [value,dir,limit] of [[p.x,sx,WALL_X],[p.z,sz,WALL_Z]]){
   if(Math.abs(dir)>.001)distance=Math.min(distance,(limit-.42-Math.sign(dir)*value)/Math.abs(dir));
  }
  // A viewer can stand close to shelving, the front jamb, the tree or
  // the mantel. Stop the lens before the first tall obstruction.
  for(const [x,z,rx,rz] of cameraBlocks){
   const enterX=(x-p.x-Math.sign(sx)*rx)/(sx||1e-8),exitX=(x-p.x+Math.sign(sx)*rx)/(sx||1e-8);
   const enterZ=(z-p.z-Math.sign(sz)*rz)/(sz||1e-8),exitZ=(z-p.z+Math.sign(sz)*rz)/(sz||1e-8);
   if(!sx&&Math.abs(x-p.x)>rx||!sz&&Math.abs(z-p.z)>rz)continue;
   const near=Math.max(sx?enterX:-Infinity,sz?enterZ:-Infinity);
   if(near>=0&&near<=Math.min(sx?exitX:Infinity,sz?exitZ:Infinity))distance=Math.min(distance,near);
  }
  distance=Math.max(.07,distance);
  // Rise smoothly when the rider backs up against a wall. Keep their
  // boots and shoulders visible even at the very end of the porch.
  const lift=clamp((2.36-distance)/2.2,0,1);
  const head=1.08+.19*lift,lead=Math.min(1.07,distance*.31);
  eye=[p.x+sx*distance,Math.min(3.026,Math.max(1.95+lift,head+distance*Math.tan(pitch))),p.z+sz*distance];
  aim=[p.x-sx*lead,head-.25*lift,p.z-sz*lead];
  if(menu){
   // Look across the hearth on phones to include the far sofa and the cat.
   const portrait=clamp((.83-aspect)/.27,0,1);
   eye=[.04-1.28*portrait,2.32,4.22-.04*portrait];aim=[.075*portrait,1.26,-.52];
   // Leave room above a stacked title for the boots. In landscape, widen
   // the view as we pan so the other rider stays inside the right edge.
   const minimum=stack?1.345+.23*clamp((1020-cssHeight)/370,0,1)+.105*compact:1.035;
   const fit=Math.min(1.045*Math.pow(1.68/aspect,.26+.05*portrait),1.46+.13*portrait);
   fov=Math.max(minimum,fit)+.115*tablet+.19*narrow;
  }else{
   fov=clamp(.98*Math.pow(1.68/aspect,.26),.84,1.46);
  }
 }
 const projection=perspective(fov,aspect,.043,125);
 projection[8]=wide?-.263-.094*tablet-.08*narrow:0;
 projection[9]=stack?-.522-.128*compact:0;
 const vp=mul(projection,lookAt(eye,aim,[0,1,0]));
 return {vp,eye,aim,inv:invert(vp),aspect,near:.043};
}
function apply(m,[x,y,z]){
 const w=m[3]*x+m[7]*y+m[11]*z+m[15];
 return [(m[0]*x+m[4]*y+m[8]*z+m[12])/w,(m[1]*x+m[5]*y+m[9]*z+m[13])/w,(m[2]*x+m[6]*y+m[10]*z+m[14])/w,w];
}
export function projectPoint(camera,point){
 const [x,y,z,w]=apply(camera.vp,point);
 return [.5+x*.5,.5-y*.5,z,w];
}
export function floorPoint(camera,x,y){
 const to=apply(camera.inv,[2*x-1,1-2*y,.5]),a=camera.eye;
 if(to[1]>=a[1])return null;
 const t=a[1]/(a[1]-to[1]);
 return [a[0]+(to[0]-a[0])*t,a[2]+(to[2]-a[2])*t];
}
export function firelight(time,reduced=false){
 if(reduced)return 1;
 const a=Math.sin(time*8.3+.7*Math.cos(time*3));
 return 1+.065*a+.040*Math.sin(time*15.13)+.027*Math.sin(time*23.7)+.044*Math.sin(time*3.1);
}
