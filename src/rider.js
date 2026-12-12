// The rig faces +Z. Limbs run along their local +Y axis, from joint to
// joint. The same gear, skeleton and face serve every gameplay camera.
export {createRiderParts} from './rider-model.js';
import {norm,cross,sub} from './math.js';
import {clamp} from './world.js';
export const IDENTITY3=new Float32Array([1,0,0,0,1,0,0,0,1]);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const mul=(a,s)=>a.map(v=>v*s);
const yaw=(v,a)=>[v[0]*Math.cos(a)+v[2]*Math.sin(a),v[1],-v[0]*Math.sin(a)+v[2]*Math.cos(a)];
const roll=(v,a)=>[v[0]*Math.cos(a)-v[1]*Math.sin(a),v[0]*Math.sin(a)+v[1]*Math.cos(a),v[2]];
const turnMatrix=(a=0,b=0)=>new Float32Array([ ...roll(yaw([1,0,0],a),b),...roll(yaw([0,1,0],a),b),...roll(yaw([0,0,1],a),b)]);
function bone(a,b,rest,yawAngle=0){
 const delta=sub(b,a),l=Math.hypot(...delta)||.001,up=norm(delta);
 const front=yaw([0,0,1],yawAngle);let right=norm(cross(up,front));if(Math.hypot(...right)<.01)right=[1,0,0];
 const f=norm(cross(right,up));
 return new Float32Array([...right,...mul(up,l/rest),...f])
}

