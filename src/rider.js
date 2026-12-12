// Explicit, small articulated rig. Parts share one root transform; joints are
// solved in rider-local coordinates so equipment, boots, knees and hands stay connected.
// Each part is sculpted soft and round: a small, bundled-up rider with a big
// bobble hat. Limbs are modelled along +Y at their rest length.
import {Sculpt,blend,ease} from './sculpt.js';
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
const JACKET=[.87,.30,.23],JACKET_DEEP=[.70,.21,.17],PANTS=[.16,.39,.44],BOOT=[.17,.18,.21],MITTEN=[.96,.90,.78],SKIN=[.97,.79,.65],BLUSH=[.96,.60,.56];
const HAT=[.95,.72,.26],CREAM=[.97,.92,.80],DECK=[.36,.74,.70],CORAL=[.95,.52,.40],BASE=[.20,.22,.26],STEEL=[.34,.35,.38],LENS=[.36,.63,.79],COAL=[.13,.13,.15];
export function createRiderParts(){
 const map=new Map(),put=(key,fn)=>{const s=new Sculpt();fn(s);map.set(key,s.finish())};
 // A rounded deck with lifted tips and two bindings.
 put('board',s=>{
  s.block([0,.085,0],[.46,.075,1.68],null,{soft:.30,around:22,up:8,warp:p=>[p[0],p[1]+.13*Math.pow(Math.abs(p[2])/.84,3),p[2]],paint:(p,d)=>d[1]<-.2?BASE:blend(DECK,CORAL,ease(.42,.80,Math.abs(p[2])))});
  for(const z of [-.38,.38])s.block([0,.17,z],[.36,.10,.24],BOOT,{soft:.5,around:10,up:6});
 });
 put('skis',s=>{for(const x of [-.20,.20]){
  s.block([x,.06,0],[.135,.05,1.72],null,{soft:.30,around:16,up:6,warp:p=>[p[0],p[1]+(p[2]>0?.20*Math.pow(p[2]/.86,4):.05*Math.pow(-p[2]/.86,4)),p[2]],paint:(p,d)=>d[1]<-.2?BASE:blend(CREAM,CORAL,ease(.30,.86,p[2]))});
  s.block([x,.12,0],[.15,.085,.32],BOOT,{soft:.5,around:8,up:5});
 }});
 put('boot',s=>{s.block([0,.14,.03],[.27,.29,.40],BOOT,{soft:.62,around:12,up:7});s.ring([0,.27,-.02],.10,.045,PANTS,{around:10,across:5,squash:.8})});
 put('shin',s=>s.limb([0,0,0],[0,.39,0],.115,.125,PANTS));
 put('thigh',s=>s.limb([0,0,0],[0,.43,0],.13,.15,PANTS));
 // A puffy jacket with a knitted collar and a small pack.
 put('torso',s=>{
  s.ball([0,.30,0],[.345,.37,.275],null,{around:16,up:10,paint:p=>blend(JACKET_DEEP,JACKET,ease(-.02,.30,p[1]))});
  s.ring([0,.555,.01],.165,.075,CREAM,{around:14,across:6,squash:.85});
  s.limb([0,.10,.262],[0,.46,.235],.018,.018,CREAM,{around:5});
  s.ball([0,.30,-.27],[.20,.22,.13],PANTS,{around:10,up:7});
 });
 put('upper-arm',s=>s.limb([0,0,0],[0,.31,0],.105,.098,JACKET));
 put('forearm',s=>{s.limb([0,0,0],[0,.25,0],.098,.092,JACKET);s.ring([0,.235,0],.088,.035,CREAM,{around:10,across:5});s.ball([0,.325,0],[.105,.118,.105],MITTEN,{around:10,up:7})});
 // A big round head under a bobble hat, goggles pushed up, rosy cheeks.
 put('head',s=>{
  s.ball([0,.30,0],[.30,.29,.30],null,{around:18,up:12,paint:(p,d)=>d[1]>.10?HAT:SKIN});
  s.ring([0,.335,0],.292,.052,CREAM,{around:18,across:6,squash:.9});
  s.ball([0,.665,-.02],.108,CREAM,{around:10,up:7});
  s.ring([0,.44,0],.288,.024,COAL,{around:18,across:5});
  for(const x of [-.105,.105]){
   s.ball([x,.455,.262],[.088,.062,.04],LENS,{around:8,up:5});
   s.ball([x*.98,.255,.276],[.030,.040,.018],COAL,{around:6,up:4});
   s.ball([x*1.62,.185,.238],[.052,.036,.02],BLUSH,{around:6,up:4});
  }
 });
 put('scarf',s=>{
  s.rope([[.02,0,-.02],[0,-.01,-.20],[-.02,-.035,-.38],[0,-.05,-.54]],t=>.062*(1-.25*t),null,{around:6,paint:t=>Math.floor(t*4.99)%2?CREAM:PANTS});
  s.ball([0,-.05,-.57],[.07,.05,.05],CREAM,{around:6,up:4});
 });
 put('pole',s=>{s.limb([0,0,0],[0,.93,0],.016,.018,STEEL,{around:6});s.ring([0,.075,0],.062,.012,COAL,{around:10,across:4});s.limb([0,.80,0],[0,.93,0],.028,.03,COAL,{around:6})});
 return map;
}
export function poseRider(run){
 const ski=run.gear==='ski',edge=clamp(run.edge??run.turn,-1,1),air=clamp(run.air/1.2,0,1),tuck=run.tuck||0,land=run.land||0;
 const crouch=clamp(.18+Math.abs(edge)*.16+tuck*.43+land*.31+air*.13,0,.73),stance=ski?0:Math.PI*.43;
 const rootRoll=-edge*.16,parts=[],push=(key,offset,matrix=IDENTITY3)=>parts.push({key,offset,matrix});
 const base=(v)=>roll(v,rootRoll),angle=stance+edge*.10;
 push(ski?'skis':'board',[0,0,0],turnMatrix(0,rootRoll));
 const hip=[-edge*.22,.85-crouch*.22,.025+tuck*.13],neck=[hip[0]-edge*.17,hip[1]+.53-crouch*.11,hip[2]+.06+tuck*.30];
 const torso=bone(hip,neck,.55,angle);push('torso',hip,torso);
 for(const side of [-1,1]){
  const foot=base(ski?[side*.20,.15,0]:[0,.18,side*.38]);
  const bootYaw=ski?edge*.10:stance;
  push('boot',foot,turnMatrix(bootYaw,rootRoll));
  const local=yaw([side*.16,0,0],angle),h=add(hip,local);
  const ankle=add(foot,[0,.26,0]),knee=add(mul(add(ankle,h),.5),[edge*-.07,.02,.13+crouch*.25]);
  push('shin',ankle,bone(ankle,knee,.39,bootYaw));push('thigh',knee,bone(knee,h,.43,angle));
  const shoulder=add(neck,yaw([side*.32,-.065,0],angle));
  const elbow=add(shoulder,yaw([side*(.20+air*.15),-.21+tuck*.05,.04+air*.12],angle));
  const hand=add(elbow,yaw([side*(.045+air*.13),-.16+tuck*.14,.20+tuck*.12],angle));
  push('upper-arm',shoulder,bone(shoulder,elbow,.31,angle));push('forearm',elbow,bone(elbow,hand,.25,angle));
  if(ski){const tip=add(hand,[side*.09,-.85,-.25-tuck*.18]);push('pole',tip,bone(tip,hand,.93,0))}
 }
 push('head',add(neck,[0,.025,.05]),turnMatrix(edge*.16,-edge*.08));
 push('scarf',add(neck,[-.03,-.015,-.12]),turnMatrix(angle+Math.sin(run.time*5)*.12-edge*.22));
 // A backflip turns the whole rider about the hips, head going back first.
 if(run.flip){const a=-run.flip,c=Math.cos(a),s=Math.sin(a),centre=.72,pitch=v=>[v[0],v[1]*c-v[2]*s,v[1]*s+v[2]*c];
  for(const part of parts){const o=pitch([part.offset[0],part.offset[1]-centre,part.offset[2]]);part.offset=[o[0],o[1]+centre,o[2]];const m=part.matrix;part.matrix=new Float32Array([...pitch([m[0],m[1],m[2]]),...pitch([m[3],m[4],m[5]]),...pitch([m[6],m[7],m[8]])])}}
 return parts;
}

