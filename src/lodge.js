// The inside of a refuge: a furnished lodge seen from above with its roof cut
// away, standing in the forest beside a creek at the end of a lantern-lit path.
// This module has no DOM or WebGL; the renderer draws what it describes.
import {hash,clamp,mix} from './world.js';
import {lookAt,ortho,mul,norm,cross,sub} from './math.js';
import {Sculpt,blend,ease} from './sculpt.js';
import {spruce} from './scenery.js';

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

// Half-width and half-depth of the floor, and where things stand on it.
const W=5.6,D=3.6,FIRE=[0,.42,-3.00],CAT=[1.02,.27,-2.10];
// The camera and snow mask must share the same projection slope.
const ROOM_EYE=[0,52,34];
export const ROOM_SLOPE=ROOM_EYE[2]/ROOM_EYE[1];
export const ROOM={fire:FIRE,cat:CAT,seat:[-1.13,0,-1.91],gear:[1.78,0,2.47],aim:[0,.6,1.9]};
const WOOD=[[.60,.44,.31],[.54,.39,.27],[.65,.48,.34],[.50,.35,.25]],LOG=[[.55,.40,.28],[.49,.35,.25],[.60,.44,.32]],DEEP=[.26,.19,.15],DARK=[.36,.26,.20];
const STONE=[.60,.59,.57],STONE_DARK=[.42,.42,.44],CHERRY=[.78,.24,.21],PINE=[.22,.44,.31],CREAM=[.96,.90,.77],MUSTARD=[.93,.70,.28],SKY=[.34,.50,.66],BRASS=[.86,.66,.36],COAL=[.14,.13,.14],COCOA=[.36,.22,.16],GINGER=[.90,.56,.26],GINGER_DEEP=[.76,.42,.18];
const TEAL=[.22,.46,.52],COPPER=[.80,.48,.30],WATER=[.06,.10,.22],WATER_LIGHT=[.10,.17,.32],BOOKS=[[.55,.28,.20],[.29,.40,.32],[.65,.51,.30],[.36,.44,.49],[.81,.73,.60],[.46,.32,.25]];
// A restrained interior palette: oiled oak, old iron, forest wool, tobacco
// leather and natural linen. Small accents carry the color, not every surface.
const OAK=[[.73,.54,.36],[.68,.49,.32],[.76,.57,.39],[.66,.48,.33]],WALNUT=[.39,.28,.20],
 LINEN=[.86,.80,.68],MOSS=[.31,.43,.39],MOSS_DEEP=[.21,.32,.29],
 RUST=[.56,.31,.22],RUST_DEEP=[.40,.22,.17],IRON=[.23,.23,.22];
const SNOW=[.935,.955,.975],SNOW_SHADE=[.83,.895,.955],FLAME=[2.3,1.5,.55],EMBER=[2.7,.82,.18],LAMP=[1.44,1.12,.73],GLASS=[1.35,1.02,.65];
const pebble=p=>blend(STONE_DARK,STONE,.5+.5*Math.sin(p[0]*4.1+p[1]*5.3+p[2]*3.7));
const drifted=p=>blend(SNOW_SHADE,SNOW,.5+.5*Math.sin(p[0]*1.7+p[2]*2.3));

// The creek crosses in front of the lodge; the path meets it at the bridge.
const BRIDGE_Z=8.45,pathX=z=>-.9*Math.sin(Math.max(0,z-5.45)*.35),BRIDGE_X=pathX(BRIDGE_Z);
const meander=x=>.75*Math.sin(x*.19+.5)+.30*Math.sin(x*.47),creekZ=x=>BRIDGE_Z+meander(x)-meander(BRIDGE_X);
const lie=(x,z)=>-.04+.10*Math.sin(x*.31+z*.17)+.07*Math.sin(z*.43-x*.21)-.44*ease(1.15,.5,Math.abs(z-creekZ(x)));

// A mug of cocoa with marshmallows.
function mug(band){
 const s=new Sculpt();
 s.lathe([[0,0],[.060,0],[.070,.02],[.074,.13],[.066,.145],[0,.135]],null,{around:10,paint:p=>p[1]>.132?COCOA:p[1]>.05&&p[1]<.10?band:CREAM});
 s.ring([.092,.075,0],.034,.012,CREAM,{axis:[0,0,1],around:8,across:4});
 for(const [x,z] of [[-.02,.01],[.025,-.02],[.01,.03]])s.ball([x,.146,z],[.02,.014,.02],[.98,.95,.88],{around:6,up:3});
 return s.finish();
}
// A deep two-seat sofa facing +X, with cushions and a pillow at each end.
function sofa(cloth,deep){
 const s=new Sculpt();
 // Four exposed feet, a timber rail, upholstered body and separate cushions.
 for(const x of [-.37,.37])for(const z of [-.83,.83])
  s.block([x,.08,z],[.10,.16,.10],WALNUT,{soft:.18,around:8,up:4});
 s.block([0,.19,0],[.98,.13,2.10],WALNUT,{soft:.19,around:12,up:5});
 s.block([0,.34,0],[.98,.23,2.10],deep,{soft:.33,around:14,up:8});
 s.block([-.39,.73,0],[.28,.76,2.10],deep,{soft:.38,around:14,up:8});
 for(const z of [-.96,.96])s.block([.01,.58,z],[.94,.34,.18],cloth,{soft:.46,around:12,up:8});
 for(const z of [-.44,.44]){
  s.block([.08,.53,z],[.71,.21,.83],cloth,{soft:.43,around:12,up:8});
  s.block([-.22,.80,z],[.23,.46,.82],cloth,{soft:.52,around:12,up:8});
  s.limb([.40,.56,z-.35],[.40,.56,z+.35],.012,.012,deep,{around:5});
 }
 s.block([-.04,.72,-.64],[.30,.31,.35],LINEN,{soft:.57,around:10,up:7});
 s.block([-.03,.72,.64],[.29,.30,.33],RUST,{soft:.57,around:10,up:7});
 return s.finish();
}
// A wing chair facing +X with a striped throw over its back.
function armchair(){
 const s=new Sculpt(),cloth=MOSS,deep=MOSS_DEEP;
 s.block([0,.21,0],[.98,.40,.98],deep,{soft:.5,around:14,up:8});s.block([.05,.49,0],[.84,.26,.82],cloth,{soft:.7,around:14,up:8});
 s.block([-.45,.85,0],[.30,.92,.98],cloth,{soft:.6,around:14,up:10});
 for(const z of [-.47,.47])s.limb([-.40,.61,z],[.38,.63,z],.135,.135,deep,{around:10});
 s.block([-.43,.99,0],[.34,.62,.64],null,{soft:.6,around:14,up:10,paint:p=>Math.floor(p[1]/.11)%2?LINEN:RUST});
 return s.finish();
}
// A ladder-back chair facing +Z.
function chair(){
 const s=new Sculpt();
 s.block([0,.46,0],[.46,.08,.44],WOOD[1],{soft:.45,around:10,up:5});s.block([0,.52,0],[.40,.06,.38],MOSS,{soft:.7,around:10,up:5});
 for(const x of [-.19,.19]){s.limb([x,0,.17],[x,.46,.17],.03,.03,WOOD[3],{around:5});s.limb([x,0,-.19],[x,1.02,-.20],.032,.03,WOOD[3],{around:5})}
 for(const y of [.70,.88])s.limb([-.19,y,-.195],[.19,y,-.195],.026,.026,WOOD[1],{around:5});
 return s.finish();
}
// Linen lampshades and framed table lanterns, not glowing spheres.
function lampShade(s,[x,y,z],r,h){
 const top=r*.65,profile=[[r,0],[r*.98,.015],[top,h-.02],[top,h],[0,h]];
 s.lathe(profile,null,{base:[x,y,z],around:16,paint:(p,v,a,row)=>row===4?[1.18,.96,.66]:blend([.79,.65,.45],[.94,.83,.64],.45+.15*Math.sin(a*8)+.25*v)});
 for(const [rad,yy] of [[r,y],[top,y+h]])s.ring([x,yy,z],rad,.014,WALNUT,{around:16,across:4});
 s.ball([x,y+h+.018,z],.024,BRASS,{around:6,up:4});
}
function tableLantern(s,[x,y,z]){
 s.lathe([[0,0],[.10,0],[.10,.028],[0,.03]],IRON,{base:[x,y,z],around:10});
 s.lathe([[0,.035],[.066,.035],[.066,.18],[0,.18]],LAMP,{base:[x,y,z],around:12});
 for(let k=0;k<4;k++){const a=k*Math.PI/2+.35,dx=Math.cos(a)*.073,dz=Math.sin(a)*.073;
  s.limb([x+dx,y+.035,z+dz],[x+dx,y+.184,z+dz],.010,.010,IRON,{around:5});
 }
 s.lathe([[0,.18],[.088,.18],[.088,.20],[.045,.225],[0,.225]],IRON,{base:[x,y,z],around:10});
 s.ring([x,y+.24,z],.031,.010,BRASS,{axis:[1,0,0],around:8,across:4});
}
// A wooden sled with red runners, left where it was last pulled.
function sled(){
 const s=new Sculpt();
 for(const x of [-.20,.20]){
  s.limb([x,.04,-.55],[x,.04,.50],.028,.028,CHERRY,{around:6});s.limb([x,.04,.50],[x,.22,.68],.028,.024,CHERRY,{around:6});
  for(const z of [-.35,.25])s.limb([x,.04,z],[x,.20,z],.022,.022,CHERRY,{around:5});
 }
 for(let k=0;k<4;k++)s.block([-.15+k*.10,.215,-.04],[.085,.03,.92],WOOD[k%4],{soft:.35,around:8,up:4});
 s.limb([-.2,.22,.68],[.2,.22,.68],.022,.022,WOOD[3],{around:5});
 return s.finish();
}
// A ginger cat sitting up with its tail wrapped round its paws, eyes closed
// in the warmth. Drawn as its own mesh so it can breathe.
function cat(){
 const s=new Sculpt(),stripe=p=>blend(GINGER_DEEP,GINGER,.5+.5*Math.sin(p[1]*38+p[0]*6));
 s.ball([0,.17,0],[.16,.18,.15],null,{around:14,up:9,warp:(p,d)=>[p[0]*(1.12-.35*Math.max(0,d[1])),p[1],p[2]*(1.12-.30*Math.max(0,d[1]))],paint:stripe});
 s.ball([0,.19,.105],[.085,.12,.06],CREAM,{around:10,up:7});
 s.ball([0,.40,.03],[.15,.125,.13],null,{around:14,up:9,paint:p=>p[1]>.47&&Math.abs(p[0])<.03?GINGER_DEEP:GINGER});
 for(const side of [-1,1]){
  s.lathe([[.058,0],[0,.115]],GINGER_DEEP,{base:[side*.092,.485,.02],axis:[side*.28,1,0],around:6});
  s.lathe([[.030,0],[0,.07]],[.95,.62,.60],{base:[side*.090,.492,.045],axis:[side*.28,1,.1],around:5});
  s.limb([side*.085,.425,.128],[side*.045,.418,.146],.011,.011,COAL,{around:4});
  s.ball([side*.055,.035,.135],[.045,.035,.055],CREAM,{around:6,up:4});
 }
 s.ball([0,.365,.135],[.068,.046,.05],CREAM,{around:8,up:5});s.ball([0,.385,.180],[.016,.012,.012],[.92,.50,.52],{around:5,up:3});
 s.rope([[-.02,.05,-.14],[.16,.045,-.10],[.235,.045,.04],[.17,.045,.17],[.04,.045,.215]],t=>.040*(1-.25*t),null,{around:7,paint:t=>t>.84?CREAM:blend(GINGER_DEEP,GINGER,.5+.5*Math.sin(t*26))});
 return s.finish();
}

