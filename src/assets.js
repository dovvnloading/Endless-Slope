// Everything that stands on the slope besides trees and rock: the refuge
// cabin, lanterns, trail markers, signs, cairns, grass and the odd snowman.
// Build the models once at start-up.
import {hash} from './world.js';
import {Sculpt,blend,ease} from './sculpt.js';
import {spruce,boulder,fallenLog,stump,SNOW,SNOW_SHADE} from './scenery.js';
import {KICKERS,RAIL,GRADES,kickerRise,railRise} from './park.js';
import {addWildModels} from './alpine-wilds.js';
import {addMountainLifeModels} from './mountain-life.js';

const WOOD=[.60,.44,.31],WOOD_DARK=[.40,.29,.22],TIMBER=[[.58,.42,.30],[.52,.37,.26],[.63,.46,.33]],PLANK=[.31,.24,.21];
const STONE=[.56,.56,.57],STONE_DARK=[.40,.41,.44],PINE=[.20,.42,.30],CHERRY=[.80,.27,.22],CREAM=[.95,.88,.74],BRASS=[.86,.66,.36],COAL=[.13,.13,.15];
const WINDOW=[2.2,1.25,.5],EMBER=[1.8,.95,.30],ICE=[.80,.90,.97];
const pebble=p=>blend(STONE_DARK,STONE,.5+.5*Math.sin(p[0]*4.1+p[1]*5.3+p[2]*3.7));

// Dry grass standing through the snow, with one small drift at its foot.
function tuft(v){
 const s=new Sculpt();
 for(let j=0;j<6;j++){
  const x=(hash(j,v,12)-.5)*.7,z=(hash(j,v,13)-.5)*.7,h=.20+hash(j,v,14)*.34,lean=(hash(j,v,15)-.5)*.22;
  s.lathe([[0,0],[.028,0],[.020,h*.6],[0,h]],null,{base:[x,0,z],axis:[lean,1,(hash(j,v,16)-.5)*.2],around:5,paint:(p,t)=>blend([.50,.46,.32],[.74,.68,.46],t)});
 }
 s.ball([0,.02,0],[.30,.07,.26],SNOW,{around:8,up:4});
 return s.finish();
}

