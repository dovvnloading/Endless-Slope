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
const W=5.6,D=3.6,FIRE=[0,.42,-3.24],CAT=[1.02,.27,-2.10];
export const ROOM={fire:FIRE,cat:CAT,seat:[-.74,0,-2.18],gear:[1.78,0,2.36],aim:[0,.6,1.9]};
const WOOD=[[.60,.44,.31],[.54,.39,.27],[.65,.48,.34],[.50,.35,.25]],LOG=[[.55,.40,.28],[.49,.35,.25],[.60,.44,.32]],DEEP=[.26,.19,.15],DARK=[.36,.26,.20];
const STONE=[.60,.59,.57],STONE_DARK=[.42,.42,.44],CHERRY=[.78,.24,.21],PINE=[.22,.44,.31],CREAM=[.96,.90,.77],MUSTARD=[.93,.70,.28],SKY=[.34,.50,.66],BRASS=[.86,.66,.36],COAL=[.14,.13,.14],COCOA=[.36,.22,.16],GINGER=[.90,.56,.26],GINGER_DEEP=[.76,.42,.18];
const TEAL=[.22,.46,.52],COPPER=[.80,.48,.30],WATER=[.06,.10,.22],WATER_LIGHT=[.10,.17,.32],BOOKS=[[.55,.28,.20],[.29,.40,.32],[.65,.51,.30],[.36,.44,.49],[.81,.73,.60],[.46,.32,.25]];
// A restrained interior palette: oiled oak, old iron, forest wool, tobacco
// leather and natural linen. Small accents carry the color, not every surface.
const OAK=[[.73,.54,.36],[.68,.49,.32],[.76,.57,.39],[.66,.48,.33]],WALNUT=[.39,.28,.20],
 LINEN=[.86,.80,.68],MOSS=[.34,.44,.34],MOSS_DEEP=[.24,.34,.27],
 RUST=[.56,.31,.22],RUST_DEEP=[.40,.22,.17],IRON=[.23,.23,.22];