const transposeSide=(m,side)=>{
 // Mirror the pocket or thumb, preserving the length and bend of a bone.
 if(side===-1)for(let k=0;k<3;k++)m[k]=-m[k];
 return m;
};
function faceAndScarf(push,hip,neck,body,look,time,wind,reduced=false){
 const head=add(neck,[0,.006,.024]);
 push('head',head,look);
 const closed=!reduced&&time%4.81>4.69;
 push(closed?'blink':'eyes',head,look);
 if(wind===null)return; // The seated rider has tucked the scarf into the collar.
 const attach=[0,1,2].map(k=>hip[k]-.109*body[k]+.573*body[k+3]-.123*body[k+6]);
 // Leave the collar fixed while the trailing ends lift in the wind.
 const a=wind,c=Math.cos(a),s=Math.sin(a);
 const scarf=new Float32Array(body);
 for(let k=0;k<3;k++){
  scarf[k+3]=c*body[k+3]+s*body[k+6];
  scarf[k+6]=c*body[k+6]-s*body[k+3];
 }
 push('scarf',attach,scarf);
}
export function poseRider(run){
 const ski=run.gear==='ski',edge=clamp(run.edge??run.turn,-1,1),air=clamp(run.air/1.2,0,1),tuck=run.tuck||0,land=run.land||0;
 const grab=clamp(run.grabBlend||0,0,1)*air,grabStyle=run.grabCurrent||run.grabStyle||'',rail=run.grind?1:0;
 const crouch=clamp(.18+Math.abs(edge)*.16+tuck*.43+land*.31+air*.13+grab*.22,0,.88),stance=ski?0:Math.PI*.43;
 const rootRoll=-edge*.16+(run.railBalance||0)*.23*rail,parts=[],push=(key,offset,matrix=IDENTITY3)=>parts.push({key,offset,matrix});
 const base=(v)=>roll(v,rootRoll),angle=stance+edge*.10;
 push(ski?'skis':'board',[0,0,0],turnMatrix(0,rootRoll));
 const hip=[-edge*.22,1.07-crouch*.292-grab*.211,.025+tuck*.13-grab*.08],neck=[hip[0]-edge*.17,hip[1]+.605-crouch*.11-grab*.117,hip[2]+.06+tuck*.30-grab*.18];
 const torso=bone(hip,neck,.6,angle);push('torso',hip,torso);
 for(const side of [-1,1]){
  const foot=base(ski?[side*.20,.15,0]:[0,.21,-side*.38]);
  const bootYaw=ski?edge*.10:stance+side*.192;
  push('boot',foot,turnMatrix(bootYaw,rootRoll));
  const local=yaw([side*.132,0,0],angle),h=add(hip,local);
  const ankle=add(foot,base([0,.222,0])),knee=add(mul(add(ankle,h),.5),yaw([edge*-.07,.017,.073+crouch*.224],bootYaw));
  push('shin',ankle,bone(ankle,knee,.39,bootYaw));push('thigh',knee,transposeSide(bone(knee,h,.43,angle),side));
  const shoulder=add(neck,yaw([side*.246,-.066,0],angle));
  let elbow=add(shoulder,yaw([side*(.20+air*.15+rail*.13),-.21+tuck*.05+rail*.10,.04+air*.12],angle));
  let hand=add(elbow,yaw([side*(.045+air*.13+rail*.10),-.16+tuck*.14,.20+tuck*.12],angle));
  if(grab){
   // Real contact poses: the selected hand reaches the edge or tail while
   // the free arm counterbalances. Knees and torso compress with the hold.
   const back=grabStyle==='Melon'||grabStyle==='Japan',grabbing=side===(back?-1:1);
   if(grabbing){
    const target=grabStyle==='Tail grab'?[ski?.20:0,.20,-.72]:ski?[back?-.20:.20,.22,.04]:[back?.23:-.23,.22,back?.20:-.12];
    const bend=add(mul(add(shoulder,target),.5),[side*.13,.02,-.06]);
    hand=hand.map((v,i)=>v+(target[i]-v)*grab);elbow=elbow.map((v,i)=>v+(bend[i]-v)*grab);
   }else{elbow[1]+=.12*grab;hand[1]+=.32*grab;hand[0]+=side*.10*grab}
  }
  push('upper-arm',shoulder,bone(shoulder,elbow,.31,angle));push('forearm',elbow,transposeSide(bone(elbow,hand,.325,angle),side));
  if(ski){const tip=add(hand,[side*.09,-.85,-.25-tuck*.18]);push('pole',tip,bone(tip,hand,.93,0))}
 }
 faceAndScarf(push,hip,neck,torso,turnMatrix(edge*.16,-edge*.08),run.time,.45+.073*Math.sin(run.time*5));
 // A backflip turns the whole rider about the hips, head going back first.
 if(run.flip){const a=-run.flip,c=Math.cos(a),s=Math.sin(a),centre=.72,pitch=v=>[v[0],v[1]*c-v[2]*s,v[1]*s+v[2]*c];
  for(const part of parts){const o=pitch([part.offset[0],part.offset[1]-centre,part.offset[2]]);part.offset=[o[0],o[1]+centre,o[2]];const m=part.matrix;part.matrix=new Float32Array([...pitch([m[0],m[1],m[2]]),...pitch([m[3],m[4],m[5]]),...pitch([m[6],m[7],m[8]])])}}
 // A landed half-turn rides switch instead of snapping the model forwards.
 // The world heading and steering remain the same, so this is readable on a
 // keyboard as well as a stick. Future take-offs keep their switch stance.
 if(run.switchRiding)for(const part of parts){part.offset=yaw(part.offset,Math.PI);const m=part.matrix;part.matrix=new Float32Array([...yaw([m[0],m[1],m[2]],Math.PI),...yaw([m[3],m[4],m[5]],Math.PI),...yaw([m[6],m[7],m[8]],Math.PI)])}
 return parts;
}