// Trail counterpart of the cutaway. Local +Z is the door. The other
// gable faces approaching riders, so the warm dining bay and upper truss
// read even when the porch is on the far side of the building.
function cabin(){
 const s=new Sculpt(),oak=[.43,.26,.16],cedar=[.56,.36,.22],endgrain=[.65,.45,.29],
  soot=[.16,.14,.15],mortar=[.32,.30,.29],open=[.24,.14,.12];
 // Planed timbers with crisp, flat joints. Work in
 // wall space so the casements have the same reveals on each elevation.
 let side=0;
 const turn=([x,y,z])=>[[x,y,z],[z,y,-x],[-x,y,-z],[-z,y,x]][side];
 function timber(x,y,z,w,h,d,c,angle=0){
  const a=Math.cos(angle),b=Math.sin(angle),rot=([i,j,k])=>turn([a*i-b*j,b*i+a*j,k]);
  const origin=turn([x,y,z]);
  for(let face=0;face<3;face++)for(const sign of [-1,1]){
   const n=[0,0,0];n[face]=sign;
   const normal=rot(n);
   for(const corner of [0,1,3,0,3,2]){
    const v=n.slice();v[(face+1)%3]=corner&1?1:-1;v[(face+2)%3]=corner&2?1:-1;
    const p=rot([v[0]*w/2,v[1]*h/2,v[2]*d/2]);
    const k=c[0]>1?1:1+.04*v[1]+.023*v[2]-(face===0&&w>h?.10:0);
    s.data.push(origin[0]+p[0],origin[1]+p[1],origin[2]+p[2],...normal,c[0]*k,c[1]*k,c[2]*k);
   }
  }
 }
 const drift=(p,r)=>s.ball(turn(p),side%2?[r[2],r[1],r[0]]:r,SNOW,{around:10,up:4});
 const stone=(p,d,i)=>s.block(turn(p),d,blend(STONE_DARK,STONE,hash(i,side,37)),{soft:.34,around:8,up:4});
 function casement(x,y,z,w,h){
  timber(x,y,z,w+.18,h+.16,.14,oak);
  timber(x,y,z+.086,w,h,.035,WINDOW);
  timber(x,y,z+.127,.062,h,.078,oak);
  timber(x,y+h*.15,z+.13,w,.053,.07,oak);
  timber(x,y-h*.5-.09,z+.052,w+.29,.091,.32,cedar);
  drift([x,y-h*.5-.01,z+.166],[w*.56,.071,.122]);
 }
 timber(0,.165,0,4.47,.70,4.02,mortar);
 timber(0,1.6,0,4.27,2.32,3.80,open);
 for(side=0;side<4;side++){
  const gable=side%2===0,w=gable?4.42:3.92,z=gable?1.927:2.163;
  for(let k=0;k<7;k++)stone([(k-3)*w/7,.23,z-.04],gable?[w/7,.48,.26]:[.26,.48,w/7],k);
  for(let row=0;row<10;row++){
   const c=blend(oak,cedar,.18+.8*hash(row,side,29));
   timber(0,.589+row*.226,z,w,.216,.108,c);
  }
  for(const sign of [-1,1]){
   const x=sign*(w*.5-.13);
   timber(x,1.6,z+.025,.185,2.54,.19,oak);
   timber(x,2.54,z+.233,.165,.15,.76,cedar);
   for(const y of [1.04,2.17])timber(x,y,z+.032,.192,.083,.20,soot);
  }
  timber(0,2.69,z+.04,w+.26,.18,.25,oak);
  if(gable){
   for(let row=0;row<7;row++)timber(0,2.85+row*.198,z-.03,4.36-row*.62,.195,.118,row%2?oak:cedar);
   for(const sign of [-1,1]){
    timber(sign*1.27,3.375,2.28,3.1,.165,.33,oak,-sign*.545);
    timber(sign*.89,3.05,2.18,1.18,.084,.14,cedar,-sign*.573);
    timber(sign*1.79,2.78,2.24,.145,.38,.48,endgrain);
    casement(sign*1.397,1.62,z+.09,.937,1.13);
   }
   timber(0,2.75,2.15,4.56,.18,.34,cedar);
   timber(0,3.427,z+.152,.74,.903,.154,oak);
   timber(0,3.427,z+.24,.532,.68,.061,EMBER);
   timber(0,3.45,z+.283,.049,.77,.06,oak);
   timber(0,3.49,z+.285,.59,.048,.06,oak);
   timber(0,4.052,2.227,.20,.23,.602,endgrain);
   for(let k=-6;k<=6;k++){
    const x=k*.321,y=2.58-.095*Math.cos(x*3.16);
    s.ball(turn([x,y,2.282]),.042,WINDOW,{around:5,up:3});
   }
  }else{
   for(const x of [-.913,.913])casement(x,1.58,z+.091,1.15,1.10);
   for(let i=-2;i<=2;i++)timber(i*.865,2.612,z+.26,.16,.18,.754,cedar);
  }
 }
 side=0;
 // Paired plank doors, iron straps, brass handles and entry lamps.
 timber(0,1.385,2,1.425,2.115,.2,oak);
 timber(0,1.382,2.11,1.189,1.97,.034,open);
 for(const sign of [-1,1]){
  for(let k=0;k<3;k++)timber(sign*(.11+k*.188),1.36,2.145,.18,1.888,.066,TIMBER[k]);
  timber(sign*.301,1.86,2.185,.417,.461,.024,EMBER);
  timber(sign*.301,1.86,2.204,.038,.469,.046,oak);
  for(const y of [.6,1.485])timber(sign*.416,y,2.18,.298,.076,.045,soot);
  timber(sign*.091,1.24,2.235,.046,.192,.056,BRASS);
  timber(sign*.778,1.99,2.173,.126,.226,.133,WINDOW);
  for(const y of [1.86,2.13])timber(sign*.778,y,2.17,.20,.046,.19,soot);
 }
 for(let i=0;i<3;i++){
  timber(0,.309-i*.112,2.229+i*.29,1.84+i*.188,.15,.32,STONE_DARK);
  for(const sign of [-1,1])drift([sign*(.72+i*.091),.386-i*.112,2.23+i*.29],[.31,.055,.18]);
 }
 side=2;casement(0,1.535,2.038,1.10,1.40);
 // Cut ends of split firewood stacked against the lee wall.
 for(let i=0;i<12;i++){
  const x=(i%6-2.5)*.203,y=.106+Math.floor(i/6)*.19;
  s.lathe([[.099,0],[.105,.376],[.087,.39],[0,.39]],null,{base:[x,y,-1.996],axis:[0,0,-1],around:7,paint:(p,t)=>t>.52?endgrain:oak});
 }
 drift([0,.43,2.19],[.81,.09,.242]);
 side=0;
 // Two overhanging rafters carry a soft continuous snow layer. Snow
 // sags over the fascia, ending in narrow streaks of ice.
 const pitch=x=>4.22-.603*Math.abs(x);
 for(const sign of [-1,1]){
  timber(sign*1.365,3.398,0,3.25,.172,5.05,oak,-sign*.543);
  timber(sign*2.738,2.494,0,.113,.202,5.09,PLANK);
  for(let k=0;k<15;k++){
   const z=-2.29+k*.323+.092*Math.sin(k*2.7+sign),length=.085+.31*hash(k,31,909+sign);
   s.lathe([[0,-length],[.037,.02]],ICE,{base:[sign*2.78,pitch(2.78)+.021,z],around:5});
  }
 }
 s.block([0,0,0],[5.78,.47,5.33],null,{soft:.38,around:48,up:14,
  warp:([x,y,z])=>[x,pitch(x)+.24+y-.108*Math.pow(x/2.89,6)+.035*Math.sin(z*2.3+x*1.1),z],
  paint:p=>blend(SNOW_SHADE,SNOW,ease(2.3,4.2,p[1]))});
 // The stack meets the existing plume above the ridge.
 timber(1.12,4.065,-.77,.72,1.51,.73,mortar);
 for(let k=0;k<6;k++)for(const sign of [-1,1]){
  const p=k%2?[sign*.18,0]:[0,sign*.18];
  stone([1.12+p[0],3.647+k*.209,-.77+p[1]],k%2?[.356,.214,.79]:[.78,.214,.355],7+k+sign);
 }
 timber(1.12,4.877,-.77,.92,.153,.88,soot);
 s.block([1.12,4.985,-.77],[.97,.18,.937],SNOW,{soft:.47,around:16,up:6});
 for(const sign of [-1,1])s.lathe([[.136,0],[.117,.162],[.137,.17],[.137,.21],[.09,.21],[.086,.16],[0,.15]],soot,
  {base:[1.12+sign*.2,4.953,-.77],around:12});
 return s.finish();
}

