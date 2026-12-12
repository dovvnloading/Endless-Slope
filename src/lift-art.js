// The tower and gondola use the same cable coordinates. +Z follows the
// line, and the hanger sweeps out to +X to clear the running gear.
import {Sculpt,hex,blend} from './sculpt.js';

const steel=hex('415668'),shadow=hex('1b2d42'),zinc=hex('91aebb'),ice=hex('dbedf4');
const amber=hex('ef9c27'),cream=hex('fff1ce'),lamp=[1.54,1.02,.47];

// Flat stock, treads and window framing share hard edges. Only twelve
// triangles per piece, so the ladder and moving cars can keep their detail.
function stock(s,centre,size,colour){
 for(let k=0;k<3;k++)for(const side of [-1,1]){
  const a=(k+1)%3,b=(k+2)%3,out=[0,0,0];out[k]=side;
  s.surface(1,1,(u,v)=>{
   const p=centre.slice();
   p[k]+=side*size[k]*.5;p[a]+=(u-.5)*size[a];p[b]+=(v-.5)*size[b];
   return {p,out,c:colour};
  },{wrap:false});
 }
}
function tube(s,a,b,r,c){s.rope([a,b],r,c,{around:5})}

function tower(){
 const s=new Sculpt();
 // Pad, protective wrap, inspection bands and tapered galvanised shaft.
 s.lathe([[.74,-1],[.74,.24],[.64,.38],[.42,.38],[.42,2.04],[.36,2.1],
  [.36,2.26],[.31,9.22],[.33,9.22],[.33,9.43],[.30,9.43],[.29,11.44]],
  null,{around:12,paint:(p,v,a,j)=>{
   if(j<=2)return hex('788794');
   if(j<6)return j===3?hex('c93522'):hex('fa6226');
   if(j===8||j===9)return shadow;
   return blend(steel,zinc,.51+.44*Math.cos(a+.45));
  }});
 for(const side of [-1,1]){
  const x=side*.215;
  stock(s,[x,6.23,.45],[.054,9.58,.071],steel);
  for(const y of [2.16,5.25,8.34,10.34])stock(s,[x,y,.315],[.058,.07,.29],shadow);
 }
 for(let j=0;j<22;j++)stock(s,[0,1.88+j*.409,.455],[.43,.043,.056],zinc);
 // Narrow maintenance tread and paired trusses inboard of the moving cars.
 stock(s,[0,10.38,.26],[1.16,.104,1.47],steel);
 stock(s,[0,10.445,.835],[1.19,.06,.32],ice);
 for(const side of [-1,1]){
  const x=side*.54;
  for(const z of [-.38,.96])tube(s,[x,10.39,z],[x,11.24,z],.036,amber);
  tube(s,[x,11.24,-.38],[x,11.24,.96],.043,amber);
  tube(s,[0,9.68,0],[side*1.47,11.31,0],.119,steel);
 }
 stock(s,[0,11.37,0],[3.36,.29,.5],shadow);
 stock(s,[0,11.56,0],[3.41,.105,.54],zinc);
 stock(s,[0,11.64,0],[3.32,.09,.49],ice);
 for(const side of [-1,1]){
  const inner=side*1.61,x=side*1.85;
  stock(s,[inner,11.68,0],[.155,.28,1.73],steel);
  stock(s,[inner,11.837,0],[.166,.056,1.78],ice);
  for(const z of [-.726,-.242,.242,.726]){
   // Each tire touches its line at precisely y=12.
   const base=[x,11.776,z],axis=[side,0,0];
   s.lathe([[.224,-.17],[.224,.054],[.156,.056],[.156,.077],[.072,.079],[0,.094]],null,
    {base,axis,around:8,paint:(p,v,a,j)=>j<2?shadow:j<4?zinc:steel});
  }
 }
 // Headboard, amber marker lights and a snow cap at the crown.
 stock(s,[0,11.73,0],[.76,.51,.61],steel);
 stock(s,[0,12.012,0],[.79,.085,.64],ice);
 for(const side of [-1,1])stock(s,[0,11.77,side*.31],[.48,.14,.04],lamp);
 // Extend the mast above the forest canopy. Keep the base and the running
 // gear at their original dimensions, including tread and sheave spacing.
 const mesh=s.finish();
 for(let i=1;i<mesh.length;i+=9)mesh[i]+=MAST_EXTENSION*Math.min(1,Math.max(0,(mesh[i]-2.3)/6.9));
 return mesh;
}

