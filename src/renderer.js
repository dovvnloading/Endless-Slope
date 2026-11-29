import {CHUNK,HALF,clamp,hash,height,surface} from './world.js';
import {createModels} from './assets.js';
import {createRiderParts,poseRider,IDENTITY3} from './rider.js';
import {TrackAtlas,TRACK_SPAN,trackVert,trackFrag} from './tracks.js';
import {lookAt,ortho,mul,norm} from './math.js';
import {weatherAt,TIME_OF_DAY,WEATHER} from './weather.js';
import {terrain} from './terrain.js';
import {planCamera} from './camera.js';
import {landscape,distantTrees,distantPine} from './landscape.js';
export {planCamera} from './camera.js';
import {sceneVert,sceneFrag,depthFrag,pointsVert,pointsFrag,screenVert,screenFrag,bloomFrag,skyFrag} from './shaders.js';
const ID=new Float32Array([0,0,0,1,1,0,1,0]);
const QUALITY={low:{h:270,shadow:768,particles:450,snow:120,snowfall:180,track:512,lod:0,vista:44},medium:{h:420,shadow:1024,particles:1000,snow:220,snowfall:360,track:768,lod:18,vista:58},high:{h:720,shadow:1536,particles:2200,snow:420,snowfall:720,track:1024,lod:25,vista:74},ultra:{h:900,shadow:2048,particles:4200,snow:660,snowfall:1100,track:1280,lod:34,vista:88}};
const wrap=(value,span)=>((value%span)+span)%span;

