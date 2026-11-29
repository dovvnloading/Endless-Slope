// Soft, rounded forms. Every surface is a smooth grid whose normals are taken
// from its own shape, so nothing built here reads as a block or a facet.
// Output matches the renderer's vertex layout: position, normal, colour.
import {norm,cross,sub} from './math.js';

const TAU=Math.PI*2;
export const hex=h=>[parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255];
const tone=c=>typeof c==='string'?hex(c):c;
const power=(c,e)=>Math.sign(c)*Math.pow(Math.abs(c),e);
export const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*Math.min(1,Math.max(0,t)));
export const ease=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};

export class Sculpt{
 constructor(){this.data=[]}
 // The one primitive: a grid of points. `at(u,v,i,j)` returns {p, out, c},
 // where `out` is any direction pointing away from the inside. Normals are
 // measured from neighbouring points, so warped shapes stay smooth.
 surface(nu,nv,at,{wrap=true}={}){
  const P=[];
  for(let j=0;j<=nv;j++){const row=[];for(let i=0;i<=nu;i++)row.push(at(i/nu,j/nv,i,j));P.push(row)}
  const N=P.map((row,j)=>row.map((v,i)=>{
   const l=wrap?(i-1+nu)%nu:Math.max(i-1,0),r=wrap?(i+1)%nu:Math.min(i+1,nu);
   const n=cross(sub(P[j][r].p,P[j][l].p),sub(P[Math.min(j+1,nv)][i].p,P[Math.max(j-1,0)][i].p)),length=Math.hypot(...n),out=v.out||[0,1,0];
   if(length<1e-9)return norm(out);
   return (n[0]*out[0]+n[1]*out[1]+n[2]*out[2]<0?n.map(x=>-x/length):n.map(x=>x/length));
  }));
  const put=(j,i)=>this.data.push(...P[j][i].p,...N[j][i],...P[j][i].c);
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){put(j,i);put(j+1,i+1);put(j,i+1);put(j,i);put(j+1,i);put(j+1,i+1)}
  return this;
 }
 // An ellipsoid: snowballs, heads, pebbles, cushions.
 ball(centre,radius,colour,{around=14,up=9,warp,paint}={}){
  const r=typeof radius==='number'?[radius,radius,radius]:radius;
  return this.surface(around,up,(u,v)=>{
   const a=u*TAU,t=v*Math.PI,d=[Math.sin(t)*Math.cos(a),-Math.cos(t),Math.sin(t)*Math.sin(a)];
   let p=d.map((x,k)=>centre[k]+x*r[k]);if(warp)p=warp(p,d);
   return {p,out:d.map((x,k)=>x/r[k]),c:paint?paint(p,d):tone(colour)};
  });
 }
 // A box with every edge and corner rounded off. `soft` runs from nearly
 // square (0.15) to fully round (1).
 block(centre,size,colour,{soft=.35,around=20,up=12,warp,paint}={}){
  const s=size.map(v=>v/2);
  return this.surface(around,up,(u,v)=>{
   const a=u*TAU,t=(v-.5)*Math.PI,ct=Math.cos(t),st=Math.sin(t);
   const d=[power(ct,soft)*power(Math.cos(a),soft),power(st,soft),power(ct,soft)*power(Math.sin(a),soft)];
   let p=d.map((x,k)=>centre[k]+x*s[k]);if(warp)p=warp(p,d);
   return {p,out:[ct*Math.cos(a)/s[0],st/s[1],ct*Math.sin(a)/s[2]],c:paint?paint(p,d):tone(colour)};
  });
 }
 // Revolve a profile of [radius, height] pairs, listed from the bottom up,
 // around an axis. `shape(angle,row)` may return a radius scale or
 // [scale, lift] to scallop a rim or droop a bough.
 lathe(profile,colour,{base=[0,0,0],axis=[0,1,0],around=14,shape,warp,paint}={}){
  const y=norm(axis),x=norm(cross(Math.abs(y[1])>.9?[1,0,0]:[0,1,0],y)),z=cross(x,y),rows=profile.length-1;
  return this.surface(around,rows,(u,v,i,j)=>{
   const angle=u*TAU,[radius,height]=profile[j],k=shape?shape(angle,j,v):1,scale=Array.isArray(k)?k[0]:k,lift=Array.isArray(k)?k[1]:0;
   const a=profile[Math.max(j-1,0)],b=profile[Math.min(j+1,rows)],dr=b[0]-a[0],dh=b[1]-a[1],ca=Math.cos(angle),sa=Math.sin(angle);
   let p=[0,1,2].map(q=>base[q]+(x[q]*ca+z[q]*sa)*radius*scale+y[q]*(height+lift));if(warp)p=warp(p,angle,v);
   const out=[0,1,2].map(q=>(x[q]*ca+z[q]*sa)*dh-y[q]*dr);
   return {p,out:Math.hypot(...out)<1e-9?y.map(q=>q*(j?1:-1)):out,c:paint?paint(p,v,angle,j):tone(colour)};
  });
 }
 // A rounded limb between two points, with its own radius at each end.
 limb(from,to,r0,r1=r0,colour,{around=10,paint}={}){
  const length=Math.hypot(...sub(to,from)),profile=[];
  for(let i=0;i<=3;i++){const t=(i/3-1)*Math.PI/2;profile.push([r0*Math.cos(t),r0*Math.sin(t)])}
  for(let i=0;i<=3;i++){const t=i/3*Math.PI/2;profile.push([r1*Math.cos(t),length+r1*Math.sin(t)])}
  return this.lathe(profile,colour,{base:from,axis:sub(to,from),around,paint});
 }
 // A ring: wreaths, scarves, cuffs, the rim of a mug.
 ring(centre,radius,thickness,colour,{axis=[0,1,0],around=18,across=8,squash=1,paint}={}){
  const y=norm(axis),x=norm(cross(Math.abs(y[1])>.9?[1,0,0]:[0,1,0],y)),z=cross(x,y);
  return this.surface(around,across,(u,v)=>{
   const a=u*TAU,b=v*TAU,spoke=[0,1,2].map(q=>x[q]*Math.cos(a)+z[q]*Math.sin(a));
   const out=[0,1,2].map(q=>spoke[q]*Math.cos(b)+y[q]*Math.sin(b)*squash),p=[0,1,2].map(q=>centre[q]+spoke[q]*radius+out[q]*thickness);
   return {p,out,c:paint?paint(p,a,b):tone(colour)};
  });
 }
 // A soft rope through a list of points: a tail, a scarf end, a garland.
 rope(points,radius,colour,{around=8,paint}={}){
  const last=points.length-1;
  return this.surface(around,last,(u,v,i,j)=>{
   const tangent=norm(sub(points[Math.min(j+1,last)],points[Math.max(j-1,0)])),side=norm(cross(Math.abs(tangent[1])>.9?[1,0,0]:[0,1,0],tangent)),over=cross(tangent,side);
   const a=u*TAU,r=typeof radius==='function'?radius(j/last):radius,out=[0,1,2].map(q=>side[q]*Math.cos(a)+over[q]*Math.sin(a));
   return {p:points[j].map((c,q)=>c+out[q]*r),out,c:paint?paint(j/last,a):tone(colour)};
  });
 }
 // Place another finished mesh, turned about the vertical and scaled.
 place(mesh,[x,y,z],yaw=0,scale=1){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for(let i=0;i<mesh.length;i+=9)this.data.push((mesh[i]*c+mesh[i+2]*s)*scale+x,mesh[i+1]*scale+y,(-mesh[i]*s+mesh[i+2]*c)*scale+z,mesh[i+3]*c+mesh[i+5]*s,mesh[i+4],-mesh[i+3]*s+mesh[i+5]*c,mesh[i+6],mesh[i+7],mesh[i+8]);
  return this;
 }
 finish(){return new Float32Array(this.data)}
}
