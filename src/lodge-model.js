// A timber-frame refuge constructed in metres. Every object has a back,
// thickness and a footprint. Cutaway mode lifts only the canopy.
import {Sculpt,hex} from './sculpt.js';
import {spruce} from './scenery.js';
import {hash} from './world.js';
import {SOFAS,TABLE_Z,WALL_X,WALL_Z,FOOTSTOOL} from './lodge.js';

const wood=1,post=2,floor=3,rock=4,leather=5,plaid=6,masonry=7,snow=8,rug=9,brass=10,bulb=11,coal=12,leaf=13,wool=14,water=15,iron=16;
const OAK='945332',CEDAR='b87646',WALNUT='623725',DARK='38211b',IRON='393235',GOLD='e8b464',IVORY='f5dbac',GREEN='335542',WHITE='f5f7ff';
const PI=Math.PI,TAU=2*PI,cos=Math.cos,sin=Math.sin;
const color=c=>typeof c==='string'?hex(c):c;
const tint=(c,k)=>color(c).map(v=>v*k);
const rnd=(i,j=0)=>hash(i,j,6613);
// Local frames make the joinery identical on opposite walls. Sharp boards
// use planar faces. Cushions, mouldings and stone get a rolled edge.
class Workshop{
 constructor(){
  this.buffer=new Float32Array(10*32768);this.index=0;
  this.origin=[0,0,0];this.turn=0;this.lights=[];this.halos=[];
 }
 vertex(x,y,z,a,b,c,t,m){
  if(this.index+10>this.buffer.length){
   const larger=new Float32Array(this.buffer.length*2);larger.set(this.buffer);this.buffer=larger;
  }
  const co=cos(this.turn),si=sin(this.turn),o=this.origin,B=this.buffer,i=this.index;
  B[i]=o[0]+co*x+si*z;B[i+1]=o[1]+y;B[i+2]=o[2]+co*z-si*x;
  B[i+3]=co*a+si*c;B[i+4]=b;B[i+5]=co*c-si*a;
  B[i+6]=t[0];B[i+7]=t[1];B[i+8]=t[2];B[i+9]=m;this.index+=10;
 }
 at([x,y,z]){
  const c=cos(this.turn),s=sin(this.turn),o=this.origin;
  return [o[0]+c*x+s*z,o[1]+y,o[2]+c*z-s*x];
 }
 local(p,r,build){
  const old=this.origin,a=this.turn;
  this.origin=this.at(p);this.turn+=r;build();this.origin=old;this.turn=a;
 }
 take(){const out=this.buffer.slice(0,this.index);this.index=0;return out}
 box(x,y,z,w,h,d,t,m=wood,bevel=0){
  const half=[w*.5,h*.5,d*.5],col=color(t);
  const r=Math.min(...half,bevel);
  for(let face=0;face<3;face++)for(const sign of [-1,1]){
   const a=(face+1)%3,b=(face+2)%3;
   const emit=(u,v)=>{
    const p=[0,0,0],n=[0,0,0];p[face]=half[face]*sign;n[face]=sign;
    for(const [axis,k] of [[a,u],[b,v]]){
     const s=k<2?-1:1;
     p[axis]=s*(half[axis]-r);
     if(r>0&&(k===0||k===3))n[axis]=s;
    }
    const l=Math.hypot(...n);
    if(r){
     for(let k=0;k<3;k++)n[k]/=l;
     p[face]-=sign*r;
     for(let k=0;k<3;k++)p[k]+=r*n[k];
    }
    if(m===rock&&z<-3.5&&r){
     // Dress each fieldstone independently, keeping shared edges sealed.
     const a=x+p[0],b=y+p[1],c=z+p[2],k=(x+y)*21;
     p[0]+=.021*sin(11*b+k)+.009*cos(18*c);
     p[1]+=.017*sin(9*a+13*c)+.011*sin(21*a+k);
     p[2]+=.044*cos(5*a+7*b+k)+.017*sin(23*b-18*a);
    }
    this.vertex(x+p[0],y+p[1],z+p[2],...n,col,m);
   };
   const end=r?3:1;
   for(let u=0;u<end;u++)for(let v=0;v<end;v++){
    const U=r?u+1:3,V=r?v+1:3;
    emit(u,v);emit(U,v);emit(U,V);emit(u,v);emit(U,V);emit(u,V);
   }
  }
 }
 mesh(s,m){
  const data=s.data||s;
  // The poles of each sphere and the centres of lathed caps collapse
  // one edge of a quad. Discard the zero-area half before uploading it.
  const same=(a,b)=>Math.abs(data[a]-data[b])<1e-7&&Math.abs(data[a+1]-data[b+1])<1e-7&&Math.abs(data[a+2]-data[b+2])<1e-7;
  for(let j=0;j<data.length;j+=27){
   if(same(j,j+9)||same(j+9,j+18)||same(j+18,j))continue;
   for(let i=j;i<j+27;i+=9)this.vertex(data[i],data[i+1],data[i+2],data[i+3],data[i+4],data[i+5],[data[i+6],data[i+7],data[i+8]],m);
  }
 }
 ball(p,r,t,m=0,n=10,warp){
  this.mesh(new Sculpt().ball(p,r,t,{around:n,up:Math.max(4,Math.floor(n*.61)),warp}),m);
 }
 soft(p,size,t,m=leather,s=.47,warp){
  this.mesh(new Sculpt().block(p,size,t,{soft:s,around:20,up:12,warp}),m);
 }
 turnWood(p,profile,t,m=post,axis=[0,1,0],n=14){
  this.mesh(new Sculpt().lathe(profile,t,{base:p,axis,around:n}),m);
 }
 ring(p,r,w,t,m=brass,axis=[0,1,0],n=18){
  this.mesh(new Sculpt().ring(p,r,w,t,{axis,around:n,across:6}),m);
 }
 rod(a,b,r,t,m=post,end=r,n=8){
  const delta=b.map((v,i)=>v-a[i]),d=Math.hypot(...delta);
  this.turnWood(a,[[0,0],[r,0],[end,d],[0,d]],t,m,delta,n);
 }
 cord(points,r,t,m=iron){
  this.mesh(new Sculpt().rope(points,r,t,{around:6}),m);
 }
 light(p,intensity,range=3){
  this.lights.push([...this.at(p),intensity,range]);
 }
 glow(p,r=.16,strength=.44){
  this.halos.push([...this.at(p),r,strength]);
 }
}

