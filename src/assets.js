// Everything that stands on the slope besides trees and rock: the refuge
// cabin, lanterns, trail markers, signs, cairns, grass and the odd snowman.
// All of it is sculpted from soft rounded forms and built once at start-up.
import {hash} from './world.js';
import {Sculpt,blend,ease} from './sculpt.js';
import {spruce,boulder,fallenLog,stump,SNOW,SNOW_SHADE} from './scenery.js';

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

// The refuge: round logs, glowing windows, a wreath on the door, and a roof
// buried under a thick, soft blanket of snow. The footprint, door side and
// chimney position match the collision shape and the smoke that rises from it.
function cabin(){
 const s=new Sculpt(),pitch=x=>4.30-.56*Math.sqrt(x*x+.03);
 s.block([0,.17,0],[4.78,.42,4.16],null,{soft:.30,paint:pebble});
 s.block([0,1.60,0],[4.02,2.6,3.40],WOOD_DARK,{soft:.16,around:12,up:6});
 for(let i=0;i<8;i++){
  const y=.52+i*.30;
  for(const z of [-1.78,1.78])s.limb([-2.42,y,z],[2.42,y,z],.166,.166,TIMBER[i%3],{around:8});
  for(const x of [-2.10,2.10])s.limb([x,y+.15,-2.10],[x,y+.15,2.10],.166,.166,TIMBER[(i+1)%3],{around:8});
 }
 for(let k=0;k<5;k++){const y=2.92+k*.29,half=1.98-k*.43;for(const z of [-1.78,1.78])s.limb([-half,y,z],[half,y,z],.16,.16,TIMBER[k%3],{around:8})}
 // Roof boards, then the snow that hides most of them.
 s.block([0,0,0],[5.46,.12,4.98],PLANK,{soft:.3,around:20,up:6,warp:p=>[p[0],pitch(p[0])-.10+p[1],p[2]]});
 s.block([0,0,0],[5.76,.46,5.30],null,{soft:.42,around:28,up:10,
  warp:p=>[p[0],pitch(p[0])+.17+p[1]*(p[1]>0?1:.45)-.11*Math.pow(Math.abs(p[0])/2.88,6)+.035*Math.sin(p[2]*2.3+p[0]*1.1),p[2]],
  paint:p=>blend(SNOW_SHADE,SNOW,ease(2.5,4.2,p[1]))});
 for(const side of [-1,1])for(let k=0;k<9;k++){
  const z=-2.3+k*.575+.12*Math.sin(k*2.7+side),length=.16+hash(k,31,909+side)*.30;
  s.lathe([[0,-length],[.048,0]],ICE,{base:[side*2.80,pitch(2.80)-.02,z],around:6});
 }
 // Chimney of rounded stones under its own cap of snow.
 for(let k=0;k<4;k++)s.block([1.12,3.36+k*.41,-.77],[.68-.03*k,.47,.68-.03*k],null,{soft:.5,around:10,up:6,paint:pebble});
 s.ball([1.12,4.96,-.77],[.42,.15,.42],SNOW,{around:10,up:5});
 // An arched door with a small round window, a wreath and a brass knob.
 s.block([0,1.06,1.92],[1.04,1.84,.18],WOOD_DARK,{soft:.28,around:12,up:8});
 s.ball([0,1.94,1.92],[.52,.36,.09],WOOD_DARK,{around:12,up:6});
 s.block([0,1.06,1.97],[.84,1.66,.12],WOOD,{soft:.3,around:12,up:8});
 s.ball([0,1.90,1.97],[.42,.30,.06],WOOD,{around:12,up:6});
 s.ball([0,1.56,2.02],[.15,.15,.035],WINDOW,{around:10,up:5});
 s.ring([0,1.56,2.05],.235,.06,PINE,{axis:[0,0,1],around:16,across:6});
 for(const x of [-.07,.07])s.ball([x,1.33,2.10],[.06,.045,.035],CHERRY,{around:6,up:4});
 s.ball([.30,1.02,2.05],.055,BRASS,{around:8,up:5});
 s.block([0,.15,2.38],[1.56,.26,.70],WOOD,{soft:.42,around:12,up:6});
 s.ball([0,.31,2.42],[.64,.10,.27],SNOW,{around:10,up:5});
 // Windows: a warm pane behind a cross, green shutters, and snow on the sill.
 for(const x of [-1.37,1.37]){
  s.block([x,1.60,1.91],[1.00,1.00,.16],WOOD_DARK,{soft:.32,around:12,up:8});
  s.block([x,1.60,1.97],[.74,.74,.10],WINDOW,{soft:.36,around:12,up:6});
  s.limb([x,1.26,2.02],[x,1.94,2.02],.024,.024,WOOD_DARK,{around:5});s.limb([x-.34,1.60,2.02],[x+.34,1.60,2.02],.024,.024,WOOD_DARK,{around:5});
  for(const side of [-1,1])s.block([x+side*.64,1.60,1.96],[.23,.88,.09],PINE,{soft:.36,around:10,up:6});
  s.block([x,1.06,2.07],[1.08,.19,.30],WOOD,{soft:.42,around:12,up:6});
  s.ball([x,1.19,2.09],[.50,.10,.15],SNOW,{around:10,up:5});
 }
 s.ball([0,3.32,1.88],[.25,.25,.07],EMBER,{around:10,up:5});
 s.ring([0,3.32,1.92],.265,.045,WOOD_DARK,{axis:[0,0,1],around:14,across:6});
 // A string of small lights under the front eave.
 for(let k=0;k<9;k++)s.ball([-1.80+k*.45,2.72-.06*Math.sin(k*1.9),2.03],.052,k%2?[2.2,1.4,.6]:[2.3,.62,.42],{around:6,up:4});
 // Firewood against the back wall and drifts banked into the corners.
 for(let k=0;k<7;k++){
  const x=-1.72+(k%4)*.27+(k>3?.13:0),y=.50+(k>3?.24:0);
  s.lathe([[0,0],[.105,0],[.12,.03],[.12,.60],[.105,.63],[0,.63]],null,{base:[x,y,-2.62],axis:[0,0,1],around:8,paint:(p,v,a,row)=>row<2||row>3?CREAM:blend(WOOD_DARK,WOOD,.5+.5*Math.sin(a*3))});
 }
 for(const [x,z,r] of [[-2.35,2.05,.62],[2.38,1.95,.55],[-2.3,-2.05,.58],[2.3,-2.1,.66]])s.ball([x,.22,z],[r,.26,r*.8],SNOW,{around:10,up:5});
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

export function createModels(){
 const map=new Map();
 for(let i=0;i<6;i++){map.set('tree'+i,spruce(i));map.set('treeLOD'+i,spruce(i,true))}
 for(let i=0;i<4;i++)map.set('rock'+i,boulder(i));
 for(let i=0;i<2;i++){map.set('log'+i,fallenLog(i));map.set('stump'+i,stump(i))}
 for(let i=0;i<3;i++){map.set('tuft'+i,tuft(i));map.set('marker'+i,marker())}
 map.set('cabin0',cabin());map.set('lantern0',lantern());map.set('sign0',sign());map.set('cairn0',cairn());map.set('snowman0',snowman());
 for(let i=0;i<3;i++)map.set('paver'+i,paver(i));
 return map;
}