// Relaxing by the hearth uses the same joints as walking.
export function poseLodgeGuest(time=0,reduced=false){
 return poseWalking({phase:0,speed:0},time,reduced,{at:'fire',amount:1});
}
// The cushion carries the hips. Keep both heels planted on the footstool
// as the shoulders rise and the rider looks over at their companion.
export function poseSeated(time=0,reduced=false){
 const parts=[],push=(key,offset,matrix)=>parts.push({key,offset,matrix});
 const t=reduced?0:time,breath=.006*Math.sin(t*1.73);
 const hip=[0,.835,0],neck=[0,1.418+breath,.131+breath];
 const body=bone(hip,neck,.6,.094);
 push('seated-torso',hip,body);
 for(const s of [-1,1]){
  const upper=add(hip,[s*.122,0,0]),knee=[s*.122,.803,.469];
  const foot=[s*.141,.177,.533+.03*s],ankle=add(foot,[0,.22,-.016]);
  push('thigh',knee,transposeSide(bone(knee,upper,.43),s));
  push('shin',ankle,bone(ankle,knee,.39));
  push('boot',foot,turnMatrix(s*.07));
  const shoulder=add(neck,[s*.243,-.072,-s*.023]);
  const elbow=[s*.311,1.061+breath,.166-s*.015],hand=[s*.134,.999,.413-s*.024];
  push('upper-arm',shoulder,bone(shoulder,elbow,.31));
  push('forearm',elbow,transposeSide(bone(elbow,hand,.325),s));
 }
 const look=turnMatrix(.36+.15*Math.sin(t*.54),-.065+.021*Math.sin(t*.83));
 faceAndScarf(push,hip,neck,body,look,t+2.25,null,reduced);
 return parts;
}
export function poseWalking(player,time,reduced=false,action=null){
 const pace=player.speed,t=player.phase,swing=Math.sin(t)*pace;
 const weight=action?.amount||0,warm=action?.at==='fire'?weight:0;
 const pet=action?.at==='cat'?weight:0,drink=action?.at==='mug'||action?.at==='cocoa'?weight:0;
 const bob=pace*.032*Math.cos(2*t)+(reduced?0:.005*Math.sin(time*2.1));
 const parts=[],push=(key,offset,matrix=IDENTITY3)=>parts.push({key,offset,matrix});
 const hip=[-.03*Math.cos(t)*pace,.995+bob-.313*pet,.0-.078*pet];
 const neck=add(hip,[.011*swing,.602-.172*pet,.044+pace*.033+.063*warm+.367*pet]);
 const twist=.125*swing+.096*pet,body=bone(hip,neck,.6,twist);
 push('torso',hip,body);
 for(const s of [-1,1]){
  // The planted foot follows a linear return stroke. During swing the
  // boot clears the floor and the knee lifts, with the other arm forward.
  const phase=s>0?t:t+Math.PI;
  const up=Math.max(0,Math.cos(phase)),lift=pace*.117*up*up;
  const step=up>0?Math.sin(phase):Math.asin(Math.sin(phase))*2/Math.PI;
  const foot=[s*.148,.001+lift,.369*pace*step+s*(.028+.133*pet)];
  const ankle=add(foot,[0,.22,-.016]),upper=add(hip,[s*.122,0,0]);
  const flex=Math.sqrt(Math.max(.002,.413**2-.25*sub(upper,ankle).reduce((acc,v)=>acc+v*v,0)));
  const knee=add(mul(add(upper,ankle),.5),[s*(.012+.052*pet),-.008,flex*.86]);
  push('boot',foot,turnMatrix(s*.072));
  push('shin',ankle,bone(ankle,knee,.39));
  push('thigh',knee,transposeSide(bone(knee,upper,.43),s));
  const shoulder=add(neck,[s*.246,-.068,-s*.042*swing]);
  const elbow=add(shoulder,[s*.097,-.279+.07*warm,-s*.13*swing-.047+.191*warm+.086*pet]);
  const hand=add(elbow,[s*.014,-.25,.134-s*.159*swing]);
  hand[0]-=s*(.205*warm+.177*pet);
  hand[1]+=warm*.338;hand[2]+=warm*.145;
  if(s===1){
   hand[2]+=pet*(.133+.025*Math.sin(8*time));hand[1]-=.046*pet;
   hand[0]-=.217*drink;hand[1]+=.375*drink;hand[2]+=.176*drink;
  }
  push('upper-arm',shoulder,bone(shoulder,elbow,.31));
  push('forearm',elbow,transposeSide(bone(elbow,hand,.325),s));
 }
 const look=turnMatrix(reduced?0:.07*Math.sin(time*.92),swing*.029);
 // Tilt the gaze down to the cat, or towards two open hands.
 const a=.434*pet+.158*warm,c=Math.cos(a),s=Math.sin(a);
 for(let k=0;k<3;k++){
  const y=look[k+3],z=look[k+6];look[k+3]=c*y+s*z;look[k+6]=c*z-s*y;
 }
 faceAndScarf(push,hip,neck,body,look,time,.05+.066*pace+.043*pace*Math.sin(t),reduced);
 return parts;
}