// A trail marker: a candy-striped pole, a small pennant and a warm light on top.
function marker(){
 const s=new Sculpt();
 s.lathe([[0,0],[.075,0],[.062,.06],[.052,1.30],[0,1.33]],null,{around:8,paint:p=>Math.floor(p[1]/.16)%2?CHERRY:CREAM});
 s.surface(6,4,(u,v)=>{const x=.05+u*.52,sag=.03*Math.sin(u*Math.PI*1.6),half=.15*(1-u*.82);return {p:[x,1.08+(v-.5)*2*half+sag,.03*Math.sin(u*4)],out:[0,0,1],c:blend(CHERRY,[.93,.45,.30],u)}},{wrap:false});
 s.ball([0,1.42,0],.115,EMBER,{around:10,up:6});
 s.ball([0,1.535,0],[.10,.045,.10],SNOW,{around:8,up:4});
 s.ball([0,.03,0],[.22,.07,.22],SNOW,{around:8,up:4});
 return s.finish();
}

// A trail lantern: a rounded post, a glowing globe and a little snow hat.
function lantern(){
 const s=new Sculpt();
 s.ball([0,.07,0],[.26,.12,.25],null,{around:10,up:5,paint:pebble});
 s.lathe([[0,.08],[.085,.08],[.065,.30],[.055,1.24],[.11,1.32],[0,1.34]],WOOD_DARK,{around:8});
 s.ball([0,1.50,0],[.19,.20,.19],WINDOW,{around:12,up:8});
 for(let k=0;k<4;k++){const a=k*Math.PI/2+.785;s.limb([Math.cos(a)*.17,1.33,Math.sin(a)*.17],[Math.cos(a)*.15,1.69,Math.sin(a)*.15],.018,.018,COAL,{around:5})}
 s.lathe([[0,1.66],[.25,1.68],[.20,1.76],[.07,1.86],[0,1.88]],COAL,{around:10});
 s.ball([0,1.89,0],[.20,.075,.20],SNOW,{around:10,up:5});
 s.ball([.05,.06,.04],[.34,.07,.32],SNOW,{around:10,up:4});
 return s.finish();
}