// Where the forest, the lanterns and the stones stand around the lodge. The
// renderer instances the mountain's own models here; `lights` are the flames
// that light the snow and `glows` every lantern that should have a halo.
function grounds(lean){
 const props=[],lights=[[-1.22,1.4,D+.9,.55],[1.22,1.4,D+.9,.55]],glows=lights.map(l=>l.slice()),trees=[];
 const put=(model,x,z,scale=1,rot=0,sway=0,sink=0)=>props.push({model,x,y:lie(x,z)-sink,z,scale,rot,sway});
 const lantern=(x,z,lit)=>{put('lantern0',x,z,.82,.08);const l=[x,lie(x,z)+1.25,z,.5];glows.push(l);if(lit)lights.push(l)};
 // Lanterns line the path, stand at the corners of the bridge and lead on into the trees.
 lantern(pathX(6.1)-1.05,6.1,true);lantern(pathX(7.0)+1.05,7.0,true);
 lantern(BRIDGE_X-1.02,BRIDGE_Z-1.15,true);lantern(BRIDGE_X+1.02,BRIDGE_Z+1.15,true);lantern(BRIDGE_X+1.02,BRIDGE_Z-1.15,false);lantern(BRIDGE_X-1.02,BRIDGE_Z+1.15,false);
 for(let k=0;k<7;k++){const z=10.9+k*2.3;lantern(pathX(z)+(k%2?1.05:-1.05),z,k<2)}
 for(let i=0;i<1600&&trees.length<330;i++){
  const x=-37+hash(i,1,907)*60,z=-29+hash(i,2,907)*62,scale=.55+hash(i,3,907)*.95;
  // Keep the eaves, the yard in front of the door, the path and the creek clear.
  if(Math.abs(x)<W+1.35+scale*.7&&z>-D-2.4-scale*.7&&z<D+1.3+scale*.8)continue;
  if(Math.abs(x)<W+.4&&z>D&&z<6.9)continue;
  if(z>D&&Math.abs(x-pathX(z))<1.9+scale*.7)continue;
  if(Math.abs(z-creekZ(x))<1.45+scale*.75)continue;
  if(trees.some(t=>Math.hypot(t.x-x,t.z-z)<(t.scale+scale)*.9))continue;
  trees.push({x,z,scale});
  put((lean||Math.hypot(x+2,z-2)>14?'treeLOD':'tree')+Math.floor(hash(i,5,907)*6),x,z,scale,hash(i,4,907)*6.283,1,.02);
 }
 for(let i=0;i<90;i++){
  const x=(hash(i,6,911)-.5)*42,z=-28+hash(i,7,911)*60,kind=hash(i,8,911),size=hash(i,9,911);
  if((Math.abs(x)<W+1.7&&z>-D-2.3&&z<D+2.3)||(z>D&&Math.abs(x-pathX(z))<1.5)||Math.abs(z-creekZ(x))<1.25)continue;
  put(kind<.32?'rock'+i%4:kind<.44?'stump'+i%2:kind<.52?'log'+i%2:'tuft'+i%3,x,z,kind<.32?.4+size*.7:.8+size*.4,hash(i,10,911)*6.283);
 }
 // Snow-capped stones stand in the creek.
 [[-3.4,-.25,.42],[-2.6,.30,.30],[2.9,.20,.46],[5.3,-.30,.34],[-7.6,.10,.40],[8.6,.25,.36],[12.4,-.2,.44],[-12.2,.2,.38]].forEach(([dx,dz,scale],i)=>{const x=BRIDGE_X+dx;props.push({model:'rock'+i%4,x,y:-.34,z:creekZ(x)+dz,scale,rot:i*1.3,sway:0})});
 put('snowman0',-4.3,6.4,1,.5);
 return {props,lights,glows};
}