// Windows are holes in the wall, with two rails, jambs, glazing bars,
// deep reveals and a sill. Real snowy pines stand beyond the openings.
function wall(b,width,openings){
 const plank=(a,z,y,h)=>{
  if(z-a<.001||h<.001)return;
  b.box((a+z)/2,y+h/2,-.14,z-a,h,.27,DARK,wood);
  for(let i=0;i<14;i++){
   const low=Math.max(y,i*.274),top=Math.min(y+h,(i+1)*.274);
   if(top-low<.01)continue;
   b.box((a+z)/2,(low+top)/2,-.012,z-a-.002,top-low-.005,.105,tint(OAK,.82+.28*rnd(i,a*37|0)),wood,.012);
  }
 };
 let start=-width/2;
 for(const [x,w,y=1.03,h=2.12] of openings){
  plank(start,x-w/2,0,3.78);plank(x-w/2,x+w/2,0,y);plank(x-w/2,x+w/2,y+h,3.78-y-h);start=x+w/2;
  for(const s of [-1,1]){
   b.box(x+s*w/2,y+h/2,.003,.137,h+.26,.50,WALNUT,post,.014);
   b.box(x+s*(w/2-.087),y+h/2,.065,.042,h,.11,CEDAR,post);
  }
  b.box(x,y+h+.04,.021,w+.37,.17,.52,CEDAR,wood,.018);
  if(y===0)continue;
  b.box(x,y-.017,.056,w+.32,.14,.56,CEDAR,wood,.018);
  b.box(x,y-.132,.09,w+.1,.095,.16,WALNUT,wood);
  for(const k of [-.25,0,.25])b.box(x+k*w,y+h/2,-.05,k===0?.075:.033,h,.085,WALNUT,post);
  for(const k of [.34,.68])b.box(x,y+k*h,-.045,w,.036,.086,CEDAR,wood);
 }
 plank(start,width/2,0,3.78);
 // Continuous plinth covers the expansion joint below the boards.
 b.box(0,.041,.027,width,.174,.141,WALNUT,wood,.012);
 b.box(0,.136,.056,width,.028,.119,CEDAR);
 b.box(0,3.62,0,width+.2,.34,.39,DARK,wood,.025);
 for(const x of [-width/2+.14,width/2-.14]){
  b.box(x,1.86,.071,.29,3.72,.42,WALNUT,post,.028);
  for(const y of [.32,2.96,3.32])b.box(x,y,.08,.31,.093,.444,IRON,iron);
 }
}

function lantern(b,x,y,z,s=1,floorLamp=true){
 b.local([x,y,z],0,()=>{
  b.turnWood([0,0,0],[[.18*s,0],[.2*s,.025*s],[.17*s,.082*s],[.15*s,.093*s]],IRON,iron);
  b.turnWood([0,0,0],[[.134*s,.085*s],[.147*s,.25*s],[.108*s,.43*s]],'ffb55c',bulb);
  for(const k of [-1,1])for(const i of [-1,1])b.rod([k*.11*s,.02*s,i*.11*s],[k*.095*s,.45*s,i*.095*s],.014*s,GOLD,brass);
  b.turnWood([0,0,0],[[.19*s,.42*s],[.19*s,.455*s],[.123*s,.475*s],[.08*s,.57*s],[0,.58*s]],IRON,iron);
  b.ring([0,.628*s,0],.073*s,.014*s,GOLD,brass,[0,0,1],10);
  if(floorLamp)b.light([0,.29*s,0],s*1.02,2.56);
  b.glow([0,.24*s,0],.58*s,.48);
 });
}
function candle(b,x,y,z,h){
 b.rod([x,y,z],[x,y+h,z],.055,IVORY,0,.054,12);
 b.ball([x,y+h+.037,z],[.018,.045,.019],'ffcc7d',bulb,7);
 b.glow([x,y+h+.033,z],.216,.58);
}
function vessel(b,p,r,h,c,m=0){
 b.turnWood(p,[[0,0],[r*.73,0],[r*.98,h*.18],[r,h*.92],[r*.97,h],[r*.86,h],[r*.81,h*.22],[0,h*.2]],c,m,[0,1,0],18);
}
function firewood(b,x,y,z,h,w){
 for(let i=0;i<h;i++)for(let j=0;j<w-(i&1);j++){
  const r=.084+.023*rnd(i,j),v=y+i*.174+.088,u=x+(j-(w-1)*.5+(i%2)*.5)*.198,a=z+.1*rnd(i,j+99);
  b.rod([u,v,a-.4],[u,v,a],r,WALNUT,wood,r,9);
  b.rod([u,v,a],[u,v,a+.003],r*.84,tint(CEDAR,1+rnd(i,j)*.34),post,r*.82,9);
 }
}
function pineSpray(b,x,y,z,r,seed){
 const a=rnd(seed,10)*TAU;
 for(let j=0;j<3;j++){
  const k=a+j*2.39,s=r*(.78+rnd(seed,j)*.47);
  b.rod([x,y,z],[x+s*cos(k),y+s*sin(k),z+r*.46],r*.24,tint(GREEN,.77+.7*rnd(seed,j+5)),leaf,.004,4);
 }
}
function garland(b,fn,n,fir=true){
 const pts=Array.from({length:n+1},(_,i)=>fn(i/n));
 b.cord(pts,fir?.047:.01,fir?GREEN:DARK,fir?leaf:iron);
 pts.forEach(([x,y,z],i)=>{
  if(fir)pineSpray(b,x,y,z,.124,i);
  if(i%4===0){
   b.ball([x,y-.017,z+.086],.029,'ffcf83',bulb,6);b.glow([x,y-.017,z+.09],.164,.70);
  }else if(fir&&i%3===0)b.ball([x,y,z+.082],.04,'ae2020',leather,6);
 });
}