// A wooden waymark with an arrow and a rounded ridge of snow.
function sign(){
 const s=new Sculpt();
 s.limb([0,0,0],[0,1.58,0],.085,.07,WOOD_DARK,{around:8});
 s.block([0,1.40,.02],[1.24,.42,.16],WOOD,{soft:.34,around:14,up:6});
 s.block([-.05,1.40,.105],[.62,.085,.03],CREAM,{soft:.4,around:10,up:4});
 for(const side of [-1,1])s.limb([.26,1.40,.105],[.12,1.40+side*.12,.105],.035,.03,CREAM,{around:5});
 s.block([-.20,.80,.02],[.70,.30,.15],CHERRY,{soft:.36,around:12,up:6});
 s.ball([0,1.63,.02],[.62,.085,.12],SNOW,{around:12,up:5});
 s.ball([-.20,.965,.02],[.36,.055,.10],SNOW,{around:10,up:4});
 return s.finish();
}

// Balanced stones left by other riders.
function cairn(){
 const s=new Sculpt();
 for(const [y,rx,ry,rz,dx] of [[.11,.44,.12,.36,0],[.31,.33,.11,.29,-.05],[.49,.24,.10,.21,.04],[.65,.15,.085,.14,.01]])s.ball([dx,y,0],[rx,ry,rz],null,{around:10,up:6,paint:pebble});
 s.ball([.01,.74,0],[.11,.04,.10],SNOW,{around:8,up:4});
 s.ball([-.26,.05,.16],[.26,.06,.2],SNOW,{around:8,up:4});
 return s.finish();
}

// A flat stepping stone, swept half clear, for the path to a cabin door.
function paver(v){
 const s=new Sculpt(),rx=.50+v*.07,rz=.40-v*.04;
 s.block([0,.012,0],[rx*2,.05,rz*2],null,{soft:.5,around:12,up:4,warp:(p,d)=>[p[0]*(1+.12*Math.sin(d[2]*4+v)),p[1],p[2]*(1+.10*Math.cos(d[0]*5+v*2))],
  paint:p=>blend(blend([.30,.29,.31],[.46,.44,.44],.5+.5*Math.sin(p[0]*9+p[2]*7+v)),SNOW,ease(.55,.95,.5+.5*Math.sin(p[0]*5+v*3)*Math.cos(p[2]*6+v)))});
 return s.finish();
}

// Somebody built a snowman by the cabin.
function snowman(){
 const s=new Sculpt(),snow=p=>blend(SNOW_SHADE,SNOW,ease(0,1.6,p[1]));
 s.ball([0,.42,0],[.50,.46,.50],null,{around:14,up:9,paint:snow});
 s.ball([0,1.04,0],[.36,.33,.36],null,{around:14,up:9,paint:snow});
 s.ball([0,1.52,0],.255,null,{around:14,up:9,paint:snow});
 for(const x of [-.09,.09])s.ball([x,1.58,.225],.032,COAL,{around:6,up:4});
 for(let k=0;k<5;k++){const a=-.5+k*.25;s.ball([Math.sin(a)*.13,1.455-Math.cos(a)*.045,.228],.019,COAL,{around:5,up:3})}
 s.lathe([[0,0],[.045,0],[0,.24]],[.93,.50,.18],{base:[0,1.515,.235],axis:[0,-.08,1],around:6});
 for(const y of [.92,1.06,1.20])s.ball([0,y,.345-Math.abs(y-1.06)*.22],.03,COAL,{around:6,up:4});
 // A scarf, a pot for a hat, and two twig arms.
 s.ring([0,1.30,0],.255,.065,CHERRY,{around:14,across:6,squash:.8});
 s.rope([[.20,1.30,.17],[.26,1.12,.22],[.24,.92,.25]],.055,CHERRY,{around:6});
 s.lathe([[0,1.70],[.25,1.70],[.25,1.73],[.17,1.75],[.165,1.97],[0,1.99]],COAL,{around:12});
 s.ring([0,1.775,0],.172,.022,CHERRY,{around:12,across:5});
 for(const side of [-1,1]){
  s.limb([side*.30,1.10,0],[side*.74,1.36,.06],.026,.018,WOOD_DARK,{around:5});
  s.limb([side*.62,1.29,.05],[side*.72,1.50,.02],.016,.010,WOOD_DARK,{around:5});
 }
 return s.finish();
}