// Rebuilt for each visit: the windows take the colour of the sky outside.
export function createLodge(sky=[.62,.78,1],daylight=1,lean=false){
 const solid=new Sculpt(),fabric=new Sculpt(),glass=new Sculpt(),leather=new Sculpt(),interior=new Sculpt(),shade=new Sculpt(),g=[];
 let s=solid;
 const pick=(list,i,j=0)=>list[Math.floor(hash(i,j,77)*list.length)%list.length];
 const plank=(c,size,colour,soft=.22)=>s.block(c,size,colour,{soft,around:12,up:6});
 const log=(a,b,i)=>s.limb(a,b,.156,.156,pick(LOG,i,2),{around:10});
 const timber=[.48,.33,.22],cut=[.74,.55,.35],seam=[.48,.34,.23];
 const cutEnd=(x,y,z,r=.13)=>{
  s.lathe([[0,0],[r,0],[r,.012],[0,.012]],cut,{base:[x,y,z],axis:[0,0,1],around:12});
  for(const radius of [r*.38,r*.74])s.ring([x+.012,y,z+.014],radius,.007,blend(cut,timber,.46),{axis:[0,0,1],around:12,across:4});
 };
 // Flat pieces of one colour each. Boards, tiles and woven cloth keep their
 // edges crisp when the picture is drawn in pixels.
 const flat=(a,b,c,d,colour,target=s)=>{
  let n=norm(cross(sub(d,a),sub(b,a)));if(n[1]<-1e-6||(Math.abs(n[1])<=1e-6&&n[2]<0))n=n.map(v=>-v);
  for(const p of [a,b,c,a,c,d])target.data.push(...p,...n,...colour);
 };
 const weave=(nu,nv,at,colour)=>{for(let j=0;j<nv;j++)for(let i=0;i<nu;i++)flat(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),colour(i,j),fabric)};
 const quilt=(i,j)=>{const edge=Math.min(i,15-i);return edge<1?LINEN:edge<2?MOSS_DEEP:j%7===0||j%7===1?LINEN:j%7===2?RUST:MOSS};
 // A linen runner with two narrow woven stripes, not a second oversized rug.
 const runner=(i,j)=>i===1||i===8?RUST:i===2||i===7?MOSS:LINEN;

 // Snow around the lodge, drifted and cut by the creek, in the mountain's own vertex layout.
 // The grid is fine around the lodge and coarser out where only the widest screens look.
 const xs=[],zs=[];
 for(let x=-44;x<-22;x++)xs.push(x);for(let i=-44;i<=44;i++)xs.push(i*.5);for(let x=23;x<=44;x++)xs.push(x);for(let j=-60;j<=68;j++)zs.push(j*.5);
 const rows=zs.map(z=>xs.map(x=>{const e=.25,n=norm([lie(x-e,z)-lie(x+e,z),2*e,lie(x,z-e)-lie(x,z+e)]);return [x,lie(x,z),z,...n,.895,.913,.925]}));
 for(let j=0;j<zs.length-1;j++)for(let i=0;i<xs.length-1;i++)for(const v of [rows[j][i],rows[j+1][i],rows[j+1][i+1],rows[j][i],rows[j+1][i+1],rows[j][i+1]])g.push(...v);
 // The creek: dark water between its banks, shelves of snow along the edge,
 // and the lanterns on the bridge laid across it in gold.
 for(let i=-88;i<88;i++){
  const x=i*.5,z0=creekZ(x),z1=creekZ(x+.5);
  flat([x,-.20,z0-1.05],[x+.5,-.20,z1-1.05],[x+.5,-.20,z1+1.05],[x,-.20,z0+1.05],blend(WATER,WATER_LIGHT,.5+.5*Math.sin(x*2.3)));
 }
 for(let k=0;k<60;k++){const x=-43+k*1.45,side=k%2?1:-1;s.ball([x,-.19,creekZ(x)+side*(.80+.08*Math.sin(k*2.1))],[.42+.2*hash(k,1,31),.045,.17],SNOW,{around:10,up:4})}
 for(const side of [-1,1])for(let k=0;k<3;k++){
  const x=BRIDGE_X+side*(1.15+k*.42),z=creekZ(x)+(k-1)*.34*side,c=[1.0-k*.08,.62-k*.07,.26];
  flat([x-.19,-.192,z-.035],[x+.19,-.192,z-.035],[x+.19,-.192,z+.035],[x-.19,-.192,z+.035],c);
 }
 // A hump-backed footbridge of split logs with a rail on each side.
 const arch=t=>.04+.30*(1-t*t);
 for(let k=0;k<12;k++){const t=(k+.5)/12*2-1;plank([BRIDGE_X,arch(t),BRIDGE_Z+t*1.06],[1.50,.075,.168],pick(WOOD,k,5),.3)}
 for(const side of [-1,1]){
  const x=BRIDGE_X+side*.74;
  for(const t of [-1,-.34,.34,1]){const y=arch(t),z=BRIDGE_Z+t*1.04;s.limb([x,y-.32,z],[x,y+.60,z],.055,.05,DARK,{around:6});s.ball([x,y+.67,z],[.085,.05,.085],SNOW,{around:8,up:4})}
  for(const [lift,r,c] of [[.54,.04,WOOD[1]],[.28,.028,WOOD[3]]])s.rope(Array.from({length:9},(_,k)=>{const t=k/8*2-1;return [x,arch(t)+lift,BRIDGE_Z+t*1.04]}),r,c,{around:6});
 }
 // A cobbled path from the step to the bridge and on into the trees.
 for(let k=0;k<66;k++){
  const z=5.66+k*.30;if(Math.abs(z-BRIDGE_Z)<1.14)continue;
  for(let c=-1;c<=1;c++){
   if(hash(k,c,5)<.07)continue;
   const x=pathX(z)+c*.36+(k%2)*.17-.085+(hash(k,c,1)-.5)*.10,zz=z+(hash(k,c,2)-.5)*.08,tone=blend(STONE_DARK,STONE,hash(k,c,3));
   s.block([x,lie(x,zz)+.035,zz],[.31+hash(k,c,4)*.07,.10,.26+hash(k,c,6)*.05],tone,{soft:.6,around:8,up:4});
  }
 }
 s.place(sled(),[2.5,lie(2.5,5.7)+.03,5.7],.7);
 // Split firewood stacked beside the lodge, capped with snow.
 for(let row=0;row<3;row++)for(let k=0;k<6-row;k++){
  s.lathe([[0,0],[.085,0],[.10,.03],[.10,.72],[.085,.75],[0,.75]],null,{base:[-8.45+k*.21+row*.105,.12+row*.185,3.05],axis:[0,0,1],around:8,paint:(p,v,a,r)=>r<2||r>3?[.86,.72,.52]:blend(DARK,LOG[0],.5+.5*Math.sin(a*3))});
 }
 s.ball([-7.92,.70,3.42],[.62,.10,.44],SNOW,{around:12,up:5});

 // Oiled timber: long, staggered boards with fine seams and contact
 // shading in their vertices so the furniture has weight even on low quality.
 s.block([0,-.10,0],[W*2+.9,.42,D*2+.9],null,{soft:.20,around:20,up:6,paint:pebble});
 s=interior;
 flat([-W,.120,-D],[W,.120,-D],[W,.120,D],[-W,.120,D],seam);
 const footprints=[[-4.25,-2.5,.88,1.05],[-5.18,.45,.31,.80],[-2.05,-1.25,.49,1.05],[2.05,-1.25,.49,1.05],
  [0,-1.25,.41,.70],[3.55,.85,1.05,.55],[3.86,-3.16,.88,.37],[5.12,-3.14,.36,.36],[-3.85,.78,.54,.54],[-3.1,2.91,.87,.26]];
 const floorShade=(x,z)=>{
  let contact=0;
  for(const [cx,cz,rx,rz] of footprints){
   const d=Math.hypot(Math.max(0,Math.abs(x-cx)-rx),Math.max(0,Math.abs(z-cz)-rz));
   contact=Math.max(contact,1-ease(0,.36,d));
  }
  const edge=1-ease(0,.42,Math.min(W-Math.abs(x),D-Math.abs(z)));
  return 1-.17*contact-.13*edge;
 };
 for(let r=0;r<30;r++){
  const z0=-D+r*.24;let x=-W-hash(r,0,61)*2.6;
  for(let k=0;x<W;k++){
   const next=x+1.85+hash(r,k,62)*1.95,a=Math.max(-W,x)+.006,b=Math.min(W,next)-.006;
   if(b>a){
    const colour=blend(pick(OAK,r*7+k,3),OAK[1],.60),steps=Math.max(1,Math.ceil((b-a)/.42));
    const put=(xx,zz)=>{
     const grain=1+.025*Math.sin(zz*47+r*.9+.7*Math.sin(xx*1.5+k))+.012*Math.sin(xx*3.8+r);
     s.data.push(xx,.132,zz,0,1,0,...colour.map(v=>v*grain*floorShade(xx,zz)));
    };
    for(let i=0;i<steps;i++){
     const x0=mix(a,b,i/steps),x1=mix(a,b,(i+1)/steps),z1=z0+.006,z2=z0+.234;
     put(x0,z1);put(x1,z1);put(x1,z2);put(x0,z1);put(x1,z2);put(x0,z2);
    }
   }
   x=next;
  }
 }
 // Architectural cutaway: retain the rear elevation, step each side
 // wall down toward the entrance, and expose the cut timber. Only the
 // intact rear roof carries snow; the revealed edges are timber.
 const pane=sky.map((v,i)=>mix([.13,.20,.37][i],.36+.59*v/Math.max(...sky,.01),daylight));
 for(let i=0;i<9;i++){
  const y=.30+i*.30;
  log([-W-.3,y,-D-.12],[W+.3,y,-D-.12],i);
  if(i<7)for(const x of [-W-.12,W+.12]){
   const end=i<3?D+.19:D+.19-(i-2)*1.14;
   log([x,y,-D-.27],[x,y,end],i+3);
   if(i>=3)cutEnd(x,y,end+.156);
  }
  if(i<3)for(const [x0,x1] of [[-W-.3,-.92],[.92,W+.3]])log([x0,y,D+.12],[x1,y,D+.12],i+6);
 }
 plank([0,1.5,-D-.26],[W*2+.5,2.9,.10],DEEP,.12);
 for(const x of [-W-.12,W+.12])for(const z of [-D-.12,D+.12])
  plank([x,z<0?1.55:.54,z],[.32,z<0?2.95:1.08,.32],timber,.19);
 for(const x of [-.88,.88])plank([x,1.13,D+.12],[.19,2.08,.25],timber,.16);
 plank([0,2.19,D+.12],[1.94,.18,.27],timber,.16);
 plank([0,.19,-D+.08],[W*2,.14,.12],timber,.16);
 for(const side of [-1,1]){
  plank([side*(W-.08),.19,0],[.12,.14,D*2],timber,.16);
  plank([side*W,1.04,2.12],[.32,.12,3.12],cut,.18);
 }
 for(const [x0,x1] of [[-W-.18,-1.0],[1.0,W+.18]])
  plank([(x0+x1)/2,1.045,D+.12],[x1-x0,.17,.36],cut,.16);
 for(let i=0;i<5;i++)log([-2.85,.30+i*.30,-D],[-2.85,.30+i*.30,-1.12],i+9);
 plank([-2.85,.82,-1.05],[.28,1.62,.28],timber,.16);
 plank([-2.85,1.68,-2.36],[.37,.15,2.72],cut,.18);
 s=solid;
 const rearRoof=p=>[p[0],p[1]+(p[2]+D+.20)*.39,p[2]];
 s.block([0,2.98,-D-.84],[W*2+1.72,.17,1.35],timber,{soft:.20,around:24,up:6,warp:rearRoof});
 s.block([0,3.12,-D-.84],[W*2+1.82,.20,1.40],null,{soft:.34,around:24,up:6,warp:p=>rearRoof([p[0],p[1]+.035*Math.sin(p[0]*2.2),p[2]]),paint:drifted});
 plank([0,2.91,-D-.16],[W*2+1.70,.15,.14],WALNUT,.19);
 for(let k=0;k<15;k++)plank([-W-.53+k*.87,2.83,-D-.17],[.15,.21,.36],timber,.16);
 s=interior;
 // Deep reveals, sills, and a tiny alpine landscape in the glass,
 // following the colour of the sky rather than glowing like stickers.
 for(const x of [-4.35,3.86]){
  const z=-D+.16,wy=1.86;
  plank([x,wy,z-.06],[1.38,1.18,.16],WALNUT,.17);
  s=glass;
  flat([x-.57,wy-.48,z+.026],[x+.57,wy-.48,z+.026],[x+.57,wy+.48,z+.026],[x-.57,wy+.48,z+.026],pane);
  const ridge=[[-.57,-.20],[-.40,.09],[-.25,-.03],[-.05,.30],[.10,.11],[.27,.25],[.57,-.06]];
  const distant=blend(pane.map(v=>v*.59),[.23,.33,.48],.22);
  for(let k=0;k<ridge.length-1;k++){
   const [a,h]=ridge[k],[b,j]=ridge[k+1];
   flat([x+a,wy-.48,z+.032],[x+b,wy-.48,z+.032],[x+b,wy+j,z+.032],[x+a,wy+h,z+.032],distant);
  }
  const snowview=blend(pane.map(v=>v*.83),[.65,.73,.81],.12+.18*daylight);
  for(const [a,h,b,j,c] of [[-.40,.09,-.25,-.03,-.48],[-.05,.30,.10,.11,-.20],[.27,.25,.44,.05,.13]])
   flat([x+c,wy-.02,z+.038],[x+a,wy+h,z+.038],[x+b,wy+j,z+.038],[x+a,wy-.04,z+.038],snowview);
  for(const [dx,h] of [[-.43,.20],[-.31,.13],[.36,.25],[.48,.17]]){
   const c=blend([.09,.15,.23],[.20,.32,.35],daylight),base=wy-.47;
   for(let k=0;k<2;k++){const a=base+k*h*.33,r=h*(.34-k*.07),top=a+h*.68;
    for(const p of [[x+dx-r,a,z+.045],[x+dx+r,a,z+.045],[x+dx,top,z+.045]])s.data.push(...p,0,0,1,...c);
   }
  }
  s=interior;
  for(const side of [-1,1]){
   plank([x+side*.64,wy,z+.065],[.105,1.15,.11],OAK[1],.16);
   fabric.block([x+side*.76,wy+.025,z+.10],[.23,1.09,.17],null,{soft:.28,around:10,up:8,paint:p=>blend(RUST,RUST_DEEP,.42+.30*Math.sin(p[0]*42))});
  }
  for(const y of [wy-.52,wy+.52])plank([x,y,z+.065],[1.32,.10,.12],OAK[1],.17);
  plank([x,wy,z+.065],[.045,1.0,.055],OAK[1],.15);
  plank([x,wy,z+.065],[1.18,.045,.055],OAK[1],.15);
  plank([x,wy-.59,z+.12],[1.46,.105,.32],cut,.16);
  s.limb([x-.88,wy+.66,z+.12],[x+.88,wy+.66,z+.12],.024,.024,IRON,{around:6});
 }
 s=solid;
 // Low cutaway windows preserve the exterior silhouette without hiding the
 // entry and dining area behind a full-height foreground wall.
 for(const x of [-4.3,-2.5,2.5,4.3]){
  plank([x,.60,D+.30],[1.14,.64,.10],WALNUT,.18);plank([x,.60,D+.36],[.92,.46,.06],blend([1.46,.88,.42],[.77,.67,.48],daylight),.18);
  s.limb([x,.38,D+.40],[x,.82,D+.40],.025,.025,DARK,{around:5});
  s.limb([x-.44,.60,D+.40],[x+.44,.60,D+.40],.025,.025,DARK,{around:5});
  plank([x,.28,D+.44],[1.20,.12,.27],OAK[1],.18);
 }
 for(const x of [-1.22,1.22]){s.limb([x,1.50,D+.26],[x,1.50,D+.46],.02,.02,COAL,{around:5});s.ball([x,1.36,D+.46],[.10,.13,.10],LAMP,{around:10,up:7});s.lathe([[0,0],[.13,0],[.06,.07],[0,.08]],COAL,{base:[x,1.49,D+.46],around:8})}
 s=interior;
 // A single open ledged door on its left hinge, not two leaves
 // sticking into the path. Its boards and braces share the room's oak.
 const door=new Sculpt();
 for(let k=0;k<6;k++)door.block([.132+k*.248,1.01,0],[.238,1.92,.078],OAK[k%4],{soft:.16,around:8,up:4});
 for(const y of [.30,1.64])door.block([.75,y,-.065],[1.46,.13,.08],timber,{soft:.15,around:8,up:4});
 door.limb([.10,.38,-.075],[1.40,1.56,-.075],.047,.047,timber,{around:5});
 door.ball([1.29,1.01,-.084],.043,BRASS,{around:8,up:5});
 s.place(door.finish(),[-.77,.14,D+.13],1.36);
 s=solid;
 s.block([0,.02,D+.80],[2.3,.26,1.1],null,{soft:.25,around:14,up:6,paint:pebble});
 s.block([0,-.06,D+1.50],[2.0,.20,.7],null,{soft:.25,around:14,up:6,paint:pebble});
 weave(12,7,(i,j)=>[-.66+i*.11,.150,D-1.03+j*.11],(i,j)=>i<1||i>10||j<1||j>5?WALNUT:j===2||j===4?LINEN:MOSS);
 s=interior;
 // Mudroom: a freestanding anchored equipment rack and a boot bench
 // with room to sit, a slatted shelf below and boots drying underneath.
 for(const x of [1.30,2.28]){
  plank([x,.64,2.77],[.10,1.02,.10],WALNUT,.15);
  plank([x,.22,2.87],[.19,.15,.55],timber,.16);
 }
 plank([1.79,1.14,2.77],[1.18,.13,.13],OAK[1],.16);
 plank([1.79,.27,2.77],[1.18,.09,.13],timber,.16);
 for(const x of [-3.85,-2.35])for(const z of [2.72,3.08])plank([x,.30,z],[.10,.34,.10],WALNUT,.16);
 plank([-3.10,.50,2.90],[1.72,.13,.62],OAK[2],.18);
 plank([-3.10,.25,2.90],[1.58,.08,.48],timber,.16);
 fabric.block([-3.10,.59,2.90],[1.35,.08,.44],MOSS,{soft:.40,around:12,up:6});
 for(const [x,c] of [[-3.53,RUST_DEEP],[-3.32,RUST_DEEP],[-2.91,IRON],[-2.70,IRON]]){
  s.block([x,.24,2.68],[.15,.20,.32],c,{soft:.35,around:8,up:6});
  s.block([x,.37,2.58],[.15,.23,.15],c,{soft:.30,around:8,up:6});
  s.ring([x,.48,2.58],.056,.017,LINEN,{around:8,across:4});
 }
 s=solid;
 // Snow-heavy shrubs with winter berries along the front wall.
 for(const x of [-5.2,-3.4,-1.75,1.75,3.4,5.2]){
  s.ball([x,.34,D+.90],[.50,.48,.40],null,{around:12,up:8,warp:(p,d)=>[x+(p[0]-x)*(1+.12*Math.sin(d[2]*5+x)),p[1],p[2]],paint:(p,d)=>blend(blend([.10,.25,.18],[.20,.42,.28],.5+.5*Math.sin(d[0]*9+d[2]*7+x)),blend(SNOW_SHADE,SNOW,d[1]),ease(.30,.70,d[1]+.16*Math.sin(d[0]*6+x)))});
  for(let k=0;k<6;k++)s.ball([x+Math.cos(k*1.9)*.36,.30+.12*Math.sin(k*2.3),D+1.22+.05*Math.sin(k)],.038,CHERRY,{around:5,up:3});
 }
 s=interior;
 // Hearth and chimney: individually cut masonry around a genuinely open
 // firebox, with dark mortar, a flat lintel and a broad stone hearth slab.
 const mortar=[.36,.34,.32],rock=[.60,.57,.52],rockDeep=[.43,.43,.41];
 const masonry=(c,size,i)=>{
  const tone=blend(rockDeep,rock,.28+hash(i,9,51)*.66);
  s.block(c,size,null,{soft:.19+hash(i,3,51)*.09,around:10,up:6,
   warp:p=>[p[0]+.015*Math.sin(p[1]*17+i),p[1]+.013*Math.sin(p[0]*15+i*2),p[2]+.015*Math.sin(p[0]*11+p[1]*7+i)],
   paint:p=>blend(tone,rockDeep,.12+.10*Math.sin(p[0]*13+p[1]*9+p[2]*11))});
 };
 const front=-D+.58;
 for(const side of [-1,1]){
  plank([side*.96,.81,front-.16],[.65,1.31,.65],mortar,.16);
  for(let row=0;row<4;row++){
   const y=.29+row*.32;
   masonry([side*.96,y,front],[.61,.30,.51],row+side*7+18);
   if(row%2===0)masonry([side*1.06,y+.015,front-.30],[.43,.29,.28],row+side*7+40);
  }
 }
 plank([0,.77,-D+.13],[1.28,1.19,.20],[.13,.12,.11],.15);
 plank([0,1.46,front-.14],[2.56,.32,.67],mortar,.16);
 for(let i=0;i<5;i++)masonry([-1.01+i*.505,1.48,front],[.49,.30,.55],60+i);
 plank([0,2.34,-D+.23],[1.46,1.34,.56],mortar,.16);
 s=solid;plank([0,3.56,-D+.23],[1.46,1.10,.56],mortar,.16);
 for(let row=0;row<9;row++){
  const y=1.83+row*.252,split=row%2?.55:.73,edges=[-.73,-.73+split,.73];
  s=y<3.0?interior:solid;
  for(let k=0;k<2;k++){
   const a=edges[k],b=edges[k+1];
   masonry([(a+b)/2,y,-D+.36],[b-a-.018,.238,.50],90+row*2+k);
  }
 }
 s=solid;
 plank([0,4.06,-D+.31],[1.63,.18,.76],rockDeep,.16);
 s.block([0,4.18,-D+.31],[1.62,.15,.73],null,{soft:.35,around:16,up:6,paint:drifted});
 s=interior;
 s.block([0,.20,-D+.88],[2.70,.16,1.16],rock,{soft:.18,around:16,up:6});
 for(const x of [-.50,.50])s.limb([x,.27,-D+.56],[x,.27,-D+.98],.026,.026,IRON,{around:6});
 for(const z of [-D+.58,-D+.79,-D+.96])s.limb([-.51,.31,z],[.51,.31,z],.026,.026,IRON,{around:6});
 for(const [a,b] of [[[-.38,.38,-D+.64],[.36,.40,-D+.86]],[[.34,.40,-D+.64],[-.29,.49,-D+.89]],[[-.29,.48,-D+.70],[.24,.54,-D+.79]]])
  s.limb(a,b,.075,.066,[.28,.18,.12],{around:8});
 s.ball([0,.32,-D+.83],[.42,.055,.18],EMBER,{around:12,up:5});
 for(let k=0;k<7;k++)s.ball([-.32+k*.10,.36+hash(k,2,21)*.045,-D+.82+hash(k,4,21)*.10],[.052,.026,.044],k%2?EMBER:FLAME,{around:6,up:4});
 // A substantial oak mantel, restrained greenery and two candles.
 plank([0,1.69,front-.10],[2.72,.16,.70],OAK[1],.17);
 for(const [x,h] of [[-1.02,.21],[1.02,.28]]){
  s.lathe([[0,0],[.075,0],[.075,.025],[0,.025]],IRON,{base:[x,1.77,front-.04],around:10});
  s.lathe([[0,0],[.038,0],[.038,h],[0,h+.004]],LINEN,{base:[x,1.80,front-.04],around:8});
  s.ball([x,1.83+h,front-.04],[.022,.04,.022],FLAME,{around:6,up:4});
 }
 s.ring([0,2.37,-D+.66],.27,.064,null,{axis:[0,0,1],around:20,across:6,paint:(p,a)=>blend(MOSS_DEEP,MOSS,.5+.5*Math.sin(a*11))});
 for(let k=0;k<5;k++)s.ball([Math.cos(k*1.3+.3)*.27,2.37+Math.sin(k*1.3+.3)*.27,-D+.71],.028,RUST,{around:5,up:3});
 // Firewood stacked beside the hearth.
 for(let k=0;k<7;k++){
  const x=1.52+(k%3)*.20+(k>2?.10:0),y=.24+(k>5?.36:k>2?.18:0);
  s.lathe([[0,0],[.078,0],[.09,.03],[.09,.60],[.078,.63],[0,.63]],null,{base:[x,y,-D+.06],axis:[0,0,1],around:8,paint:(p,v,a,row)=>row<2||row>3?[.86,.72,.52]:blend(DARK,LOG[0],.5+.5*Math.sin(a*3))});
 }
 // The hearth is the focal point. An old kilim, two differently upholstered
 // seats and an oiled-wood table define one living area instead of a set.
 const field=[.56,.31,.23],border=[.36,.23,.19];
 weave(40,29,(i,j)=>[-2+i*.1,.150,-2.70+j*.1],(i,j)=>{
  const x=Math.min(i,39-i),z=Math.min(j,28-j),edge=Math.min(x,z);
  if(edge===0)return border;if(edge===1)return LINEN;if(edge===2)return MOSS_DEEP;
  if(edge===3)return RUST;if(edge===4)return LINEN;
  const diamond=Math.abs(i-19.5)/11+Math.abs(j-14)/8;
  if(diamond<.37)return MOSS_DEEP;
  if(diamond<.50)return LINEN;
  if(diamond<.75)return RUST_DEEP;
  if(diamond<.90)return LINEN;
  return field;
 });
 fabric.place(sofa(MOSS,MOSS_DEEP),[-2.05,.15,-1.25],0);
 leather.place(sofa([.64,.42,.29],[.48,.30,.21]),[2.05,.15,-1.25],Math.PI);
 s.block([0,.40,-1.25],[.82,.10,1.40],OAK[2],{soft:.20,around:14,up:6});
 for(const [x,z] of [[-.30,-1.78],[.30,-1.78],[-.30,-.72],[.30,-.72]])
  s.block([x,.275,z],[.085,.25,.085],WALNUT,{soft:.18,around:8,up:4});
 s.place(mug(RUST),[-.12,.45,-1.55],.6);s.place(mug(MOSS),[.16,.45,-.98],2.6);
 tableLantern(s,[.05,.45,-1.27]);
 // The cat has its own cushion beside the fire.
 fabric.block([CAT[0],.19,CAT[2]],[.92,.14,.78],MOSS_DEEP,{soft:.75,around:14,up:6});fabric.ring([CAT[0],.22,CAT[2]],.37,.065,CREAM,{around:16,across:6,squash:.7});
 // Sleeping corner: a bed under a checked quilt, a lamp, a round rug and a bear.
 plank([-4.25,.30,-2.50],[1.76,.34,2.10],[.44,.32,.23],.3);s.block([-4.25,.78,-D+.18],[1.76,1.10,.16],[.44,.32,.23],{soft:.4,around:12,up:10});
 fabric.block([-4.25,.56,-2.50],[1.64,.24,1.98],CREAM,{soft:.5,around:14,up:8});
 fabric.block([-4.25,.70,-2.22],[1.70,.16,1.44],MOSS,{soft:.5,around:16,up:8});
 weave(16,14,(i,j)=>[-5.05+i*.10,.786,-2.90+j*.0975],quilt);
 weave(16,3,(i,j)=>[-5.05+i*.10,.786-j*.085,-1.535+j*.012],(i,j)=>quilt(i,j+14));
 // The folded wool blanket sits on top of the quilt, across the foot.
 fabric.block([-4.25,.825,-1.83],[1.50,.075,.43],RUST,{soft:.37,around:12,up:5});
 weave(15,4,(i,j)=>[-5.00+i*.10,.866,-2.03+j*.10],(i,j)=>j===1||j===3?LINEN:RUST);
 for(const x of [-4.62,-3.88])fabric.block([x,.74,-3.14],[.62,.18,.40],[.97,.93,.84],{soft:.7,around:12,up:7});
 const bear=[.63,.44,.29],bx=-4.25,bz=-2.86;
 s.ball([bx,.90,bz],[.12,.13,.10],bear,{around:10,up:7});s.ball([bx,1.09,bz],.105,bear,{around:10,up:7});
 for(const side of [-1,1]){s.ball([bx+side*.085,1.18,bz],.042,bear,{around:6,up:4});s.ball([bx+side*.13,.92,bz+.04],[.05,.07,.05],bear,{around:6,up:4});s.ball([bx+side*.038,1.11,bz+.094],.012,COAL,{around:4,up:3})}
 s.ball([bx,1.065,bz+.085],[.05,.04,.04],[.90,.80,.64],{around:6,up:4});
 s.lathe([[0,0],[.24,0],[.22,.04],[.05,.08],[.05,.50],[.28,.54],[.29,.58],[0,.59]],WOOD[2],{base:[-3.20,.15,-3.18],around:14});
 s.lathe([[0,0],[.08,0],[.06,.03],[.022,.06],[.022,.22]],BRASS,{base:[-3.20,.74,-3.18],around:8});lampShade(s,[-3.20,.94,-3.18],.19,.24);
 // A real woven oval runner with discrete, flat concentric bands.
 for(let r=0;r<6;r++)for(let k=0;k<36;k++){
  const at=(rad,a)=>[-4.25+rad*.73*Math.cos(a),.147,-.56+rad*.47*Math.sin(a)];
  const a=k/36*Math.PI*2,b=(k+1)/36*Math.PI*2,lo=r/6,hi=(r+1)/6,c=[MOSS_DEEP,MOSS,LINEN,MOSS,LINEN,RUST][r];
  if(r===0){for(const p of [at(0,a),at(hi,a),at(hi,b)])fabric.data.push(...p,0,1,0,...c)}
  else flat(at(lo,a),at(hi,a),at(hi,b),at(lo,b),c,fabric);
 }
 plank([-4.25,.38,-1.46],[1.74,.40,.13],OAK[1],.17);
 // A dresser along the wall with a wireless, a photograph and a basket of wool.
 plank([-5.18,.50,.45],[.62,.74,1.60],WOOD[1],.25);for(const z of [.05,.85])s.ball([-4.86,.52,z],.03,BRASS,{around:6,up:4});
 plank([-5.20,1.00,.92],[.30,.24,.44],CHERRY,.4);s.ball([-5.04,1.02,.92],[.02,.07,.07],CREAM,{around:8,up:5});
 plank([-5.30,1.04,.34],[.05,.30,.26],WOOD[3],.3);plank([-5.27,1.04,.34],[.02,.22,.18],SKY,.3);
 s.lathe([[0,0],[.16,0],[.21,.16],[.20,.18],[0,.16]],[.74,.56,.36],{base:[-5.16,.87,-.10],around:12});
 for(const [x,z,c] of [[-5.20,-.14,CHERRY],[-5.10,-.04,CREAM],[-5.20,.0,PINE]])s.ball([x,1.07,z],.075,c,{around:8,up:5});
 // Open-backed joinery: separate panels and shelves leave actual space
 // around the books, instead of intersecting a single solid cabinet.
 plank([-2.20,1.25,-D+.12],[1.04,2.30,.07],WALNUT,.15);
 for(const x of [-2.70,-1.70])plank([x,1.25,-D+.34],[.085,2.30,.48],WALNUT,.15);
 plank([-2.20,2.39,-D+.34],[1.11,.085,.51],OAK[1],.15);
 plank([-2.20,.19,-D+.34],[1.08,.12,.48],WALNUT,.15);
 for(let row=0;row<4;row++){
  const y=.31+row*.52;
  plank([-2.20,y,-D+.34],[.96,.055,.47],OAK[1],.15);
  for(let k=0;k<6;k++){
   if((row===1&&k===5)||(row===3&&k===0))continue;
   const h=.29+hash(row,k,91)*.13,x=-2.61+k*.151+hash(k,row,92)*.012;
   const c=BOOKS[Math.floor(hash(k,row,93)*6)];
   plank([x,y+.030+h/2,-D+.39],[.12,h,.27],c,.16);
   // A narrow gilded spine band reads at the game's pixel scale.
   plank([x,y+.11,-D+.53],[.105,.024,.012],blend(c,LINEN,.6),.15);
  }
 }
 s.lathe([[0,0],[.10,0],[.13,.16],[0,.15]],[.72,.42,.30],{base:[-2.45,2.40,-D+.24],around:10});
 for(let k=0;k<6;k++)s.lathe([[0,0],[.035,.04],[.05,.22],[0,.42]],null,{base:[-2.45,2.52,-D+.24],axis:[Math.cos(k*1.05)*.7,1,Math.sin(k*1.05)*.7],around:5,paint:(p,v)=>blend([.16,.36,.24],[.34,.60,.38],v)});
 // A wing chair and a standing lamp for reading by the window.
 fabric.place(armchair(),[-3.85,.13,.78],-.40);
 weave(12,13,(i,j)=>[-4.55+i*.12,.148,.14+j*.10],(i,j)=>i<1||i>10||j<1||j>11?MOSS_DEEP:j<3||j>9?LINEN:RUST);
 s.lathe([[0,0],[.16,0],[.14,.03],[.022,.05],[.022,1.50]],BRASS,{base:[-3.10,.13,.81],around:8});
 lampShade(s,[-3.10,1.56,.81],.25,.30);
 // A little tree in the corner with baubles, a star and presents underneath.
 const TX=-4.72,TZ=2.45;
 s.lathe([[0,0],[.17,0],[.20,.22],[.18,.24],[0,.22]],[.60,.30,.22],{base:[TX,.13,TZ],around:10});
 s.place(spruce(1,true),[TX,.28,TZ],.4,.40);
 for(let k=0;k<18;k++){const q=k/17,r=.52*(1-q)+.06,a=k*2.4;s.ball([TX+Math.cos(a)*r,.60+q*1.32,TZ+Math.sin(a)*r],.045,[[1.7,.65,.35],[2.1,1.45,.75],[1.4,1.05,.55]][k%3],{around:6,up:4})}
 s.ball([TX+.04,2.14,TZ],[.075,.075,.035],[2.1,1.5,.75],{around:8,up:5});
 for(const [dx,dz,c,r] of [[-.50,-.36,RUST,LINEN],[.46,-.30,MOSS,LINEN],[.10,-.52,OAK[1],RUST]]){plank([TX+dx,.24,TZ+dz],[.26,.22,.26],c,.3);plank([TX+dx,.243,TZ+dz],[.268,.224,.06],r,.3);plank([TX+dx,.243,TZ+dz],[.06,.224,.268],r,.3)}
 for(const [x,z] of [[5.08,2.2],[2.52,-2.95]]){
  s.lathe([[0,0],[.18,0],[.24,.30],[.22,.33],[0,.31]],[.72,.42,.30],{base:[x,.15,z],around:12});
  for(let k=0;k<7;k++){const a=k*.9;s.lathe([[0,0],[.05,.05],[.085,.34],[0,.72]],null,{base:[x,.42,z],axis:[Math.cos(a)*.42,1,Math.sin(a)*.42],around:5,paint:(p,v)=>blend([.16,.36,.24],[.34,.60,.38],v)})}
 }
 // A compact, credible kitchen: paneled doors below a stone worktop,
 // cast-iron range, a recessed-looking basin and an enamel icebox.
 plank([3.86,.60,-D+.44],[1.76,.90,.74],MOSS_DEEP,.16);
 plank([3.86,.21,-D+.47],[1.72,.12,.68],WALNUT,.15);
 plank([3.86,1.08,-D+.44],[1.84,.09,.82],[.73,.70,.63],.18);
 plank([3.36,1.135,-D+.44],[.74,.045,.62],IRON,.15);
 plank([3.36,.61,-D+.82],[.62,.57,.045],IRON,.15);
 plank([3.36,.62,-D+.85],[.45,.29,.025],[.13,.14,.14],.15);
 s.limb([3.12,.84,-D+.88],[3.60,.84,-D+.88],.020,.020,BRASS,{around:6});
 for(const x of [3.17,3.30,3.43,3.56])s.ball([x,.94,-D+.86],[.036,.036,.025],BRASS,{around:6,up:4});
 for(const x of [4.08,4.49]){
  plank([x,.60,-D+.83],[.38,.66,.04],MOSS,.15);
  plank([x,.60,-D+.855],[.26,.48,.018],MOSS_DEEP,.15);
  s.ball([x+(x<4.3?.11:-.11),.68,-D+.88],.026,BRASS,{around:6,up:4});
 }
 for(const [x,z] of [[3.18,-D+.30],[3.54,-D+.30],[3.18,-D+.58],[3.54,-D+.58]])s.ring([x,1.165,z],.09,.014,[.30,.30,.32],{around:12,across:4});
 s.ball([3.18,1.29,-D+.58],[.15,.13,.15],RUST,{around:12,up:8});
 s.ring([3.18,1.42,-D+.58],.09,.014,IRON,{axis:[0,0,1],around:10,across:4});
 s.limb([3.31,1.30,-D+.58],[3.44,1.38,-D+.58],.02,.012,RUST,{around:5});
 // Basin and raised rim, a drain and a gooseneck faucet.
 plank([4.30,1.13,-D+.44],[.56,.015,.40],[.28,.31,.31],.15);
 for(const z of [-D+.235,-D+.645])plank([4.30,1.155,z],[.62,.046,.045],[.64,.65,.61],.15);
 for(const x of [4.01,4.59])plank([x,1.155,-D+.44],[.045,.046,.43],[.64,.65,.61],.15);
 s.lathe([[0,0],[.047,0],[.047,.009],[0,.01]],IRON,{base:[4.30,1.142,-D+.44],around:8});
 s.rope([[4.30,1.15,-D+.20],[4.30,1.37,-D+.20],[4.30,1.44,-D+.28],[4.30,1.41,-D+.40],[4.30,1.34,-D+.40]],.020,BRASS,{around:6});
 plank([5.12,1.08,-D+.46],[.72,1.92,.72],LINEN,.24);
 plank([5.12,1.40,-D+.825],[.68,.025,.025],[.50,.48,.42],.15);
 for(const [y0,y1] of [[1.00,1.30],[1.50,1.76]])s.limb([4.86,y0,-D+.85],[4.86,y1,-D+.85],.022,.022,BRASS,{around:6});
 plank([3.86,2.42,-D+.28],[1.70,.075,.40],OAK[1],.15);
 for(let k=0;k<5;k++){
  const x=3.24+k*.31,h=.17+hash(k,12,19)*.12;
  s.lathe([[0,0],[.074,0],[.083,.035],[.083,h],[.066,h+.025],[0,h+.025]],[LINEN,MOSS,OAK[2]][k%3],{base:[x,2.46,-D+.29],around:8});
  s.lathe([[0,0],[.073,0],[.073,.035],[0,.035]],WALNUT,{base:[x,2.46+h+.025,-D+.29],around:8});
 }
 s.limb([2.06,2.16,-D+.05],[3.02,2.16,-D+.05],.014,.014,IRON,{around:4});
 for(let k=0;k<3;k++){const x=2.24+k*.33,y=1.94-k*.03;s.lathe([[0,0],[.12+k*.018,0],[.13+k*.018,.04],[0,.045]],COPPER,{base:[x,y,-D+.04],axis:[0,0,1],around:12});s.limb([x,y+.12,-D+.06],[x,2.16,-D+.06],.014,.014,IRON,{around:4})}
 // A small, low-contrast dining rug anchors the table and chair legs.
 weave(26,24,(i,j)=>[2.34+i*.10,.149,-.34+j*.10],(i,j)=>{
  const edge=Math.min(i,25-i,j,23-j);return edge===0?MOSS_DEEP:edge===1?[.54,.52,.42]:edge===2?MOSS_DEEP:[.35,.37,.33];
 });
 // A solid oak table with a narrow woven runner and exposed timber edges.
 s.block([3.55,.86,.85],[2.10,.08,1.10],OAK[2],{soft:.18,around:16,up:6});
 weave(10,20,(i,j)=>[2.54+j*.101,.905,.62+i*.046],runner);
 plank([3.55,.79,.85],[1.92,.12,.91],WALNUT,.16);
 for(const [x,z] of [[2.70,.42],[4.40,.42],[2.70,1.28],[4.40,1.28]])s.limb([x,.15,z],[x,.84,z],.045,.045,WOOD[3],{around:6});
 for(const [x,z,turn] of [[3.05,.10,0],[4.05,.10,0],[3.05,1.62,Math.PI],[4.05,1.62,Math.PI]])s.place(chair(),[x,.15,z],turn);
 s.place(mug(MOSS),[3.10,.91,.62],1.2);s.place(mug(RUST),[4.02,.91,1.08],4.0);
 s.lathe([[0,0],[.16,0],[.20,.02],[.19,.03],[0,.022]],[.97,.94,.88],{base:[3.55,.91,1.12],around:14});
 for(let k=0;k<5;k++)s.ball([3.49+(k%3)*.07,.945+Math.floor(k/3)*.022,1.08+(k%2)*.08],[.046,.014,.046],[.80,.56,.32],{around:8,up:3});
 plank([3.56,1.0,.62],[.27,.18,.21],[.74,.47,.26],.35);
 s.block([3.56,0,.62],[.34,.06,.27],[.98,.95,.88],{soft:.45,around:12,up:6,warp:p=>[p[0],1.14-Math.abs(p[0]-3.56)*.50+p[1],p[2]]});
 tableLantern(s,[4.02,.91,.60]);
 // A string of lights swagged along the back wall.
 const swag=Array.from({length:49},(_,k)=>[-5.2+k*.2167,2.78-.085*Math.abs(Math.sin(k/48*Math.PI*6)),-D+.02]);
 s.rope(swag,.011,COAL,{around:4});
 for(let k=1;k<48;k+=4)s.ball([swag[k][0],swag[k][1]-.05,-D+.03],[.04,.052,.04],[1.9,1.32,.68],{around:7,up:5});
 // What keeps the moon and sun out of the rooms: the missing roof, in shadow only.
 shade.block([0,3.2,0],[W*2+1.2,.2,D*2+1.2],[0,0,0],{soft:.2,around:8,up:4});
 // One GPU buffer, five explicit material ranges: exterior, cloth, glazing,
 // leather and interior solid. No spatial guessing at the cutaway walls.
 const parts=[solid,fabric,glass,leather,interior],shell=new Float32Array(parts.reduce((n,p)=>n+p.data.length,0)),surfaceRanges=[];
 let offset=0;
 for(let material=0;material<parts.length;material++){
  const data=parts[material].data; shell.set(data,offset);
  surfaceRanges.push({material,first:offset/9,count:data.length/9});offset+=data.length;
 }
 return {ground:new Float32Array(g),shell,surfaceRanges,shade:shade.finish(),cat:cat(),grounds:grounds(lean)};
}