function hearth(b){
 b.box(0,.082,-3.94,3.17,.164,1.51,'675954',rock,.046);
 b.box(0,.93,-4.61,2.76,1.79,.21,'251914',masonry);
 for(const s of [-1,1]){
  b.box(s*1.165,.9,-4.18,.65,1.59,.95,'4c413c',rock);
  for(let i=0;i<6;i++)b.box(s*1.162,.29+i*.247,-4.16,.68+rnd(i,s)*.067,.245,1.021+rnd(i,s)*.106,
   tint('ad9888',.68+.45*rnd(i,s+57)),rock,.047);
 }
 // Voussoirs and keystone sit above the opening.
 for(let i=-4;i<=4;i++){
  const t=i*.331;
  b.box(t,1.49-.10*t*t,-4.15,.331,i===0?.405:.328,1.025,'99877a',rock,.034);
 }
 b.box(0,1.767,-4.045,3.35,.19,1.16,WALNUT,wood,.028);
 b.box(0,1.894,-4.045,3.46,.084,1.22,CEDAR,wood,.019);
 b.box(0,3.58,-4.206,2.73,3.46,.75,'6b5d50',masonry);
 for(let i=0;i<11;i++){
  const w=2.8-Math.min(4,i)*.154;
  const n=i%2===0?4:5;
  for(let j=0;j<n;j++){
   const a=w*(j/n-.5)+(j===0?0:rnd(i,j)*.105),c=w*((j+1)/n-.5)+(j===n-1?0:rnd(i,j+1)*.105);
   b.box((a+c)*.5,2.078+i*.299,-4.113,c-a-.008,.295,.81+.136*rnd(i,j+38),tint('a18f7d',.74+.4*rnd(i+63,j)),rock,.045);
  }
 }
 b.box(0,1.278,-3.694,1.749,.066,.128,IRON,iron,.008);
 for(let i=-5;i<=5;i++)b.rod([i*.143,.33,-4.36],[i*.143,.335,-3.65],.018,IRON,iron);
 for(let i=-1;i<=1;i+=2){
  b.rod([i*.667,.17,-3.67],[i*.667,.45,-3.67],.035,IRON,iron);
  b.ball([i*.667,.47,-3.67],.053,GOLD,brass);
 }
 for(let i=0;i<54;i++)b.ball([(rnd(i,1)-.5)*1.49,.21+rnd(i,2)*.066,-3.91+rnd(i,3)*.44],[.071,.041,.06],i%5?'4e3026':'bd3616',i%5?rock:coal,6);
 for(const [x,y,v,z] of [[.61,.405,.38,-4.10],[.57,.405,.42,-3.86],[.51,.388,.625,-3.78]]){
  b.rod([-x,y,z],[x,v,z+.02],.098,'40201a',wood,.102,13);
  for(let i=0;i<10;i++){
   const a=i/10-.5;
   b.rod([x*a*1.95,(y+v)*.5+a*(v-y),z+.105],[x*(a+.037)*1.95,(y+v)*.5+(a+.09)*(v-y),z+.108],.008,'ff751d',coal,.003,5);
  }
 }
 firewood(b,-2.035,.01,-3.72,5,4);
 b.box(-2.025,.913,-3.97,.929,.072,.694,CEDAR);
 for(const s of [-1,1])b.box(-2.03+s*.45,.45,-3.97,.042,.95,.67,IRON,iron);
 lantern(b,-2.02,.96,-3.96,.72);
 for(let i=0;i<3;i++){
  b.rod([1.67+i*.122,.07,-3.87],[1.715+i*.13,.955,-3.92],.016,IRON,iron);
  b.ring([1.718+i*.13,.98,-3.92],.055,.013,GOLD,brass,[0,0,1]);
 }
 vessel(b,[1.842,.017,-3.891],.233,.337,'a35c32',brass);
 for(const s of [-1,1]){
  for(let i=0;i<3;i++)candle(b,s*(.96+i*.165),1.94,-3.71+.15*rnd(i,s),.19+.105*(i%2));
  b.light([s*1.23,2.25,-3.25],.86,2.04);
 }
 b.ring([0,2.794,-3.54],.545,.092,'213922',leaf,[0,0,1],36);
 garland(b,t=>[.536*cos(t*TAU),2.794+.536*sin(t*TAU),-3.48],84);
 for(const s of [-1,1]){
  b.soft([s*.108,2.245,-3.30],[.231,.186,.112],'a42526',leather,.71);
  b.rod([s*.067,2.264,-3.33],[s*.156,2.02,-3.33],.057,'9a1416',leather,.039);
 }
 garland(b,t=>[(t-.5)*3.14,1.94-.125*sin(t*PI*3)**2,-3.417],54);
}
function tree(b){
 const x=-3.27,z=-3.56;
 b.local([x,0,z],0,()=>{
  vessel(b,[0,.03,0],.39,.41,CEDAR,post);
  b.rod([0,.31,0],[0,2.84,0],.099,WALNUT,post,.023);
  for(let k=0;k<10;k++){
   const y=.56+k*.244,r=.865-k*.075;
   b.turnWood([0,y,0],[[.04,0],[r*.92,0],[r*.77,.15],[r*.18,.52]],tint(GREEN,.49+k*.026),leaf,[0,1,0],16);
   for(let j=0;j<24;j++){
    const a=j*2.4+k,v=y+.14*rnd(k,j),w=r*(.87+.22*rnd(j,k));
    const x=w*sin(a),z=w*cos(a);
    b.rod([x*.52,v+.227,z*.52],[x,v-.012,z],r*.145,tint(GREEN,.75+.41*rnd(j,k)),leaf,.009,5);
    if(j%3===0)b.ball([x,v,z],.052+rnd(j,k)*.021,j%2?'a62019':GOLD,j%2?leather:brass,8);
   }
  }
  for(let i=0;i<109;i++){
   const t=i/108,a=t*TAU*7,r=.94-.814*t,p=[r*cos(a),.59+2.24*t,r*sin(a)];
   b.ball(p,.02,'ffc178',bulb,5);b.glow(p,.125,.67);
  }
  for(let j=0;j<5;j++)b.rod([0,2.982,0],[.183*sin(j*TAU/5),2.982+.188*cos(j*TAU/5),0],.069,GOLD,bulb,.005,5);
  b.light([0,1.45,1],.97,3.15);
  for(const s of [-1,1]){
   b.box(s*.45,.204,.615,.445,.393,.426,s>0?'6e2816':'334b37',0,.013);
   b.box(s*.45,.205,.615,.062,.399,.443,GOLD,brass);
   b.box(s*.45,.205,.615,.45,.399,.055,GOLD,brass);
  }
 });
}
// The inside edges of the rolled arms define the clear span. The seat
// and the padded back share the same bay centres and a recessed joint.
function sofa(b,count,throwOnRight=false){
 const bay=.805,half=count*bay*.5,c='803027',frame=2*half+.598;
 for(const x of [-half-.029,half+.029])for(const z of [-.39,.39])b.turnWood([x,0,z],[[.052,0],[.048,.083],[.07,.154],[.09,.22]],WALNUT);
 b.soft([0,.276,0],[frame,.304,1.027],'60221c',leather,.26);
 b.soft([0,.717,-.458],[frame,1.012,.211],c,leather,.35);
 for(let i=0;i<count;i++){
  const x=(i-(count-1)*.5)*bay;
  b.soft([x,.519,.181],[bay-.009,.211,.654],c,leather,.31);
  b.soft([x,.918,-.244],[bay-.008,.627,.253],c,leather,.48,(p,d)=>{
   const px=p[0]-x,py=p[1]-.918;
   return [p[0],p[1],p[2]-.088*py-.03*Math.pow(Math.cos(px*PI/.236)*Math.cos(py*PI/.211),10)];
  });
  for(const a of [-1,0,1])b.ball([x+a*.233,.918,-.129],[.021,.021,.021],'56241f',leather,7);
  b.rod([x-.358,.517,.508],[x+.358,.517,.508],.006,'b06146',leather);
 }
 for(const side of [-1,1]){
  const x=side*(half+.152);
  b.soft([x,.571,0],[.291,.585,1.003],c,leather,.41);
  b.rod([x,.881,-.372],[x,.881,.48],.148,c,leather,.148,24);
  b.ring([x,.881,.481],.135,.007,'bd7954',leather,[0,0,1]);
  for(let i=0;i<14;i++)b.ball([x+.114*cos(i*TAU/14),.881+.114*sin(i*TAU/14),.482],.011,GOLD,brass,5);
 }
 function pillow(x,lean,checked){
  // Lean against the back pad with the bottom seam on the seat.
  b.soft([x,.902,.091],[.554,.573,.247],checked?'a63026':'eee0bb',checked?plaid:wool,.59,
    (p,d)=>[p[0]+lean*d[1]*.059,p[1]+.047*d[0]*lean,p[2]-.093*d[1]-.017*cos(d[0]*6)]);
 }
 if(count===1)pillow(0,.48,true);
 else if(throwOnRight){
  pillow(-half+.355,-1,true);
  blanket(b,half+.152);
 }else pillow(half-.355,1,false);
}
// Cross-section follows the seat, then wraps the curved rail. Ripple
// depth stays above the leather even in the troughs of the folds.
function blanket(b,arm){
 const path=[[-.731,.654],[-.517,.669],[-.31,.738],[-.216,.91],[-.154,1.015],[-.079,1.072],[0,1.085],[.097,1.063],[.171,1],[.202,.9],[.213,.702],[.224,.481],[.241,.281]];
 function fold(u,j){
  const [x,y]=path[j],wave=.012*sin(39*u)+.009*cos(23*u);
  return [arm+x+wave*.86,y+wave+.006*cos(6*u),-.066+.506*u+.016*sin(j*.73)];
 }
 const fabric=new Sculpt().surface(42,path.length-1,(u,v,i,j)=>({
  p:fold(u,j),out:j>=7?[1,.1,0]:[-.11,1,0],c:tint(IVORY,.86+.094*cos(i*.983))
 }),{wrap:false});
 b.mesh(fabric,wool);
 for(let j of [0,1])b.cord(path.map((_,i)=>fold(j,i)),.007,IVORY,wool);
 for(let i=0;i<36;i++){
  const p=fold(i/35,path.length-1);
  b.rod(p,[p[0]+.014,p[1]-.067-rnd(i)*.05,p[2]],.007,IVORY,wool,.005,4);
 }
}
function lowTable(b){
 b.local([0,0,TABLE_Z],0,()=>{
  for(const i of [-1,1])for(const j of [-1,1]){
   b.turnWood([i*.693,.03,j*.389],[[.085,0],[.069,.092],[.085,.131],[.059,.181],[.083,.332],[.078,.528]],WALNUT);
   b.box(i*.693,.209,0,.067,.081,.776,WALNUT);
  }
  b.box(0,.22,0,1.51,.054,.803,WALNUT,wood,.014);
  for(let i=0;i<4;i++)b.box(0,.531,(i-1.5)*.251,1.685,.113,.25,i%2?CEDAR:OAK,wood,.013);
  b.local([-.38,.59,.199],-.237,()=>{
   for(let i=0;i<2;i++){
    b.box(.04*i,.053+i*.094,0,.521,.093,.337,i?'324449':'803128',leather,.009);
    b.box(.04*i,.053+i*.094,.021,.509,.067,.318,'d5af79',wool);
   }
  });
  lantern(b,-.388,.598,-.205,.808);
  b.turnWood([.517,.594,.215],[[.158,0],[.173,.022],[0,.025]],WALNUT);
  b.turnWood([.517,.623,.215],[[.087,0],[.115,.08],[.121,.196],[.112,.2],[.104,.197],[.103,.177],[0,.176]],'a72b24',leather,[0,1,0],26);
  b.ring([.641,.72,.215],.066,.017,'92241c',0,[0,0,1]);
  b.ring([.517,.818,.215],.113,.006,IVORY,0);
  for(let i=0;i<7;i++)b.ball([.517+.058*sin(i),.807+rnd(i)*.009,.215+.057*cos(i)],.027,IVORY,0,7);
  b.turnWood([.142,.597,-.146],[[.131,0],[.236,.04],[.242,.065],[.184,.04],[0,.02]],IVORY,0);
  for(let j=0;j<5;j++)b.ball([.14+.124*cos(j*1.24),.667,-.145+.109*sin(j*1.24)],[.077,.025,.071],CEDAR,rock,9);
 });
}

