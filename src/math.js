export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
export function lookAt(eye,target,up){
 const z=norm(sub(eye,target)),x=norm(cross(up,z)),y=cross(z,x);
 return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
}
export function ortho(w,h,n,f){return new Float32Array([2/w,0,0,0,0,2/h,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1])}
export function perspective(fov,aspect,n,f){const q=1/Math.tan(fov/2);return new Float32Array([q/aspect,0,0,0,0,q,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0])}
export function mul(a,b){const c=new Float32Array(16);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)c[j*4+i]+=a[k*4+i]*b[j*4+k];return c}
// General 4x4 inverse by cofactors, computed in doubles: depth reconstruction
// multiplies large world coordinates through this matrix.
export function invert(m){
 const [a,b,c,d,e,f,g,h,i,j,k,l,n,o,p,q]=m;
 const s0=a*f-b*e,s1=a*g-c*e,s2=a*h-d*e,s3=b*g-c*f,s4=b*h-d*f,s5=c*h-d*g;
 const t5=k*q-l*p,t4=j*q-l*o,t3=j*p-k*o,t2=i*q-l*n,t1=i*p-k*n,t0=i*o-j*n;
 const det=s0*t5-s1*t4+s2*t3+s3*t2-s4*t1+s5*t0,r=det?1/det:0;
 return new Float32Array([
  (f*t5-g*t4+h*t3)*r,(-b*t5+c*t4-d*t3)*r,(o*s5-p*s4+q*s3)*r,(-j*s5+k*s4-l*s3)*r,
  (-e*t5+g*t2-h*t1)*r,(a*t5-c*t2+d*t1)*r,(-n*s5+p*s2-q*s1)*r,(i*s5-k*s2+l*s1)*r,
  (e*t4-f*t2+h*t0)*r,(-a*t4+b*t2-d*t0)*r,(n*s4-o*s2+q*s0)*r,(-i*s4+j*s2-l*s0)*r,
  (-e*t3+f*t1-g*t0)*r,(a*t3-b*t1+c*t0)*r,(-n*s3+o*s1-p*s0)*r,(i*s3-j*s1+k*s0)*r
 ]);
}
