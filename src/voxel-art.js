// Dense volumes are built only during asset creation. Greedy surface extraction
// removes interior faces and merges coplanar rectangles of the same material.
import {hash,clamp} from './world.js';
const TAU=Math.PI*2;
const PALETTE=['000000','465f4c','384f41','30453a','58705a','7e9080','b8c9c8','dbe4df','ecece1','f1edde','69574a','89705b','636f6b','7d8883','969c8d','a8b3ad','59645e','879371','a29472','c6bd9e','5a483c','745d47'];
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
export function spruce(variant,lod=false){
 const seed=371+variant*19,step=lod?.28:.145,h=4.25+variant*.29,rad=1.38+(variant%3)*.20;
 const nx=Math.ceil((rad*2+.9)/step)|1,ny=Math.ceil((h+.8)/step),vol=new Volume(nx,ny,nx,step);
 const branches=[];
 const rings=lod?7:9;
 for(let j=0;j<rings;j++){
  const t=j/(rings-1),y=.68+t*(h-.96),reach=rad*Math.pow(1-t,.72)+.10;
  const n=lod?5:6+(j%2);let phase=hash(variant,j,seed)*TAU;
  for(let k=0;k<n;k++){
   const angle=phase+k*TAU/n+(hash(j,k,seed+2)-.5)*.34;
   const r=reach*(.78+hash(j,k,seed+4)*.34);
   branches.push({y:y+(hash(j,k,seed+5)-.5)*.25,r,dx:Math.cos(angle),dz:Math.sin(angle),width:(.30+.25*(1-t))*(.88+hash(j,k,seed+6)*.25),droop:.22+.13*(1-t)});
  }
 }
 vol.each((ix,iy,iz,x,y,z)=>{
  let d=Math.hypot(x,z),bend=.10*Math.sin(y*.79+variant),trunk=Math.max(.065,.16*(1-y/h));let mat=0;
  if(y<h+.18&&Math.hypot(x-bend,z)<trunk+step*.3)mat=hash(ix+iz,iy,seed)>.65?11:10;
  if(y>.52&&y<h+.25&&d<Math.max(.16,.44*(1-y/h)))mat=2;
  let best=-1;
  for(const b of branches){
   const along=x*b.dx+z*b.dz,across=-x*b.dz+z*b.dx;
   if(along<-.10||along>b.r+.12)continue;
   const q=clamp(along/b.r,0,1),cy=b.y+b.droop*(1-q)-.13*q*q;
   const taper=(1-q*.77),w=b.width*taper+step*.29,hh=(.16+.15*(1-q))+step*.25;
   const e=(across/w)**2+((y-cy)/hh)**2;
   if(e<1+(hash(ix+iy,iz,seed+3)-.5)*.37){let quality=1-e;if(quality>best){best=quality;const r=hash(ix+iy*11,iz,seed+8);mat=q>.74&&r>.48?4:r>.86?4:r<.28?3:2;}}
  }
  // Small conical leader at the crown.
  if(y>h-.85&&y<h+.12&&d<(.13+(h+.12-y)*.26))mat=hash(ix,iz+iy,seed+12)>.5?1:4;
  if(mat)vol.set(ix,iy,iz,mat);
 });
 const snow=[];
 vol.each((ix,iy,iz,x,y,z)=>{
  const c=vol.get(ix,iy,iz);if(c<1||c>4||vol.get(ix,iy+1,iz))return;
  // Snow collects unevenly on the branch top, not the entire tree.
  const n=.65*hash(Math.floor(x*3.0)+variant*9,Math.floor(z*3.0)+Math.floor(iy/3),seed+14)+.35*hash(ix,iz+iy,seed+15);
  const pack=.74+.14*Math.sin(x*2+z*3+variant);
  if(n<pack){snow.push([ix,iy+1,iz,n<.15?6:n<.42?7:8]);if(!lod&&n<.36&&!vol.get(ix,iy+2,iz))snow.push([ix,iy+2,iz,9])}
 });
 for(const [x,y,z,c] of snow)if(!vol.get(x,y,z))vol.set(x,y,z,c);
 return vol.mesh();
}
export function boulder(variant,lod=false){
 const step=lod?.24:.12,nx=19,ny=14,nz=18,vol=new Volume(nx,ny,nz,step),r=variant%3,seed=899+variant*29;
 const rx=.87+(r*.10),rz=.70+(variant%2)*.15,hy=.73+r*.09;
 vol.each((ix,iy,iz,x,y,z)=>{
  const yy=(y-.33)/hy,xx=(x+.14*Math.sin(y*4+variant))/rx,zz=(z+.10*Math.cos(y*6))/rz;
  const jag=.12*Math.sin(x*9+z*6+variant)+.085*Math.sin(y*13+x*4)+.1*(hash(ix+iy*17,iz,seed)-.5);
  if(xx*xx+zz*zz+yy*yy<1+jag&&y<hy+.32){const strata=Math.sin(y*19+x*3+z*2);vol.set(ix,iy,iz,strata>.52?14:strata<-.46?12:13)}
 });
 const caps=[];vol.each((ix,iy,iz,x,y,z)=>{if(!vol.get(ix,iy,iz)||vol.get(ix,iy+1,iz))return;const v=hash(ix,iz,seed+17);if(v<.79&&y>.36){caps.push([ix,iy+1,iz,v<.20?6:8]);if(v<.32)caps.push([ix,iy+2,iz,9])}});
 for(const [x,y,z,c] of caps)if(!vol.get(x,y,z))vol.set(x,y,z,c);
 return vol.mesh();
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