const SNOW=[.935,.955,.975],SNOW_SHADE=[.83,.895,.955],FLAME=[2.3,1.5,.55],EMBER=[2.7,.82,.18],LAMP=[2.2,1.45,.72],GLASS=[2.2,1.25,.5];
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
 const s=new Sculpt(),shade=new Sculpt(),g=[],pick=(list,i,j=0)=>list[Math.floor(hash(i,j,77)*list.length)%list.length];
 const plank=(c,size,colour,soft=.22)=>s.block(c,size,colour,{soft,around:12,up:6}),log=(a,b,i)=>s.limb(a,b,.156,.156,pick(LOG,i,2),{around:8});
 // Flat pieces of one colour each. Boards, tiles and woven cloth keep their
 // edges crisp when the picture is drawn in pixels.
 const flat=(a,b,c,d,colour)=>{
  let n=norm(cross(sub(d,a),sub(b,a)));if(n[1]<-1e-6||(Math.abs(n[1])<=1e-6&&n[2]<0))n=n.map(v=>-v);
  for(const p of [a,b,c,a,c,d])s.data.push(...p,...n,...colour);
 };
 const weave=(nu,nv,at,colour)=>{for(let j=0;j<nv;j++)for(let i=0;i<nu;i++)flat(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),colour(i,j))};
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

 // Floor: narrow boards with staggered joints over a stone footing.
 s.block([0,-.10,0],[W*2+.9,.42,D*2+.9],null,{soft:.25,around:20,up:6,paint:pebble});
 flat([-W,.120,-D],[W,.120,-D],[W,.120,D],[-W,.120,D],DEEP);
 for(let r=0;r<30;r++){
  const z0=-D+r*.24;let x=-W-hash(r,0,61)*1.6;
  for(let k=0;x<W;k++){
   const next=x+1.2+hash(r,k,62)*1.6,a=Math.max(-W,x)+.014,b=Math.min(W,next)-.014;
   if(b>a)flat([a,.132,z0+.014],[b,.132,z0+.014],[b,.132,z0+.226],[a,.132,z0+.226],blend(pick(OAK,r*7+k,3),WALNUT,hash(r,k,63)*.13));
   x=next;
  }
 }
 // Log walls. The back wall stands tall, the sides step down, and the front
 // is cut low so the rooms can be seen over it.
 const pane=sky.map(v=>v/Math.max(...sky,.01)*(1.09+daylight*.85));
 for(let i=0;i<9;i++){
  const y=.30+i*.30;
  log([-W-.3,y,-D-.12],[W+.3,y,-D-.12],i);
  if(i<7)for(const x of [-W-.12,W+.12])log([x,y,-D-.3],[x,y,D+.3],i+3);
  if(i<3)for(const [x0,x1] of [[-W-.3,-.92],[.92,W+.3]])log([x0,y,D+.12],[x1,y,D+.12],i+6);
 }
 plank([0,1.5,-D-.26],[W*2+.5,2.9,.10],DEEP,.12);
 for(const x of [-W-.12,W+.12])for(const z of [-D-.12,D+.12])s.limb([x,.1,z],[x,z<0?3.0:1.16,z],.20,.20,DARK,{around:10});
 for(const x of [-.86,.86])s.limb([x,.1,D+.12],[x,2.25,D+.12],.13,.13,DARK,{around:8});
 s.limb([-.98,2.25,D+.12],[.98,2.25,D+.12],.13,.13,DARK,{around:8});s.ball([0,2.40,D+.12],[1.0,.065,.16],SNOW,{around:12,up:5});
 // A partition closes off the sleeping corner.
 for(let i=0;i<7;i++)log([-2.85,.30+i*.30,-D],[-2.85,.30+i*.30,-1.05],i+9);
 s.ball([-2.85,2.27,-2.3],[.17,.05,1.2],DARK,{around:8,up:4});
 // What is left of the roof: deep snow on the rear slope and over both eaves,
 // sawn away above the rooms so that the rafter ends show.
 s.block([0,3.06,-D-1.05],[W*2+2.9,.36,1.72],null,{soft:.45,around:22,up:8,warp:p=>[p[0],p[1]+(p[2]+D+.2)*.44+.05*Math.sin(p[0]*1.9),p[2]],paint:drifted});
 plank([0,2.93,-D-.22],[W*2+2.6,.15,.13],DARK,.3);
 for(let k=0;k<17;k++)plank([-W-.9+k*.81,2.86,-D-.20],[.13,.20,.26],WOOD[3],.3);
 for(const side of [-1,1]){
  const edge=W-.13;
  s.block([side*(W+.62),2.45,0],[1.5,.34,D*2+1.7],null,{soft:.45,around:20,up:8,warp:p=>[p[0],p[1]-(Math.abs(p[0])-edge)*.38+.04*Math.sin(p[2]*2.1),p[2]],paint:drifted});
  plank([side*(edge+.03),2.31,0],[.13,.15,D*2+1.5],DARK,.3);
  for(let k=0;k<10;k++)plank([side*(edge+.05),2.24,-D-.5+k*.9],[.26,.20,.13],WOOD[3],.3);
 }
 for(const [x0,x1] of [[-W-.2,-1.1],[1.1,W+.2]])s.block([(x0+x1)/2,1.10,D+.12],[x1-x0,.18,.50],null,{soft:.5,around:26,up:6,warp:p=>[p[0],p[1]+.045*Math.sin(p[0]*2.6)+.03*Math.sin(p[0]*5.9+1),p[2]],paint:drifted});
 // A window in the back wall of each end room, looking out at the weather.
 for(const x of [-4.35,3.86]){
  plank([x,1.72,-D+.06],[1.12,1.12,.10],[.66,.50,.36],.3);plank([x,1.72,-D+.10],[.90,.90,.06],pane,.3);
  s.limb([x,1.28,-D+.14],[x,2.16,-D+.14],.026,.026,[.66,.50,.36],{around:5});s.limb([x-.44,1.72,-D+.14],[x+.44,1.72,-D+.14],.026,.026,[.66,.50,.36],{around:5});
  for(const side of [-1,1])s.block([x+side*.64,1.70,-D+.14],[.20,1.20,.12],null,{soft:.55,around:10,up:8,paint:p=>blend(CHERRY,[.90,.38,.30],.5+.5*Math.sin(p[0]*40))});
 }
 // Low cutaway windows preserve the exterior silhouette without hiding the
 // entry and dining area behind a full-height foreground wall.
 for(const x of [-4.3,-2.5,2.5,4.3]){
  plank([x,.60,D+.30],[1.14,.64,.10],WALNUT,.18);plank([x,.60,D+.36],[.92,.46,.06],GLASS,.18);
  s.limb([x,.38,D+.40],[x,.82,D+.40],.025,.025,DARK,{around:5});
  s.limb([x-.44,.60,D+.40],[x+.44,.60,D+.40],.025,.025,DARK,{around:5});
  plank([x,.28,D+.44],[1.20,.12,.27],OAK[1],.18);
 }
 for(const x of [-1.22,1.22]){s.limb([x,1.50,D+.26],[x,1.50,D+.46],.02,.02,COAL,{around:5});s.ball([x,1.36,D+.46],[.10,.13,.10],LAMP,{around:10,up:7});s.lathe([[0,0],[.13,0],[.06,.07],[0,.08]],COAL,{base:[x,1.49,D+.46],around:8})}
 // The door stands open on a stone step, with a wreath.
 plank([-.78,1.06,D+.62],[.10,1.96,1.0],WOOD[0],.28);plank([.78,1.06,D+.62],[.10,1.96,1.0],WOOD[0],.28);
 s.ring([.86,1.50,D+.72],.21,.055,null,{axis:[1,0,0],around:16,across:6,paint:(p,a)=>blend(PINE,[.31,.56,.40],.5+.5*Math.sin(a*9))});
 s.block([0,.02,D+.80],[2.3,.26,1.1],null,{soft:.35,around:14,up:6,paint:pebble});s.block([0,-.06,D+1.50],[2.0,.20,.7],null,{soft:.35,around:14,up:6,paint:pebble});
 weave(12,7,(i,j)=>[-.66+i*.11,.150,D-1.03+j*.11],(i,j)=>i<1||i>10||j<1||j>5?WALNUT:j===2||j===4?LINEN:MOSS);
 // A rack inside the door, where skis and boards wait for morning.
 for(const x of [1.36,2.20])s.limb([x,.13,2.72],[x,1.16,2.72],.045,.04,DARK,{around:6});
 s.limb([1.30,1.12,2.72],[2.26,1.12,2.72],.04,.04,WOOD[1],{around:6});
 // Two pairs of boots drying inside the door.
 for(const [x,c] of [[-.62,[.42,.27,.18]],[-.42,[.42,.27,.18]],[.50,CHERRY],[.68,CHERRY]]){s.block([x,.24,D-1.05],[.13,.22,.30],c,{soft:.6,around:8,up:6});s.ball([x,.36,D-1.16],[.07,.03,.08],CREAM,{around:6,up:3})}
 // Snow-heavy shrubs with winter berries along the front wall.
 for(const x of [-5.2,-3.4,-1.75,1.75,3.4,5.2]){
  s.ball([x,.34,D+.90],[.50,.48,.40],null,{around:12,up:8,warp:(p,d)=>[x+(p[0]-x)*(1+.12*Math.sin(d[2]*5+x)),p[1],p[2]],paint:(p,d)=>blend(blend([.10,.25,.18],[.20,.42,.28],.5+.5*Math.sin(d[0]*9+d[2]*7+x)),blend(SNOW_SHADE,SNOW,d[1]),ease(.30,.70,d[1]+.16*Math.sin(d[0]*6+x)))});
  for(let k=0;k<6;k++)s.ball([x+Math.cos(k*1.9)*.36,.30+.12*Math.sin(k*2.3),D+1.22+.05*Math.sin(k)],.038,CHERRY,{around:5,up:3});
 }
 // Fireplace: rounded fieldstone around a deep firebox, with a broad hearth.
 const stone=(c,size)=>s.block(c,size,null,{soft:.5,around:10,up:6,paint:pebble});
 for(let i=0;i<7;i++)for(let j=0;j<5;j++){
  const x=-1.22+j*.61+(i%2)*.14,y=.15+i*.30;
  if(y<1.35&&x>-.82&&x<.70)continue;
  stone([x-.07,y+.15,-D+.32],[.63,.33,.62]);
 }
 for(let i=7;i<13;i++)for(let j=0;j<3;j++)stone([-.62+j*.60+(i%2)*.10,.30+i*.30,-D+.26],[.63,.33,.50]);
 s.ball([0,4.10,-D+.26],[.98,.11,.34],SNOW,{around:12,up:5});
 plank([0,.76,-D+.14],[1.56,1.24,.26],[.13,.10,.09],.2);
 s.block([0,.19,-D+.74],[2.7,.14,.64],null,{soft:.4,around:16,up:6,paint:pebble});
 s.limb([-.32,.34,-D+.40],[.30,.38,-D+.48],.085,.075,[.25,.17,.13],{around:8});s.limb([.34,.34,-D+.38],[-.20,.44,-D+.50],.08,.07,[.21,.14,.11],{around:8});s.limb([-.24,.50,-D+.40],[.24,.54,-D+.40],.07,.065,[.25,.17,.13],{around:8});
 s.ball([0,.28,-D+.46],[.44,.07,.20],EMBER,{around:12,up:5});s.ball([.08,.47,-D+.44],[.16,.04,.07],[2.4,.6,.14],{around:8,up:4});
 // Mantel: candles, a garland, three stockings and a wreath on the chimney breast.
 plank([0,1.66,-D+.56],[2.90,.14,.68],[.42,.30,.22],.4);
 for(const [x,h] of [[-1.10,.22],[-.90,.30],[.94,.26],[1.12,.18]]){
  s.lathe([[0,0],[.038,0],[.038,h],[0,h+.004]],CREAM,{base:[x,1.73,-D+.56],around:8});s.ball([x,1.73+h+.045,-D+.56],[.022,.04,.022],FLAME,{around:6,up:4});
 }
 s.rope(Array.from({length:13},(_,k)=>[-1.30+k*.217,1.64-.07*Math.sin(k/12*Math.PI*3),-D+.90]),.058,null,{around:7,paint:t=>blend(PINE,[.30,.54,.38],.5+.5*Math.sin(t*60))});
 for(const x of [-.94,-.42,.10,.62,1.02])s.ball([x,1.58,-D+.94],.036,CHERRY,{around:6,up:4});
 for(const [x,colour] of [[-.56,CHERRY],[0,PINE],[.56,CHERRY]]){
  s.limb([x,1.50,-D+.93],[x,1.20,-D+.93],.075,.085,colour,{around:8});s.ball([x+.07,1.16,-D+.93],[.14,.085,.085],colour,{around:8,up:5});s.ring([x,1.51,-D+.93],.07,.04,CREAM,{around:8,across:5});
 }
 s.ring([0,2.42,-D+.66],.30,.085,null,{axis:[0,0,1],around:18,across:6,paint:(p,a)=>blend(PINE,[.31,.56,.40],.5+.5*Math.sin(a*11))});
 for(let k=0;k<7;k++)s.ball([Math.cos(k*.9+.3)*.30,2.42+Math.sin(k*.9+.3)*.30,-D+.75],.034,CHERRY,{around:5,up:3});
 for(const side of [-1,1])s.ball([side*.09,2.13,-D+.76],[.10,.06,.03],CHERRY,{around:8,up:4});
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
 s.place(sofa(MOSS,MOSS_DEEP),[-2.05,.15,-1.25],0);
 s.place(sofa([.64,.42,.29],[.48,.30,.21]),[2.05,.15,-1.25],Math.PI);
 s.block([0,.40,-1.25],[.82,.10,1.40],OAK[2],{soft:.20,around:14,up:6});
 for(const [x,z] of [[-.30,-1.78],[.30,-1.78],[-.30,-.72],[.30,-.72]])
  s.block([x,.275,z],[.085,.25,.085],WALNUT,{soft:.18,around:8,up:4});
 s.place(mug(RUST),[-.12,.45,-1.55],.6);s.place(mug(MOSS),[.16,.45,-.98],2.6);
 s.lathe([[0,0],[.10,0],[.10,.03],[0,.035]],IRON,{base:[.05,.45,-1.27],around:10});s.ball([.05,.585,-1.27],[.08,.10,.08],LAMP,{around:10,up:7});
 // The cat has its own cushion beside the fire.
 s.block([CAT[0],.19,CAT[2]],[.92,.14,.78],MOSS_DEEP,{soft:.75,around:14,up:6});s.ring([CAT[0],.22,CAT[2]],.37,.065,CREAM,{around:16,across:6,squash:.7});
 // Sleeping corner: a bed under a checked quilt, a lamp, a round rug and a bear.
 plank([-4.25,.30,-2.50],[1.76,.34,2.10],[.44,.32,.23],.3);s.block([-4.25,.78,-D+.18],[1.76,1.10,.16],[.44,.32,.23],{soft:.4,around:12,up:10});
 s.block([-4.25,.56,-2.50],[1.64,.24,1.98],CREAM,{soft:.5,around:14,up:8});
 s.block([-4.25,.70,-2.22],[1.70,.16,1.44],MOSS,{soft:.5,around:16,up:8});
 weave(16,14,(i,j)=>[-5.05+i*.10,.786,-2.90+j*.0975],quilt);
 weave(16,3,(i,j)=>[-5.05+i*.10,.786-j*.085,-1.535+j*.012],(i,j)=>quilt(i,j+14));
 // The folded wool blanket sits on top of the quilt, across the foot.
 s.block([-4.25,.825,-1.83],[1.50,.075,.43],RUST,{soft:.37,around:12,up:5});
 weave(15,4,(i,j)=>[-5.00+i*.10,.866,-2.03+j*.10],(i,j)=>j===1||j===3?LINEN:RUST);
 for(const x of [-4.62,-3.88])s.block([x,.74,-3.14],[.62,.18,.40],[.97,.93,.84],{soft:.7,around:12,up:7});
 const bear=[.63,.44,.29],bx=-4.25,bz=-2.86;
 s.ball([bx,.90,bz],[.12,.13,.10],bear,{around:10,up:7});s.ball([bx,1.09,bz],.105,bear,{around:10,up:7});
 for(const side of [-1,1]){s.ball([bx+side*.085,1.18,bz],.042,bear,{around:6,up:4});s.ball([bx+side*.13,.92,bz+.04],[.05,.07,.05],bear,{around:6,up:4});s.ball([bx+side*.038,1.11,bz+.094],.012,COAL,{around:4,up:3})}
 s.ball([bx,1.065,bz+.085],[.05,.04,.04],[.90,.80,.64],{around:6,up:4});
 s.lathe([[0,0],[.24,0],[.22,.04],[.05,.08],[.05,.50],[.28,.54],[.29,.58],[0,.59]],WOOD[2],{base:[-3.20,.15,-3.18],around:14});
 s.lathe([[0,0],[.08,0],[.06,.03],[.022,.06],[.022,.22]],BRASS,{base:[-3.20,.74,-3.18],around:8});s.lathe([[.15,0],[.10,.20],[0,.21]],LAMP,{base:[-3.20,.94,-3.18],around:12});
 s.lathe([[0,0],[.74,0],[.72,.03],[0,.035]],null,{base:[-4.25,.135,-.55],around:20,paint:p=>Math.floor(Math.hypot(p[0]+4.25,p[2]+.55)/.14)%2?LINEN:MOSS});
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
 s.place(armchair(),[-3.55,.13,2.02],.55);
 s.lathe([[0,0],[.16,0],[.14,.03],[.022,.05],[.022,1.50]],BRASS,{base:[-2.62,.13,1.62],around:8});s.lathe([[.19,0],[.12,.26],[0,.27]],LAMP,{base:[-2.62,1.56,1.62],around:12});
 // A little tree in the corner with baubles, a star and presents underneath.
 const TX=-4.72,TZ=2.36;
 s.lathe([[0,0],[.17,0],[.20,.22],[.18,.24],[0,.22]],[.60,.30,.22],{base:[TX,.13,TZ],around:10});
 s.place(spruce(1,true),[TX,.28,TZ],.4,.40);
 for(let k=0;k<18;k++){const q=k/17,r=.52*(1-q)+.06,a=k*2.4;s.ball([TX+Math.cos(a)*r,.60+q*1.32,TZ+Math.sin(a)*r],.045,[[1.7,.65,.35],[2.1,1.45,.75],[1.4,1.05,.55]][k%3],{around:6,up:4})}
 s.ball([TX+.04,2.14,TZ],[.075,.075,.035],[2.1,1.5,.75],{around:8,up:5});
 for(const [dx,dz,c,r] of [[-.50,-.36,RUST,LINEN],[.46,-.30,MOSS,LINEN],[.10,-.52,OAK[1],RUST]]){plank([TX+dx,.24,TZ+dz],[.26,.22,.26],c,.3);plank([TX+dx,.243,TZ+dz],[.268,.224,.06],r,.3);plank([TX+dx,.243,TZ+dz],[.06,.224,.268],r,.3)}
 for(const [x,z] of [[-2.55,2.95],[5.08,2.2],[2.52,-2.95]]){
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
 s.lathe([[0,0],[.10,0],[.10,.03],[0,.035]],COAL,{base:[4.02,.91,.60],around:10});s.ball([4.02,1.05,.60],[.085,.105,.085],LAMP,{around:10,up:7});
 // A string of lights swagged along the back wall.
 const swag=Array.from({length:49},(_,k)=>[-5.2+k*.2167,2.78-.085*Math.abs(Math.sin(k/48*Math.PI*6)),-D+.02]);
 s.rope(swag,.011,COAL,{around:4});
 for(let k=1;k<48;k+=3)s.ball([swag[k][0],swag[k][1]-.05,-D+.03],[.04,.052,.04],[1.9,1.32,.68],{around:7,up:5});
 // What keeps the moon and sun out of the rooms: the missing roof, in shadow only.
 shade.block([0,3.2,0],[W*2+1.2,.2,D*2+1.2],[0,0,0],{soft:.2,around:8,up:4});
 return {ground:new Float32Array(g),shell:s.finish(),shade:shade.finish(),cat:cat(),grounds:grounds(lean)};
}