// The tricks course. Its snow is shaped by the same functions the ride uses, on
// the grade the trail falls at, so a rider sits exactly on what is drawn.
const PEEL=[.86,.72,.52],PEEL_DARK=[.70,.55,.38],DYE=[.20,.43,.74],SPRIG=[.16,.38,.27];
// A fir sprig pushed into the snow, the way a park is marked out in the Alps.
function sprig(s,x,y,z,size=1,lean=0){
 s.lathe([[0,-.06],[.20*size,.02],[.15*size,.20*size],[.085*size,.44*size],[0,.74*size]],null,{base:[x,y,z],axis:[lean,1,.06],around:7,shape:a=>1+.22*Math.sin(a*7),paint:(p,v)=>blend(SPRIG,[.26,.48,.34],v)});
 s.ball([x+lean*.3,y+.66*size,z],[.07*size,.04*size,.07*size],SNOW,{around:6,up:4});
}
// A banner flag on a tall pole with a small lamp at its tip: it marks a lip from far up the hill.
function banner(s,x,y,z,side,tall=3.1){
 s.limb([x,y-.4,z],[x,y+tall,z],.055,.04,WOOD_DARK,{around:6});
 s.surface(3,8,(u,t)=>{const h=y+tall-.12-t*1.75,w=(.16+u*.50)*(1-.25*t);return {p:[x+side*w,h,z+.07*Math.sin(t*5.2+u*2.2)],out:[0,0,1],c:t>.30&&t<.46?CREAM:blend(CHERRY,[.93,.45,.30],u*.5)}},{wrap:false});
 s.ball([x,y+tall+.10,z],.105,EMBER,{around:8,up:5});
 s.ball([x,y+.02,z],[.26,.08,.24],SNOW,{around:8,up:4});
}
// A kicker: a groomed deck of snow held up at the lip by a wall of stacked logs,
// with blue dye lines, fir sprigs down both shoulders and a banner at each corner.
function kicker(v,GRADE){
 const k=KICKERS[v],s=new Sculpt(),half=k.width/2,L=k.length,reach=half+1.9,z0=-L-1.8,z1=1.9;
 const rise=z=>z<=0?kickerRise(v,Math.max(z,-L)):k.lip*(1-ease(.22,1.3,z));
 const shoulder=x=>1-ease(half-.05,reach-.2,Math.abs(x));
 const top=(x,z)=>-GRADE*z+rise(z)*shoulder(x);
 s.surface(30,40,(u,t)=>{
  const x=(u*2-1)*reach,z=z0+(z1-z0)*t,deck=shoulder(x),buried=(1-ease(z0,z0+1.0,z))+ease(z1-.5,z1,z)+ease(reach-.45,reach,Math.abs(x));
  const y=top(x,z)-.30*Math.min(1,buried);
  // Corduroy from the groomer, a dyed take-off line before the lip and dashes along both edges.
  const cord=.5+.5*Math.sin(x*15.7),face=z>0?ease(0,.6,z):0,onDeck=deck>.97&&z<0&&z>-L;
  const line=onDeck&&z>-1.05&&z<-.50?1:0,dash=onDeck&&Math.abs(x)>half-.42&&Math.abs(x)<half-.14&&Math.floor((z+L)/.8)%2===0?1:0;
  let c=blend(SNOW_SHADE,SNOW,.45+.55*deck*(.72+.28*cord));
  c=blend(c,[.74,.82,.93],face*.8);c=blend(c,DYE,Math.max(line,dash)*.92);
  return {p:[x,y,z],out:[0,1,0],c};
 },{wrap:false});
 // The log wall under the lip, a post at each end, and a drift along its foot.
 const r=.20,rows=Math.max(2,Math.round((k.lip-.05)/(r*1.86))),wz=.62;
 for(let i=0;i<rows;i++){const y=-GRADE*wz+r*.6+i*r*1.86,lean=(rows-1-i)*.035;s.limb([-half-.18+(i%2)*.14,y,wz+lean],[half+.18-(i%2)*.14,y,wz+lean],r,r,TIMBER[i%3],{around:9})}
 for(const side of [-1,1]){
  s.limb([side*(half+.02),-GRADE*wz-.5,wz+.30],[side*(half+.02),-GRADE*wz+k.lip+.12,wz+.24],.15,.13,WOOD_DARK,{around:8});
  s.ball([side*(half+.02),-GRADE*wz+k.lip+.20,wz+.24],[.19,.09,.19],SNOW,{around:8,up:4});
 }
 s.ball([0,-GRADE*(wz+.5)+.02,wz+.52],[half+.6,.16,.46],SNOW,{around:14,up:4});
 const marks=Math.round(L/1.7);
 for(const side of [-1,1]){
  for(let i=0;i<marks;i++){const z=-L+.5+(i+.5)*(L-.9)/marks,x=side*(half+.62+.14*Math.sin(i*2.3+v));sprig(s,x,top(x,z)-.03,z,1.05+.35*hash(i,v,61+side),side*.10)}
  const x=side*(half+.55),z=-.30;banner(s,x,top(x,z)-.05,z,side,2.7+v*.35);
 }
 return s.finish();
}
// A rail: one long peeled log on crossed trestles, with a snow ramp that rides up on to it.
function rail(pole,GRADE){
 const s=new Sculpt(),a=-RAIL.length/2,b=RAIL.length/2,r=.23,line=z=>-GRADE*z+RAIL.top-r;
 s.lathe([[0,0],[r*.86,0],[r,.06],[r,RAIL.length-.06],[r*.86,RAIL.length],[0,RAIL.length]],null,{base:[0,line(a),a],axis:[0,line(b)-line(a),RAIL.length],around:12,
  paint:(p,v,angle,row)=>row<2||row>3?blend(PEEL_DARK,PEEL,.5+.5*Math.sin(Math.hypot(p[0],p[1]-line(p[2]))*60)):blend(PEEL_DARK,PEEL,.62+.38*Math.sin(p[2]*2.1+angle*3))});
 for(const z of [a+1.6,a+6.4,0,b-6.4,b-1.6]){
  const y=line(z)-.02,foot=-GRADE*z-.35;
  for(const side of [-1,1])s.limb([side*.72,foot,z-.14*side],[-side*.18,y+.02,z-.14*side],.10,.085,WOOD_DARK,{around:7});
  s.ball([0,-GRADE*z+.02,z],[.92,.13,.46],SNOW,{around:10,up:4});
 }
 // The ride-on ramp, dyed down its middle so the line on to the log is plain.
 const z0=a-RAIL.ramp-.9,z1=a+.7,w=1.45;
 s.surface(14,16,(u,t)=>{
  const x=(u*2-1)*w,z=z0+(z1-z0)*t,crest=1-ease(.34,w-.1,Math.abs(x)),edge=(1-ease(z0,z0+.6,z))+ease(w-.35,w,Math.abs(x));
  const y=-GRADE*z+railRise(Math.min(z,a))*crest*(1-ease(a,z1,z)*.55)-.26*Math.min(1,edge);
  return {p:[x,y,z],out:[0,1,0],c:blend(blend(SNOW_SHADE,SNOW,.5+.5*crest),DYE,Math.abs(x)<.12&&z<a-.2&&z>z0+.7?.9:0)};
 },{wrap:false});
 for(const side of [-1,1]){
  for(let i=0;i<2;i++){const z=a-RAIL.ramp+.5+i*1.5;sprig(s,side*1.45,-GRADE*z-.03,z,1.1,side*.12)}
  const z=a-RAIL.ramp-.2;s.place(pole,[side*1.6,-GRADE*z-.05,z],side>0?0:Math.PI,1.1);
 }
 return s.finish();
}
// The gate at each end of the course: two log posts, a beam under a ridge of
// snow, a string of lights, bunting, and a board: chevrons to start, chequers to finish.
function gate(finish){
 const s=new Sculpt(),span=5.6,tall=4.5;
 for(const side of [-1,1]){
  s.limb([side*span,-.6,0],[side*span,tall,0],.27,.22,TIMBER[side>0?0:2],{around:10});
  s.limb([side*(span-1.5),tall-.25,0],[side*span,tall-1.7,0],.12,.11,WOOD_DARK,{around:7});
  s.ball([side*span,.02,.05],[.72,.16,.62],SNOW,{around:10,up:5});
  s.ball([side*span,tall+.10,0],[.30,.13,.30],SNOW,{around:8,up:4});
 }
 s.limb([-span-.5,tall-.28,0],[span+.5,tall-.28,0],.21,.21,TIMBER[1],{around:10});
 s.block([0,tall-.02,0],[span*2+.6,.26,.50],null,{soft:.5,around:26,up:6,warp:p=>[p[0],p[1]+.04*Math.sin(p[0]*2.1),p[2]],paint:p=>blend(SNOW_SHADE,SNOW,ease(tall-.12,tall+.08,p[1]))});
 // The board.
 const bw=4.0,bh=1.0,by=tall-1.22;
 s.block([0,by,0],[bw+.22,bh+.22,.16],WOOD_DARK,{soft:.26,around:16,up:8});
 if(finish){
  for(const face of [-1,1])s.surface(16,4,(u,t)=>{const x=(u-.5)*bw,y=by+(t-.5)*bh;return {p:[x,y,face*.095],out:[0,0,face],c:(Math.floor(u*15.999)+Math.floor(t*3.999))%2?COAL:CREAM}},{wrap:false});
 }else{
  for(const face of [-1,1]){
   s.block([0,by,face*.07],[bw,bh,.06],CHERRY,{soft:.3,around:14,up:6});
   for(let i=-1;i<=1;i++)for(const side of [-1,1])s.limb([i*1.2+side*.34,by+.26,face*.115],[i*1.2,by-.24,face*.115],.062,.055,CREAM,{around:6});
  }
 }
 for(const x of [-bw/2+.3,bw/2-.3])s.limb([x,by+bh/2,0],[x,tall-.4,0],.03,.03,COAL,{around:5});
 s.ball([0,by+bh/2+.14,0],[bw/2+.05,.075,.13],SNOW,{around:14,up:4});
 // Lights along the beam, and bunting slung between the posts.
 for(let k=0;k<19;k++){const x=-span+.55+k*(span*2-1.1)/18;s.ball([x,tall-.56-.05*Math.sin(k*1.9),.20],.066,k%2?[2.2,1.4,.6]:[2.3,.62,.42],{around:6,up:4})}
 for(const side of [-1,1])for(let k=0;k<5;k++){
  const t=(k+.5)/5,x=side*(bw/2+.35+t*(span-bw/2-.75)),y=tall-.72-.42*Math.sin(t*Math.PI),tone=[CHERRY,CREAM,PINE][k%3];
  s.surface(2,2,(u,v)=>({p:[x+(u-.5)*.40*(1-v),y-v*.46,-.16+.03*Math.sin(k)],out:[0,0,1],c:tone}),{wrap:false});
 }
 return s.finish();
}