// Indoor stance shares the downhill skeleton and clothes. In the walking
// cycle the planted boot travels back at floor speed and the free knee bends.
export function poseWalking(player,time,reduced=false){
 const pace=player.speed,t=player.phase,swing=Math.sin(t)*pace;
 const bob=pace*.035*Math.abs(Math.cos(t))+(reduced?0:.006*Math.sin(time*2.1));
 const parts=[],push=(key,offset,matrix=IDENTITY3)=>parts.push({key,offset,matrix});
 const hip=[.035*swing,.91+bob,.02],neck=add(hip,[0,.549,.05+pace*.027]);
 push('torso',hip,bone(hip,neck,.55,swing*.113));
 for(const s of [-1,1]){
  const lift=pace*.132*Math.max(0,Math.cos(t)*s);
  const foot=[s*.167,.009+lift,s*.325*swing];
  const ankle=add(foot,[0,.232,-.016]),upper=add(hip,[s*.142,0,0]);
  const knee=add(mul(add(upper,ankle),.5),[0,0,.055+lift*.72]);
  push('boot',foot,turnMatrix(s*.072));
  push('shin',ankle,bone(ankle,knee,.39));
  push('thigh',knee,bone(knee,upper,.43));
  const shoulder=add(neck,[s*.276,-.085,-s*.066*swing]);
  const elbow=add(shoulder,[s*.101,-.262,-s*.097*swing]);
  const hand=add(elbow,[s*.039,-.189,.111-s*.124*swing]);
  push('upper-arm',shoulder,bone(shoulder,elbow,.31));
  push('forearm',elbow,bone(elbow,hand,.25));
 }
 push('head',add(neck,[0,.016,.023]),turnMatrix(reduced?0:.059*Math.sin(time*1.12),swing*.042));
 push('scarf',add(neck,[-.112,-.012,-.112]),turnMatrix(.26*swing));
 return parts;
}