// The lodge is framed like the mountain: a steady orthographic view from the
// south. `look` drifts the frame a little; wide screens leave room for the panel.
export function lodgeCamera(aspect,time=0,look=[0,0],reduced=false){
 const ratio=Number.isFinite(aspect)&&aspect>0?aspect:1,sway=reduced?0:Math.sin(time*.17)*.12;
 const wide=ratio>1.25,tall=Math.max(wide?13.8:14.6,(wide?23:16.5)/ratio),shift=wide?-tall*ratio*.15:0,drop=wide?-.55:tall*.10;
 const aim=[ROOM.aim[0]+shift+clamp(look[0],-1,1)*.7+sway,ROOM.aim[1],ROOM.aim[2]+drop+clamp(look[1],-1,1)*.5],offset=[0,58,31],eye=aim.map((v,i)=>v+offset[i]);
 const projection=ortho(tall*ratio,tall,.1,170);
 return {eye,aim,up:[0,0,-1],eyeOffset:offset,vh:tall,vp:mul(projection,lookAt(eye,aim,[0,0,-1])),near:.1,far:170,lensScale:projection[5],projectionKind:'orthographic'};
}

// Every flame in and around the lodge, as [x, y, z, strength]. The hearth
// flickers; the lanterns outside were placed with the grounds.
export function lodgeLamps(grounds,time=0,reduced=false){
 const flicker=reduced?1:.86+.10*Math.sin(time*9.1)*Math.sin(time*5.3)+.05*Math.sin(time*23.7);
 return {flicker,glows:grounds.glows,lamps:[[FIRE[0],FIRE[1]+.35,FIRE[2]+.75,2.6*flicker],[.05,.95,-1.27,.8],[4.02,1.4,.60,1.0],[-3.20,1.35,-3.0,.85],[3.8,1.7,-2.9,.7],[-2.62,1.7,1.62,.8],...grounds.lights].slice(0,16)};
}

