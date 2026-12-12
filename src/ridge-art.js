// Alpine shoulders. All strata continue below the snow so the same outcrop
// can sit across several terrain triangles. Local +Z faces the trail.
import {Sculpt,blend,hex} from './sculpt.js';
import {cross,norm,sub} from './math.js';

const snow=hex('f5f9ff'),blueSnow=hex('b9d4ec'),glaze=hex('d7f7ff');
const ice=['15547d','237ea1','43adbd','67cddd','ace9f0'].map(hex);
const granite=['383f52','4f5663','827a76','656771','938e86'].map(hex);
const tint=(c,k)=>c.map(n=>Math.min(1,n*k));

// Independent face normals keep the split planes crisp at a distance.
function face(s,a,b,c){
 const normal=norm(cross(sub(b.p,a.p),sub(c.p,a.p)));
 for(const v of [a,b,c])s.data.push(...v.p,...normal,...v.c);
}

function crag(s,stone,x,z,rx,rz,top,lean,slope,phase){
 const palette=stone?granite:ice;
 // Each ring carries height, width and the material of the exposed seam.
 // The snow overhangs the steep face and turns up into a rounded cornice.
 const rings=stone?
  [[-3.3,1.1,0],[top*.27,1,2],[top*.54,.86,1],[top*.57,.92,3],
   [top*.82,.77,2],[top,.60,4],[top+.06,.68,5],[top+.31,.55,6],[top+.49,.28,6]]:
  [[-3.3,1.09,0],[top*.27,1,1],[top*.64,.92,2],[top*.69,.93,3],
   [top,.80,4],[top+.04,.90,5],[top+.32,.78,6],[top+.5,.40,6]];
 const n=9,points=[];
 for(let i=0;i<n;i++){
  const a=(i+.23*Math.sin(i*7+phase))*Math.PI*2/n;
  const r=.95+.09*Math.sin(phase+i*2.8);
  const dx=Math.sin(a)*rx*r,dz=Math.cos(a)*rz*r;
  const lip=dx*slope+Math.sin(phase+a*3)*.14+.12*Math.cos(a*2);
  const fissure=Math.cos(i*2.3+phase);
  points.push(rings.map(([y,width,band],j)=>{
   const t=Math.max(0,Math.min(1,y/top)),cap=band>=5;
   const split=cap?1:1+.055*Math.sin(j*3.2+phase+i);
   const cx=x+lean*t+dx*width*split;
   const cy=y+lip*t*width+(cap?0:.07*Math.sin(a+j));
   const cz=z+dz*width*split+(cap?.09:0);
   const material=cap?(band===5?blueSnow:snow):palette[band];
   // The vertical blue joints stay legible through the glacier's strata.
   const c=cap?material:blend(tint(material,.97+.09*fissure),palette[0],
    fissure<-.72?(stone?.34:.57):0);
   return {p:[cx,cy,cz],c};
  }));
 }
 const summit={p:[x+lean,top+.56,z+.09],c:snow};
 for(let i=0;i<n;i++){
  const column=points[i],next=points[(i+1)%n];
  for(let j=1;j<rings.length;j++){
   face(s,column[j-1],next[j-1],column[j]);
   face(s,column[j],next[j-1],next[j]);
  }
  face(s,column.at(-1),next.at(-1),summit);
 }
}

function drift(s,x,y,z,w,d,h){
 s.ball([x,y,z],[w,h,d],snow,{around:9,up:4,
  warp:([u,v,t],p)=>[u,v+.10*p[0]+.043*Math.sin(4*p[2]),t],
  paint:(p,n)=>blend(blueSnow,snow,.35+.74*n[1])});
}

function serac(){
 const s=new Sculpt();
 // A transverse break in the ice, splitting the tilted upper slab into
 // narrow fins. Lower blocks bridge the roots but leave the crevasses open.
 for(const spec of [
  [-3.65,-.46,1.47,1.69,4.82,-.36,.51,4],
  [-1.57,-.82,1.42,1.61,7.96,-.72,-.44,3],
  [.18,-.65,1.23,1.71,6.11,.29,.71,7],
  [2.22,-.88,1.37,1.43,7.06,.82,-.34,9],
  [3.98,.04,1.13,1.58,3.82,.32,-.38,1],
  [-2.84,1.12,1.38,1.17,2.75,.27,-.32,8],
  [-.49,1.04,1.35,1.26,4.04,-.42,.56,5],
  [1.64,1.33,1.09,.98,2.08,.27,.39,11],
  [3.03,1.10,.83,.91,3.23,.35,-.45,6]
 ])crag(s,false,...spec);
 drift(s,-1.83,.33,1.70,1.75,.89,.86);
 drift(s,2.54,.15,1.80,1.54,.81,.57);
 return s.finish();
}

function buttress(){
 const s=new Sculpt();
 // An inset gully between the two needles feeds a frozen spillway.
 for(const spec of [
  [-3.76,-.22,1.49,1.94,5.32,-.24,.68,2],
  [-1.91,-.77,1.85,1.70,9.85,.41,.48,8],
  [.38,-.72,1.91,1.58,6.25,-.23,-.06,6],
  [2.39,-.52,1.68,1.87,8.03,.48,-.62,1],
  [3.84,.18,1.35,1.39,4.86,.15,-.25,4],
  [-2.56,.89,1.46,1.31,4.32,.52,-.35,10],
  [2.14,1.23,1.17,1.19,3.39,.23,.54,3]
 ])crag(s,true,...spec);
 // Fluted blue ice runs from a snowy lip to the talus. A second, broken
 // row hangs free of the wall, exposing the dark rock behind the points.
 for(let i=0;i<11;i++){
  const x=-1.08+i*.25,free=i%2===1||i===0||i===10;
  const length=free?1.27+1.56*Math.sin(i*1.19)**2:8.9;
  const w=free?.147:.31;
  s.lathe([[w,0],[w*.94,.37],[w*.83,length*.38],[w*.56,length*.8],[.016,length]],ice[2],{
   around:6,axis:[0,-1,0],base:[x,6.1,free?1.22:.93],
   warp:([u,y,z],a,t)=>[u+.11*t*Math.sin(i),y,z+(free?.1*t:1.37*t*t)+.04*Math.sin(i+t*4)],
   paint:(p,t,a)=>blend(ice[1],glaze,.49+.31*Math.cos(a*2)+.12*Math.sin(i+t*6))
  });
 }
 drift(s,.16,6.08,.74,1.78,.94,.43);
 drift(s,-1.93,5.64,.52,1.29,.68,.25);
 drift(s,2.62,4.65,.83,1.12,.69,.28);
 drift(s,.19,.06,1.64,2.02,1.01,.83);
 return s.finish();
}

export function addRidgeModels(map){
 map.set('serac0',serac());
 map.set('buttress0',buttress());
}
