// Shared deterministic terrain mesher. This module contains no DOM or WebGL;
// workers transfer its packed Float32Array directly to the rendering thread.
import {CHUNK,HALF,clamp,hash,route,height,biomeBlend,surfaceWeights,noise,smooth,snowLandform} from './world.js';
import {norm} from './math.js';
export function terrainSample(x,z,seed){
 const y=height(x,z,seed),normal=norm([height(x-.25,z,seed)-height(x+.25,z,seed),.5,height(x,z-.25,seed)-height(x,z+.25,seed)]);
 const m=surfaceWeights(x,z,seed),bio=biomeBlend(z),r=hash(Math.floor(x),Math.floor(z),seed+23),distance=Math.abs(x-route(z,seed)),edge=clamp((distance-16)/48,0,1);
 const packed=[.895,.913,.925],powder=[.945,.951,.956],ice=[.675,.767,.838];
 let col=packed.map((v,k)=>v+(powder[k]-v)*m.powder);col=col.map((v,k)=>v+(ice[k]-v)*m.ice);
 const glacier=(bio.a===2?1-bio.t:0)+(bio.b===2?bio.t:0);
 const granite=[.16,.025,.22,.92,.12],rockRegion=granite[bio.a]+(granite[bio.b]-granite[bio.a])*bio.t;
 // Steep shoulders expose granite beneath the snow. Neutral blue-grey rock
 // stays distinct from the more saturated blue used to identify frozen ice.
 const rock=smooth(20,38,distance)*(1-smooth(.78,.97,normal[1]))*rockRegion*(.62+.38*noise(x*.13,z*.08,seed+229))*(1-m.ice);
 const stone=[.43,.465,.47],grain=(r-.5)*.012;
 // Packed crests catch a little more light; scoured hollows read darker.
 // A neutral offset preserves the shader's ice signature.
 const deposition=snowLandform(x,z,seed),snowTone=clamp(deposition*.009,-.025,.025)*(1-m.ice);
 col=col.map((v,k)=>v+grain+snowTone-edge*.025+glacier*(k===2?.013:-.005));
 col=col.map((v,k)=>v+(stone[k]-v)*rock);
 return [x,y,z,...normal,...col];
}
export function terrain(index,seed,step=2){
 const nx=Math.round(HALF*2/step),nz=Math.round(CHUNK/step),z0=index*CHUNK,stride=nx+1,n=(nx+1)*(nz+1);
 const grid=new Float32Array(n*9),dx=HALF*2/nx,dz=CHUNK/nz;
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const x=-HALF+i*dx,z=z0+j*dz;
  grid.set(terrainSample(x,z,seed),(j*stride+i)*9);
 }
 const vertices=new Float32Array(nx*nz*54);let p=0;
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const a=(j*stride+i)*9,b=a+9,d=a+stride*9,c=d+9;
  for(const q of [a,d,c,a,c,b]){vertices.set(grid.subarray(q,q+9),p);p+=9}
 }
 return vertices;
}
