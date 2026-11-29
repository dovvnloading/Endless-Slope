// Shared deterministic terrain mesher. This module contains no DOM or WebGL;
// workers transfer its packed Float32Array directly to the rendering thread.
import {CHUNK,HALF,clamp,hash,route,height,biome,surfaceWeights} from './world.js';
import {norm} from './math.js';
export function terrain(index,seed,step=2){
 const nx=Math.round(HALF*2/step),nz=Math.round(CHUNK/step),z0=index*CHUNK,stride=nx+1,n=(nx+1)*(nz+1);
 const grid=new Float32Array(n*9),dx=HALF*2/nx,dz=CHUNK/nz;
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const x=-HALF+i*dx,z=z0+j*dz,y=height(x,z,seed),normal=norm([height(x-.25,z,seed)-height(x+.25,z,seed),.5,height(x,z-.25,seed)-height(x,z+.25,seed)]);
  const m=surfaceWeights(x,z,seed),bio=biome(z),r=hash(Math.floor(x),Math.floor(z),seed+23),edge=clamp((Math.abs(x-route(z,seed))-16)/48,0,1);
  const packed=[.879,.895,.865],powder=[.925,.929,.904],ice=[.725,.799,.824];
  let col=packed.map((v,k)=>v+(powder[k]-v)*m.powder);col=col.map((v,k)=>v+(ice[k]-v)*m.ice);
  const noise=(r-.5)*.024;col=col.map((v,k)=>v+noise-edge*.018+(bio===2?(k===2?.013:-.005):0));
  grid.set([x,y,z,...normal,...col],(j*stride+i)*9);
 }
 const vertices=new Float32Array(nx*nz*54);let p=0;
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const a=(j*stride+i)*9,b=a+9,d=a+stride*9,c=d+9;
  for(const q of [a,d,c,a,c,b]){vertices.set(grid.subarray(q,q+9),p);p+=9}
 }
 return vertices;
}
