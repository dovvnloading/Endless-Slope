// Presentation only. The run owns the line of travel, speed and trick rotation.
import {clamp,scenicGround,height,smooth} from './world.js';
import {GRADE,KICKERS,RAIL} from './park.js';
import {norm,cross} from './math.js';

export const RIDER_SCALE=1.30;
export const SKI_CENTRE=.20,SKI_EDGE=.074,BOARD_EDGE=.19;

export function pressure(run){
 const ski=run.gear==='ski',rail=!!run.grind;
 const flight=smooth(0,.65,run.air||0),contact=rail?0:1-flight;
 const brake=contact*(run.brakeBlend||0);
 const edge=clamp((run.edge??run.turn??0)*(1-brake)+brake*(run.brakeSide||1)*.74,-1,1)*contact;
 const skid=(run.brakeSide||1)*brake*(ski?.62:.93);
 const speed=clamp((run.speed??17)/26,0,1);
 // Maximum edge angle grows with speed. On a rail the base stays flat.
 const bank=edge*(ski?.78:.72)*(.62+.38*speed);
 return {edge,skid,bank,brake,flight,speed};
}

// Fit a plane to the snow triangles underneath the running length. Work in
// the spun rider's frame, including when the rider slides across a rail.
export function slopeFrame(run){
 const {flight,skid}=pressure(run);
 const heading=run.heading+(run.spin||0)+skid,c=Math.cos(heading),s=Math.sin(heading);
 const {x,z,seed}=run,feature=run.grind||run.feature;
 let y,dx,dz;
 if(feature&&run.lift>0&&!run.air){
  let grade=-(feature.grade??GRADE);
  if(feature.type==='kicker'){
   const k=KICKERS[feature.variant],t=clamp(1+run.featureZ/k.length,0,1);
   grade+=1.5*t*(2-t)*k.lip/k.length;
  }else if(run.featureZ<-RAIL.length/2)grade+=RAIL.top/RAIL.ramp;
  y=height(x,z,seed)+run.lift;
  dx=grade*Math.sin(feature.rot-heading);
  dz=grade*Math.cos(feature.rot-heading);
 }else{
  const at=(u,v)=>scenicGround(x+c*u+s*v,z-s*u+c*v,seed);
  const span=RIDER_SCALE*(run.gear==='ski'?.67:.60);
  const front=at(0,span),back=at(0,-span),mid=at(0,0);
  dx=(at(.35,0)-at(-.35,0))/.7;
  dz=(front-back)/(2*span);
  y=Math.max(mid,(front+back)*.5);
  y+=flight*(height(x,z,seed)-y)+(run.air||0);
 }
 dx*=1-flight;
 dz=dz*(1-flight)+flight*clamp((run.vy||0)*.034,-.29,.24);
 const forward=norm([0,dz,1]),up=norm([-dx,1,-dz]),right=cross(up,forward);
 return {y:y+.004,c,s,right,up,forward};
}

// Shared by the colour pass, depth passes and Photo Studio.
export function placeOnSlope(pose,{right,up,forward}){
 const transform=(v,i=0)=>right.map((r,k)=>r*v[i]+up[k]*v[i+1]+forward[k]*v[i+2]);
 for(const part of pose){
  const m=part.matrix;
  part.offset=transform(part.offset);
  part.matrix=new Float32Array([...transform(m),...transform(m,3),...transform(m,6)]);
 }
 return pose;
}