function sleepingNook(b){
 b.local([-5.27,0,-3.04],0,()=>{
  b.box(0,.32,0,1.99,.34,2.85,WALNUT,wood,.028);
  b.box(0,.898,-1.332,1.99,1.37,.134,OAK,wood,.036);
  for(const i of [-1,1]){
   b.box(i*.966,.758,-1.32,.125,1.516,.165,CEDAR,post,.021);
   b.ball([i*.966,1.556,-1.32],.092,GOLD,brass);
   b.soft([i*.461,.97,-.907],[.897,.364,.567],IVORY,wool,.555);
  }
  b.soft([0,.634,0],[2.01,.447,2.791],'f4d8a8',wool,.36);
  b.soft([0,.734,.441],[2.04,.36,2.055],'b44b39',plaid,.29,(p,d)=>[p[0],p[1]+.02*cos(p[0]*17+p[2]*3),p[2]]);
  b.soft([0,.901,-.469],[2.072,.22,.396],IVORY,wool,.41);
 });
 b.local([-6.6,0,-.069],PI/2,()=>{
  b.box(0,1.45,.078,2.52,2.899,.14,DARK);
  for(const x of [-1.24,0,1.24])b.box(x,1.51,.263,.088,3.018,.51,WALNUT,post);
  for(let j=0;j<6;j++){
   b.box(0,.205+j*.528,.284,2.57,.072,.537,CEDAR);
   if(j===5)break;
   for(let i=0;i<24;i++){
    if(i===11||i===12)continue;
    const x=(i-11.5)*.099,h=.24+.21*rnd(i,j);
    b.box(x,.24+h/2+j*.528,.33,.093,h,.263,['71291c','233738','ad7239','374e32','614032','702b25'][Math.floor(rnd(i,j+55)*6)],leather);
    for(const y of [.052,.10])b.box(x,.24+y+j*.528,.466,.088,.009,.007,GOLD,brass);
   }
  }
 });
 b.local([-4.789,0,.107],1.205,()=>sofa(b,1));
 b.box(-5.86,.34,1.722,.87,.68,.891,WALNUT,wood,.02);
 b.box(-5.86,.732,1.722,.98,.12,.975,CEDAR,wood,.01);
 b.turnWood([-5.86,.795,1.72],[[.21,0],[.24,.042],[.111,.086],[.13,.28],[.05,.52],[.07,.623]],GOLD,brass);
 b.turnWood([-5.86,1.24,1.72],[[.346,0],[.214,.413],[.212,.422]],'f9bc73',bulb,[0,1,0],32);
 b.light([-5.81,1.387,1.742],1.57,3.78);b.glow([-5.81,1.39,1.742],.93,.35);
 for(let i=0;i<4;i++)b.box(-5.96+i*.545,.52,4.24,.533,1.038,.705,i%2?OAK:WALNUT,post,.012);
 b.box(-5.136,1.07,4.268,2.469,.148,.827,CEDAR,wood,.014);
 lantern(b,-5.68,1.15,4.125);
}
function kitchen(b){
 for(let j=0;j<4;j++){
  const x=3.234+.924*j;
  b.box(x,.501,-4.151,.916,.998,.791,'34483f',post,.021);
  for(const s of [-1,1]){
   b.box(x+s*.216,.492,-3.728,.413,.801,.093,'536051',post,.013);
   b.box(x+s*.216,.492,-3.671,.314,.683,.026,'404d41',post);
   b.ball([x+s*.097,.766,-3.627],.038,GOLD,brass);
  }
 }
 b.box(4.615,1.016,-4.164,3.782,.131,.907,'927764',rock,.029);
 b.box(3.162,.567,-3.652,.84,.933,.202,IRON,iron,.028);
 b.box(3.162,.512,-3.544,.645,.549,.083,DARK,iron,.019);
 b.rod([2.875,.855,-3.482],[3.463,.855,-3.482],.031,GOLD,brass);
 b.rod([2.74,2.689,-4.304],[4.009,2.689,-4.304],.032,GOLD,brass);
 for(let i=0;i<3;i++){
  const x=2.94+i*.384;
  b.rod([x,2.071,-4.255],[x,2.671,-4.255],.023,IRON,iron);
  b.ring([x,2.673,-4.281],.048,.01,GOLD,brass,[1,0,0]);
  b.rod([x,2.086,-4.357],[x,2.086,-4.21],.17,'b05a28',brass,.147,18);
 }
 vessel(b,[3.198,1.084,-4.1],.226,.31,'ac572c',brass);
 for(let i=0;i<4;i++){
  vessel(b,[3.716+.189*i,1.083,-4.231],.087,.286-.022*i,i%2?IVORY:'824d27');
  b.rod([3.716+.189*i,1.36-.022*i,-4.231],[3.716+.189*i,1.39-.022*i,-4.231],.086,OAK);
 }
 b.box(5.111,1.089,-4.082,1.023,.081,.574,IVORY,0,.029);
 b.box(5.111,1.132,-4.082,.933,.012,.484,'555048',iron);
 b.cord([[5.105,1.121,-4.336],[5.105,1.42,-4.336],[5.105,1.511,-4.294],[5.105,1.511,-4.191],[5.105,1.434,-4.072]],.034,GOLD,brass);
 lantern(b,6.06,1.091,-4.064,.858);
 // Long table with bread, apples, dishes, wine and four ladder-back chairs.
 b.local([4.89,0,-.38],0,()=>{
  for(const i of [-1,1])for(const j of [-1,1]){
   b.box(i*.551,.462,j*.974,.106,.923,.105,WALNUT,post,.011);
   b.local([i*1.04,0,j*.683],-i*PI/2,()=>{
    for(const k of [-1,1])for(const l of [-1,1])b.box(.236*k,l===-1?.652:.27,l*.248,.073,l===-1?1.304:.535,.072,CEDAR,post);
    b.box(0,.537,0,.604,.112,.624,WALNUT,wood,.012);
    for(const y of [.845,1.071,1.242])b.box(0,y,-.25,.508,.121,.067,CEDAR,wood,.012);
    b.soft([0,.621,.02],[.556,.124,.515],'a54838',plaid,.529);
   });
  }
  b.box(0,.912,0,1.472,.125,2.513,CEDAR,wood,.017);
  b.box(0,.987,0,.375,.019,2.525,'9a3c28',plaid);
  for(const i of [-1,1])for(const j of [-1,1]){
   b.turnWood([i*.464,.977,j*.644],[[.134,0],[.215,.039],[.214,.054],[.14,.031],[0,.031]],IVORY,0,[0,1,0],18);
   vessel(b,[i*.339,.976,j*.264],.07,.17,'e6d9b9');
  }
  vessel(b,[0,.991,0],.247,.154,'924c28',wood);
  for(let j=0;j<8;j++)b.ball([.13*cos(j),1.137+.096*rnd(j),.119*sin(j)],.084,j%2?'af1915':'b3822d',leather);
  for(const j of [-1,1])candle(b,0,1.012,j*.829,.228);
 });
}
function entrance(b){
 for(const side of [-1,1]){
  for(let i=0;i<3;i++)b.box(side*(i+.5)*.312,1.28,-.132,.303,2.56,.131,CEDAR,post);
  for(const y of [.237,1.447,2.312])b.box(side*.461,y,-.067,.916,.14,.179,WALNUT,wood);
  b.box(side*.459,1.883,.028,.572,.583,.081,'754531',wood,.023);
  b.ball([side*.14,1.04,.089],.074,GOLD,brass);
  b.box(side*1.238,1.565,.148,.285,.094,.408,WALNUT);
  lantern(b,side*1.238,1.622,.22,.64);
 }
 b.box(2.517,.464,.321,2.312,.15,.718,CEDAR,wood,.017);
 for(const s of [-1,1])b.box(2.517+s*.914,.209,.336,.116,.419,.496,WALNUT,post);
 b.box(2.517,2.173,.142,2.334,.191,.119,CEDAR);
 for(let i=0;i<5;i++){
  const x=1.583+i*.464;
  b.rod([x,2.173,.171],[x,2.25,.343],.037,GOLD,brass);
  if(i%2===0)b.soft([x,1.589,.311],[.416,1.059,.285],['354639','932b21','ac7530'][i/2],wool,.46);
 }
 for(const y of [.13,1.147])b.box(-2.365,y,.232,2.12,.132,.272,OAK);
 for(const s of [-1,1])b.box(-2.365+s*1.026,.572,.217,.113,1.142,.295,WALNUT,post);
 firewood(b,-5.35,0,.72,6,10);
 b.box(-5.353,1.117,.417,2.114,.084,.782,CEDAR);
}
function tabby(b){
 // Body curled to meet the striped tail. The head rests on the paws.
 b.ball([.078,.198,0],[.404,.196,.291],'c88041',18,26);
 for(const s of [-1,1]){
  b.ball([-.316+s*.061,.067,.238],[.091,.05,.074],IVORY,18);
  b.rod([-.226+s*.094,.319,.159],[-.226+s*.128,.473,.132],.075,'b46b36',18,.005);
 }
 b.ball([-.249,.227,.154],[.184,.161,.174],'d78c4c',18,18);
 for(const s of [-1,1]){
  b.ball([-.253+.042*s,.197,.307],[.059,.044,.04],IVORY,18);
  b.cord([[-.25+s*.098,.248,.296],[-.25+s*.067,.24,.314],[-.25+s*.032,.251,.319]],.005,DARK,0);
  for(let k=0;k<3;k++)b.rod([-.241+s*.058,.203-.009*k,.347],[-.247+s*.203,.224-.027*k,.345],.0017,IVORY,0,.001,4);
 }
 b.ball([-.254,.219,.347],[.026,.014,.015],'5e3326',0);
 const path=Array.from({length:23},(_,i)=>[.433*cos(i*.116),.066,.316*sin(i*.116)]);
 b.mesh(new Sculpt().rope(path,.056,null,{paint:t=>t>.89?hex(IVORY):hex(Math.floor(t*13)%2?'c77937':'894523')}),18);
}
function kit(b,ski){
 for(const i of ski?[-1,1]:[0]){
  const w=ski?.137:.333,h=ski?1.84:1.63,x=i*.113;
  b.soft([x,.14+h*.5,0],[w,h,.034],ski?'e9d2a5':'285451',leather,.231,(p,d)=>[p[0]+.078*d[1],p[1],p[2]-.092*d[1]+.074*d[1]**12]);
  for(const j of [-1,1]){
   b.box(x+.033*j,h*.5+.147+j*.281,.066-.026*j,w*.88,.172,.114,IRON,iron,.017);
   b.box(x+.033*j,h*.5+.147+j*.281,.124-.026*j,w*.913,.041,.042,GOLD,brass);
  }
 }
}