// A continuous rounded-square section keeps the glass flush with the
// enamel, including the curved quarter lights at all four corners.
const section=[[1,0],[1,.72],[.92,.92],[.72,1]];
function car(gold){
 const s=new Sculpt(),paint=hex(gold?'ffb528':'f2442b'),rim=hex(gold?'bf5216':'991932');
 const seat=hex('345264'),tint=hex('18607b'),sky=hex('63b6c9');
 const rows=[
  [-3.80,.06,shadow],[-3.80,.68,shadow],[-3.73,.88,steel],[-3.64,.971,rim],
  [-3.54,1.013,paint],[-3.18,1.04,paint],[-3.14,1.047,cream],[-3.09,1.047,cream],
  [-3.08,1.05,shadow],[-2.99,1.05,shadow],[-2.96,1.043,seat],[-2.73,1.044,shadow],
  [-2.56,1.044,tint],[-2.19,1.036,sky],[-1.98,1.02,tint],[-1.965,1.023,shadow],
  [-1.9,1.035,shadow],[-1.884,1.069,paint],[-1.78,1.064,paint],[-1.68,.978,paint],
  [-1.60,.795,blend(cream,paint,.68)],[-1.58,.04,paint]
 ];
 s.surface(16,rows.length-1,(u,v,i,j)=>{
  let [x,z]=section[i%4];
  for(let n=0;n<Math.floor(i/4);n++)[x,z]=[-z,x];
  const [y,r,c]=rows[j];
  // Alternating dark and snow-bright peaks in the reflected skyline.
  const ridge=j===12?.105*Math.cos(i*2.52):0;
  return {p:[x*r,y+ridge,z*r],out:[x,j===0?-1:j===rows.length-1?1:0,z],c};
 });
 stock(s,[0,-3.785,0],[.16,.023,.16],shadow);
 for(const side of [-1,1]){
  // Frameless glass across the ends. Raised rubber seals at the corners.
  for(const z of [-.741,.741])tube(s,[side*1.047,-3.08,z],[side*1.014,-1.88,z],.056,shadow);
  tube(s,[side*1.047,-3.61,0],[side*1.023,-1.86,0],.033,shadow);
  stock(s,[side*1.05,-2.887,0],[.035,.054,1.5],zinc);
  stock(s,[side*1.061,-3.265,.095],[.038,.14,.051],cream);
  stock(s,[side*.892,-3.763,0],[.307,.084,1.47],steel);
  // Narrow sill lights, window highlights and the twin peaks in the
  // same cream enamel as the waist stripe.
  stock(s,[0,-1.925,side*1.036],[.65,.053,.044],lamp);
  for(const off of [-.38,-.235]){
   tube(s,[off,-2.45,side*1.044],[off+.26,-2.07,side*1.03],.019,ice);
  }
  const crest=[[-.41,-3.495],[-.214,-3.31],[-.101,-3.41],[.097,-3.235],[.408,-3.495]];
  s.rope(crest.map(([x,y])=>[x,y,side*(1.042+(y+3.18)*.075)]),.034,cream,{around:5});
 }
 // Cross rails, the gripped hanger and fan grille read from above.
 for(const z of [-.48,.48])stock(s,[0,-1.60,z],[1.4,.103,.109],steel);
 stock(s,[0,-1.574,0],[.57,.19,1.08],shadow);
 for(let j=-2;j<=2;j++)stock(s,[0,-1.471,j*.146],[.466,.027,.052],zinc);
 s.rope([[0,-1.51,0],[0,-1.30,0],[.304,-.88,0],[.304,-.19,0],[0,0,0]],.09,steel,{around:7});
 stock(s,[0,-.05,0],[.224,.196,.56],shadow);
 stock(s,[0,.033,0],[.245,.06,.255],amber);
 return s.finish();
}

export const MAST_EXTENSION=4;
export function addLiftModels(map){
 map.set('liftTower0',tower());
 map.set('gondola0',car(false));
 map.set('gondola1',car(true));
}