// The lodge is framed like the mountain: a steady orthographic view from the
// south. `look` drifts the frame a little; wide screens leave room for the panel.
export function lodgeCamera(aspect,time=0,look=[0,0],reduced=false){
 const ratio=Number.isFinite(aspect)&&aspect>0?aspect:1,sway=reduced?0:Math.sin(time*.17)*.12;
 const wide=ratio>1.25,tall=Math.max(wide?13.8:14.6,(wide?23:14.8)/ratio),shift=wide?-tall*ratio*.17:0,drop=wide?-.55:tall*(ratio<.8?.19:.10);
 const aim=[ROOM.aim[0]+shift+clamp(look[0],-1,1)*.7+sway,ROOM.aim[1],ROOM.aim[2]+drop+clamp(look[1],-1,1)*.5],offset=ROOM_EYE.slice(),eye=aim.map((v,i)=>v+offset[i]);
 const projection=ortho(tall*ratio,tall,.1,170);
 return {eye,aim,up:[0,0,-1],eyeOffset:offset,vh:tall,vp:mul(projection,lookAt(eye,aim,[0,0,-1])),near:.1,far:170,lensScale:projection[5],projectionKind:'orthographic'};
}

// Every flame in and around the lodge, as [x, y, z, strength]. The hearth
// flickers; the lanterns outside were placed with the grounds.
export function lodgeLamps(grounds,time=0,reduced=false){
 const flicker=reduced?1:.86+.10*Math.sin(time*9.1)*Math.sin(time*5.3)+.05*Math.sin(time*23.7);
 return {flicker,glows:grounds.glows,lamps:[[FIRE[0],FIRE[1]+.46,FIRE[2]+.40,2.75*flicker],[.05,.95,-1.27,.8],[4.02,1.4,.60,1.0],[-3.20,1.13,-3.04,1.18],[3.8,1.7,-2.9,.7],[-3.10,1.73,.81,1.22],...grounds.lights].slice(0,16)};
}

