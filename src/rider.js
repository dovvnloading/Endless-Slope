// The rig faces +Z. Limbs run along their local +Y axis, from joint to
// joint. The same gear, skeleton and face serve every gameplay camera.
export {createRiderParts} from './rider-model.js';
import {norm,cross,sub,dot} from './math.js';
import {clamp} from './world.js';
import {pressure,SKI_CENTRE,SKI_EDGE,BOARD_EDGE} from './riding.js';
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
const transform=(m,v)=>[0,1,2].map(i=>m[i]*v[0]+m[i+3]*v[1]+m[i+6]*v[2]);
const pitch=(v,a)=>[v[0],v[1]*Math.cos(a)-v[2]*Math.sin(a),v[1]*Math.sin(a)+v[2]*Math.cos(a)];
const rotateBasis=(m,rotate)=>new Float32Array([0,3,6].flatMap(i=>rotate([m[i],m[i+1],m[i+2]])));
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

function faceAndScarf(push,hip,neck,body,look,time,wind,reduced=false,riding=false,guest=false){
 const head=add(neck,[0,.006,.024]);
 push('head',head,look);
 const closed=!reduced&&time%4.81>4.69;
 if(!riding||guest)push(closed&&!guest?'blink':'eyes',head,look);
 if(!guest){
  // Off the snow the goggles ride on the hat. On the descent they
  // pivot down around the strap, clear of nose and cheeks.
  if(riding)push('goggles',add(head,transform(look,[0,-.105,-.053])),rotateBasis(IDENTITY3,v=>transform(look,pitch(v,.16))));
  else push('goggles',head,look);
 }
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
// Solve the bend in the plane spanned by the two anchors and the preferred
// knee/elbow direction. The joint moves on an arc as the rider compresses.
function hinge(start,end,pole,first,second){
 const delta=sub(end,start),axis=norm(delta),d=Math.max(.001,Math.hypot(...delta));
 const along=clamp((d*d+first*first-second*second)/(2*d),0,d);
 const bend=norm(sub(pole,mul(axis,dot(pole,axis))));
 return add(add(start,mul(axis,along)),mul(bend,Math.sqrt(Math.max(0,first*first-along*along))));
}

export function poseRider(run,{guest=false,reduced=false}={}){
 const ski=run.gear==='ski',rail=run.grind?1:0,direction=run.switchRiding?-1:1;
 const {edge,bank,flight,speed,brake,skid}=pressure(run);
 const lean=edge*direction,load=Math.abs(lean),land=run.land||0;
 const grab=clamp(run.grabBlend||0,0,1)*flight,style=run.grabCurrent||run.grabStyle||'';
 const grabSide=style==='Melon'||style==='Japan'?-1:1,tail=style==='Tail grab';
 const tuck=(run.tuck||0)*(1-flight)*(1-rail)*(1-brake);
 const balance=(run.railBalance||0)*rail;
 const compression=clamp(.14*speed+.28*load+.54*tuck+.54*land+.22*brake+.18*flight+.12*rail,0,1);
 const parts=[],push=(key,offset,matrix=IDENTITY3)=>parts.push({key,offset,matrix});
 const bindings=[];
 let target;
 // Each ski edges about its own running edge, with a small inside ski lead.
 // Both board bindings share a single rigid deck, even during a grab.
 for(const side of [-1,1]){
  const pivot=ski?side*SKI_CENTRE:0;
  const rollAngle=-direction*bank*(ski?1-side*lean*.085:1)+(tail?0:grabSide*grab*(ski?.34:.79));
  const tip=tail?grab*.78:0;
  const orient=v=>pitch(roll(v,rollAngle),tip);
  const rise=Math.abs(Math.sin(rollAngle))*(ski?SKI_EDGE:BOARD_EDGE);
  const anchor=[pivot,rise+grab*.18,ski?side*lean*.084:0];
  const origin=sub(anchor,orient([pivot,0,0]));
  const onDeck=v=>add(origin,orient(v));
  if(!guest&&ski){
   push('skis',origin,rotateBasis(IDENTITY3,orient));
   parts.at(-1).half=side<0?0:1;
  }else if(side<0)push(ski?'skis':'board',origin,rotateBasis(IDENTITY3,orient));
  const yawAngle=ski?0:Math.PI/2+side*.24;
  const foot=onDeck(ski?[pivot,.15,0]:[0,.14,-side*.32]);
  const boot=rotateBasis(turnMatrix(yawAngle),orient);
  bindings.push({side,foot,boot,yawAngle});
  if(side===grabSide){
   // Palm centres sit one mitten radius above the actual top sheet.
   const grip=tail?[pivot,ski?.086:.098,-.72]:ski?[pivot+side*.048,.097,side<0?-.37:.36]:[side*.17,.085,-side*.065];
   target=onDeck(grip);
  }
 }
 const turn=ski?-.26*lean:Math.PI/2-direction*.50-lean*.13;
 const hipAngle=ski?-.09*lean:Math.PI/2-direction*.19;
 const hip=blend([
  (ski?.30*lean:.34*lean-.075+.07*lean)-balance*.17,
  (ski?1.116:1.06)-compression*.285,
  ski?-.065-.126*tuck-.055*land:direction*(.046-.107*brake)
 ],tail?[0,.84,-.18]:ski?[0,.79,.01]:[-grabSide*.09,.79,0],grab);
 // Keep shoulders quieter than the edged equipment. The heel-side sit
 // and the toe-side drive have different hip and chest positions.
 const chest=ski?[.115*lean-balance*.15,.192+.59*tuck+.12*land]:
  [.192+.07*lean-balance*.15,.18+.32*tuck+.09*land];
 const forward=ski?[chest[0],1,chest[1]]:[chest[0],1,direction*chest[1]];
 const reach=tail?[.12,.46,-.82]:ski?[grabSide*.47,.47,grabSide*.64]:[grabSide*.78,.46,0];
 const neck=add(hip,mul(norm(blend(forward,reach,grab)),.599));
 const angle=turn-.32*skid+(ski&&direction<0?.62:0);
 const torso=bone(hip,neck,.6,angle);
 push('torso',hip,torso);
 for(const {side,foot,boot,yawAngle} of bindings){
  push('boot',foot,boot);
  const ankle=add(foot,transform(boot,[0,.222,-.016]));
  const joint=add(hip,yaw([side*.132,-side*lean*.033,0],hipAngle));
  const pole=ski?[.55*lean+side*.08,0,1]:[1,0,-side*.32];
  const knee=hinge(ankle,joint,pole,.39,.43);
  push('shin',ankle,bone(ankle,knee,.39,yawAngle));
  push('thigh',knee,transposeSide(bone(knee,joint,.43,hipAngle),side));
  const shoulder=add(neck,transform(torso,[side*.245,-.066,0]));
  const wide=.26*flight+.23*rail;
  let hand;
  if(ski){
   // Hands ahead of the body. The inside wrist comes through while
   // both pole baskets stream behind the boots in a downhill tuck.
   hand=add(shoulder,[side*(.19-.29*tuck+wide),-.39+.19*tuck+.27*flight+.19*rail+side*lean*.07,.29+.13*tuck+side*lean*.09]);
  }else{
   const lead=side===-direction;
   hand=add(shoulder,[.075+lean*(lead?.14:-.19)+side*balance*.18,
    -.401+.17*load+.24*flight+.22*rail-.11*side*lean,
    -side*(.246+.09*load+wide-.15*tuck)]);
  }
  if(side===grabSide)hand=blend(hand,target,grab);
  else hand=add(hand,mul([side*.13,.26,.095],grab));
  const elbow=hinge(shoulder,hand,yaw([side*.65,-.46,-1],angle),.31,.325);
  push('upper-arm',shoulder,bone(shoulder,elbow,.31,angle));
  push('forearm',elbow,transposeSide(bone(elbow,hand,.325,angle),side));
  if(ski){
   const drop=clamp(hand[1]-.046-.25*tuck-.17*flight-.09*rail,.05,.89);
   const spread=side*(.168+.098*load+.11*flight);
   const trail=Math.sqrt(Math.max(0,.93**2-drop**2-spread**2));
   const end=add(hand,[spread,-drop,-direction*trail]);
   push('pole',end,bone(end,hand,.93));
  }
 }
 const lookYaw=ski?(direction<0?1.96:0)+.19*lean:Math.PI/2-direction*1.27+.15*lean;
 const look=turnMatrix(lookYaw-.58*skid,-.075*lean);
 const wind=.24+.34*speed+(reduced?0:.059*Math.sin((run.time||0)*8));
 faceAndScarf(push,hip,neck,torso,look,run.time||0,wind,reduced,true,guest);
 // The half turn persists after a switch landing. Keep feet and gear in
 // the same frame through the entire rotation, including during flips.
 if(run.flip||direction<0){
  const rotate=v=>{
   const p=run.flip?pitch(v,-run.flip):v;
   return direction<0?[-p[0],p[1],-p[2]]:p;
  };
  const centre=[0,.72,0];
  for(const part of parts){
   part.offset=add(centre,rotate(sub(part.offset,centre)));
   part.matrix=rotateBasis(part.matrix,rotate);
  }
 }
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
