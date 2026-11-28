// Explicit, small articulated rig. Parts share one root transform; joints are
// solved in rider-local coordinates so equipment, boots, knees and hands stay connected.
import {Builder} from './assets.js';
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
export function createRiderParts(){
 const map=new Map(),put=(key,fn)=>{const b=new Builder();fn(b);map.set(key,b.finish())};
 put('board',b=>{
  b.box(0,.03,0,.43,.085,1.49,'barkDark').box(0,.105,0,.45,.035,1.52,'rust').box(0,.125,-.65,.38,.055,.25,'cream').box(0,.125,.65,.38,.055,.25,'cream');
  b.box(0,.17,0,.34,.025,.82,'pineDark');for(const z of [-.37,.37])b.box(0,.15,z,.38,.075,.23,'charcoal');
  b.box(-.13,.151,-.45,.055,.015,.32,'gold').box(.12,.151,.44,.045,.015,.30,'gold');
 });
 put('skis',b=>{for(const x of [-.20,.20]){b.box(x,.035,0,.112,.062,1.62,'barkDark').box(x,.09,0,.11,.035,1.56,'cream').box(x,.125,-.70,.092,.055,.18,'rust').box(x,.12,.66,.092,.065,.22,'rust').box(x,.135,0,.145,.09,.33,'charcoal')}});
 put('boot',b=>{b.box(0,0,.04,.25,.13,.38,'barkDark').box(0,.115,.03,.23,.17,.34,'charcoal').box(0,.225,-.05,.21,.14,.22,'pineDark');b.box(0,.18,.13,.19,.045,.11,'cream')});
 put('shin',b=>{b.box(0,0,0,.22,.39,.23,'pineDark').box(0,.24,.06,.21,.12,.15,'46564b')});
 put('thigh',b=>{b.box(0,0,0,.25,.43,.26,'pineDark').box(0,.11,.12,.21,.23,.07,'46564b')});
 put('torso',b=>{
  b.box(0,0,0,.58,.57,.38,'rust').box(0,.12,-.19,.48,.36,.075,'9c513f').box(0,.48,0,.66,.15,.42,'rust');
  b.box(0,.55,0,.39,.105,.40,'cream').box(0,.18,.197,.046,.37,.025,'cream');
  b.box(-.20,.19,.2,.15,.11,.04,'woodDark').box(.20,.19,.2,.15,.11,.04,'woodDark');
  b.box(0,.24,-.238,.38,.33,.12,'woodDark').box(0,.27,-.31,.32,.27,.035,'wood').box(0,.42,-.31,.13,.04,.04,'cream');
 });
 put('upper-arm',b=>{b.box(0,0,0,.19,.31,.22,'rust').box(0,.03,0,.22,.10,.23,'9c513f')});
 put('forearm',b=>{b.box(0,0,0,.18,.25,.19,'rust').box(0,.18,0,.20,.095,.20,'cream').box(0,.25,0,.20,.16,.20,'charcoal')});
 put('head',b=>{
  b.box(0,0,0,.27,.12,.29,'cream').box(0,.09,0,.43,.37,.42,'pineDark').box(0,.39,0,.35,.10,.35,'rust').box(0,.47,0,.24,.06,.25,'cream');
  b.box(0,.18,.19,.42,.17,.095,'charcoal').box(0,.205,.25,.33,.10,.042,'a5c0c2').box(.08,.25,.279,.13,.027,.015,'e7e4ce');
  b.box(-.22,.18,0,.055,.12,.23,'cream').box(.22,.18,0,.055,.12,.23,'cream');
 });
 put('scarf',b=>{b.box(0,0,-.16,.16,.09,.32,'cream').box(0,-.02,-.37,.14,.07,.20,'cream').box(0,-.045,-.49,.14,.05,.055,'rust')});
 put('pole',b=>{b.box(0,0,0,.04,.93,.04,'woodDark').box(0,.81,0,.085,.13,.085,'charcoal').box(0,.045,0,.14,.035,.14,'charcoal')});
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
 return parts;
}
