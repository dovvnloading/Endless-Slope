// Dense volumes are built only during asset creation. Greedy surface extraction
// removes interior faces and merges coplanar rectangles of the same material.
import {hash,clamp} from './world.js';
const TAU=Math.PI*2;
const PALETTE=['000000','3b584c','2c473e','263b36','52715e','819789','b9d0d7','dae6e9','edf3f1','f9f8f1','69574a','89705b','636f6b','7d8883','969c8d','a8b3ad','59645e','879371','a29472','c6bd9e','5a483c','745d47'];
const color=idx=>{const h=PALETTE[idx];return [parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255]};
class Volume {
 constructor(nx,ny,nz,step){this.d=[nx,ny,nz];this.step=step;this.data=new Uint8Array(nx*ny*nz);this.origin=[-nx*step/2,0,-nz*step/2]}
 get(x,y,z){const [nx,ny,nz]=this.d;return x<0||y<0||z<0||x>=nx||y>=ny||z>=nz?0:this.data[x+nx*(z+nz*y)]}
 set(x,y,z,c){const [nx,ny,nz]=this.d;if(x>=0&&y>=0&&z>=0&&x<nx&&y<ny&&z<nz)this.data[x+nx*(z+nz*y)]=c}
 each(fn){const [nx,ny,nz]=this.d,s=this.step,o=this.origin;for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++)fn(x,y,z,o[0]+(x+.5)*s,(y+.5)*s,o[2]+(z+.5)*s)}
 mesh(){
  const out=[],d=this.d,s=this.step,o=this.origin,at=p=>this.get(...p);
  const emit=(p,n,c)=>out.push(p[0]*s+o[0],p[1]*s,p[2]*s+o[2],...n,...c);
  for(let axis=0;axis<3;axis++){
   const u=(axis+1)%3,v=(axis+2)%3,mask=new Int16Array(d[u]*d[v]),p=[0,0,0];
   for(let k=0;k<=d[axis];k++){
    for(let j=0;j<d[v];j++)for(let i=0;i<d[u];i++){
     p[axis]=k-1;p[u]=i;p[v]=j;const a=at(p);p[axis]=k;const b=at(p);
     mask[i+j*d[u]]=a&&!b?a:!a&&b?-b:0;
    }
    for(let j=0;j<d[v];j++)for(let i=0;i<d[u];){
     const m=mask[i+j*d[u]];if(!m){i++;continue}
     let w=1;while(i+w<d[u]&&mask[i+w+j*d[u]]===m)w++;
     let h=1;outer:for(;j+h<d[v];h++)for(let t=0;t<w;t++)if(mask[i+t+(j+h)*d[u]]!==m)break outer;
     const a=[0,0,0],b=[0,0,0],c=[0,0,0],e=[0,0,0],n=[0,0,0];a[axis]=b[axis]=c[axis]=e[axis]=k;a[u]=e[u]=i;b[u]=c[u]=i+w;a[v]=b[v]=j;c[v]=e[v]=j+h;n[axis]=Math.sign(m);
     const rgb=color(Math.abs(m));for(const q of m>0?[a,b,c,a,c,e]:[a,e,c,a,c,b])emit(q,n,rgb);
     for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)mask[i+xx+(j+yy)*d[u]]=0;i+=w;
    }
   }
  }
  return new Float32Array(out);
 }
}
// Sculpted radial meshes for exposed alpine scenery. The remaining small
// props retain greedy voxel meshes. Rings share positions across sectors,
// so foliage and rock silhouettes have no cracks or axis-aligned stair steps.
function radial(out,rings,segments,shape,material){
 const rows=rings.map(([r,y],j)=>Array.from({length:segments},(_,i)=>shape(r,y,i*TAU/segments,j,i)));
 const tri=(a,b,c,col)=>{
  const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;
  const normal=n.map(x=>x/l);
  for(const p of [a,b,c])out.push(...p,...normal,...col);
 };
 for(let j=0;j<rows.length-1;j++)for(let i=0;i<segments;i++){
  const k=(i+1)%segments,a=rows[j][i],b=rows[j+1][i],c=rows[j+1][k],d=rows[j][k],col=material(j,i);
  tri(a,b,c,col);tri(a,c,d,col);
 }
}
const tinted=(hex,variation)=>color(hex).map(v=>clamp(v*variation,0,1));
export function spruce(variant,lod=false){
 const seed=371+variant*19,h=4.25+variant*.29,rad=1.38+(variant%3)*.20,out=[];
 const per=lod?2:3,tiers=lod?6:9,bend=y=>.09*Math.sin(y*.84+variant);
 radial(out,[[.19,-.10],[.17,.14],[.12,h*.43],[.055,h+.10]],lod?6:9,
  (r,y,a)=>[bend(y)+Math.cos(a)*r,y,Math.sin(a)*r],
  (_,i)=>tinted(i%3===0?11:10,.88+hash(i,variant,seed)*.19));
 for(let t=0;t<tiers;t++){
  const q=t/(tiers-1),y=.72+q*(h-.78),reach=rad*Math.pow(1-q,.77)+.13;
  const boughs=5+(t+variant)%2,sectors=boughs*per;
  const phase=hash(t,variant,seed)*TAU,span=(h-.78)/(tiers-1),thick=span*(.78+.24*(1-q));
  // Each tier is a star of boughs: a long drooping tip between two shoulders.
  // Needles fringe the tier, snow pillows its centre, and the upper face is
  // part of the same mesh, not a floating snow shell.
  const rings=[[.38,-.30],[.94,-.16],[1.0,-.06],[.72,.18],[.36,.48],[.045,.84]];
  radial(out,rings,sectors,(r,dy,a,j,i)=>{
   const tip=i%per===0,angle=a+phase,outer=clamp((r-.3)/.7,0,1);
   const star=1+((tip?1:per===3?.66:.58)-1)*outer*outer*(3-2*outer);
   const radius=reach*r*star*(.95+hash(i,t,seed+12)*.10);
   const droop=tip?-thick*.26*r:thick*.10*r*(hash(i,t,seed+13)-.2);
   const snowLift=j===3||j===4?thick*.08*(.5+hash(i,t,seed+14)):0;
   return [bend(y)+radius*Math.cos(angle),y+dy*thick+droop+snowLift,radius*Math.sin(angle)];
  },(j,i)=>{
   const r=hash(i,t,seed+17),flank=per===2||i%per!==1,laden=hash(Math.floor((i+1)/per)%boughs,t,seed+21)>.42;
   const snow=j>=4||(j===3&&(flank||r>.3))||(j===2&&flank&&laden);
   const mat=snow?(r<.20?7:r<.66?8:9):(j===0?3:j===1?(r>.5?4:1):r>.60?4:r>.25?1:2);
   return tinted(mat,.95+.08*r);
  });
 }
 return new Float32Array(out);
}
export function boulder(variant,lod=false){
 const out=[],seed=899+variant*29,r=variant%3,rx=.87+r*.10,rz=.70+(variant%2)*.15,hy=.73+r*.09;
 const rings=[[.64,-.08],[.94,.12],[1.0,.43],[.81,.81],[.56,1.04],[.12,1.13],[.012,1.15]];
 radial(out,rings,lod?7:12,(radius,y,a,j,i)=>{
  const f=.84+.15*Math.sin(a*3+variant)+.09*Math.cos(a*5+variant)+.12*hash(i,variant,seed);
  const lift=(hash(i,j,seed+8)-.5)*.12*radius;
  return [rx*radius*f*Math.cos(a)+.10*Math.sin(y*3+variant),y*hy+lift,rz*radius*f*Math.sin(a)];
 },(j,i)=>{
  const r=hash(i,j,seed+17),snow=j>=4||(j===3&&hash(i,variant,seed+18)>.22);
  return tinted(snow?(r>.56?8:7):(r>.72?14:r<.32?12:13),.90+r*.13);
 });
 return new Float32Array(out);
}
export function fallenLog(variant){
 const step=.13,vol=new Volume(13,10,38,step),seed=400+variant;vol.each((ix,iy,iz,x,y,z)=>{
  const radius=.29+.04*Math.sin(z*2+variant),d=Math.hypot(x,y-.32),length=2.10;if(Math.abs(z)>length||d>radius)return;
  const end=Math.abs(z)>length-step*1.5;const grain=Math.floor(d/.065)%2;vol.set(ix,iy,iz,end?(grain?19:18):hash(ix+iy,iz,seed)>.65?11:20);
 });
 const caps=[];vol.each((ix,iy,iz,x,y,z)=>{if(vol.get(ix,iy,iz)&&!vol.get(ix,iy+1,iz)&&y>.36&&Math.abs(z)<1.95&&hash(ix,iz,seed+6)>.13)caps.push([ix,iy+1,iz,8])});for(const [x,y,z,c] of caps)vol.set(x,y,z,c);
 return vol.mesh();
}
export function stump(variant){
 const step=.10,vol=new Volume(13,12,13,step),r=.43+variant*.055;
 vol.each((ix,iy,iz,x,y,z)=>{const d=Math.hypot(x,z);let h=.63+.07*Math.sin(Math.atan2(z,x)*5+variant);if(d<r*(1-.22*y)&&y<h)vol.set(ix,iy,iz,y>h-.13?(Math.floor(d/.075)%2?19:18):hash(ix+iy,iz,variant)>.55?21:20)});
 const caps=[];vol.each((ix,iy,iz,x,y,z)=>{if(vol.get(ix,iy,iz)&&!vol.get(ix,iy+1,iz)&&hash(ix,iz,variant+91)>.78)caps.push([ix,iy+1,iz,8])});for(const [x,y,z,c] of caps)vol.set(x,y,z,c);
 return vol.mesh();
}
