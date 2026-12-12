// Human traces on a working mountain. Fixed, independent seeds preserve the
// original terrain/ecology. Scenery never changes the player's collision map.
import {Sculpt,blend,ease} from './sculpt.js';
import {hash,route,scenicGround,lakeAt,creekDistance,CHUNK,HALF} from './world.js';
import {createRiderParts,poseRider} from './rider.js';

const SNOW=[.94,.965,.98],SHADE=[.76,.84,.89],OAK=[.46,.29,.17],GRAIN=[.68,.47,.29],IRON=[.16,.20,.22],CREAM=[.91,.85,.68],RED=[.75,.23,.17],TEAL=[.18,.43,.45],GOLD=[.84,.58,.24];
const TAU=Math.PI*2;
const profile=p=>blend(OAK,GRAIN,.3+.19*Math.sin(p[0]*19+p[2]*3)+.12*Math.sin(p[0]*61+p[1]*7));
const dims=(far,a,b)=>far?b:a;
function board(s,p,size,far,colour=null){s.block(p,size,colour,{soft:.21,around:dims(far,12,8),up:dims(far,6,4),paint:colour?undefined:profile})}
function metal(s,a,b,r=.035,far=false){s.limb(a,b,r,r,IRON,{around:dims(far,7,5)})}
function snow(s,p,r,far){s.ball(p,r,SNOW,{around:dims(far,12,8),up:dims(far,6,4)})}
function ski(s,x,z,colour,far,angle=0){
 const q=new Sculpt();
 q.block([0,.74,0],[.14,2.62,.07],colour,{soft:.35,around:dims(far,12,8),up:dims(far,7,4),warp:p=>[p[0],p[1],p[2]+.17*Math.pow(Math.max(0,p[1]-1.5)/.55,2)]});
 for(const y of [.79,1.02])board(q,[0,y,.066],[.19,.14,.10],far,IRON);
 board(q,[0,1.63,.05],[.15,.11,.018],far,CREAM);
 s.place(q.finish(),[x,0,z],angle);
}
function flask(s,p,far){
 const [x,y,z]=p;
 s.lathe([[0,0],[.095,0],[.10,.04],[.092,.30],[.064,.32],[.064,.36],[0,.36]],TEAL,{base:p,around:dims(far,10,6)});
 s.ring([x,y+.35,z],.066,.014,IRON,{around:dims(far,10,6),across:4});
 s.lathe([[.055,0],[.062,.09],[.052,.10]],CREAM,{base:[x+.23,y,z+.02],around:dims(far,10,6)});
 s.ring([x+.30,y+.05,z+.02],.039,.012,CREAM,{axis:[0,0,1],around:8,across:4});
}
function bench(s,far){
 // Chamfered planks, through-bolted braces, a seat swept clear in the middle.
 for(const x of [-1.04,1.04]){
  for(const z of [-.26,.25])board(s,[x,.12,z],[.16,1.36,.16],far);
  board(s,[x,.25,0],[.22,.15,.85],far);
  board(s,[x,.95,-.30],[.13,1.15,.13],far);
 }
 for(const z of [-.29,0,.29])board(s,[0,.70,z],[2.68,.115,.26],far);
 for(const y of [1.06,1.34])board(s,[0,y,-.36],[2.73,.22,.12],far);
 metal(s,[-1.04,.22,-.2],[1.04,.59,-.2],.025,far);
 metal(s,[1.04,.22,-.2],[-1.04,.59,-.2],.025,far);
 for(const x of [-1.04,1.04])for(const y of [1.06,1.34])s.ball([x,y,-.285],.024,IRON,{around:6,up:4});
 snow(s,[-.98,.79,-.20],[.43,.065,.23],far);snow(s,[.91,1.48,-.37],[.48,.07,.11],far);
 // Wool scarf left over the back, stitched stripes and its hanging end.
 s.surface(dims(far,8,4),dims(far,8,5),(u,v)=>({p:[.55+(u-.5)*.26,1.47-.79*v,-.31+.26*Math.sin(v*Math.PI)],out:[0,.25,1],c:Math.floor(v*10)%4===0?CREAM:TEAL}),{wrap:false});
 if(!far)for(let i=0;i<5;i++)s.limb([.45+i*.05,.69,-.30],[.45+i*.05,.60,-.29],.009,.006,TEAL,{around:4});
 flask(s,[-.44,.76,.10],far);
}
function mapBoard(s,far){
 for(const x of [-.48,.48])board(s,[x,.82,0],[.13,2.86,.14],far);
 board(s,[0,1.67,0],[1.42,1.34,.15],far);
 board(s,[0,1.68,.089],[1.19,1.07,.025],far,CREAM);
 // A hand-painted contour map with three coloured routes and a red location dot.
 for(let k=0;k<3;k++){
  const points=Array.from({length:far?7:13},(_,i)=>{const t=i/(far?6:12);return [-.42+k*.34+.10*Math.sin(t*7+k*1.8),2.08-t*.72,.112]});
  s.rope(points,.014,[TEAL,RED,IRON][k],{around:4});
 }
 s.ball([-.13,1.48,.124],[.054,.054,.014],RED,{around:8,up:4});
 for(let k=0;k<3;k++){s.ball([-.42+k*.42,1.25,.115],[.035,.035,.014],[TEAL,RED,IRON][k],{around:6,up:4});board(s,[-.28+k*.42,1.25,.115],[.13,.018,.015],far,IRON)}
 // Pitched weather cap, brass pin heads and a small compass above the map.
 for(const x of [-.62,.62])for(const y of [1.1,2.23])s.ball([x,y,.09],.022,GOLD,{around:6,up:3});
 s.block([0,2.39,0],[1.63,.18,.58],OAK,{around:12,up:4,soft:.3,warp:p=>[p[0],p[1]-.14*Math.abs(p[2]),p[2]]});
 snow(s,[0,2.50,-.02],[.82,.09,.32],far);
}
function rack(s,far){
 for(const x of [-.64,.64]){
  board(s,[x,.39,0],[.14,2.30,.16],far);
  metal(s,[x,.30,-.36],[x,1.1,0],.028,far);
 }
 board(s,[0,1.13,0],[1.57,.17,.16],far);
 for(let k=0;k<4;k++)metal(s,[-.57+k*.38,1.16,0],[-.57+k*.38,1.16,.30],.025,far);
 ski(s,-.37,.24,RED,far,-.1);ski(s,-.14,.25,RED,far,-.1);
 ski(s,.30,.22,TEAL,far,.13);ski(s,.51,.23,TEAL,far,.13);
 for(const x of [-.56,.63]){
  metal(s,[x,.04,.32],[x*.82,1.47,.12],.016,far);
  s.ring([x,.13,.30],.065,.015,IRON,{around:8,across:4});
 }
 snow(s,[0,1.25,-.045],[.72,.055,.085],far);
}
function rescueSled(s,far){
 // A patrol toboggan: raised runners, weathered orange canvas, tie-downs,
 // a rolled wool blanket, and two handles that identify its purpose.
 // The parked sled is nested in a snow cradle that reaches below the
 // accepted uneven-ground envelope; its runners cannot hover over a hollow.
 snow(s,[0,-.25,0],[.64,.32,1.32],far);
 for(const x of [-.34,.34])s.rope([[x,.05,-1.14],[x,.02,-.76],[x,.03,.84],[x,.21,1.13]],.045,IRON,{around:dims(far,7,5)});
 s.block([0,.24,0],[.91,.31,2.28],RED,{soft:.55,around:dims(far,18,10),up:dims(far,8,5)});
 s.block([0,.41,-.05],[.74,.12,1.94],CREAM,{soft:.5,around:dims(far,14,8),up:5});
 for(const z of [-.65,.65])board(s,[0,.50,z],[.89,.04,.07],far,IRON);
 board(s,[0,.49,.07],[.13,.025,.54],far,RED);board(s,[0,.50,.07],[.43,.025,.13],far,RED);
 for(const x of [-.36,.36])metal(s,[x,.24,-.92],[x,.70,-2.0],.033,far);
 s.lathe([[0,0],[.15,0],[.15,.63],[0,.63]],TEAL,{base:[-.31,.57,.75],axis:[1,0,0],around:dims(far,10,6)});
}
export function restStop(variant=0,far=false){
 const s=new Sculpt();
 if(variant===0){bench(s,far);s.place((()=>{const a=new Sculpt();rack(a,far);return a.finish()})(),[2.14,0,-.25],-.10);}
 else{bench(s,far);s.place((()=>{const a=new Sculpt();rescueSled(a,far);return a.finish()})(),[2.08,0,.2],.22);}
 const map=new Sculpt();mapBoard(map,far);s.place(map.finish(),[-2.20,0,-.37],.18);
 // Two boundary posts and a slack hemp cord frame the lay-by.
 for(const x of [-3.02,3.02]){s.limb([x,-.65,-1.0],[x,1.05,-1.0],.055,.048,OAK,{around:6});snow(s,[x,1.10,-1.0],[.082,.04,.085],far)}
 s.rope(Array.from({length:far?7:13},(_,i)=>{const t=i/(far?6:12);return [-3.02+t*6.04,.96-.28*Math.sin(t*Math.PI),-1.0]}),.018,CREAM,{around:4});
 return s.finish();
}
export function wayBoard(far=false){const s=new Sculpt();mapBoard(s,far);return s.finish()}
export function bootPrint(){
 const s=new Sculpt();
 // Shallow compressed soles, heel and toe distinct. Snow lighting still
 // applies because these are geometry sitting on the actual rendered grid.
 for(const [z,rx,rz] of [[.10,.10,.17],[-.14,.085,.09]])s.ball([0,.007,z],[rx,.009,rz],SHADE,{around:8,up:3});
 return s.finish();
}
let guestParts;
export function mountainGuest(variant=0){
 guestParts??=createRiderParts({guest:true});
 const pose=poseRider({gear:'ski',edge:0,turn:0,air:0,tuck:.28,land:0,time:0},{guest:true}),out=[];
 for(const part of pose){
  const verts=guestParts.get(part.key),m=part.matrix,o=part.offset;
  for(let i=0;i<verts.length;i+=9){
   const x=verts[i],y=verts[i+1],z=verts[i+2],a=m[0]*x+m[3]*y+m[6]*z+o[0],b=m[1]*x+m[4]*y+m[7]*z+o[1],c=m[2]*x+m[5]*y+m[8]*z+o[2];
   const nx=m[0]*verts[i+3]+m[3]*verts[i+4]+m[6]*verts[i+5],ny=m[1]*verts[i+3]+m[4]*verts[i+4]+m[7]*verts[i+5],nz=m[2]*verts[i+3]+m[5]*verts[i+4]+m[8]*verts[i+5]+.164*ny,l=Math.hypot(nx,ny,nz)||1;
   let colour=[verts[i+6],verts[i+7],verts[i+8]];
   // Guests wear indigo or ochre; the player's coral jacket stays distinctive.
   if(['torso','upper-arm','forearm'].includes(part.key)&&colour[0]>colour[1]*1.55)colour=variant?blend(GOLD,CREAM,.12):blend(TEAL,[.24,.37,.60],.6);
   out.push(a,b-.164*c,c,nx/l,ny/l,nz/l,...colour);
  }
 }
 return new Float32Array(out);
}
export const LIFE_TYPES=Object.freeze({rest:{extent:3.62,height:2.7},wayboard:{extent:1,height:2.7},bootprint:{extent:.30,height:.025}});
export function addMountainLifeModels(map){
 for(let i=0;i<2;i++){map.set('rest'+i,restStop(i));map.set('restLOD'+i,restStop(i,true));map.set('mountainGuest'+i,mountainGuest(i));}
 map.set('wayboard0',wayBoard());map.set('wayboardLOD0',wayBoard(true));map.set('bootprint0',bootPrint());
}
const footprint=o=>({tree:1.9,rock:1.2,cabin:4.1,log:2.2,rootplate:1.9,branch:2.2,snag:1.7,sapling:1.0,snowman:.9,fox:1.15,hare:.7,paver:.6,lantern:.4}[o.type]||.6)*(o.scale||1);
export function mountainLifeItems(index,seed,existing=[]){
 if(index<0)return [];
 if(index%5!==1&&index%4!==2)return [];
 const out=[],z0=index*CHUNK,side=hash(index,7,seed+1201)<.5?-1:1,extent=LIFE_TYPES.rest.extent;
 let rest=null;
 for(let attempt=0;index%5===1&&attempt<48;attempt++){
  const z=z0+8+hash(index,attempt,seed+1202)*32,x=route(z,seed)+(attempt<24?side:-side)*(12.9+hash(index,attempt,seed+1203)*3.6);
  if(Math.abs(x)+extent>HALF-2||creekDistance(x,z,seed)<extent+2.5||lakeAt(x,z,seed)>.01)continue;
  if(existing.some(o=>Math.hypot(o.x-x,o.z-z)<footprint(o)+extent+.20))continue;
  const gx=scenicGround(x+.6,z,seed)-scenicGround(x-.6,z,seed),gz=scenicGround(x,z+.6,seed)-scenicGround(x,z-.6,seed),rot=Math.atan(gx/(gz||-.001));
  const c=Math.cos(rot),s=Math.sin(rot),at=(lx,lz)=>[x+lx*c+lz*s,z-lx*s+lz*c];
  const support=[[-3.04,-1],[-2.7,-.37],[-1.04,-.26],[1.04,.25],[2.65,.2],[3.04,-1]].map(([lx,lz])=>{const [px,pz]=at(lx,lz);return scenicGround(px,pz,seed)});
  if(Math.max(...support)-Math.min(...support)>.57)continue;
  if([[-3.2,-1],[3.2,-1],[2.5,1.4]].some(([lx,lz])=>{const [px,pz]=at(lx,lz);return Math.abs(px-route(pz,seed))<8.8||creekDistance(px,pz,seed)<2||lakeAt(px,pz,seed)>.01}))continue;
  rest={id:'life:'+index+':rest',type:'rest',x,z,y:Math.max(...support)-.09,rot,scale:1,variant:Math.floor(hash(index,0,seed+1204)*2),radius:0};break;
 }
 if(!rest){
  // Compact route maps occupy smaller breaks in the tree line between the
  // furnished lay-bys. They do not require clearing existing vegetation.
  for(let attempt=0;attempt<28;attempt++){
   const z=z0+7+hash(index,attempt,seed+1211)*34,x=route(z,seed)+(attempt<14?side:-side)*(10.4+hash(index,attempt,seed+1212)*2.1);
   if(creekDistance(x,z,seed)<3.6||lakeAt(x,z,seed)>.01||existing.some(o=>Math.hypot(o.x-x,o.z-z)<footprint(o)+1.2))continue;
   out.push({id:'life:'+index+':map',type:'wayboard',x,z,y:scenicGround(x,z,seed)-.06,rot:(hash(index,3,seed+1213)-.5)*.4,scale:1,variant:0,radius:0});break;
  }
  return out;
 }
 out.push(rest);
 // Staggered footprints lead from the trail edge to the bench, stopping at
 // every obstruction. Each print sits on the same 2 m triangles as the snow.
 const sideOf=Math.sign(rest.x-route(rest.z,seed)),start=[route(rest.z+3,seed)+sideOf*8.9,rest.z+3],end=[rest.x,rest.z+1.05];
 const dx=end[0]-start[0],dz=end[1]-start[1],length=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
 for(let j=0;j<Math.min(16,Math.floor(length/.40));j++){
  const t=(j+.5)/Math.max(1,Math.floor(length/.40)),step=(j%2?1:-1)*.14,x=start[0]+dx*t+Math.cos(yaw)*step,z=start[1]+dz*t-Math.sin(yaw)*step;
  if(lakeAt(x,z,seed)>.01||creekDistance(x,z,seed)<1.7||existing.some(o=>o.radius&&Math.hypot(o.x-x,o.z-z)<o.radius+.4))continue;
  out.push({id:'life:'+index+':foot:'+j,type:'bootprint',x,z,y:scenicGround(x,z,seed)+.012,rot:yaw+(j%2?.1:-.1),scale:1,variant:0,radius:0});
 }
 return out;
}
// A sparse world-space procession, rather than camera-relative spawns. The
// same guest keeps the same lane/colour and moves continuously between chunks.
const GUEST_SPACING=106,GUEST_SPEED=6.1;
function guestAt(id,time,seed,ground=false){
 const z=id*GUEST_SPACING+time*GUEST_SPEED+hash(id,2,seed+1301)*20,side=id%2?1:-1,phase=z*.039+hash(id,3,seed+1301)*TAU;
 const x=route(z,seed)+side*(5.25+.78*Math.sin(phase)),dz=.10;
 const line=t=>route(t,seed)+side*(5.25+.78*Math.sin(t*.039+hash(id,3,seed+1301)*TAU));
 return {id, x,z,y:ground?scenicGround(x,z,seed)+.09:0,scale:1.05,rot:Math.atan2(line(z+dz)-line(z-dz),2*dz),variant:(id%2+2)%2};
}
export function mountainGuests(run,reduced=false){
 if(run.park||run.mode==='park')return [];
 const time=reduced?0:run.time||0,from=Math.floor((run.z-160-time*GUEST_SPEED)/GUEST_SPACING),to=Math.ceil((run.z+80-time*GUEST_SPEED)/GUEST_SPACING),list=[];
 for(let id=from;id<=to;id++){
  const p=guestAt(id,time,run.seed,true);if(id<1||p.z<run.z-150||p.z>run.z+65)continue;
  list.push(p);
 }
 return list;
}
// Faint older lines suggest the morning's traffic. Fresh short tracks belong
// to the guests actually drawn. Breaks prevent unrelated trails being joined.
export function mountainTracks(run,reduced=false){
 if(run.park||run.mode==='park')return [];
 const marks=[],center=Math.floor(run.z/12)*12,begin=center-44,end=center+44;
 for(const side of [-1,1]){
  marks.push({air:true});
  for(let z=begin;z<=end;z+=1.5){
   const phase=z*.052+run.seed%19,x=route(z,run.seed)+side*(2.9+1.0*Math.sin(phase));
   const ahead=route(z+.1,run.seed)+side*(2.9+Math.sin((z+.1)*.052+run.seed%19));
   marks.push({x,z,h:Math.atan2(ahead-x,.1),surface:'packed',strength:.13,edge:.1,air:z<85});
  }
 }
 for(const p of mountainGuests(run,reduced)){
  marks.push({air:true});
  const time=reduced?0:run.time||0;
  for(let age=2.5;age>=0;age-=.18){const a=guestAt(p.id,time-age,run.seed);marks.push({x:a.x,z:a.z,h:a.rot,surface:'packed',strength:.30,edge:.12,air:a.z<90})}
 }
 marks.stamp=run.seed+'|'+center+'|'+(reduced?'still':run.time);
 return marks;
}
