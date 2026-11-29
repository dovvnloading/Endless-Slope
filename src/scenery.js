// Trees, boulders and deadfall, sculpted as soft rounded forms under thick
// snow. Shapes are built once at start-up and instanced across the mountain.
import {hash} from './world.js';
import {Sculpt,blend,ease} from './sculpt.js';

const TAU=Math.PI*2;
export const SNOW=[.935,.955,.975],SNOW_SHADE=[.83,.895,.955];
const NEEDLE=[.15,.35,.27],NEEDLE_TIP=[.24,.45,.33],NEEDLE_DEEP=[.07,.18,.15];
const BARK=[.46,.34,.26],BARK_DARK=[.31,.23,.19],HEART=[.82,.68,.49],RING=[.66,.50,.34];
const ROCK=[.52,.53,.55],ROCK_DARK=[.36,.37,.41];

// A fir as it grows: tier upon tier of narrow boughs around a dark heart,
// each one pitched like a little roof so that snow lies along its back and
// the needles hang green at its edges. The snow itself is laid by the shader
// wherever a bough faces the sky. Lower detail keeps the same outline.
export function spruce(variant,lod=false){
 const s=new Sculpt(),seed=371+variant*19,h=4.25+variant*.29,rad=(1.38+(variant%3)*.20)*(variant>3?.88:1);
 const whorls=lod?6:10,span=h-1.05,gap=span/(whorls-1),lean=y=>.09*Math.sin(y*.84+variant);
 s.lathe([[0,-.10],[.19,-.10],[.15,.5],[.035,h*.97]],null,{around:6,warp:p=>[p[0]+lean(p[1]),p[1],p[2]],paint:(p,v)=>blend(BARK_DARK,BARK,v*.6)});
 // The shaded heart of the tree: no daylight shows between the boughs.
 s.lathe([[rad*.40,.60],[rad*.31,h*.40],[rad*.14,h*.76],[.02,h*.985]],null,{around:lod?6:8,warp:p=>[p[0]+lean(p[1]),p[1],p[2]],paint:(p,v)=>blend(NEEDLE_DEEP,NEEDLE,v*.3)});
 const bough=(y,angle,length,sag,half,along,id)=>{
  const ca=Math.cos(angle),sa=Math.sin(angle),tone=blend(NEEDLE,NEEDLE_TIP,hash(id,7,seed)),steep=.82+hash(id,8,seed)*.42;
  s.surface(2,along,(u,v)=>{
   // The bough leaves the trunk, lifts a little, then hangs under its load.
   const t=v,r=.06+length*t,side=u*2-1,w=half*(t<1/3?.38+1.86*t:Math.pow(Math.max(0,1.5-1.5*t),.55));
   const ridge=Math.max(.07,y+length*(sag*.45*t-sag*1.45*t*t)),fall=Math.abs(side)*w*steep;
   return {p:[lean(ridge)+ca*r-sa*side*w,Math.max(.03,ridge-fall),sa*r+ca*side*w],out:[ca*.2-sa*side*.6,1,sa*.2+ca*side*.6],c:blend(NEEDLE_DEEP,tone,ease(0,.5,t)*(side?.78:1))};
  },{wrap:false});
 };
 for(let k=0;k<whorls;k++){
  const q=k/(whorls-1),y=.62+q*span,reach=rad*Math.pow(1-q,.9)+.17,per=Math.round(lod?7-3*q:10-5*q),turn=hash(k,variant,seed)*TAU;
  for(let b=0;b<per;b++){
   const id=k*16+b,angle=turn+(b+(k%2)*.5)/per*TAU+(hash(id,1,seed)-.5)*.30,length=reach*(.84+hash(id,2,seed)*.24),width=Math.PI*.50*length/per;
   bough(y+(hash(id,5,seed)-.5)*gap*.3,angle,length,.24+q*.05+hash(id,3,seed)*.20,width*1.12,lod?2:3,id);
   // A shorter bough between each pair fills the tier above it.
   if(!lod)bough(y+gap*.5,angle+Math.PI/per,length*.62,.20+hash(id,6,seed)*.16,width*.80,2,id+500);
  }
 }
 s.lathe([[.10,0],[.05,.24],[0,.44]],null,{base:[lean(h),h-.42,0],around:6,paint:(p,v)=>blend(NEEDLE,SNOW,ease(.2,.7,v))});
 return s.finish();
}

// A weathered boulder, rounded like a river stone, with snow lying on top.
export function boulder(variant,lod=false){
 const s=new Sculpt(),r=variant%3,rx=.87+r*.10,rz=.70+(variant%2)*.15,hy=.73+r*.09,mid=hy*.52;
 const swell=d=>1+.13*Math.sin(d[0]*3.1+variant*1.7)*Math.cos(d[2]*2.7+variant)+.09*Math.sin(d[1]*4.3+d[0]*2.2+variant*.6)+.05*Math.sin(d[2]*6.1+variant*2.3);
 s.ball([0,mid,0],[rx,hy*.62,rz],null,{around:lod?9:14,up:lod?6:9,
  warp:(p,d)=>{const k=swell(d);return [p[0]*k,Math.max(-.08,(p[1]-mid)*k+mid),p[2]*k]},
  paint:(p,d)=>blend(blend(ROCK_DARK,ROCK,.5+.5*Math.sin(d[0]*3+d[2]*4+variant)),blend(SNOW_SHADE,SNOW,d[1]),ease(.22,.60,d[1]+.16*Math.sin(d[0]*5+variant)+.09*Math.sin(d[2]*7)))});
 return s.finish();
}

// A fallen trunk with cleanly sawn ends, and snow along its back.
export function fallenLog(variant){
 const s=new Sculpt(),r=.30+variant*.02,half=2.02;
 s.lathe([[0,0],[r*.86,0],[r,.07],[r*(1.03-variant*.05),half],[r,half*2-.07],[r*.86,half*2],[0,half*2]],null,{base:[0,r+.02,-half],axis:[0,0,1],around:12,
  paint:(p,v,angle,row)=>{
   if(row<2||row>4)return blend(RING,HEART,.5+.5*Math.sin(Math.hypot(p[0],p[1]-r)*46));
   const snow=ease(r*1.45,r*1.85,p[1]+.05*Math.sin(p[2]*3.1+variant*2));
   return blend(blend(BARK_DARK,BARK,.5+.5*Math.sin(p[2]*5.0+angle*2)),SNOW,snow);
  }});
 // A broken branch stub.
 s.limb([0,r+.1,.5-variant*.9],[.26,r+.42,.62-variant*.9],.075,.055,BARK,{around:6});
 return s.finish();
}

// A stump with flared roots, a pale sawn top and a cap of snow off to one side.
export function stump(variant){
 const s=new Sculpt(),r=.43+variant*.055,top=.60+variant*.06;
 s.lathe([[0,0],[r*1.18,0],[r*1.02,.12],[r*.92,top-.10],[r*.84,top],[0,top+.01]],null,{around:14,
  shape:(angle,row)=>row>0&&row<3?1+.13*(.5+.5*Math.cos(5*angle+variant)):1,
  paint:(p,v,angle,row)=>row>3?blend(RING,HEART,.5+.5*Math.sin(Math.hypot(p[0],p[2])*52)):blend(BARK_DARK,BARK,.5+.5*Math.sin(angle*6+p[1]*4))});
 s.ball([r*.18,top+.04,-r*.10],[r*.70,.11,r*.62],SNOW,{around:10,up:5});
 return s.finish();
}