export function createModels(){
 const map=new Map();
 addWildModels(map);
 addMountainLifeModels(map);
 for(let i=0;i<6;i++){map.set('tree'+i,spruce(i));map.set('treeLOD'+i,spruce(i,true))}
 for(let i=0;i<4;i++)map.set('rock'+i,boulder(i));
 for(let i=0;i<2;i++){map.set('log'+i,fallenLog(i));map.set('stump'+i,stump(i))}
 for(let i=0;i<3;i++){map.set('tuft'+i,tuft(i));map.set('marker'+i,marker())}
 map.set('cabin0',cabin());map.set('lantern0',lantern());map.set('sign0',sign());map.set('cairn0',cairn());map.set('snowman0',snowman());
 for(let i=0;i<3;i++)map.set('paver'+i,paver(i));
 // The park is sculpted only when a rider first comes to it, one piece for each size and grade met.
 const built=map.get.bind(map);
 map.get=key=>{
  if(!map.has(key)){const m=/^(kicker|rail|gate)(\d)(?:g(\d))?$/.exec(key);if(m)map.set(key,m[1]==='kicker'?kicker(+m[2],GRADES[+m[3]]):m[1]==='rail'?rail(marker(),GRADES[+m[3]]):gate(m[2]==='1'))}
  return built(key);
 };
 return map;
}
