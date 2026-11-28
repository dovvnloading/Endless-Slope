import {CHUNK,HALF,clamp,hash,route,height,biome,surface} from './world.js';
import {Builder,createModels,rgb} from './assets.js';
import {lookAt,ortho,mul,norm} from './math.js';
import {sceneVert,sceneFrag,depthFrag,pointsVert,pointsFrag,screenVert,screenFrag} from './shaders.js';
const ID=new Float32Array([0,0,0,1,1,0,1,0]);
const SUN=norm([-.83,.68,-.42]);
const QUALITY={low:{h:270,shadow:768,particles:350},medium:{h:360,shadow:1024,particles:850},high:{h:540,shadow:1536,particles:1800},ultra:{h:720,shadow:2048,particles:3000}};
function compile(gl,type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(msg)}return s}
function program(gl,v,f){const p=gl.createProgram(),a=compile(gl,gl.VERTEX_SHADER,v),b=compile(gl,gl.FRAGMENT_SHADER,f);gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);gl.deleteShader(a);gl.deleteShader(b);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));const u={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){let n=gl.getActiveUniform(p,i).name;u[n]=gl.getUniformLocation(p,n)}return {p,u}}
class Mesh{
 constructor(gl,data,instances=ID,dynamic=false){this.gl=gl;this.vao=gl.createVertexArray();this.buf=gl.createBuffer();this.ins=gl.createBuffer();this.count=data.length/9;this.n=instances.length/8;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buf);gl.bufferData(gl.ARRAY_BUFFER,data,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
 for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)}
 gl.bindBuffer(gl.ARRAY_BUFFER,this.ins);gl.bufferData(gl.ARRAY_BUFFER,instances,gl.DYNAMIC_DRAW);
 for(let i=0;i<2;i++){gl.enableVertexAttribArray(3+i);gl.vertexAttribPointer(3+i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(3+i,1)}
 gl.bindVertexArray(null)}
 instances(data){let g=this.gl;this.n=data.length/8;g.bindBuffer(g.ARRAY_BUFFER,this.ins);g.bufferData(g.ARRAY_BUFFER,data,g.DYNAMIC_DRAW)}
 vertices(data){let g=this.gl;this.count=data.length/9;g.bindBuffer(g.ARRAY_BUFFER,this.buf);g.bufferData(g.ARRAY_BUFFER,data,g.DYNAMIC_DRAW)}
 draw(){if(!this.count||!this.n)return;const g=this.gl;g.bindVertexArray(this.vao);g.drawArraysInstanced(g.TRIANGLES,0,this.count,this.n)}
 dispose(){const g=this.gl;g.deleteVertexArray(this.vao);g.deleteBuffer(this.buf);g.deleteBuffer(this.ins)}
}
function terrain(index,seed){
 const b=new Builder(),z0=index*CHUNK;
 function vert(x,z){
  const y=height(x,z,seed),n=norm([height(x-.25,z,seed)-height(x+.25,z,seed),.5,height(x,z-.25,seed)-height(x,z+.25,seed)]);
  const s=surface(x,z,seed),bio=biome(z),r=hash(Math.floor(x),Math.floor(z),seed+23),edge=clamp((Math.abs(x-route(z,seed))-16)/48,0,1);
  let col=s==='ice'?[.77,.81,.82]:s==='powder'?[.91,.91,.875]:[.87,.885,.86];
  const noise=(r-.5)*.026;col=col.map((v,i)=>v+noise-edge*.035+(bio===2?(i===2?.035:-.015):0));
  return [[x,y,z],n,col];
 }
 for(let z=z0;z<z0+CHUNK;z+=2)for(let x=-HALF;x<HALF;x+=2){
  const a=vert(x,z),c=vert(x+2,z+2),d=vert(x,z+2),e=vert(x+2,z);
  for(const v of [a,d,c,a,c,e])b.v(...v)
 }
 return b.finish();
}
function inst(o){return [o.x,o.y,o.z,o.scale,Math.cos(o.rot),Math.sin(o.rot),.91+hash(Math.floor(o.x*10),Math.floor(o.z*10),123)*.16,o.type==='tree'?1:0]}
function makeTexture(g,w,h,internal,format,type,filter){let t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,internal,w,h,0,format,type,null);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,filter);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,filter);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);return t}
export class Renderer{
 constructor(canvas,options={}){
  this.canvas=canvas;this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});if(!this.gl)throw Error('WebGL 2 is required. Enable hardware acceleration or try a recent browser.');
  const g=this.gl;this.scene=program(g,sceneVert,sceneFrag);this.depth=program(g,sceneVert,depthFrag);this.screen=program(g,screenVert,screenFrag);this.points=program(g,pointsVert,pointsFrag);this.modelData=createModels();this.chunkMeshes=new Map();this.modelMeshes=new Map();this.trackMesh=new Mesh(g,new Float32Array(0),ID,true);this.trackStamp=null;this.trackGear=null;this.riderMeshes={board:new Mesh(g,this.modelData.get('board')),ski:new Mesh(g,this.modelData.get('ski'))};
  this.particles=[];this.lastSeed=null;this.frame=0;this.fx=options.fx!==false;this.quality=options.quality||'high';this.camX=null;this.camZ=null;this.canvasWidth=0;this.canvasHeight=0;
  this.emptyVAO=g.createVertexArray();this.pointVAO=g.createVertexArray();this.pointBuf=g.createBuffer();g.bindVertexArray(this.pointVAO);g.bindBuffer(g.ARRAY_BUFFER,this.pointBuf);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,4,g.FLOAT,false,32,0);g.enableVertexAttribArray(1);g.vertexAttribPointer(1,4,g.FLOAT,false,32,16);g.bindVertexArray(null);
  g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);this.resize(true);
 }
 settings(opts){this.fx=opts.fx!==false;const q=QUALITY[opts.quality]?opts.quality:'high';if(q!==this.quality){this.quality=q;this.resize(true)}}
 clearWorld(){for(const m of this.chunkMeshes.values())m.dispose();this.chunkMeshes.clear();for(const m of this.modelMeshes.values())m.dispose();this.modelMeshes.clear();this.particles=[];this.camX=null;this.camZ=null;this.signature=''}
 resize(force=false){
  const g=this.gl,q=QUALITY[this.quality]||QUALITY.high,dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.max(2,Math.round(this.canvas.clientWidth*dpr)),h=Math.max(2,Math.round(this.canvas.clientHeight*dpr));if(!force&&w===this.canvasWidth&&h===this.canvasHeight)return;
  this.canvas.width=w;this.canvas.height=h;this.canvasWidth=w;this.canvasHeight=h;
  const a=w/h;this.h=Math.min(h,q.h);this.w=Math.max(2,Math.round(this.h*a));if(this.w>1440){this.h=Math.round(1440/a);this.w=1440}
  if(this.target){g.deleteFramebuffer(this.target);g.deleteTexture(this.sceneTex);g.deleteRenderbuffer(this.depthBuf);g.deleteFramebuffer(this.shadowFB);g.deleteTexture(this.shadowTex)}
  this.target=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.target);this.sceneTex=makeTexture(g,this.w,this.h,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,g.NEAREST);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.sceneTex,0);
  this.depthBuf=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,this.depthBuf);g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT24,this.w,this.h);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,this.depthBuf);if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Scene framebuffer is incomplete');
  this.shadowSize=q.shadow;this.shadowFB=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.shadowFB);this.shadowTex=makeTexture(g,this.shadowSize,this.shadowSize,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,g.NEAREST);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,this.shadowTex,0);g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer is incomplete');g.bindFramebuffer(g.FRAMEBUFFER,null);
 }
 syncWorld(run){
  if(run.seed!==this.lastSeed){this.clearWorld();this.lastSeed=run.seed}
  const center=Math.floor(run.z/CHUNK),active=[...run.world.chunks.keys()].filter(k=>k>=center-1&&k<=center+2);
  for(const k of active)if(!this.chunkMeshes.has(k))this.chunkMeshes.set(k,new Mesh(this.gl,terrain(k,run.seed)));
  for(const [k,m] of this.chunkMeshes)if(!active.includes(k)){m.dispose();this.chunkMeshes.delete(k)}
  // Rebuild instance lists only when chunks change or a marker is collected.
  const bx=Math.floor(run.x/10)*10+5,bz=Math.floor(run.z/10)*10+5,aspect=this.w/this.h,viewWidth=Math.max(30,(aspect<1?52:43)*aspect*.5+24);
  const signature=active.join(',')+'|'+run.collected.size+'|'+run.seed+'|'+bx+'|'+bz+'|'+this.quality+'|'+Math.round(viewWidth);
  if(signature===this.signature)return;this.signature=signature;
  const groups=new Map();
  for(const k of active)for(const o of run.world.chunks.get(k).items){if(o.type==='marker'&&run.collected.has(o.id))continue;if(Math.abs(o.x-bx)>viewWidth||o.z<bz-43||o.z>bz+72)continue;const far=Math.hypot(o.x-bx,o.z-bz-10)>35||this.quality==='low';const key=o.type==='tree'&&far?'treeLOD'+o.variant:o.type+o.variant;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(...inst(o))}
  for(const [key,data] of groups){let m=this.modelMeshes.get(key);if(!m){m=new Mesh(this.gl,this.modelData.get(key),new Float32Array(data));this.modelMeshes.set(key,m)}else m.instances(new Float32Array(data))}
  for(const [key,m] of this.modelMeshes)if(!groups.has(key)){m.dispose();this.modelMeshes.delete(key)}
 }
 trackData(run){
  const b=new Builder(),t=run.tracks,offsets=run.gear==='ski'?[-.21,.21]:[0],w=run.gear==='ski'?.065:.145;
  const pos=(p,off)=>{const x=p.x+Math.cos(p.h)*off,z=p.z-Math.sin(p.h)*off;return [x,height(x,z,run.seed)+.095,z]};
  for(let i=Math.max(1,t.length-560);i<t.length;i++){let a=t[i-1],c=t[i];if(a.air||c.air)continue;const fade=clamp((t.length-i)/560,0,1),col=[.66+fade*.19,.74+fade*.12,.76+fade*.10],rim=[.93,.94,.91];
   for(const o of offsets){b.quad(pos(a,o-w),pos(a,o+w),pos(c,o+w),pos(c,o-w),[0,1,0],col);b.quad(pos(a,o+w),pos(a,o+w+.055),pos(c,o+w+.055),pos(c,o+w),[0,1,0],rim)}
  }
  this.trackMesh.vertices(b.finish());
 }
 particlesStep(run,dt,active,events){
  let cap=(QUALITY[this.quality]||QUALITY.high).particles,ps=this.particles;
  const spawn=(x,y,z,vx,vy,vz,life,size,kind)=>{if(ps.length<cap)ps.push({x,y,z,vx,vy,vz,life,max:life,size,kind})};
  if(active){
   const steer=Math.abs(run.turn),pow=surface(run.x,run.z,run.seed)==='powder';let count=run.air>0?0:Math.ceil((3+steer*12)*(pow?1.4:1)*dt*60);
   const land=events.includes('land')?65:events.includes('crash')?100:0;count+=land;
   for(let i=0;i<count;i++){let side=Math.sign(run.turn)||((Math.random()>.5)?1:-1),spread=Math.random(),x=run.x+Math.cos(run.heading)*side*(.15+spread*.3),z=run.z-Math.cos(run.heading)*.45;spawn(x,height(x,z,run.seed)+.19,z,side*(1+spread*5)*Math.cos(run.heading)+(Math.random()-.5)*2,1+Math.random()*3.7,-3-Math.random()*3,.45+Math.random()*.85,.045+Math.random()*.105,'powder')}
  }
  for(let i=0;i<Math.ceil(dt*60*2);i++){let x=run.x+(Math.random()-.5)*86,z=run.z+(Math.random()-.3)*75;spawn(x,height(x,z,run.seed)+4+Math.random()*10,z,.8+Math.random()*.5,-.55-Math.random()*.7,.12,5+Math.random()*4,.025+Math.random()*.045,'snow')}
  for(let i=ps.length-1;i>=0;i--){let p=ps[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.kind==='powder'){p.vy-=dt*5.2;p.vx*=Math.exp(-dt*1.9);p.vz*=Math.exp(-dt*1.9)}if(p.life<=0||p.y<height(p.x,p.z,run.seed)+.04){ps[i]=ps[ps.length-1];ps.pop()}}
 }
 render(run,dt=0,active=true,events=[]){
  const g=this.gl;this.resize();this.syncWorld(run);if(this.trackStamp!==run.tracks[run.tracks.length-1]||this.trackGear!==run.gear){this.trackData(run);this.trackStamp=run.tracks[run.tracks.length-1];this.trackGear=run.gear}this.particlesStep(run,dt,active,events);
  if(this.camX===null){this.camX=run.x;this.camZ=run.z}
  const a=1-Math.exp(-Math.max(dt,.001)*5.0);this.camX+=(run.x-this.camX)*a;this.camZ+=(run.z-this.camZ)*a;
  const aspect=this.w/this.h,vh=aspect<1?52:43;const lookZ=this.camZ+8.8,cy=height(this.camX,lookZ,run.seed);
  const target=[this.camX,cy,lookZ],eye=[this.camX,cy+65,lookZ+25];const vp=mul(ortho(vh*aspect,vh,.1,180),lookAt(eye,target,[0,0,-1]));
  const center=[this.camX,cy,lookZ],le=center.map((v,i)=>v+SUN[i]*90),lvp=mul(ortho(138,138,.1,220),lookAt(le,center,[0,1,0]));
  const rider=this.riderMeshes[run.gear]||this.riderMeshes.board;
  rider.instances(new Float32Array([run.x,height(run.x,run.z,run.seed)+run.air+.04,run.z,1.37,Math.cos(run.heading),Math.sin(run.heading),1,0]));
  const setup=(prog,matrix)=>{g.useProgram(prog.p);g.uniformMatrix4fv(prog.u.uVP,false,matrix);if(prog.u.uLightVP)g.uniformMatrix4fv(prog.u.uLightVP,false,lvp);if(prog.u.uLean)g.uniform1f(prog.u.uLean,0);if(prog.u.uTime)g.uniform1f(prog.u.uTime,run.time)};
  const drawScene=(prog,shadow=false)=>{
   if(prog.u.uKind)g.uniform1f(prog.u.uKind,0);for(const m of this.chunkMeshes.values())m.draw();
   if(!shadow){g.uniform1f(prog.u.uKind,2);this.trackMesh.draw()}
   if(prog.u.uKind)g.uniform1f(prog.u.uKind,1);for(const m of this.modelMeshes.values())m.draw();
   if(prog.u.uLean)g.uniform1f(prog.u.uLean,-run.turn*.21);rider.draw();if(prog.u.uLean)g.uniform1f(prog.u.uLean,0);
  };
  // Unbind the previous frame's shadow sampler before writing to its framebuffer.
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,null);g.bindFramebuffer(g.FRAMEBUFFER,this.shadowFB);g.viewport(0,0,this.shadowSize,this.shadowSize);g.enable(g.DEPTH_TEST);g.depthMask(true);g.disable(g.BLEND);g.clear(g.DEPTH_BUFFER_BIT);g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1.2,1.4);setup(this.depth,lvp);drawScene(this.depth,true);g.disable(g.POLYGON_OFFSET_FILL);
  g.bindFramebuffer(g.FRAMEBUFFER,this.target);g.viewport(0,0,this.w,this.h);g.clearColor(.76,.81,.8,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);setup(this.scene,vp);
  const u=this.scene.u;g.uniform3fv(u.uSun,SUN);g.uniform3fv(u.uCamera,eye);g.uniform1f(u.uBiome,biome(run.z));g.uniform1f(u.uAtmosphere,this.fx?(this.quality==='ultra'?1.2:this.quality==='high'?1:0):0);g.uniform2f(u.uShadowTexel,1/this.shadowSize,1/this.shadowSize);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.shadowTex);g.uniform1i(u.uShadow,0);drawScene(this.scene);
  if(this.particles.length){const pts=new Float32Array(this.particles.length*8);let k=0;for(const p of this.particles){let alpha=clamp(p.life/p.max,0,1)*(p.kind==='snow'?.65:.92);pts.set([p.x,p.y,p.z,p.size,1.0,.984,.93,alpha],k);k+=8}
   g.useProgram(this.points.p);g.uniformMatrix4fv(this.points.u.uVP,false,vp);g.uniform1f(this.points.u.uPixelScale,this.h/vh*2.5);g.bindVertexArray(this.pointVAO);g.bindBuffer(g.ARRAY_BUFFER,this.pointBuf);g.bufferData(g.ARRAY_BUFFER,pts,g.DYNAMIC_DRAW);g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);g.depthMask(false);g.drawArrays(g.POINTS,0,this.particles.length);g.depthMask(true);g.disable(g.BLEND)}
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,this.canvasWidth,this.canvasHeight);g.disable(g.DEPTH_TEST);g.useProgram(this.screen.p);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.sceneTex);g.uniform1i(this.screen.u.uScene,0);g.uniform2f(this.screen.u.uSize,this.w,this.h);g.uniform1f(this.screen.u.uFX,this.fx?1:0);g.bindVertexArray(this.emptyVAO);g.drawArrays(g.TRIANGLES,0,3);g.bindVertexArray(null);this.frame++;
 }
 reset(){this.clearWorld();this.signature='';this.lastSeed=null;this.trackStamp=null;this.trackGear=null;this.trackMesh.vertices(new Float32Array(0))}
}