// A bounded, seeded field is complete on its first frame. It also gives Photo
// Studio real snowfall immediately, without advancing or pre-running the game.
export function snowField(run,weather,camera,quality='high',reduced=false){
 const q=QUALITY[quality]||QUALITY.high,dense=weather.weather==='snow'&&!reduced;
 // Explicit Snow adds legible near/middle layers in the same point draw.
 // Regional weather, flurries, and reduced motion retain their quiet budgets.
 const count=Math.round((dense?q.snowfall:q.snow)*clamp(weather.snow/2.65,0,1)*(reduced?.32:1));
 const data=new Float32Array(count*8),width=camera.snowSpan||HALF*2+26,depth=108;
 const time=run.time*(reduced?.23:1),tint=weather.snowTint;
 for(let i=0;i<count;i++){
  const r=hash(i,17,run.seed),a=hash(i,41,run.seed),b=hash(i,79,run.seed),foreground=i%(dense?8:11)===0;
  const sway=Math.sin(time*.38+r*31.4)*(.30+r*.55);
  const x=camera.lookX-width*.5+wrap(a*width+time*(.25+weather.wind*.40)+sway-camera.lookX,width);
  const z=camera.lookZ-depth*.5+wrap(b*depth+time*weather.wind*.12-camera.lookZ,depth);
  const altitude=.25+wrap(r*21-time*(.56+a*.63),21);
  const size=foreground?(dense?.16+b*.14:.135+b*.075):dense?(i%3===0?.075+a*.045:.032+a*.035):.024+a*.047;
  const alpha=(foreground?(dense?.40:.28):dense?.50+b*.28:.43+b*.30)*Math.min(1,altitude*.6);
  data.set([x,height(x,z,run.seed)+altitude,z,size,...tint,alpha],i*8);
 }
 return data;
}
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
function inst(o){return [o.x,o.y,o.z,o.scale,Math.cos(o.rot),Math.sin(o.rot),.91+hash(Math.floor(o.x*10),Math.floor(o.z*10),123)*.16,o.type==='tree'?1:0]}
function makeTexture(g,w,h,internal,format,type,filter){let t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,internal,w,h,0,format,type,null);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,filter);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,filter);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);return t}
export class Renderer{
 constructor(canvas,options={}){
  this.canvas=canvas;this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});if(!this.gl)throw Error('WebGL 2 is required. Enable hardware acceleration or try a recent browser.');
  const g=this.gl;this.scene=program(g,sceneVert,sceneFrag);this.sky=program(g,screenVert,skyFrag);this.depth=program(g,sceneVert,depthFrag);this.screen=program(g,screenVert,screenFrag);this.bloom=program(g,screenVert,bloomFrag);this.points=program(g,pointsVert,pointsFrag);this.modelData=createModels();for(let v=0;v<6;v++)this.modelData.set('treeVista'+v,distantPine(v));this.chunkMeshes=new Map();this.modelMeshes=new Map();this.trackAtlas=new TrackAtlas(g,program(g,trackVert,trackFrag),makeTexture,(QUALITY[options.quality]||QUALITY.high).track);this.riderMeshes=new Map([...createRiderParts()].map(([key,verts])=>[key,new Mesh(g,verts)]));
  this.particles=[];this.lastSeed=null;this.frame=0;this.fx=options.fx!==false;this.reduced=!!options.reduced;this.atmosphere=null;this.photo=null;this.quality=QUALITY[options.quality]?options.quality:'high';this.cameraState=null;this.currentCamera=null;this.cameraMode=options.camera==='classic'?'classic':'alpine';this.landscapeIndex=null;this.landscapeMesh=null;this.forestMesh=null;this.canvasWidth=0;this.canvasHeight=0;
  this.timeOfDay=TIME_OF_DAY.includes(options.timeOfDay)?options.timeOfDay:'auto';this.weather=WEATHER.includes(options.weather)?options.weather:'auto';this.lens=Number.isFinite(options.lens)?clamp(options.lens,0,1):.7;this.activeLights=[];
  this.emptyVAO=g.createVertexArray();this.pointVAO=g.createVertexArray();this.pointBuf=g.createBuffer();g.bindVertexArray(this.pointVAO);g.bindBuffer(g.ARRAY_BUFFER,this.pointBuf);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,4,g.FLOAT,false,32,0);g.enableVertexAttribArray(1);g.vertexAttribPointer(1,4,g.FLOAT,false,32,16);g.bindVertexArray(null);
  g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);this.resize(true);
 }
 settings(opts){
  if(['alpine','classic'].includes(opts.camera)&&opts.camera!==this.cameraMode){this.cameraMode=opts.camera;this.cameraState=null;this.signature=''}
  if(opts.fx!==undefined)this.fx=opts.fx!==false;if(opts.reduced!==undefined)this.reduced=!!opts.reduced;
  if(TIME_OF_DAY.includes(opts.timeOfDay))this.timeOfDay=opts.timeOfDay;if(WEATHER.includes(opts.weather))this.weather=opts.weather;
  if(Number.isFinite(opts.lens))this.lens=clamp(opts.lens,0,1);
  const q=QUALITY[opts.quality]?opts.quality:this.quality;
  if(q!==this.quality){this.quality=q;this.trackAtlas.resize(QUALITY[q].track);this.resize(true)}
 }
 clearWorld(){for(const m of this.chunkMeshes.values())m.dispose();this.chunkMeshes.clear();for(const m of this.modelMeshes.values())m.dispose();this.modelMeshes.clear();this.particles=[];this.activeLights=[];this.activeCabins=[];this.cameraState=null;this.currentCamera=null;this.landscapeMesh?.dispose();this.forestMesh?.dispose();this.landscapeMesh=null;this.forestMesh=null;this.landscapeIndex=null;this.signature=''}
 resize(force=false){
  const g=this.gl,q=QUALITY[this.quality]||QUALITY.high,dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.max(2,Math.round(this.canvas.clientWidth*dpr)),h=Math.max(2,Math.round(this.canvas.clientHeight*dpr));if(!force&&w===this.canvasWidth&&h===this.canvasHeight)return;
  this.canvas.width=w;this.canvas.height=h;this.canvasWidth=w;this.canvasHeight=h;
  const a=w/h;this.h=Math.min(h,q.h);this.w=Math.max(2,Math.round(this.h*a));const maxWidth=this.quality==='ultra'?1920:1440;if(this.w>maxWidth){this.h=Math.max(2,Math.round(maxWidth/a));this.w=maxWidth}
  if(this.target){g.deleteFramebuffer(this.target);g.deleteTexture(this.sceneTex);g.deleteTexture(this.sceneDepth);for(const b of this.bloomTargets||[]){g.deleteFramebuffer(b.fb);g.deleteTexture(b.tex)}g.deleteFramebuffer(this.shadowFB);g.deleteTexture(this.shadowTex)}
  this.target=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.target);this.sceneTex=makeTexture(g,this.w,this.h,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,g.LINEAR);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.sceneTex,0);
  this.sceneDepth=makeTexture(g,this.w,this.h,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,g.NEAREST);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,this.sceneDepth,0);if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Scene framebuffer is incomplete');
  this.bw=Math.max(2,Math.floor(this.w/2));this.bh=Math.max(2,Math.floor(this.h/2));this.bloomTargets=[];
  for(let i=0;i<2;i++){const fb=g.createFramebuffer(),tex=makeTexture(g,this.bw,this.bh,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,g.LINEAR);g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,tex,0);if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Bloom framebuffer is incomplete');this.bloomTargets.push({fb,tex})}
  this.shadowSize=q.shadow;this.shadowFB=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.shadowFB);this.shadowTex=makeTexture(g,this.shadowSize,this.shadowSize,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,g.NEAREST);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,this.shadowTex,0);g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer is incomplete');g.bindFramebuffer(g.FRAMEBUFFER,null);
 }
 syncWorld(run,camera){
  const center=Math.floor(run.z/CHUNK),alpine=camera.projectionKind==='perspective',active=[...run.world.chunks.keys()].filter(k=>k>=center-(alpine?2:1)&&k<=center+(alpine?3:2)).sort((a,b)=>a-b);
  if(alpine&&this.landscapeIndex!==center){
   const prepared=run.world.stream?.takeLandscape(center);
   const verts=prepared?.mesh||landscape(center,run.seed),trees=prepared?.trees||distantTrees(center,run.seed);
   if(this.landscapeMesh)this.landscapeMesh.vertices(verts);else this.landscapeMesh=new Mesh(this.gl,verts);
   if(this.forestMesh)this.forestMesh.instances(trees);else this.forestMesh=new Mesh(this.gl,distantPine(),trees);
   this.landscapeIndex=center;
  }
  for(const k of active)if(!this.chunkMeshes.has(k)){const c=run.world.chunks.get(k);const data=c.mesh||terrain(k,run.seed,2);this.chunkMeshes.set(k,new Mesh(this.gl,data));c.mesh=null}
  for(const [k,m] of this.chunkMeshes)if(!active.includes(k)){m.dispose();this.chunkMeshes.delete(k)}
  // Rebuild instance lists only when chunks change or a marker is collected.
  const bx=Math.floor(camera.lookX/10)*10+5,bz=Math.floor(camera.lookZ/10)*10+5,viewWidth=alpine?Math.min(HALF*2,camera.halfWidth*2.8+12):camera.halfWidth+24;
  const signature=active.join(',')+'|'+run.collected.size+'|'+run.seed+'|'+bx+'|'+bz+'|'+this.quality+'|'+Math.round(viewWidth)+'|'+camera.projectionKind;
  if(signature===this.signature)return;this.signature=signature;
  // Camera changes remove and restore different chunks/LODs. Canonical draw
  // order keeps equal-depth fragments identical when a frozen view returns.
  this.chunkMeshes=new Map([...this.chunkMeshes].sort(([a],[b])=>a-b));
  const groups=new Map();this.activeCabins=[];this.activeLights=[];
  for(const k of active)for(const o of run.world.chunks.get(k).items){
   if(o.type==='marker'&&run.collected.has(o.id))continue;if(Math.abs(o.x-bx)>viewWidth||o.z<bz-(alpine?154:43)||o.z>bz+72)continue;
   const distance=Math.hypot(o.x-bx,o.z-bz-8),far=distance>QUALITY[this.quality].lod,vista=alpine&&distance>QUALITY[this.quality].vista;
   if(o.type==='cabin')this.activeCabins.push(o);
   if(o.type==='cabin'||o.type==='lantern'){
    const front=o.type==='cabin'?2.25:0;
    this.activeLights.push([o.x+Math.sin(o.rot)*front*o.scale,o.y+1.55*o.scale,o.z+Math.cos(o.rot)*front*o.scale,o.type==='cabin'?1.15:.85]);
   }
   const key=o.type==='tree'&&vista?'treeVista'+o.variant:o.type==='tree'&&far?'treeLOD'+o.variant:o.type+o.variant;
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push(...inst(o));
  }
  for(const [key,data] of groups){let m=this.modelMeshes.get(key);if(!m){m=new Mesh(this.gl,this.modelData.get(key),new Float32Array(data));this.modelMeshes.set(key,m)}else m.instances(new Float32Array(data))}
  for(const [key,m] of this.modelMeshes)if(!groups.has(key)){m.dispose();this.modelMeshes.delete(key)}
  this.modelMeshes=new Map([...this.modelMeshes].sort(([a],[b])=>a<b?-1:a>b?1:0));
 }
 particlesStep(run,dt,active,events,weather){
  let cap=Math.round(QUALITY[this.quality].particles*(this.reduced?.55:1)),ps=this.particles;
  if(ps.length>cap)ps.length=cap;
  const spawn=(x,y,z,vx,vy,vz,life,size,kind)=>{if(ps.length<cap)ps.push({x,y,z,vx,vy,vz,life,max:life,size,kind})};
  if(active&&dt>0){
   const steer=Math.abs(run.edge||run.turn),s=surface(run.x,run.z,run.seed),pow=s==='powder',ice=s==='ice',speed=run.speed/29;
   const h=run.heading,side=Math.sign(run.edge||run.turn)||1;let n=run.air>0?0:Math.ceil((3+steer*15)*(pow?1.60:ice?.47:1)*(.45+speed)*dt*60);
   const landing=events.includes('land')||events.includes('trick'),burst=landing?60:events.includes('crash')?110:events.includes('stumble')?75:0;n=Math.ceil((n+burst)*(this.reduced?.40:1));
   for(let i=0;i<n;i++){
    const fan=(Math.random()*.9+.1),lateral=(steer>.18?-side:Math.random()>.5?1:-1),spread=Math.random(),x=run.x+Math.cos(h)*lateral*(.16+spread*.30)-Math.sin(h)*.4,z=run.z-Math.sin(h)*lateral*(.16+spread*.30)-Math.cos(h)*.44;
    const dust=!ice&&(i%5===0),vy=ice?.65+Math.random()*1.8:1.2+Math.random()*3.1+steer*1.7+(landing?1.8:0),v=(1.2+fan*5.7)*(steer*.8+.45),back=1.4+speed*3.0;
    spawn(x,height(x,z,run.seed)+.20,z,lateral*Math.cos(h)*v-Math.sin(h)*back,vy,-lateral*Math.sin(h)*v-Math.cos(h)*back,dust?.8+Math.random()*.9:.38+Math.random()*.62,dust?.22+Math.random()*.34:ice?.035+Math.random()*.055:.045+Math.random()*.12,dust?'dust':ice?'ice':'powder');
   }
   if(!this.reduced&&weather.snow>.3&&weather.wind>1.0&&Math.random()<dt*9){let x=run.x+(Math.random()-.5)*42,z=run.z+(Math.random()-.3)*45;spawn(x,height(x,z,run.seed)+.15,z,weather.wind*2.9,.08,weather.wind*.75,1.4+Math.random(),.18+Math.random()*.22,'drift')}
   if(this.activeCabins&&this.quality!=='low')for(const c of this.activeCabins){
    if(Math.abs(c.z-run.z)>38||Math.abs(c.x-run.x)>43||Math.random()>dt*7)continue;
    const x=c.x+(Math.cos(c.rot)*1.12-Math.sin(c.rot)*.77)*c.scale,z=c.z+(-Math.sin(c.rot)*1.12-Math.cos(c.rot)*.77)*c.scale;
    spawn(x,c.y+5.03*c.scale,z,weather.wind*.31+.14,.54+Math.random()*.17,.17,4.5+Math.random()*1.5,.22+Math.random()*.17,'smoke');
   }
  }
  for(let i=ps.length-1;i>=0;i--){const p=ps[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
   if(p.kind==='powder'||p.kind==='ice'||p.kind==='dust'){p.vy-=dt*(p.kind==='dust'?2.3:6.6);p.vx*=Math.exp(-dt*1.65);p.vz*=Math.exp(-dt*1.65)}
   if(p.kind==='dust'||p.kind==='smoke')p.size+=dt*.18;
   if(p.life<=0||(['powder','ice','snow','dust'].includes(p.kind)&&p.y<height(p.x,p.z,run.seed)+.025)){ps[i]=ps[ps.length-1];ps.pop()}
  }
 }
 render(run,dt=0,active=true,events=[]){
  const g=this.gl;this.resize();if(run.seed!==this.lastSeed){this.clearWorld();this.lastSeed=run.seed}
  const view=['alpine','classic'].includes(this.photo?.camera)?this.photo.camera:this.cameraMode;
  const camera=planCamera(this.cameraState,run,dt,this.w/this.h,this.photo,{view,reduced:this.reduced});
  if(!this.photo)this.cameraState=camera;this.currentCamera=camera;this.syncWorld(run,camera);this.trackAtlas.update(run);
  const condition=key=>this.photo?.[key]&&this.photo[key]!=='inherit'?this.photo[key]:this[key];
  const weather=weatherAt(run.z,run.seed,this.atmosphere,{timeOfDay:condition('timeOfDay'),weather:condition('weather')}),sun=norm(weather.sun);
  const lens=this.fx?clamp(Number.isFinite(this.photo?.lens)?this.photo.lens:this.lens,0,1):0;
  this.particlesStep(run,dt,active,events,weather);
  const {lookX,lookZ,vh,eye,vp,groundY:cy}=camera,aspect=this.w/this.h;
  // Smooth sub-pixel camera motion replaces the old pixel-grid snapping.
  const center=[lookX,cy,lookZ],le=center.map((v,i)=>v+sun[i]*90),lvp=mul(ortho(138,138,.1,220),lookAt(le,center,[0,1,0]));
  const pose=poseRider(run),heading=run.heading+(run.spin||0),riderInstance=new Float32Array([run.x,height(run.x,run.z,run.seed)+run.air+.04,run.z,1.30,Math.cos(heading),Math.sin(heading),1,0]);
  for(const m of this.riderMeshes.values())m.instances(riderInstance);
  const setup=(prog,matrix)=>{g.useProgram(prog.p);g.uniformMatrix4fv(prog.u.uVP,false,matrix);if(prog.u.uLightVP)g.uniformMatrix4fv(prog.u.uLightVP,false,lvp);if(prog.u.uLean)g.uniform1f(prog.u.uLean,0);if(prog.u.uTime)g.uniform1f(prog.u.uTime,run.time*(this.reduced?.23:1));if(prog.u.uWind)g.uniform1f(prog.u.uWind,(.55+weather.wind*.28)*(this.reduced?.30:1));g.uniformMatrix3fv(prog.u.uPoseMatrix,false,IDENTITY3);g.uniform3f(prog.u.uPoseOffset,0,0,0)};
  const drawScene=(prog,shadow=false)=>{
   if(!shadow&&camera.projectionKind==='perspective'){
    g.uniform1f(prog.u.uKind,3);this.landscapeMesh?.draw();
    g.uniform1f(prog.u.uKind,4);this.forestMesh?.draw();
   }
   if(prog.u.uKind)g.uniform1f(prog.u.uKind,0);for(const m of this.chunkMeshes.values())m.draw();
   if(prog.u.uKind)g.uniform1f(prog.u.uKind,1);for(const m of this.modelMeshes.values())m.draw();
   if(prog.u.uKind)g.uniform1f(prog.u.uKind,2);
   for(const part of pose){g.uniformMatrix3fv(prog.u.uPoseMatrix,false,part.matrix);g.uniform3fv(prog.u.uPoseOffset,part.offset);this.riderMeshes.get(part.key).draw()}
  };
  // Unbind the previous frame's shadow sampler before writing to its framebuffer.
  g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE3);g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,null);g.bindFramebuffer(g.FRAMEBUFFER,this.shadowFB);g.viewport(0,0,this.shadowSize,this.shadowSize);g.enable(g.DEPTH_TEST);g.depthMask(true);g.disable(g.BLEND);g.clear(g.DEPTH_BUFFER_BIT);g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1.2,1.4);setup(this.depth,lvp);drawScene(this.depth,true);g.disable(g.POLYGON_OFFSET_FILL);
  g.bindFramebuffer(g.FRAMEBUFFER,this.target);g.viewport(0,0,this.w,this.h);g.clearColor(...weather.mist,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  if(camera.projectionKind==='perspective'){
   const p=this.sky,back=norm(camera.eyeOffset);g.disable(g.DEPTH_TEST);g.depthMask(false);g.bindVertexArray(this.emptyVAO);g.useProgram(p.p);
   g.uniform3fv(p.u.uHorizon,weather.mist);g.uniform3fv(p.u.uSkyColor,weather.sky);g.uniform3fv(p.u.uSunColor,weather.key);g.uniform3fv(p.u.uSun,sun);
   g.uniform3fv(p.u.uForward,back.map(v=>-v));g.uniform3f(p.u.uUp,0,back[2],-back[1]);g.uniform2f(p.u.uFrustum,aspect/camera.lensScale,1/camera.lensScale);
   g.uniform1f(p.u.uNight,weather.night);g.uniform1f(p.u.uCloud,weather.cloud);g.uniform1f(p.u.uTime,run.time*(this.reduced?.23:1));
   g.drawArrays(g.TRIANGLES,0,3);g.depthMask(true);g.enable(g.DEPTH_TEST);
  }
  setup(this.scene,vp);
  const u=this.scene.u;
  g.uniform3fv(u.uSun,sun);g.uniform3fv(u.uCamera,eye);g.uniform3fv(u.uSunColor,weather.key);g.uniform3fv(u.uAmbientColor,weather.sky);g.uniform3fv(u.uMistColor,weather.mist);
  g.uniform1f(u.uLightStrength,weather.light);g.uniform1f(u.uShadowStrength,weather.shadow);g.uniform1f(u.uNight,weather.night);g.uniform1f(u.uCloud,weather.cloud);
  const recovery=clamp((run.recovery||0)/2.6,0,1)*(this.reduced?.90:.92+.08*Math.sin(run.time*3.2));
  g.uniform1f(u.uRecovery,recovery);
  const lights=this.activeLights.slice().sort((a,b)=>(a[0]-lookX)**2+(a[2]-lookZ)**2-((b[0]-lookX)**2+(b[2]-lookZ)**2)).slice(0,4);
  const lampData=new Float32Array(16);lights.forEach((light,i)=>lampData.set(light,i*4));g.uniform4fv(u['uLamps[0]'],lampData);g.uniform1i(u.uLampCount,lights.length);
  g.uniform1f(u.uAtmosphere,this.fx?(this.quality==='ultra'?1.10:this.quality==='high'?1:0)*weather.fog:0);
  g.uniform2f(u.uShadowTexel,1/this.shadowSize,1/this.shadowSize);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.shadowTex);g.uniform1i(u.uShadow,0);
  g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.trackAtlas.texture);g.uniform1i(u.uTracks,1);g.uniform2fv(u.uTrackOrigin,this.trackAtlas.origin);g.uniform1f(u.uTrackSpan,TRACK_SPAN);g.uniform1f(u.uTrackTexel,1/this.trackAtlas.size);g.activeTexture(g.TEXTURE0);drawScene(this.scene);
  const snowfall=snowField(run,weather,camera,this.quality,this.reduced);
  if(this.particles.length||snowfall.length){
   const pts=new Float32Array(this.particles.length*8+snowfall.length);let k=0;
   for(const p of this.particles){
    const age=clamp(p.life/p.max,0,1),alpha=age*(p.kind==='smoke'?.20:p.kind==='dust'?.22:p.kind==='drift'?.15:p.kind==='ice'?.88:.93);
    const tint=p.kind==='smoke'?(weather.night>.5?[.28,.39,.53]:[.79,.82,.81]):weather.snowTint;
    pts.set([p.x,p.y,p.z,p.size,...tint,alpha],k);k+=8;
   }
   pts.set(snowfall,k);
   g.useProgram(this.points.p);g.uniformMatrix4fv(this.points.u.uVP,false,vp);g.uniform1f(this.points.u.uPixelScale,this.h*.5*camera.lensScale*2.5);g.bindVertexArray(this.pointVAO);g.bindBuffer(g.ARRAY_BUFFER,this.pointBuf);g.bufferData(g.ARRAY_BUFFER,pts,g.DYNAMIC_DRAW);
   g.enable(g.BLEND);g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ZERO,g.ONE);g.depthMask(false);g.drawArrays(g.POINTS,0,pts.length/8);g.depthMask(true);g.disable(g.BLEND);
  }
  g.disable(g.DEPTH_TEST);g.bindVertexArray(this.emptyVAO);
  if(this.fx){
   const p=this.bloom;g.useProgram(p.p);g.uniform1i(p.u.uSource,0);g.uniform1f(p.u.uNight,weather.night);g.activeTexture(g.TEXTURE0);
   for(let i=0;i<2;i++){g.bindFramebuffer(g.FRAMEBUFFER,this.bloomTargets[i].fb);g.viewport(0,0,this.bw,this.bh);g.bindTexture(g.TEXTURE_2D,i===0?this.sceneTex:this.bloomTargets[0].tex);g.uniform2f(p.u.uDir,i===0?2.0/this.w:0,i===1?1.0/this.bh:0);g.uniform1f(p.u.uExtract,i===0?1:0);g.drawArrays(g.TRIANGLES,0,3)}
  }
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,this.canvasWidth,this.canvasHeight);g.useProgram(this.screen.p);const post=this.screen.u;
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.sceneTex);g.uniform1i(post.uScene,0);
  g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,this.sceneDepth);g.uniform1i(post.uDepth,2);
  g.activeTexture(g.TEXTURE3);g.bindTexture(g.TEXTURE_2D,this.bloomTargets[1].tex);g.uniform1i(post.uBloom,3);
  g.uniform2f(post.uSize,this.w,this.h);g.uniform1f(post.uFX,this.fx?1:0);g.uniform1f(post.uLens,lens*(this.reduced?.55:1));g.uniform1f(post.uDOF,!this.reduced&&(this.quality==='high'||this.quality==='ultra')?lens:0);
  const ry=height(run.x,run.z,run.seed)+run.air+1.0,fw=vp[3]*run.x+vp[7]*ry+vp[11]*run.z+vp[15],focus=(vp[2]*run.x+vp[6]*ry+vp[10]*run.z+vp[14])/fw*.5+.5;
  const back=norm(camera.eyeOffset),lightDirection=norm([sun[0],sun[1]*back[2]-sun[2]*back[1],0]);
  g.uniform3f(post.uDepthRange,camera.near,camera.far,camera.projectionKind==='perspective'?1:0);
  g.uniform2f(post.uLightUV,.5+lightDirection[0]*.68,.5+lightDirection[1]*.68);
  g.uniform3fv(post.uLightTint,weather.key);g.uniform3fv(post.uGrade,weather.grade);g.uniform1f(post.uSaturation,weather.saturation);g.uniform1f(post.uNight,weather.night);g.uniform1f(post.uFlare,weather.flare);
  g.uniform1f(post.uFocus,focus);g.uniform1f(post.uExposure,this.photo?.exposure||0);g.drawArrays(g.TRIANGLES,0,3);g.bindVertexArray(null);g.activeTexture(g.TEXTURE0);this.frame++;
 }
 reset(){this.clearWorld();this.signature='';this.lastSeed=null;this.trackAtlas.reset()}
}
