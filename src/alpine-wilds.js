// Hand-directed winter ecology. Metres, +Y up, +Z forward. All mesh detail
// is geometry and vertex material, built once; far meshes preserve anatomy.
import {Sculpt,blend,ease} from './sculpt.js';
import {norm,cross,sub} from './math.js';
const TURN=Math.PI*2;
const SN=[.935,.955,.975],SH=[.76,.84,.91],BK=[.44,.31,.23],CR=[.19,.135,.105],GY=[.55,.46,.37],HE=[.86,.70,.47],RI=[.49,.33,.20],RT=[.28,.21,.17];
const PN=[.13,.30,.21],TP=[.30,.46,.27],FX=[.72,.31,.115],RU=[.43,.18,.085],GL=[.87,.49,.22],CM=[.91,.82,.64],ST=[.16,.125,.11],NS=[.07,.055,.052],HR=[.83,.76,.65],HG=[.47,.42,.35],ER=[.54,.32,.28];
const wave=x=>.5+.5*Math.sin(x),va=(a,b)=>a.map((v,i)=>v+b[i]),vm=(a,k)=>a.map(v=>v*k),vl=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export const WILD_TYPES=Object.freeze({
 branch:Object.freeze({extent:2.15,radius:2.15,contact:.31,height:.85}),
 snag:Object.freeze({extent:1.65,radius:.33,contact:.33,height:3.70}),
 sapling:Object.freeze({extent:1.00,radius:.22,contact:.22,height:2.30}),
 rootplate:Object.freeze({extent:1.85,radius:1.85,contact:.69,height:2.00}),
 fox:Object.freeze({extent:1.10,radius:0,contact:0,height:1.04}),
 hare:Object.freeze({extent:.65,radius:0,contact:0,height:.96})
});
// A continuous ring mesh follows the limb. Fixed reference plane keeps bark
// ridges aligned across bends; nonzero end rings are capped with fracture().
function tube(s,points,radii,lod,paint,{sides=18,shape=()=>1}={}){
 const n=points.length-1,axis=norm(sub(points[n],points[0])),ref=Math.abs(axis[1])>.8?[1,0,0]:[0,1,0];
 return s.surface(lod?Math.max(6,Math.floor(sides/2)):sides,n,(u,t,i,j)=>{
  const a=u*TURN,d=norm(sub(points[Math.min(n,j+1)],points[Math.max(0,j-1)]));
  let x=cross(ref,d);if(Math.hypot(...x)<.05)x=cross([0,0,1],d);
  x=norm(x);const z=cross(d,x),out=va(vm(x,Math.cos(a)),vm(z,Math.sin(a))),p=va(points[j],vm(out,radii[j]*shape(a,t,j)));
  return {p,out,c:paint(p,out,a,t,j)};
 });
}
function bark(seed,grey=false,snow=false,broken=false){
 return (p,d,a,t)=>{
  const groove=wave(a*7+Math.sin(t*5+seed)*.66+Math.sin(a*3+seed)*.42),grain=wave(a*13+t*2.3+seed),scar=wave(a*2+seed)*wave(t*9+a*2.5);
  let c=blend(CR,grey?GY:BK,ease(.14,.84,groove)*(.62+.38*grain));
  c=blend(c,HE,ease(.84,.99,scar)*.53);
  if(broken&&t>.88)c=blend(c,blend(RI,HE,wave(a*4+t*18)),ease(.88,1,t)*.86);
  if(snow)c=blend(c,blend(SH,SN,ease(.5,1,d[1])),ease(.45,.84,d[1]+.16*Math.sin(t*19+seed)));
  return c;
 };
}
function wood(s,p,r,seed,lod,o={}){
 return tube(s,p,r,lod,bark(seed,o.grey,o.snow,o.broken),{sides:o.sides||18,shape:(a,t)=>1+.09*Math.sin(a*5+seed)+.045*Math.sin(a*9+t*5)+.07*Math.sin(a*3+t*4+seed)});
}
function twig(s,a,b,c,r,seed,lod){
 wood(s,[a,vl(a,b,.52),b,c],[r,r*.83,r*.53,0],seed,lod,{grey:true,broken:true,sides:10});
}
function snowPad(s,p,r,lod,seed){
 s.ball(p,r,null,{around:lod?8:16,up:lod?5:8,warp:(q,d)=>[q[0]+d[0]*r[0]*.075*Math.sin(d[2]*8+seed),q[1]+.025*Math.sin(d[0]*7+d[2]*6+seed)*(1-d[1]*d[1]),q[2]+d[2]*r[2]*.08*Math.cos(d[0]*6+seed)],paint:(q,d)=>blend(SH,SN,ease(-.22,.85,d[1]))});
}
function fracture(s,base,d,r,lod,seed){
 const axis=norm(d),x=norm(cross(Math.abs(axis[1])>.85?[1,0,0]:[0,1,0],axis)),z=cross(axis,x);
 s.surface(lod?12:24,lod?4:9,(u,v)=>{
  const a=u*TURN,rr=r*v*(1+.09*Math.sin(a*5+seed)),rim=vm(va(vm(x,Math.cos(a)),vm(z,Math.sin(a))),rr);
  return {p:va(va(base,rim),vm(axis,.024*Math.sin(a*5+seed)*v+.025*(1-v))),out:axis,c:blend(RI,HE,ease(.15,.8,wave(v*TURN*4+.70*Math.sin(a*3+seed)*v)))};
 });
 const count=lod?3:6;
 for(let k=0;k<count;k++){
  const a=k/count*TURN+seed*.12,rad=va(vm(x,Math.cos(a)),vm(z,Math.sin(a))),p=va(base,vm(rad,r*.67)),q=va(p,vm(axis,r*(.45+.52*wave(k*4+seed))));
  wood(s,[p,vl(p,q,.65),va(q,vm(rad,r*.12))],[r*.19,r*.11,0],seed+k,lod,{broken:true,sides:8});
 }
}
function roots(s,origin,radius,seed,lod,count=5){
 for(let k=0;k<count;k++){
  const a=k/count*TURN+seed*.42,dir=[Math.cos(a),0,Math.sin(a)],side=[-dir[2],0,dir[0]];
  const p=va(origin,vm(dir,radius*.13)),q=va(va(origin,vm(dir,radius*.64)),[0,-origin[1]*.64,0]),end=va(va(origin,vm(dir,radius*(.85+.24*wave(k*6+seed)))),[0,-origin[1]-.11,0]);
  wood(s,[p,vl(p,q,.5),q,va(vl(q,end,.55),vm(side,.08)),end],[radius*.22,radius*.17,radius*.115,radius*.055,0],seed+k,lod,{grey:true,sides:12});
  if(!lod)twig(s,q,va(vl(q,end,.52),vm(side,.13)),va(end,vm(side,.18)),radius*.045,seed+k,lod);
 }
}
// 1. Storm branch: crooked taper, torn grain, branching silhouette, snow shelf.
export function stormBranch(v,lod=false){
 const s=new Sculpt(),m=v?-1:1,seed=17+v*9;
 const p=[[-.12*m,.17,-1.78],[-.08*m,.26,-1.42],[.04*m,.34,-.86],[.14*m,.28,-.27],[.07*m,.24,.25],[-.14*m,.20,.85],[-.23*m,.15,1.47],[-.18*m,.11,1.68]];
 wood(s,p,[.18,.23,.205,.18,.14,.105,.055,0],seed,lod,{grey:true,snow:true});
 fracture(s,p[0],sub(p[0],p[1]),.17,lod,seed);
 const forks=[[p[2],[.46*m,.44,-.50],[.82*m,.46,-.09],[1.11*m,.30,.30],.105],[p[3],[-.43*m,.40,-.14],[-.86*m,.30,.27],[-1.03*m,.15,.57],.11],[p[5],[.22*m,.38,1.01],[.51*m,.45,1.29],[.66*m,.34,1.55],.075]];
 for(const [i,[a,b,c,d,r]] of forks.entries()){
  wood(s,[a,vl(a,b,.55),b,c,d],[r,r*.89,r*.68,r*.39,0],seed+i,lod,{grey:true,snow:true,broken:true,sides:14});
  const dir=i===1?-m:m;
  twig(s,b,va(b,[.19*dir,.22,-.14]),va(b,[.35*dir,.24,-.37]),r*.40,seed+i,lod);
  if(!lod)twig(s,c,va(c,[.06*dir,.15,.16]),va(c,[.11*dir,.23,.28]),r*.28,seed+i+8,lod);
 }
 for(let i=1;i<6;i++){const a=p[i],r=[.19,.20,.19,.15,.13][i-1];snowPad(s,[a[0]+.015,a[1]+r*.80,a[2]],[r*.95,.10+.025*wave(i+seed),.26],lod,seed+i)}
 snowPad(s,[-.25,.005,.65],[.37,.10,.49],lod,seed);
 return s.finish();
}
// 2. Dead snag: bowed trunk, radial roots, branched crown, knot and shelf fungi.
export function deadSnag(v,lod=false){
 const s=new Sculpt(),m=v?-1:1,seed=29+v*5;
 const p=[[0,-.22,0],[.02,.05,0],[.03,.43,-.02],[.01,.94,.01],[-.06*m,1.48,.06],[-.11*m,2.02,.03],[-.18*m,2.62,-.04],[-.27*m,3.11,-.08],[-.32*m,3.35+v*.12,-.10]];
 wood(s,p,[.28,.30,.245,.205,.175,.143,.10,.075,.065],seed,lod,{grey:true,sides:24});
 fracture(s,p[8],sub(p[8],p[7]),.064,lod,seed);
 roots(s,[0,.22,0],.67,seed,lod,5);
 const boughs=[[p[3],[.48*m,1.31,.16],[.91*m,1.48,.29],[1.21*m,1.40,.23],.125],[p[4],[-.49*m,1.80,.23],[-.78*m,2.16,.35],[-1.16*m,2.30,.40],.105],[p[5],[.24*m,2.28,-.38],[.54*m,2.57,-.53],[.69*m,2.83,-.51],.095],[p[6],[-.38*m,2.76,.30],[-.59*m,2.99,.44],[-.63*m,3.23,.48],.067]];
 for(const [i,[a,b,c,d,r]] of boughs.entries()){
  wood(s,[a,vl(a,b,.48),b,c,d],[r,r*.90,r*.68,r*.39,0],seed+i,lod,{grey:true,broken:true,sides:14});
  twig(s,b,va(b,[-.09*m,.32,.12]),va(b,[-.17*m,.52,.16]),r*.37,seed+i+3,lod);
  if(i!==3)snowPad(s,[b[0],b[1]+r*.61,b[2]],[.19,.06,.11],lod,seed+i);
  if(!lod)twig(s,c,va(c,[.04*m,.19,-.16]),va(c,[.09*m,.33,-.27]),r*.25,seed+i+6,lod);
 }
 s.ball([.155*m,1.02,.095],[.07,.19,.065],CR,{around:lod?8:14,up:lod?5:8});
 s.ball([.185*m,1.02,.095],[.025,.11,.043],RI,{around:lod?6:12,up:lod?4:7});
 for(let i=0;i<(lod?1:3);i++){const y=.47+i*.18,r=.17-i*.026;s.ball([-.22*m,y,.09],[r,.053,r*.74],null,{around:lod?8:14,up:lod?4:7,paint:(p,d)=>blend(CR,[.69,.54,.37],ease(-.35,.85,d[1]))})}
 snowPad(s,[.09,.02,.05],[.48,.12,.37],lod,seed);
 return s.finish();
}
// 3. Young pine: exposed stem, roots, irregular open whorls and needle sprays.
export function youngPine(v,lod=false){
 const s=new Sculpt(),seed=46+v*13,m=v?-1:1;
 const stem=[[0,-.14,0],[0,.12,0],[.04*m,.46,.015],[.08*m,.89,.04],[.11*m,1.28,.025],[.09*m,1.68,0],[.13*m,2.11,-.05]];
 wood(s,stem,[.12,.125,.09,.069,.050,.032,0],seed,lod,{sides:14});
 roots(s,[0,.12,0],.48,seed,lod,4);
 for(let tier=0;tier<5;tier++){
  const y=.50+tier*.32,reach=.73-tier*.105,count=tier===4?3:4;
  for(let i=0;i<count;i++){
   if((tier===0&&i===1)||(tier===2&&i===v))continue;
   const a=i/count*TURN+tier*1.77+v*.7,dir=[Math.cos(a),0,Math.sin(a)],side=[-dir[2],0,dir[0]],start=[.06*m,y,.02];
   const len=reach*(.80+.19*wave(i*7+tier*5+seed)),mid=va(va(start,vm(dir,len*.56)),[0,.05,0]),end=va(va(start,vm(dir,len)),[0,-.09,0]);
   wood(s,[start,mid,end],[.035,.022,0],seed+i+tier,lod,{sides:8});
   const sprays=lod?2:3;
   for(let j=0;j<sprays;j++){
    const t=(j+1)/(sprays+1),at=vl(start,end,t),length=len*(.36-.13*t);
    for(const sign of [-1,1]){
     const tip=va(va(at,vm(dir,length*.54)),vm(side,sign*length*.80));tip[1]-=.045;
     s.surface(lod?2:3,lod?2:4,(u,w)=>{
      const center=vl(at,tip,w),width=length*.27*Math.sin(Math.PI*w)*(.82+.18*Math.cos(w*12+seed)),edge=u*2-1,p=va(center,vm(dir,edge*width));p[1]+=.075*Math.sin(Math.PI*w)*(1-Math.abs(edge));
      return {p,out:[0,1,0],c:blend(PN,TP,.2+.65*w+.10*wave(j+i+seed))};
     },{wrap:false});
    }
   }
   const center=vl(start,end,.61);
   s.ball(center,[.12,.095,.12],null,{around:lod?6:10,up:lod?4:6,warp:(p,d)=>va(va(center,vm(dir,d[0]*len*.40)),va(vm(side,d[2]*.105),[0,d[1]*.095,0])),paint:(p,d)=>blend(blend(PN,TP,wave(d[0]*8+d[2]*7+seed)),SN,ease(.45,.85,d[1]))});
  }
 }
 for(let i=0;i<3;i++){const a=i*TURN/3+v;twig(s,[.09*m,1.83,0],[.09*m+.09*Math.cos(a),1.97,.08*Math.sin(a)],[.13*m,2.22,-.05],.025,seed+i,lod)}
 s.ball([.13*m,2.06,-.05],[.075,.16,.075],null,{around:lod?8:12,up:lod?5:8,paint:(p,d)=>blend(PN,SN,ease(.35,.85,d[1]))});
 snowPad(s,[0,.01,-.06],[.37,.10,.29],lod,seed);
 return s.finish();
}
// 4. Root plate: earth face, asymmetric exposed root fan, trapped stones,
// torn trunk and snow only on horizontal shelves.
export function uprootedRoot(v,lod=false){
 const s=new Sculpt(),seed=62+v*8,m=v?-1:1,core=[0,.66,-.52];
 s.ball(core,[.79,.62,.27],null,{around:lod?10:24,up:lod?7:15,warp:(p,d)=>[p[0]+.095*Math.sin(d[1]*9+seed)*d[0],p[1]+.10*Math.sin(d[0]*7+seed)*Math.abs(d[1]),p[2]+.08*Math.cos(d[0]*8+d[1]*7+seed)],paint:(p,d)=>blend(RT,[.48,.36,.25],wave(d[0]*11+d[1]*13+d[2]*7+seed)*.82)});
 const trunk=[[.02,.50,-.52],[.03,.40,-.18],[.05*m,.28,.27],[.10*m,.23,.66],[.14*m,.19,1.05],[.20*m,.15,1.30]];
 wood(s,trunk,[.30,.28,.24,.22,.16,.13],seed,lod,{grey:true,snow:true,sides:22});
 fracture(s,trunk[5],sub(trunk[5],trunk[4]),.13,lod,seed);
 const count=9;
 for(let i=0;i<count;i++){
  const a=i/count*TURN+v*.31,dir=[Math.cos(a),Math.sin(a),0],reach=.90+.31*wave(i*8+seed);
  const p=va(core,vm(dir,.20)),q=va(core,vm(dir,.66)),r=va(va(core,vm(dir,reach)),[0,0,-.13+.19*wave(i*3)]),end=va(va(core,vm(dir,reach+.19)),[0,-.13,-.29]);
  r[1]=Math.max(-.07,r[1]);end[1]=Math.max(-.15,end[1]);
  wood(s,[p,vl(p,q,.54),q,r,end],[.13,.115,.090,.050,0],seed+i,lod,{grey:true,sides:12});
  if(!lod)twig(s,q,va(vl(q,r,.54),[-.08*Math.sin(a),.10*Math.cos(a),-.15]),va(r,[-.16*Math.sin(a),.13*Math.cos(a),-.23]),.036,seed+i,lod);
 }
 for(let i=0;i<(lod?4:9);i++){
  const a=i*2.39+seed,r=.29+.32*wave(i*5+seed),x=Math.cos(a)*r,y=.66+Math.sin(a)*r*.69;
  s.ball([x,y,-.75],[.09+.045*wave(i),.085,.055],blend(RT,GY,wave(i*4)),{around:lod?6:10,up:lod?4:6});
 }
 for(const [x,y,z,rx,ry,rz] of [[-.34,1.15,-.48,.31,.12,.22],[.23,1.24,-.52,.32,.14,.23],[.06,.59,-.05,.23,.10,.24],[.10,.40,.65,.23,.09,.35],[-.55,.02,-.66,.37,.10,.34]])snowPad(s,[x,y,z],[rx,ry,rz],lod,seed);
 return s.finish();
}
// Directional coat variation, larger anatomy-based markings, warm ivory
// (rather than blue-white snow). Features have physical geometry.
function fur(base,shade,light,seed,mark){
 return (p,d)=>{const coarse=wave(p[0]*17+p[1]*11+p[2]*23+seed),fine=wave(p[0]*43+p[1]*21+p[2]*51+seed*2);let c=blend(shade,base,.56+.36*coarse);c=blend(c,light,.12+.18*fine);return mark?mark(c,p,d):c};
}
function fb(s,p,r,lod,paint,{around=18,up=12,warp}={}){
 return s.ball(p,r,null,{around:lod?Math.max(8,Math.floor(around*.55)):around,up:lod?Math.max(5,Math.floor(up*.55)):up,warp,paint});
}
function eye(s,p,lod,side,iris=[.45,.30,.13]){
 // Flatten the iris and pupil into the dark eye socket instead of stacked
 // spheres protruding beyond the face. The dark lid remains readable at scale.
 const normal=norm([side*.82,.14,.55]),sideAxis=norm(cross([0,1,0],normal)),upAxis=cross(normal,sideAxis);
 const lid=va(p,vm(normal,-.006));
 const eyeSurface=(center,radii,colour,around,up)=>s.surface(around,up,(u,v)=>{
  const a=u*TURN,t=v*Math.PI,d=[Math.sin(t)*Math.cos(a),-Math.cos(t),Math.sin(t)*Math.sin(a)];
  const p=va(center,va(vm(sideAxis,d[0]*radii[0]),va(vm(upAxis,d[1]*radii[1]),vm(normal,d[2]*radii[2]))));
  const out=va(vm(sideAxis,d[0]/radii[0]),va(vm(upAxis,d[1]/radii[1]),vm(normal,d[2]/radii[2])));
  return {p,out,c:colour};
 });
 eyeSurface(lid,[.043,.034,.021],ST,lod?8:14,lod?5:8);
 eyeSurface(va(lid,vm(normal,.018)),[.024,.023,.006],iris,lod?6:12,lod?4:6);
 eyeSurface(va(lid,vm(normal,.024)),[.014,.019,.004],NS,lod?6:10,lod?4:6);
 if(!lod)s.ball(va(va(lid,vm(normal,.028)),vm(upAxis,.009)),.006,[.97,.83,.62],{around:6,up:4});
}
function pointedEar(s,base,tip,width,depth,lod,outer,inner){
 const axis=norm(sub(tip,base)),side=norm(cross(axis,[0,0,1])),front=norm(cross(side,axis));
 s.surface(lod?10:20,lod?5:10,(u,t)=>{
  const a=u*TURN,mid=vl(base,tip,t),w=width*Math.pow(Math.max(0,1-t),.66)*(.72+.28*Math.sin(t*Math.PI)),dep=depth*Math.sin(Math.PI*t)*.85+depth*.12*(1-t);
  const edge=Math.cos(a),face=Math.sin(a),p=va(va(mid,vm(side,edge*w)),vm(front,face*dep-(face>.15?dep*.54*Math.pow(face,4):0)));
  const c=face>.37&&t>.10&&t<.84?blend(outer,inner,ease(.35,.80,face)*.85):blend(outer,ST,ease(.68,1,t)*.78);
  return {p,out:va(vm(side,edge),vm(front,face)),c};
 });
}
// 5. Red fox: long muzzle, dark stockings, haunches, pointed concave ears,
// cheek ruff, toes, catchlights and a tapered pale-tipped brush.
export function redFox(v,lod=false){
 const s=new Sculpt(),m=v?-1:1,seed=81+v*6;
 const coat=fur(FX,RU,GL,seed,(c,p,d)=>blend(c,CM,ease(.40,.91,-d[1])*.95)),dark=fur(ST,[.085,.07,.065],[.34,.22,.15],seed);
 fb(s,[0,.49,-.07],[.245,.235,.47],lod,coat,{around:24,up:15,warp:(p,d)=>[p[0]*(1+.13*d[2]),p[1]-.025*d[2],p[2]]});
 fb(s,[0,.46,-.39],[.25,.235,.24],lod,coat,{around:20,up:12});
 fb(s,[.025*m,.58,.32],[.21,.235,.22],lod,fur(FX,RU,GL,seed+3,(c,p,d)=>blend(c,CM,ease(.15,.85,-d[1]+.28*d[2]))));
 for(const side of [-1,1]){
  const x=side*.15,frontZ=.25+(side===m?.045:0),rearZ=-.38-(side===m?.06:0);
  fb(s,[x,.39,rearZ],[.115,.19,.17],lod,coat);
  for(const [z,front] of [[frontZ,true],[rearZ,false]]){
   const a=[x,.38,z],b=[x,.19,z+(front?-.015:-.10)],c=[x,.055,z+(front?.018:.025)];
   tube(s,[a,vl(a,b,.5),b,c,[c[0],.015,c[2]]],[.077,.060,.045,.043,0],lod,(p,d,a,t)=>blend(coat(p,d),dark(p,d),ease(.12,.60,t)),{sides:14});
   fb(s,[x,.041,c[2]+.045],[.059,.055,.096],lod,dark,{around:14,up:8});
   if(!lod)for(const dx of [-.022,.022])s.ball([x+dx,.035,c[2]+.119],[.010,.012,.019],ST,{around:6,up:4});
  }
 }
 const hx=.075*m;
 fb(s,[hx,.75,.47],[.192,.166,.213],lod,fur(FX,RU,GL,seed+4,(c,p,d)=>blend(c,CM,ease(.22,.89,-d[1]+.38*Math.abs(d[0])))),{around:24,up:15});
 for(const side of [-1,1]){
  fb(s,[hx+side*.105,.677,.565],[.108,.088,.149],lod,fur(CM,[.54,.39,.26],GL,seed+side),{around:16,up:10,warp:(p,d)=>[p[0]+side*.024*(1-d[2]*d[2]),p[1],p[2]]});
  pointedEar(s,[hx+side*.114,.848,.42],[hx+side*.175,.99+(side===m?.028:0),.40],.087,.051,lod,RU,[.73,.43,.32]);
  eye(s,[hx+side*.150,.774,.597],lod,side);
 }
 fb(s,[hx,.693,.670],[.105,.073,.159],lod,fur(CM,[.55,.36,.23],GL,seed+5),{around:18,up:10,warp:(p,d)=>[hx+(p[0]-hx)*(1-.45*d[2]),p[1]-.032*d[2],p[2]]});
 s.ball([hx,.675,.811],[.055,.034,.042],NS,{around:lod?8:14,up:lod?5:8});
 s.ball([hx,.635,.747],[.068,.021,.084],ST,{around:lod?8:12,up:lod?4:6});
 if(!lod)for(const side of [-1,1])for(let j=0;j<3;j++)s.ball([hx+side*(.063+j*.009),.694-j*.014,.725-j*.022],.009,ST,{around:6,up:4});
 const tail=[[0,.46,-.46],[.06*m,.43,-.66],[.22*m,.34,-.79],[.40*m,.25,-.79],[.54*m,.20,-.68],[.63*m,.20,-.53],[.65*m,.23,-.43]];
 tube(s,tail,[.10,.16,.19,.178,.135,.075,0],lod,(p,d,a,t)=>blend(coat(p,d),CM,ease(.62,.86,t)),{sides:24,shape:(a,t)=>1+.05*Math.sin(a*6+t*8)});
 return s.finish();
}
// 6. Mountain hare: tucked forefeet, long folded hind feet and powerful
// haunches, asymmetric black-tipped ears, muzzle and winter fur.
export function mountainHare(v,lod=false){
 const s=new Sculpt(),m=v?-1:1,seed=95+v*8,coat=fur(HR,HG,CM,seed,(c,p,d)=>blend(c,CM,ease(.35,.87,-d[1])*.80));
 fb(s,[0,.29,-.13],[.235,.265,.34],lod,coat,{around:24,up:16,warp:(p,d)=>[p[0]*(1-.20*d[2]),p[1]-.035*d[2],p[2]]});
 fb(s,[0,.34,.15],[.172,.20,.22],lod,coat,{around:20,up:12});
 for(const side of [-1,1]){
  fb(s,[side*.17,.22,-.17],[.139,.178,.24],lod,coat,{around:20,up:12});
  fb(s,[side*.16,.055,-.005],[.095,.071,.20],lod,coat,{around:16,up:10});
  fb(s,[side*.095,.075,.29+(side===m?.025:0)],[.067,.078,.13],lod,coat,{around:14,up:9});
  if(!lod)for(const dx of [-.021,.021])s.ball([side*.095+dx,.045,.40+(side===m?.025:0)],[.011,.013,.025],HG,{around:6,up:4});
 }
 fb(s,[.02*m,.25,-.44],[.102,.102,.11],lod,fur(CM,HG,HR,seed+2));
 const hx=.045*m;
 fb(s,[hx,.48,.28],[.153,.154,.182],lod,fur(HR,HG,CM,seed+3,(c,p,d)=>blend(c,CM,ease(0,.8,-d[1]+.28*d[2]))),{around:22,up:14});
 for(const side of [-1,1]){
  pointedEar(s,[hx+side*.076,.585,.237],[hx+side*(side===m?.15:.104),side===m?.93:.86,side===m?.21:.12],.064,.041,lod,[.69,.61,.51],ER);
  eye(s,[hx+side*.128,.511,.369],lod,side,[.35,.25,.16]);
  fb(s,[hx+side*.055,.415,.405],[.075,.055,.079],lod,coat,{around:14,up:8});
  if(!lod)for(let i=0;i<3;i++)s.ball([hx+side*(.055+i*.013),.43-i*.015,.463-i*.012],.007,HG,{around:6,up:4});
 }
 s.ball([hx,.437,.472],[.039,.026,.029],ER,{around:lod?8:14,up:lod?5:8});
 s.ball([hx,.396,.445],[.036,.012,.034],HG,{around:lod?8:12,up:lod?4:6});
 return s.finish();
}
// Placement samples are model-local and independent of tessellation. The
// feet, low trunk and root plate are seated against the actual terrain grid.
export function wildSupport(type,variant){
 const m=variant?-1:1;
 if(type==='fox')return [-1,1].flatMap(side=>[[side*.15,.25+(side===m?.045:0)+.063],[side*.15,-.38-(side===m?.06:0)+.070]]);
 if(type==='hare')return [-1,1].flatMap(side=>[[side*.16,-.005],[side*.095,.29+(side===m?.025:0)]]);
 if(type==='branch')return [[-.12*m,-1.78],[.04*m,-.86],[.07*m,.25],[-.23*m,1.47],[-.25,.65]];
 if(type==='rootplate')return [[-.58,-.52],[.58,-.52],[0,-.52],[.10*m,.66],[.20*m,1.30]];
 return [[0,0]];
}
export const WILD_BUILDERS=Object.freeze({branch:stormBranch,snag:deadSnag,sapling:youngPine,rootplate:uprootedRoot,fox:redFox,hare:mountainHare});
export function addWildModels(map){
 for(const [type,build] of Object.entries(WILD_BUILDERS))for(let v=0;v<2;v++){map.set(type+v,build(v));map.set(type+'LOD'+v,build(v,true))}
}