const SOFT=0,GLOW=3,HEART=4,FIRE_TONGUE=5;
// Flames, sparks, steam, chimney smoke, lantern light, falling snow and the
// occasional heart. Everything is a function of time, so a still frame is
// always the same frame. `gain` keeps the fire at the same brightness on
// screen whatever the exposure outside.
export function lodgeSprites(time,flicker,hearts=[],gain=1,glows=[]){
 const soft=[],glow=[];
 for(const l of glows){const power=.48*gain;glow.push(l[0],l[1]+.15,l[2],1.35,power,.72*power,.38*power,.46,GLOW,0,1,.6)}
 // Tapered tongues and a restrained base halo, depth-tested at the hearth.
 glow.push(FIRE[0],FIRE[1]+.20,FIRE[2]+.32,.59,1.85*gain,1.00*gain,.30*gain,.40*flicker,GLOW,0,1,.08);
 for(let i=0;i<7;i++){
  const a=hash(i,3,41),b=hash(i,7,41),phase=(time*(.62+a*.55)+b)%1;
  const x=(i-3)*.104+Math.sin(time*3.1+i)*.028,y=FIRE[1]+.11+phase*.26,z=FIRE[2]+.30+(b-.5)*.12,k=flicker*gain;
  glow.push(x,y,z,.095+.065*a,2.0*k,1.15*k,.38*k,.79*(.65+.35*Math.sin(phase*Math.PI)),FIRE_TONGUE,Math.sin(time*2.8+i)*.16,1.8+a*.8,.08);
 }
 for(let i=0;i<7;i++){
  const a=hash(i,13,43),b=hash(i,17,43),phase=(time*(.22+a*.2)+b)%1;
  glow.push(FIRE[0]+(a-.5)*.5+Math.sin(time*1.7+i*2.1)*.12*phase,FIRE[1]+.4+phase*1.5,FIRE[2]+.34+(b-.5)*.2+phase*.5,.035,2.2*gain,1.3*gain,.45*gain,(1-phase)*.72,GLOW,0,1,.08);
 }
 for(const [x,y,z] of [[-.12,.62,-1.55],[.16,.62,-.98],[3.10,1.07,.62],[4.02,1.07,1.08],[3.18,1.5,-D+.58]])for(let i=0;i<4;i++){
  const a=hash(i,Math.round(x*10),47),phase=(time*(.16+a*.08)+a+i*.25)%1;
  soft.push(x+Math.sin(time*.9+i*1.7+x)*.05*phase,y+phase*.55,z+Math.cos(time*.7+i)*.04*phase,.06+phase*.10,1,.96,.9,(1-phase)*Math.min(1,phase*5)*.30,SOFT,a*6.28,1,.5);
 }
 // Smoke lifts from the chimney and drifts away over the trees.
 for(let i=0;i<9;i++){
  const a=hash(i,19,59),phase=(time*(.07+a*.03)+i/9)%1;
  soft.push(.2+phase*2.2+Math.sin(time*.4+i)*.2,4.3+phase*5.0,-D+.3-phase*1.0,.34+phase*1.1,.62,.62,.66,(1-phase)*Math.min(1,phase*6)*.26,SOFT,a*6.28,1,.9);
 }
 // A few slow flakes drift down outside; none of them fall into the rooms.
 for(let i=0;i<70;i++){
  const a=hash(i,23,61),b=hash(i,29,61),c=hash(i,31,61),fall=(time*(.035+a*.03)+c)%1,x=-17+a*30+Math.sin(time*.5+i)*.3,y=8.5*(1-fall),z=-9+b*22;
  const covers=z-y*ROOM_SLOPE,outside=clamp(Math.max(Math.abs(x)-W-.6,-D-.6-covers,covers-D-.6)/.7,0,1);
  if(outside>0)soft.push(x,y,z,.034+c*.03,.95,.97,1,.7*outside*Math.min(1,fall*8)*Math.min(1,(1-fall)*6),SOFT,0,1,.5);
 }
 for(const h of hearts){
  const age=time-h.time;if(age<0||age>1.9)continue;
  glow.push(h.x+Math.sin(age*5+h.seed*9)*.07,h.y+age*.62,h.z,.19+.07*Math.min(1,age*3),1.5*gain,.45*gain,.62*gain,Math.min(1,age*6)*clamp(1.9-age,0,1),HEART,Math.sin(age*3+h.seed)*.2,1,0);
 }
 return {soft:new Float32Array(soft),glow:new Float32Array(glow)};
}