function grounds(b){
 b.box(0,-.77,0,82,.54,80,WHITE,snow);
 b.box(0,-.348,0,13.61,.532,9.71,'8f8174',masonry);
 for(let i=0;i<3;i++)b.box(0,-.11-i*.15,4.817+i*.295,2.47+.29*i,.187,.351,'8c7967',rock,.03);
 for(let i=0;i<7;i++)for(let j=-1;j<=1;j++)b.box(j*.627,-.484,5.628+i*.445,.62,.076,.438,tint('8a796b',.77+.3*rnd(i,j)),rock,.036);
 for(const side of [-1,1]){
  b.box(side*3.87,.646,4.72,5.66,1.51,.343,'875533',wood);
  b.box(side*3.87,1.45,4.72,5.86,.194,.491,WHITE,snow,.071);
  for(let i=0;i<2;i++){
   const x=side*(2.3+i*2.88);
   b.box(x,.797,4.912,1.862,1.042,.069,'ffb464',19);
   b.box(x,.208,4.986,2.039,.126,.346,CEDAR,wood,.014);
   b.box(x,.295,5.083,2.015,.079,.176,WHITE,snow,.036);
   for(const i of [-1,1])b.box(x+i*1.026,.664,4.915,.119,1.382,.142,WALNUT,post);
   for(let k=-2;k<=2;k++)b.box(x+k*.469,.797,4.974,.057,1.235,.106,WALNUT,post);
   for(const y of [.274,.837,1.32])b.box(x,y,4.97,1.96,.074,.094,WALNUT);
   b.glow([x,.806,5.04],1.82,.172);
  }
  b.box(side*1.121,1.007,4.983,.317,.094,.277,WALNUT);
  lantern(b,side*1.121,1.053,4.991,.707,false);
  b.local([side*1.18,0,4.72],side>0?1.1:-1.1,()=>{
   b.box(0,.829,0,.906,1.713,.105,OAK,post);
   for(const y of [.231,1.431])b.box(0,y,.014,.921,.114,.152,WALNUT);
  });
  firewood(b,side*2.32,-.479,5.447,5,10);
  for(let k=0;k<3;k++){
   const z=5.571+k*2.741,x=side*1.274;
   b.box(x,-.082,z,.165,.832,.175,WALNUT,post);lantern(b,x,.33,z,.881);
  }
  for(let i=0;i<22;i++){
   const x=side*(1.7+rnd(i,33)*9);
   b.ball([x,-.539,8.23+(i%2)*2.99],[.55,.34,.492],'605d60',rock,8);
   b.ball([x,-.334,8.23+(i%2)*2.99],[.529,.257,.485],WHITE,snow,8);
  }
 }
 b.box(0,-.445,9.691,47,.045,3.14,'1b344a',water);
 for(let i=0;i<15;i++)b.box(0,-.327,8.18+.24*i,2.456,.136,.232,CEDAR);
 for(const s of [-1,1]){
  b.rod([s*1.18,.344,8.13],[s*1.18,.344,11.36],.082,WALNUT,wood);
  b.rod([s*1.18,.401,8.13],[s*1.18,.401,11.36],.049,WHITE,snow);
 }
 // Slatted sled with curled steel runners, left beside the trail.
 b.local([-3.552,-.456,6.83],-.62,()=>{
  for(const s of [-1,1]){
   b.cord([[s*.281,.03,-.742],[s*.281,.03,.59],[s*.281,.083,.754],[s*.281,.207,.801],[s*.281,.293,.741]],.031,'952e29',iron);
   for(const k of [-1,1])b.box(s*.267,.186,k*.49,.062,.31,.082,CEDAR,post);
  }
  for(let i=-2;i<=2;i++)b.box(i*.125,.337,0,.111,.061,1.427,CEDAR,wood,.01);
 });
 b.local([4.193,-.509,6.71],-.4,()=>{
  b.ball([0,.48,0],.57,WHITE,snow,16);b.ball([0,1.257,0],.376,WHITE,snow,14);
  b.ring([0,.934,0],.266,.069,'af2121',plaid);
  for(const i of [-1,1])b.ball([i*.122,1.33,.336],.037,IRON,iron);
  b.rod([0,1.215,.349],[0,1.195,.61],.062,'f76c21',0,.002);
  b.turnWood([0,1.541,0],[[.444,0],[.44,.07],[.26,.071],[.237,.39],[0,.39]],IRON,iron);
 });
 // Forest and mountain skyline encircle the house in every direction.
 for(let i=0;i<64;i++){
  const a=TAU*i/64,r=23+9*rnd(i),h=6+rnd(i,3)*11;
  b.turnWood([r*cos(a),-1,r*sin(a)],[[6,0],[4,h*.4],[2,h*.81],[0,h]],'9db0ce',snow,[0,1,0],6);
 }
 const pines=[0,1,2,3,4,5].map(i=>spruce(i,true));
 for(let i=0;i<97;i++){
  const a=TAU*i*.381966,r=8.881+rnd(i,74)*10.8,x=r*cos(a),z=r*sin(a);
  if(z>4&&Math.abs(x)<9.36)continue;
  const scale=1.025+rnd(i,88)*.94;
  const s=new Sculpt();s.place(pines[i%6],[x,-.551,z],i*1.731,scale);
  b.mesh(s,20);
 }
 // The stack projects above the back wall and carries its own snow cap.
 b.box(0,5.406,-4.166,2.212,.172,1.145,'5c4538',rock,.044);
 b.box(0,5.533,-4.166,2.26,.147,1.221,WHITE,snow,.07);
 for(const x of [-.47,.47])b.turnWood([x,5.496,-4.14],[[.204,0],[.176,.206],[.201,.23],[.201,.302],[.135,.302],[.135,.196],[0,.184]],IRON,iron);
}
function canopy(b){
 for(const side of [-1,1]){
  // Continuous sheathing behind the staggered boards. Each sheet
  // spans the full eave and meets its opposite exactly at the ridge.
  b.mesh(new Sculpt().surface(1,1,(u,v)=>({
   p:[side*u*6.84,3.696+.29*(6.64-u*6.84),9.99*(v-.5)],out:[-side*.29,-1,0],c:hex(DARK)
  }),{wrap:false}),wood);
  for(let k=0;k<13;k++)b.box(side*(.222+k*.52),3.619+.29*(6.64-.222-k*.52),0,.513,.083,9.62,tint(OAK,.613+.244*rnd(k,5)));
 }
 for(let j=-2;j<=2;j++){
  b.box(0,3.474,j*2.121,13.276,.243,.225,WALNUT,wood,.026);
  for(const s of [-1,1]){
   b.rod([0,5.344,j*2.121],[6.47*s,3.49,j*2.121],.133,WALNUT,wood,.141,8);
   b.rod([s*4.877,3.431,j*2.121],[s*6.518,2.341,j*2.121],.117,WALNUT,wood,.131,8);
   b.rod([s*2.38,3.518,j*2.121],[0,5.247,j*2.121],.095,WALNUT,wood,.087,8);
  }
  b.box(0,4.472,j*2.121,.186,1.822,.192,CEDAR,post);
 }
 for(const j of [-1,1])for(let k=0;k<12;k++)b.box(0,3.793+k*.159,j*4.648,13.38-k*1.076,.166,.144,OAK);
 b.box(0,5.434,0,.28,.295,9.644,DARK,wood);
 b.ring([0,3.091,-.517],1.07,.041,IRON,iron);
 for(let j=0;j<12;j++){
  const a=j*TAU/12,u=1.068*cos(a),v=-.517+1.068*sin(a);
  if(j%3===0)b.rod([0,4.73,-.517],[u,3.094,v],.016,IRON,iron);
  candle(b,u,3.085,v,.157);
 }
 b.light([0,2.954,-.506],1.921,5.96);
}