const SOFT=0,GLOW=3,HEART=4;
// Flames, sparks, steam, chimney smoke, lantern light, falling snow and the
// occasional heart. Everything is a function of time, so a still frame is
// always the same frame. `gain` keeps the fire at the same brightness on
// screen whatever the exposure outside.
export function lodgeSprites(time,flicker,hearts=[],gain=1,glows=[]){
 const soft=[],glow=[];
 for(const l of glows){const power=.60*gain;glow.push(l[0],l[1]+.15,l[2],1.9,power,.5*power,.17*power,.55,GLOW,0,1,.6)}
 for(let i=0;i<18;i++){
  const a=hash(i,3,41),b=hash(i,7,41),phase=(time*(.62+a*.55)+b)%1,narrow=1-phase*.7;
  const x=FIRE[0]+(a-.5)*.60*narrow+Math.sin(time*3.1+i)*.03,y=FIRE[1]-.06+phase*.92,z=FIRE[2]+.26+(b-.5)*.14,k=flicker*gain;
  glow.push(x,y,z,(.30*narrow+.06),mix(3.0,2.2,phase)*k,mix(1.7,.55,phase)*k,mix(.50,.10,phase)*k,(1-phase)*.55,GLOW,0,1,.10);
 }
 for(let i=0;i<7;i++){
  const a=hash(i,13,43),b=hash(i,17,43),phase=(time*(.22+a*.2)+b)%1;
  glow.push(FIRE[0]+(a-.5)*.5+Math.sin(time*1.7+i*2.1)*.12*phase,FIRE[1]+.4+phase*1.5,FIRE[2]+.34+(b-.5)*.2+phase*.5,.035,3.2*gain,1.5*gain,.4*gain,(1-phase)*.9,GLOW,0,1,.08);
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
  const covers=z-y*.534,outside=clamp(Math.max(Math.abs(x)-W-.6,-D-.6-covers,covers-D-.6)/.7,0,1);
  if(outside>0)soft.push(x,y,z,.034+c*.03,.95,.97,1,.7*outside*Math.min(1,fall*8)*Math.min(1,(1-fall)*6),SOFT,0,1,.5);
 }
 for(const h of hearts){
  const age=time-h.time;if(age<0||age>1.9)continue;
  glow.push(h.x+Math.sin(age*5+h.seed*9)*.07,h.y+age*.62,h.z,.19+.07*Math.min(1,age*3),1.5*gain,.45*gain,.62*gain,Math.min(1,age*6)*clamp(1.9-age,0,1),HEART,Math.sin(age*3+h.seed)*.2,1,0);
 }
 return {soft:new Float32Array(soft),glow:new Float32Array(glow)};
}