export function createLodge(){
 const b=new Workshop(),parts={};
 // Shared walls and contents. A small gap between boards catches light.
 b.box(0,-.077,0,13.36,.156,9.36,'ad7952',floor);
 b.box(0,.01,TABLE_Z,5.64,.042,4.917,'b53924',rug,.014);
 for(let k=-53;k<=53;k++)for(const s of [-1,1])b.rod([k*.046,.031,TABLE_Z+s*2.437],[k*.046,.032,TABLE_Z+s*(2.512+.031*rnd(k,s))],.010,IVORY,wool,.012,4);
 b.local([0,0,-WALL_Z],0,()=>wall(b,WALL_X*2,[[-5.18,2.124],[5.211,2.151]]));
 for(const s of [-1,1]){
  b.local([s*WALL_X,0,0],-s*PI/2,()=>wall(b,WALL_Z*2,s===1?[[-2.78,2.56],[.229,2.911]]:[[2.733,2.605]]));
  b.local([s*WALL_X,0,0],-s*PI/2,()=>garland(b,t=>[(t-.5)*8.788,3.377-.239*Math.abs(sin(t*PI*3)),.291],70,false));
 }
 // Concealed hooks keep the strands clear of the chimney.
 for(const s of [-1,1])garland(b,t=>[s*(1.48+t*4.975),3.41-.346*sin(t*PI),-4.211],43,false);
 hearth(b);tree(b);
 for(const x of SOFAS)b.local([x,0,-.50],-Math.sign(x)*PI/2,()=>sofa(b,3,x<0));
 // A low tartan footstool supports the seated rider's boots.
 const [sx,sz,sw,sd]=FOOTSTOOL;
 b.box(sx,.076,sz,2*sw-.035,.09,2*sd-.035,WALNUT,wood,.02);
 b.soft([sx,.145,sz],[2*sw,.078,2*sd],'853226',plaid,.35);
 lowTable(b);sleepingNook(b);kitchen(b);
 b.soft([1.63,.167,-2.83],[1.196,.33,.869],'e6c291',wool,.613);
 b.light([4.91,2.18,-.286],1.364,4.751);
 b.light([-4.971,2.488,-2.725],.917,3.745);
 parts.interior=b.take();
 b.local([0,0,WALL_Z],PI,()=>{wall(b,WALL_X*2,[[-4.938,1.831],[0,1.94,0,2.587],[4.7,2.077]]);entrance(b)});
 parts.front=b.take();
 canopy(b);parts.roof=b.take();
 tabby(b);parts.cat=b.take();
 kit(b,false);parts.board=b.take();kit(b,true);parts.ski=b.take();
 grounds(b);parts.ground=b.take();
 return {parts,lights:b.lights,halos:b.halos};
}
