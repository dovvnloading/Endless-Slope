import {CHUNK,HALF,clamp,hash,height,surface} from './world.js';
import {createModels} from './assets.js';
import {WILD_TYPES} from './alpine-wilds.js';
import {mountainGuests,mountainTracks} from './mountain-life.js';
import {createRiderParts,poseRider,poseLodgeGuest,IDENTITY3} from './rider.js';
import {TrackAtlas,TRACK_SPAN,trackVert,trackFrag} from './tracks.js';
import {lookAt,ortho,mul,norm,cross,dot,invert} from './math.js';
import {weatherAt,TIME_OF_DAY,WEATHER} from './weather.js';
import {terrain} from './terrain.js';
import {planCamera} from './camera.js';
import {landscape,distantTrees,distantPine} from './landscape.js';
export {planCamera} from './camera.js';
import {sceneVert,sceneFrag,depthFrag,screenVert,skyFrag,spriteVert,spriteFrag} from './shaders.js';
import {PostChain} from './post.js';
import {createLodge,lodgeCamera,lodgeLamps,lodgeSprites,ROOM} from './lodge.js';
const ID=new Float32Array([0,0,0,1,1,0,1,0]);
// The picture is pixel art of about LINES rows. `samples` is how many internal
// pixels feed each art pixel along one side; `multisample` smooths their edges.
// tier selects the shader detail; occlusion and shafts are sample counts (0 is off).
const LINES=380;
const QUALITY={
 low:{samples:1,multisample:0,shadow:1024,cascade:768,tier:0,bloom:4,occlusion:0,shafts:0,particles:450,snow:120,snowfall:180,track:512,lod:0,vista:44},
 medium:{samples:2,multisample:0,shadow:1536,cascade:1024,tier:1,bloom:5,occlusion:0,shafts:8,particles:1000,snow:220,snowfall:360,track:768,lod:18,vista:58},
 high:{samples:2,multisample:4,shadow:2048,cascade:1536,tier:2,bloom:6,occlusion:10,shafts:12,particles:2200,snow:420,snowfall:720,track:1024,lod:25,vista:74},
 ultra:{samples:3,multisample:4,shadow:3072,cascade:2048,tier:3,bloom:6,occlusion:14,shafts:18,particles:4200,snow:660,snowfall:1100,track:1280,lod:34,vista:88}
};
// Move through real internal sample counts. Repeated severe frames must lower
// the workload too; ignoring them leaves the slowest devices stuck forever.
// An isolated stall decays away, while a recovery waits for sustained headroom.
export function resolutionScale(pace,scale,samples,elapsed,eligible=true){
 if(!eligible||!Number.isFinite(elapsed)||elapsed<=0){pace.slow=0;pace.steady=0;return scale}
 const maximum=Math.max(1,Math.round(samples)),current=clamp(Math.round(maximum*scale),1,maximum);
 pace.slow=clamp(pace.slow+(elapsed>100?15:elapsed>40?4:elapsed>21?1:-.5),0,90);
 pace.steady=elapsed>19?0:pace.steady+elapsed/1000;
 if(pace.slow>=45&&current>1){
  pace.slow=0;pace.steady=0;pace.hold=Math.min(pace.hold*2,600);
  return (current-1)/maximum;
 }
 if(pace.steady>pace.hold&&current<maximum){pace.steady=0;pace.slow=0;return (current+1)/maximum}
 return scale;
}
const SPRITE=12,POWDER=0,FLAKE=1,GLINT=2,HALO=3;
// A snowboard or a pair of skis, stood against the cabin wall.
const LEAN=new Float32Array([1,0,0,0,-.20,.9797959,0,-.9797959,-.20]);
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
// Scene-referred light for one moment of the day. Exposure is keyed to sunlit
// snow, the subject of every frame, so each mood lands at the brightness it was
// composed for. Sky, mist and lamp colours are authored as they should reach
// the film and are divided back into scene light here.
export function illumination(weather){
 const sun=norm(weather.sun),dim=Math.pow(.085,weather.night),dusk=Math.pow(.20,weather.night);
 const sunLight=weather.key.map(v=>v*weather.light*3.6*dim);
 const ambient=weather.sky.map(v=>v*dusk*(1+weather.cloud*.45));
 const bounce=sunLight.map((v,i)=>.36*(v*Math.max(sun[1],0)*.55+ambient[i]));
 const wrapped=(Math.max(sun[1],.05)+.22)/1.22,snow=sunLight.map((v,i)=>.9*(v*wrapped+ambient[i]));
 const key=.2126*snow[0]+.7152*snow[1]+.0722*snow[2],target=1.10*Math.pow(.2,weather.night)*(1-weather.cloud*.30);
 const exposure=target/key*weather.exposure,film=v=>v/exposure;
 return {sun,sunLight,ambient,bounce,exposure,target:target*weather.exposure,glow:weather.glow.map(v=>film(v*weather.light)),zenith:weather.zenith.map(film),horizon:weather.mist.map(film)};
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
 draw(first=0,count=this.count){if(!count||!this.n)return;const g=this.gl;g.bindVertexArray(this.vao);g.drawArraysInstanced(g.TRIANGLES,first,count,this.n)}
 dispose(){const g=this.gl;g.deleteVertexArray(this.vao);g.deleteBuffer(this.buf);g.deleteBuffer(this.ins)}
}
function inst(o){return [o.x,o.y,o.z,o.scale,Math.cos(o.rot),Math.sin(o.rot),.91+hash(Math.floor(o.x*10),Math.floor(o.z*10),123)*.16,o.type==='tree'?1:o.type==='sapling'?.45:o.type==='fox'||o.type==='hare'?-1:0]}
function makeTexture(g,w,h,internal,format,type,filter){let t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,internal,w,h,0,format,type,null);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,filter);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,filter);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);return t}
// A directional shadow frustum that only ever moves in whole texels, so shadow
// edges stay still while the camera glides.
function lightMatrix(sun,centre,span,toward,depth,size){
 const right=norm(cross(Math.abs(sun[1])>.99?[0,0,1]:[0,1,0],sun)),up=cross(sun,right),texel=span/size;
 const x=Math.round(dot(centre,right)/texel)*texel,y=Math.round(dot(centre,up)/texel)*texel,z=dot(centre,sun);
 const snapped=[0,1,2].map(i=>right[i]*x+up[i]*y+sun[i]*z),eye=snapped.map((v,i)=>v+sun[i]*toward);
 return mul(ortho(span,span,.1,depth),lookAt(eye,snapped,up));
}
// Re-express a view-projection around a nearby origin so depth reconstruction
// keeps its precision a long way down the mountain. The same step, with the
// origin negated, slides an orthographic camera sideways.
function relative(matrix,origin){
 const m=new Float32Array(matrix);
 for(let i=0;i<4;i++)m[12+i]=matrix[i]*origin[0]+matrix[4+i]*origin[1]+matrix[8+i]*origin[2]+matrix[12+i];
 return m;
}
export class Renderer{
 constructor(canvas,options={}){
  this.canvas=canvas;this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});if(!this.gl)throw Error('WebGL 2 is required. Enable hardware acceleration or try a recent browser.');
  const g=this.gl;
  // Half-float targets carry real highlights; without them the same encoded
  // colours fit in eight bits and the picture simply has less headroom.
  this.hdr=!!g.getExtension('EXT_color_buffer_float')||!!g.getExtension('EXT_color_buffer_half_float');
  this.quality=QUALITY[options.quality]?options.quality:'high';
  this.scene=program(g,sceneVert,sceneFrag(QUALITY[this.quality].tier));this.sky=program(g,screenVert,skyFrag);this.depth=program(g,sceneVert,depthFrag);this.sprites=program(g,spriteVert,spriteFrag);
  this.post=new PostChain(g,program,makeTexture,this.hdr);
  this.modelData=createModels();for(let v=0;v<6;v++)this.modelData.set('treeVista'+v,distantPine(v));this.chunkMeshes=new Map();this.modelMeshes=new Map();this.guestMeshes=new Map();this.trackAtlas=new TrackAtlas(g,program(g,trackVert,trackFrag),makeTexture,QUALITY[this.quality].track);this.riderMeshes=new Map([...createRiderParts()].map(([key,verts])=>[key,new Mesh(g,verts)]));
  this.particles=[];this.lastSeed=null;this.frame=0;this.fx=options.fx!==false;this.reduced=!!options.reduced;this.atmosphere=null;this.photo=null;this.cameraState=null;this.currentCamera=null;this.cameraMode=options.camera==='alpine'?'alpine':'classic';this.landscapeIndex=null;this.landscapeMesh=null;this.forestMesh=null;this.canvasWidth=0;this.canvasHeight=0;
  this.timeOfDay=TIME_OF_DAY.includes(options.timeOfDay)?options.timeOfDay:'auto';this.weather=WEATHER.includes(options.weather)?options.weather:'auto';this.lens=Number.isFinite(options.lens)?clamp(options.lens,0,1):.7;this.activeLights=[];this.activeMarkers=[];this.activeCabins=[];
  this.emptyVAO=g.createVertexArray();
  // One unit quad, instanced for every sprite.
  this.spriteVAO=g.createVertexArray();this.spriteCorners=g.createBuffer();this.spriteBuf=g.createBuffer();g.bindVertexArray(this.spriteVAO);
  g.bindBuffer(g.ARRAY_BUFFER,this.spriteCorners);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
  g.bindBuffer(g.ARRAY_BUFFER,this.spriteBuf);for(let i=0;i<3;i++){g.enableVertexAttribArray(1+i);g.vertexAttribPointer(1+i,4,g.FLOAT,false,SPRITE*4,i*16);g.vertexAttribDivisor(1+i,1)}
  g.bindVertexArray(null);
  // Hardware-filtered depth comparison for the shadow taps.
  this.compare=g.createSampler();g.samplerParameteri(this.compare,g.TEXTURE_MIN_FILTER,g.LINEAR);g.samplerParameteri(this.compare,g.TEXTURE_MAG_FILTER,g.LINEAR);g.samplerParameteri(this.compare,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.samplerParameteri(this.compare,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.samplerParameteri(this.compare,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);g.samplerParameteri(this.compare,g.TEXTURE_COMPARE_FUNC,g.LEQUAL);
  this.scale=1;this.pace={last:0,slow:0,steady:0,hold:8};
  g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);this.resize(true);
 }
 settings(opts){
  if(['alpine','classic'].includes(opts.camera)&&opts.camera!==this.cameraMode){this.cameraMode=opts.camera;this.cameraState=null;this.signature=''}
  if(opts.fx!==undefined)this.fx=opts.fx!==false;if(opts.reduced!==undefined)this.reduced=!!opts.reduced;
  if(TIME_OF_DAY.includes(opts.timeOfDay))this.timeOfDay=opts.timeOfDay;if(WEATHER.includes(opts.weather))this.weather=opts.weather;
  if(Number.isFinite(opts.lens))this.lens=clamp(opts.lens,0,1);
  const q=QUALITY[opts.quality]?opts.quality:this.quality;
  if(q!==this.quality){
   const g=this.gl,tier=QUALITY[q].tier!==QUALITY[this.quality].tier;this.quality=q;
   if(tier){g.deleteProgram(this.scene.p);this.scene=program(g,sceneVert,sceneFrag(QUALITY[q].tier))}
   this.scale=1;this.pace={last:0,slow:0,steady:0,hold:8};this.trackAtlas.resize(QUALITY[q].track);this.resize(true);
  }
 }
 clearWorld(){for(const m of this.chunkMeshes.values())m.dispose();this.chunkMeshes.clear();for(const m of this.modelMeshes.values())m.dispose();this.modelMeshes.clear();for(const m of this.guestMeshes.values())m.dispose();this.guestMeshes.clear();this.particles=[];this.activeLights=[];this.activeMarkers=[];this.activeCabins=[];this.cameraState=null;this.currentCamera=null;this.landscapeMesh?.dispose();this.forestMesh?.dispose();this.landscapeMesh=null;this.forestMesh=null;this.landscapeIndex=null;this.signature=''}
 // Hold the frame rate before the resolution: when frames run long, step the
 // internal resolution down, and probe back up only after a calm stretch.
 govern(dt,active){
  const pace=this.pace,now=performance.now(),elapsed=now-pace.last;
  const moving=active&&dt>0&&!this.photo&&!(typeof document!=='undefined'&&document.hidden);
  const eligible=moving&&pace.active&&pace.last>0;pace.last=now;pace.active=moving;
  const scale=resolutionScale(pace,this.scale,QUALITY[this.quality].samples,elapsed,eligible);
  // Fractional scale nudges used to recreate every framebuffer without
  // changing the rounded sample count. Each transition now reduces real work.
  if(scale!==this.scale){this.scale=scale;this.resize(true)}
 }
 resize(force=false){
  const g=this.gl,q=QUALITY[this.quality]||QUALITY.high,dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.max(2,Math.round(this.canvas.clientWidth*dpr)),h=Math.max(2,Math.round(this.canvas.clientHeight*dpr));if(!force&&w===this.canvasWidth&&h===this.canvasHeight)return;
  this.canvas.width=w;this.canvas.height=h;this.canvasWidth=w;this.canvasHeight=h;
  // Art pixels are whole screen pixels. Two spare rows and columns let the
  // picture slide a fraction of a pixel without showing its edge.
  this.pixel=Math.max(1,Math.round(h/LINES));this.artWidth=Math.ceil(w/this.pixel)+2;this.artHeight=Math.ceil(h/this.pixel)+2;
  // A photograph is always developed at full quality for the chosen fidelity.
  this.sampling=Math.max(1,Math.min(Math.round(q.samples*(this.photo?1:this.scale)),Math.floor(4096/this.artWidth)));
  this.w=this.artWidth*this.sampling;this.h=this.artHeight*this.sampling;
  this.photoSized=!!this.photo;
  if(this.target){g.deleteFramebuffer(this.target);g.deleteFramebuffer(this.overlay);g.deleteTexture(this.sceneTex);g.deleteTexture(this.sceneDepth);if(this.multisample){g.deleteFramebuffer(this.multisample);g.deleteRenderbuffer(this.sampleColor);g.deleteRenderbuffer(this.sampleDepth)}for(const s of this.shadows||[]){g.deleteFramebuffer(s.fb);g.deleteTexture(s.tex)}}
  const wide=this.hdr,complete=name=>{if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error(name+' framebuffer is incomplete')};
  this.target=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.target);this.sceneTex=makeTexture(g,this.w,this.h,wide?g.RGBA16F:g.RGBA8,g.RGBA,wide?g.HALF_FLOAT:g.UNSIGNED_BYTE,g.LINEAR);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.sceneTex,0);
  this.sceneDepth=makeTexture(g,this.w,this.h,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,g.NEAREST);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,this.sceneDepth,0);
  // A driver may expose float targets and still refuse this one: use eight bits.
  if(wide&&g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE){this.hdr=this.post.hdr=false;return this.resize(true)}
  complete('Scene');
  // Sprites blend over the resolved colour and test depth in the shader.
  this.overlay=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.overlay);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.sceneTex,0);complete('Sprite');
  this.samples=Math.min(q.multisample,g.getParameter(g.MAX_SAMPLES));this.multisample=null;
  if(this.samples>1){
   this.multisample=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.multisample);
   this.sampleColor=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,this.sampleColor);g.renderbufferStorageMultisample(g.RENDERBUFFER,this.samples,wide?g.RGBA16F:g.RGBA8,this.w,this.h);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.RENDERBUFFER,this.sampleColor);
   this.sampleDepth=g.createRenderbuffer();g.bindRenderbuffer(g.RENDERBUFFER,this.sampleDepth);g.renderbufferStorageMultisample(g.RENDERBUFFER,this.samples,g.DEPTH_COMPONENT24,this.w,this.h);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,this.sampleDepth);
   // Without multisampled targets the final pass smooths edges instead.
   if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE){g.deleteFramebuffer(this.multisample);g.deleteRenderbuffer(this.sampleColor);g.deleteRenderbuffer(this.sampleDepth);this.multisample=null}
  }
  this.shadows=[q.shadow,q.cascade].map(size=>{
   const fb=g.createFramebuffer(),tex=makeTexture(g,size,size,g.DEPTH_COMPONENT24,g.DEPTH_COMPONENT,g.UNSIGNED_INT,g.NEAREST);
   g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,tex,0);g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);complete('Shadow');
   g.clearDepth(1);g.clear(g.DEPTH_BUFFER_BIT);return {fb,tex,size};
  });
  this.post.resize(this.w,this.h,q,this.artWidth,this.artHeight);g.bindFramebuffer(g.FRAMEBUFFER,null);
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
  // The overhead margin keeps the casters of long winter shadows in the list.
  const bx=Math.floor(camera.lookX/10)*10+5,bz=Math.floor(camera.lookZ/10)*10+5,viewWidth=alpine?Math.min(HALF*2,camera.halfWidth*2.8+12):camera.halfWidth+40;
  const signature=active.join(',')+'|'+run.collected.size+'|'+run.seed+'|'+bx+'|'+bz+'|'+this.quality+'|'+Math.round(viewWidth)+'|'+camera.projectionKind;
  if(signature===this.signature)return;this.signature=signature;
  // Camera changes remove and restore different chunks/LODs. Canonical draw
  // order keeps equal-depth fragments identical when a frozen view returns.
  this.chunkMeshes=new Map([...this.chunkMeshes].sort(([a],[b])=>a-b));
  const groups=new Map(),q=QUALITY[this.quality];this.activeCabins=[];this.activeLights=[];this.activeMarkers=[];
  for(const k of active)for(const o of run.world.chunks.get(k).items){
   if(o.type==='marker'&&run.collected.has(o.id))continue;if(Math.abs(o.x-bx)>viewWidth||o.z<bz-(alpine?154:52)||o.z>bz+72)continue;
   // An orthographic view never shrinks a tree, so it never swaps one either.
   const distance=Math.hypot(o.x-bx,o.z-bz-8),far=alpine?distance>q.lod:!q.lod,vista=alpine&&distance>q.vista;
   if(o.type==='cabin')this.activeCabins.push(o);
   if(o.type==='marker')this.activeMarkers.push([o.x,o.y+1.66*o.scale,o.z,o.variant]);
   // The gates' lights and the lamps on a kicker's poles warm the snow around them.
   if(o.type==='gate')this.activeLights.push([o.x,o.y+3.4,o.z,1.2]);
   if(o.type==='kicker')this.activeLights.push([o.x,o.y+2.4+o.variant*.5,o.z-.4,.7]);
   if(o.type==='cabin'||o.type==='lantern'){
    const front=o.type==='cabin'?2.25:0;
    this.activeLights.push([o.x+Math.sin(o.rot)*front*o.scale,o.y+1.55*o.scale,o.z+Math.cos(o.rot)*front*o.scale,o.type==='cabin'?1.15:.85]);
   }
   const key=o.type==='tree'&&vista?'treeVista'+o.variant:o.type==='tree'&&far?'treeLOD'+o.variant:WILD_TYPES[o.type]&&far?o.type+'LOD'+o.variant:(o.type==='rest'||o.type==='wayboard')&&far?o.type+'LOD'+o.variant:o.model||o.type+o.variant;
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push(...inst(o));
  }
  for(const [key,data] of groups){let m=this.modelMeshes.get(key);if(!m){m=new Mesh(this.gl,this.modelData.get(key),new Float32Array(data));this.modelMeshes.set(key,m)}else m.instances(new Float32Array(data))}
  for(const [key,m] of this.modelMeshes)if(!groups.has(key)){m.dispose();this.modelMeshes.delete(key)}
  this.modelMeshes=new Map([...this.modelMeshes].sort(([a],[b])=>a<b?-1:a>b?1:0));
 }
 syncMountainGuests(run,camera){
  const groups=new Map();
  for(const o of mountainGuests(run,this.reduced)){
   if(Math.abs(o.x-camera.lookX)>camera.halfWidth*2.8+12)continue;
   const key='mountainGuest'+o.variant;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(o.x,o.y,o.z,o.scale,Math.cos(o.rot),Math.sin(o.rot),1,0);
  }
  for(const [key,data] of groups){let m=this.guestMeshes.get(key);if(!m){m=new Mesh(this.gl,this.modelData.get(key),new Float32Array(data));this.guestMeshes.set(key,m)}else m.instances(new Float32Array(data))}
  for(const [key,m] of this.guestMeshes)if(!groups.has(key)){m.dispose();this.guestMeshes.delete(key)}
 }
 particlesStep(run,dt,active,events,weather){
  let cap=Math.round(QUALITY[this.quality].particles*(this.reduced?.55:1)),ps=this.particles;
  if(ps.length>cap)ps.length=cap;
  const rnd=Math.random;
  const spawn=(x,y,z,vx,vy,vz,life,size,kind)=>{if(ps.length<cap)ps.push({x,y,z,vx,vy,vz,life,max:life,size,kind,turn:rnd()*6.283})};
  if(active&&dt>0){
   const steer=Math.abs(run.edge||run.turn),s=surface(run.x,run.z,run.seed),pow=s==='powder',ice=s==='ice',speed=run.speed/29;
   const h=run.heading,side=Math.sign(run.edge||run.turn)||1;let n=run.air>0?0:Math.ceil((3+steer*15)*(pow?1.60:ice?.47:1)*(.45+speed)*dt*60);
   const landing=events.includes('land')||events.includes('trick'),burst=landing?70:events.includes('crash')?130:events.includes('stumble')?85:0;n=Math.ceil((n+burst)*(this.reduced?.40:1));
   for(let i=0;i<n;i++){
    const fan=(rnd()*.9+.1),lateral=(steer>.18?-side:rnd()>.5?1:-1),spread=rnd(),x=run.x+Math.cos(h)*lateral*(.16+spread*.30)-Math.sin(h)*.4,z=run.z-Math.sin(h)*lateral*(.16+spread*.30)-Math.cos(h)*.44;
    // Most of the spray is fine powder; every few grains a slow cloud lifts
    // behind it, and now and then one crystal catches the light.
    const dust=!ice&&(i%4===0),glint=!dust&&i%9===5,vy=ice?.65+rnd()*1.8:1.2+rnd()*3.1+steer*1.7+(landing?1.8:0),v=(1.2+fan*5.7)*(steer*.8+.45),back=1.4+speed*3.0;
    spawn(x,height(x,z,run.seed)+.20,z,lateral*Math.cos(h)*v-Math.sin(h)*back,vy,-lateral*Math.sin(h)*v-Math.cos(h)*back,dust?1.0+rnd()*1.1:glint?.5+rnd()*.5:.38+rnd()*.62,dust?.26+rnd()*.34:glint?.07+rnd()*.06:ice?.045+rnd()*.06:.07+rnd()*.13,dust?'dust':glint?'glint':ice?'ice':'powder');
   }
   // A close pass shakes the snow from the nearest bough.
   if(events.includes('near')&&!this.reduced){
    const tree=run.world.nearby(run.x,run.z,3.2).filter(o=>o.type==='tree').sort((a,b)=>Math.hypot(a.x-run.x,a.z-run.z)-Math.hypot(b.x-run.x,b.z-run.z))[0];
    if(tree)for(let i=0;i<26;i++){const a=rnd()*6.283,r=(.2+rnd()*.9)*tree.scale;spawn(tree.x+Math.cos(a)*r,tree.y+(1.2+rnd()*3.0)*tree.scale,tree.z+Math.sin(a)*r,Math.cos(a)*.5,-.3-rnd()*.8,Math.sin(a)*.5,.9+rnd()*.8,.10+rnd()*.20,i%3?'powder':'dust')}
   }
   // A collected marker scatters its light.
   if(events.includes('collect'))for(let i=0;i<(this.reduced?8:20);i++){const a=rnd()*6.283,v=1.2+rnd()*2.6;spawn(run.x,height(run.x,run.z,run.seed)+1.3,run.z,Math.cos(a)*v,1.2+rnd()*2.6,Math.sin(a)*v+run.speed*.35,.55+rnd()*.5,.08+rnd()*.08,'spark')}
   if(!this.reduced&&weather.snow>.3&&weather.wind>1.0&&rnd()<dt*9){let x=run.x+(rnd()-.5)*42,z=run.z+(rnd()-.3)*45;spawn(x,height(x,z,run.seed)+.15,z,weather.wind*2.9,.08,weather.wind*.75,1.4+rnd(),.30+rnd()*.34,'drift')}
   if(this.activeCabins&&this.quality!=='low')for(const c of this.activeCabins){
    if(Math.abs(c.z-run.z)>38||Math.abs(c.x-run.x)>43||rnd()>dt*7)continue;
    const x=c.x+(Math.cos(c.rot)*1.12-Math.sin(c.rot)*.77)*c.scale,z=c.z+(-Math.sin(c.rot)*1.12-Math.cos(c.rot)*.77)*c.scale;
    spawn(x,c.y+5.03*c.scale,z,weather.wind*.31+.14,.54+rnd()*.17,.17,4.5+rnd()*1.5,.24+rnd()*.17,'smoke');
   }
  }
  for(let i=ps.length-1;i>=0;i--){const p=ps[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
   if(p.kind==='powder'||p.kind==='ice'||p.kind==='dust'||p.kind==='glint'||p.kind==='spark'){p.vy-=dt*(p.kind==='dust'?2.3:p.kind==='spark'?3.4:6.6);p.vx*=Math.exp(-dt*1.65);p.vz*=Math.exp(-dt*1.65)}
   if(p.kind==='dust'||p.kind==='smoke')p.size+=dt*.30;else if(p.kind==='powder')p.size+=dt*.10;
   if(p.life<=0||(['powder','ice','snow','dust','glint'].includes(p.kind)&&p.y<height(p.x,p.z,run.seed)+.025)){ps[i]=ps[ps.length-1];ps.pop()}
  }
 }
 // Pack everything that is a billboard into two batches: soft sprites that
 // cover what is behind them, and glows that only ever add light.
 buildSprites(run,weather,camera,exposure){
  const snowfall=snowField(run,weather,camera,this.quality,this.reduced),lamps=weather.lamps;
  const soft=new Float32Array((this.particles.length+snowfall.length/8)*SPRITE),glow=new Float32Array((this.particles.length+this.activeLights.length+this.activeMarkers.length)*SPRITE);
  let s=0,k=0;const tint=weather.snowTint,dusk=weather.night>.5;
  for(const p of this.particles){
   const age=clamp(p.life/p.max,0,1),fade=Math.min(1,age*2.4)*Math.min(1,(1-age)*9+.25);
   if(p.kind==='glint'||p.kind==='spark'){
    const gold=p.kind==='spark';
    glow.set([p.x,p.y,p.z,p.size*(gold?1.5:1.25),...(gold?[1,.68,.26]:tint),age*(gold?.95:.85),GLINT,p.turn,1,0],k);k+=SPRITE;continue;
   }
   const smoke=p.kind==='smoke',alpha=fade*(smoke?.26:p.kind==='dust'?.20:p.kind==='drift'?.17:p.kind==='ice'?.80:.62);
   const colour=smoke?(dusk?[.34,.42,.56]:[.60,.62,.64]):tint,softness=smoke?.9:p.kind==='dust'?.7:.28;
   soft.set([p.x,p.y,p.z,p.size*1.45,...colour,alpha,POWDER,p.turn,p.kind==='drift'?.38:1,softness],s);s+=SPRITE;
  }
  for(let i=0;i<snowfall.length;i+=8){
   const size=snowfall[i+3];
   soft.set([snowfall[i],snowfall[i+1],snowfall[i+2],size*1.25,snowfall[i+4],snowfall[i+5],snowfall[i+6],snowfall[i+7],FLAKE,0,1,clamp((size-.09)/.11,0,1)],s);s+=SPRITE;
  }
  // Lanterns and windows warm the air around them; markers keep a small pulse.
  const time=run.time*(this.reduced?.23:1);
  for(const l of this.activeLights){
   const flicker=.90+.10*Math.sin(time*7.3+l[0]*3.1)*Math.sin(time*3.7+l[2]*1.7),power=(.03+.95*lamps)*l[3]*flicker/exposure;
   glow.set([l[0],l[1],l[2],1.5+l[3]*1.1,1.0*power,.50*power,.17*power,.55,HALO,0,1,.6],k);k+=SPRITE;
  }
  for(const m of this.activeMarkers){
   const pulse=.72+.28*Math.sin(time*2.6+m[3]*2.1+m[2]*.3),power=(.20+.80*lamps)*pulse/exposure;
   glow.set([m[0],m[1],m[2],.80,1.0*power,.60*power,.20*power,.45,HALO,0,1,.6],k);k+=SPRITE;
  }
  return {soft:soft.subarray(0,s),glow:glow.subarray(0,k)};
 }
 render(run,dt=0,active=true,events=[]){
  const g=this.gl,q=QUALITY[this.quality];
  if(run.seed!==this.lastSeed){this.clearWorld();this.lastSeed=run.seed}
  this.govern(dt,active);this.resize(!!this.photo!==this.photoSized);
  const view=['alpine','classic'].includes(this.photo?.camera)?this.photo.camera:this.cameraMode;
  const camera=planCamera(this.cameraState,run,dt,this.w/this.h,this.photo,{view,reduced:this.reduced});
  if(!this.photo)this.cameraState=camera;this.currentCamera=camera;this.syncWorld(run,camera);this.syncMountainGuests(run,camera);this.trackAtlas.update(run,mountainTracks(run,this.reduced));
  const condition=key=>this.photo?.[key]&&this.photo[key]!=='inherit'?this.photo[key]:this[key];
  const weather=weatherAt(run.z,run.seed,this.atmosphere,{timeOfDay:condition('timeOfDay'),weather:condition('weather')}),light=illumination(weather),sun=light.sun;
  const lens=this.fx?clamp(Number.isFinite(this.photo?.lens)?this.photo.lens:this.lens,0,1):0,exposure=light.exposure*Math.pow(2,this.photo?.exposure||0);
  this.particlesStep(run,dt,active,events,weather);
  const {lookX,lookZ,vp,groundY:cy}=camera,alpine=camera.projectionKind==='perspective',time=run.time*(this.reduced?.23:1);
  // Near cascade: fitted to the overhead view, or to the foreground of the
  // panorama. The far cascade carries the forest up the valley.
  const span=alpine?150:clamp(2*(Math.hypot(camera.halfWidth,camera.vh*.552)+12),84,160);
  const cascades=[
   {centre:[lookX,cy,lookZ-(alpine?14:0)],span,toward:alpine?240:210,depth:alpine?420:340},
   {centre:[lookX,cy+31,lookZ-190],span:560,toward:520,depth:900}
  ].slice(0,alpine?2:1).map((c,i)=>({...c,size:this.shadows[i].size,matrix:lightMatrix(sun,c.centre,c.span,c.toward,c.depth,this.shadows[i].size)}));
  const pose=poseRider(run),heading=run.heading+(run.spin||0),riderInstance=new Float32Array([run.x,height(run.x,run.z,run.seed)+run.air+(run.lift||0)+.04,run.z,1.30,Math.cos(heading),Math.sin(heading),1,0]);
  for(const m of this.riderMeshes.values())m.instances(riderInstance);
  const scene=(prog,shadow=0)=>{
   if(alpine&&shadow!==1){
    // Mountains receive the far shadows but are too large to cast into them.
    if(!shadow){g.uniform1f(prog.u.uKind,3);this.landscapeMesh?.draw()}
    if(prog.u.uKind)g.uniform1f(prog.u.uKind,4);this.forestMesh?.draw();
   }
   if(prog.u.uKind)g.uniform1f(prog.u.uKind,0);for(const m of this.chunkMeshes.values())m.draw();
   if(prog.u.uKind)g.uniform1f(prog.u.uKind,1);for(const m of this.modelMeshes.values())m.draw();
   if(prog.u.uKind)g.uniform1f(prog.u.uKind,2);
   for(const m of this.guestMeshes.values())m.draw();
   for(const part of pose){g.uniformMatrix3fv(prog.u.uPoseMatrix,false,part.matrix);g.uniform3fv(prog.u.uPoseOffset,part.offset);this.riderMeshes.get(part.key).draw()}
  };
  const lamps=this.activeLights.slice().sort((a,b)=>(a[0]-lookX)**2+(a[2]-lookZ)**2-((b[0]-lookX)**2+(b[2]-lookZ)**2)).slice(0,16);
  const fog=alpine?.0007+.0021*weather.fog:.0010+.0050*weather.fog;
  const recovery=clamp((run.recovery||0)/2.6,0,1)*(this.reduced?.90:.92+.08*Math.sin(run.time*3.2));
  const ry=height(run.x,run.z,run.seed)+run.air+(run.lift||0)+1.0,fw=vp[3]*run.x+vp[7]*ry+vp[11]*run.z+vp[15],focus=(vp[2]*run.x+vp[6]*ry+vp[10]*run.z+vp[14])/fw*.5+.5;
  const tilt=norm(camera.eyeOffset),lightDirection=norm([sun[0],sun[1]*tilt[2]-sun[2]*tilt[1],0]);
  this.draw({
   camera:{...camera,up:[0,0,-1]},time,wind:(.55+weather.wind*.28)*(this.reduced?.30:1),light,night:weather.night,cloud:weather.cloud,cascades,scene,lamps,
   lampPower:[2.6*weather.lamps/exposure,(.30+4.6*weather.lamps)/exposure],shadowStrength:clamp(1-weather.cloud*.62,0,1),
   // Softer, wider penumbrae under cloud; a hard winter sun on a clear day.
   penumbra:.024+.05*weather.cloud,fog:[fog,fog*1.15,alpine?28:18,this.fx?1:.75],recovery,aurora:weather.aurora,tracks:true,
   sky:alpine?{stars:weather.stars,aurora:weather.aurora,scroll:run.z*.00028+run.seed%97*.13}:null,
   sprites:this.buildSprites(run,weather,camera,light.exposure),
   // Mist gathers in the valley and thickens with the weather.
   post:{ground:[cy,lookZ,-.164],mist:(alpine?.0030:.0060)*weather.fog*(1+weather.cloud*.4),mistHeight:alpine?7:5,mistReach:26,mistRange:170,bound:[0,0,0,0],boundHalf:[1,1,1],
    exposure,threshold:Math.max(.30,light.target*1.30),lens:lens*(this.reduced?.55:1),dof:!this.reduced&&this.fx&&q.tier>=2?lens:0,focus,
    night:weather.night,flare:weather.flare,lightUV:[.5+lightDirection[0]*.68,.5+lightDirection[1]*.68],lightTint:weather.key,grade:weather.grade,saturation:weather.saturation}
  });
 }
 // The inside of a refuge, drawn with the same light, shadows and lens as the
 // mountain. `visit` carries its clock, the weather outside and who walked in.
 renderRoom(visit,dt=0){
  const g=this.gl,q=QUALITY[this.quality];
  this.govern(dt,dt>0);this.resize(!!this.photo!==this.photoSized);
  const weather=visit.weather,time=visit.time*(this.reduced?.35:1),light=illumination(weather),camera=lodgeCamera(this.w/this.h,time,visit.look,this.reduced);
  // The windows follow the sky, so the lodge is rebuilt when the light outside changes.
  const windowSky=weather.sky.map((v,i)=>(v+weather.mist[i])*.5),key=[Math.round(weather.night*12),...windowSky.map(v=>Math.round(v*32)),q.tier].join('|');
  if(this.roomKey!==key){
   if(this.room)for(const m of [this.room.ground,this.room.shell,this.room.shade,this.room.cat,...this.room.props])m.dispose();
   const data=createLodge(windowSky,1-weather.night,q.tier<1),groups=new Map();
   // The forest around the lodge is the mountain's own trees and stones.
   for(const o of data.grounds.props){
    if(!groups.has(o.model))groups.set(o.model,[]);
    groups.get(o.model).push(o.x,o.y,o.z,o.scale,Math.cos(o.rot),Math.sin(o.rot),.93+hash(Math.floor(o.x*10),Math.floor(o.z*10),123)*.14,o.sway);
   }
   this.room={ground:new Mesh(g,data.ground),shell:new Mesh(g,data.shell),surfaceRanges:data.surfaceRanges,shade:new Mesh(g,data.shade),cat:new Mesh(g,data.cat),props:[...groups].map(([model,list])=>new Mesh(g,this.modelData.get(model),new Float32Array(list))),grounds:data.grounds};this.roomKey=key;
  }
  const {flicker,lamps,glows}=lodgeLamps(this.room.grounds,time,this.reduced),exposure=light.exposure,burn=Math.max(weather.lamps,.9),sun=light.sun;
  // The guest stands at the hearth warming up; their gear waits by the door.
  const pose=poseLodgeGuest(time,this.reduced),seat=ROOM.seat;
  const facing=Math.atan2(ROOM.fire[0]-seat[0],ROOM.fire[2]-seat[2]),equipment=visit.gear==='ski'?'skis':'board';
  const seated=new Float32Array([seat[0],.15,seat[2],.86,Math.cos(facing),Math.sin(facing),1,0]),leaning=new Float32Array([ROOM.gear[0],.15,ROOM.gear[2],1,Math.cos(.08),Math.sin(.08),1,0]);
  for(const [name,m] of this.riderMeshes)m.instances(name===equipment?leaning:seated);
  const breath=new Float32Array([1.15,0,0,0,1.15*(1+(this.reduced?0:.035*Math.sin(time*1.5))),0,0,0,1.15]);
  const scene=(prog,shadow=0)=>{
   const u=prog.u;
   if(u.uKind)g.uniform1f(u.uKind,0);this.room.ground.draw();
   if(u.uKind)g.uniform1f(u.uKind,1);
   if(shadow)this.room.shell.draw();else{
    for(const {material,first,count} of this.room.surfaceRanges){g.uniform1f(u.uRoomMaterial,material);this.room.shell.draw(first,count)}
    g.uniform1f(u.uRoomMaterial,0);
   }
   for(const m of this.room.props)m.draw();if(shadow)this.room.shade.draw();
   if(!shadow)g.uniform1f(u.uRoomMaterial,4);
   g.uniformMatrix3fv(u.uPoseMatrix,false,breath);g.uniform3fv(u.uPoseOffset,ROOM.cat);this.room.cat.draw();
   if(u.uKind)g.uniform1f(u.uKind,2);
   for(const part of pose){
    if(part.key==='board'||part.key==='skis'||part.key==='pole')continue;
    g.uniformMatrix3fv(u.uPoseMatrix,false,part.matrix);g.uniform3fv(u.uPoseOffset,part.offset);this.riderMeshes.get(part.key).draw();
   }
   g.uniformMatrix3fv(u.uPoseMatrix,false,LEAN);g.uniform3f(u.uPoseOffset,0,.84,0);this.riderMeshes.get(equipment).draw();
   if(!shadow)g.uniform1f(u.uRoomMaterial,0);
  };
  const size=this.shadows[0].size,vp=camera.vp,fw=vp[3]*seat[0]+vp[7]+vp[11]*seat[2]+vp[15],focus=(vp[2]*seat[0]+vp[6]+vp[10]*seat[2]+vp[14])/fw*.5+.5;
  const lens=this.fx?this.lens:0;
  this.draw({
   camera,time,room:true,wind:(.55+weather.wind*.28)*(this.reduced?.30:1),light,night:weather.night,cloud:weather.cloud,cascades:[{span:50,depth:150,size,matrix:lightMatrix(sun,[camera.aim[0],1,camera.aim[2]],50,70,150,size)}],scene,lamps,
   lampPower:[1.55*burn/exposure,(.42+1.75*burn)/exposure],shadowStrength:clamp(1-weather.cloud*.62,0,1),penumbra:.03+.05*weather.cloud,fog:[0,0,0,1],recovery:0,aurora:weather.aurora,tracks:false,sky:null,
   sprites:lodgeSprites(time,flicker,visit.hearts,1/exposure,glows),
   post:{ground:[0,0,0],mist:.0035*weather.fog,mistHeight:5,mistReach:26,mistRange:170,bound:[0,0,0,0],boundHalf:[1,1,1],
    exposure,threshold:Math.max(1.20,light.target*1.6),lens:lens*.65*(this.reduced?.55:1),dof:0,focus,
    night:weather.night,flare:0,lightUV:[.5,.5],lightTint:[0,0,0],grade:weather.grade,saturation:weather.saturation}
  });
 }
 // One frame: shadows, the lit scene, the sky, sprites, then the optical chain.
 draw(f){
  const g=this.gl,q=QUALITY[this.quality],{light,cascades,time}=f,alpine=f.camera.projectionKind==='perspective',aspect=this.w/this.h,sun=light.sun;
  // Stable pixels: an orthographic camera moves in whole art pixels and the
  // finished picture slides the remaining fraction, so nothing shimmers.
  let camera=f.camera,scroll=[0,0],pattern=[0,0];
  if(!alpine&&this.pixel>1){
   const m=lookAt(camera.eye,camera.aim,camera.up),unit=2/camera.lensScale/this.artHeight;
   const sx=(m[0]*camera.aim[0]+m[4]*camera.aim[1]+m[8]*camera.aim[2])/unit,sy=(m[1]*camera.aim[0]+m[5]*camera.aim[1]+m[9]*camera.aim[2])/unit,rx=sx-Math.round(sx),ry=sy-Math.round(sy);
   const move=[0,1,2].map(i=>-(m[i*4]*rx+m[i*4+1]*ry)*unit);
   camera={...camera,eye:camera.eye.map((v,i)=>v+move[i]),aim:camera.aim.map((v,i)=>v+move[i]),vp:relative(camera.vp,move.map(v=>-v))};
   scroll=[rx*this.pixel,ry*this.pixel];pattern=[Math.round(sx),Math.round(sy)];
  }
  const {eye,vp}=camera;
  const viewMatrix=lookAt(eye,camera.aim,camera.up),right=[viewMatrix[0],viewMatrix[4],viewMatrix[8]],up=[viewMatrix[1],viewMatrix[5],viewMatrix[9]],back=[viewMatrix[2],viewMatrix[6],viewMatrix[10]],forward=back.map(v=>-v);
  const setup=(prog,matrix)=>{g.useProgram(prog.p);g.uniformMatrix4fv(prog.u.uVP,false,matrix);g.uniform1f(prog.u.uTime,time);g.uniform1f(prog.u.uWind,f.wind);g.uniformMatrix3fv(prog.u.uPoseMatrix,false,IDENTITY3);g.uniform3f(prog.u.uPoseOffset,0,0,0)};
  // Start from known state: a host page or a test may have left its own.
  for(let unit=0;unit<6;unit++){g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,null);g.bindSampler(unit,null)}
  g.activeTexture(g.TEXTURE0);g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.depthMask(true);g.disable(g.BLEND);g.disable(g.CULL_FACE);g.colorMask(true,true,true,true);g.clearDepth(1);
  g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1.4,2.0);
  for(let i=0;i<cascades.length;i++){
   g.bindFramebuffer(g.FRAMEBUFFER,this.shadows[i].fb);g.viewport(0,0,this.shadows[i].size,this.shadows[i].size);g.clear(g.DEPTH_BUFFER_BIT);
   setup(this.depth,cascades[i].matrix);f.scene(this.depth,i+1);
  }
  g.disable(g.POLYGON_OFFSET_FILL);
  const horizon=light.horizon,brightest=Math.max(...horizon),clear=f.clear||horizon.map(v=>v/(1+brightest));
  g.bindFramebuffer(g.FRAMEBUFFER,this.multisample||this.target);g.viewport(0,0,this.w,this.h);g.clearColor(...clear,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  const skyUniforms=u=>{g.uniform3fv(u.uSun,sun);g.uniform3fv(u.uSunLight,light.sunLight);g.uniform3fv(u.uZenith,light.zenith);g.uniform3fv(u.uHorizon,horizon);g.uniform3fv(u.uGlow,light.glow);g.uniform1f(u.uNight,f.night);g.uniform1f(u.uCloud,f.cloud);g.uniform1f(u.uTime,time)};
  setup(this.scene,vp);
  const u=this.scene.u,near=cascades[0],far=cascades[1]||near,texel=[near.span/near.size,far.span/far.size];
  skyUniforms(u);
  g.uniformMatrix4fv(u.uLightVP0,false,near.matrix);g.uniformMatrix4fv(u.uLightVP1,false,far.matrix);g.uniform2f(u.uNormalOffset,texel[0]*1.7,texel[1]*1.7);
  g.uniform3fv(u.uCamera,eye);g.uniform3fv(u.uViewDir,forward);g.uniform1f(u.uOrtho,alpine?0:1);g.uniform3fv(u.uAmbient,light.ambient);g.uniform3fv(u.uBounce,light.bounce);
  // Reset all scene-specific state, even when a frame reuses the same program.
  g.uniform1f(u.uMountain,f.room?0:1);g.uniform1f(u.uRoomExposure,f.room?1/f.post.exposure:0);g.uniform1f(u.uRoomMaterial,0);
  g.uniform1f(u.uShadowStrength,f.shadowStrength);g.uniform2fv(u.uLampPower,f.lampPower);g.uniform1f(u.uCascades,cascades.length>1?1:0);g.uniform1f(u.uAurora,f.aurora);
  g.uniform4f(u.uShadowInfo,1/near.size,1/far.size,clamp(1.5/near.span,.004,.03),near.depth*f.penumbra/near.span);
  g.uniform4fv(u.uFog,f.fog);g.uniform1f(u.uRecovery,f.recovery);
  const lampData=new Float32Array(64);f.lamps.slice(0,16).forEach((l,i)=>lampData.set(l,i*4));g.uniform4fv(u['uLamps[0]'],lampData);g.uniform1i(u.uLampCount,Math.min(f.lamps.length,16));
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.shadows[0].tex);g.bindSampler(0,this.compare);g.uniform1i(u.uShadow0,0);
  // Indoors there are no tracks: park the atlas where nothing samples it.
  g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.trackAtlas.texture);g.uniform1i(u.uTracks,1);g.uniform2fv(u.uTrackOrigin,f.tracks?this.trackAtlas.origin:[1e7,1e7]);g.uniform1f(u.uTrackSpan,TRACK_SPAN);g.uniform1f(u.uTrackTexel,1/this.trackAtlas.size);
  g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,this.shadows[0].tex);g.uniform1i(u.uShadowDepth0,2);
  g.activeTexture(g.TEXTURE3);g.bindTexture(g.TEXTURE_2D,this.shadows[1].tex);g.bindSampler(3,this.compare);g.uniform1i(u.uShadow1,3);
  g.activeTexture(g.TEXTURE0);f.scene(this.scene,0);
  g.bindSampler(0,null);g.bindSampler(3,null);
  if(f.sky){
   // The sky fills only what the mountains left open, at the far plane.
   const p=this.sky;g.depthMask(false);g.bindVertexArray(this.emptyVAO);g.useProgram(p.p);g.uniform1f(p.u.uPlane,1);skyUniforms(p.u);
   g.uniform3fv(p.u.uForward,forward);g.uniform3fv(p.u.uUp,up);g.uniform2f(p.u.uFrustum,aspect/camera.lensScale,1/camera.lensScale);g.uniform3fv(p.u.uAmbient,light.ambient);
   g.uniform1f(p.u.uStars,f.sky.stars);g.uniform1f(p.u.uAurora,f.sky.aurora);g.uniform1f(p.u.uScroll,f.sky.scroll);
   g.drawArrays(g.TRIANGLES,0,3);g.depthMask(true);
  }
  if(this.multisample){
   g.bindFramebuffer(g.READ_FRAMEBUFFER,this.multisample);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,this.target);
   g.blitFramebuffer(0,0,this.w,this.h,0,0,this.w,this.h,g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT,g.NEAREST);
  }
  const batches=f.sprites;
  if(batches.soft.length||batches.glow.length){
   const p=this.sprites,pu=p.u;
   g.bindFramebuffer(g.FRAMEBUFFER,this.overlay);g.viewport(0,0,this.w,this.h);g.disable(g.DEPTH_TEST);g.depthMask(false);g.enable(g.BLEND);
   g.useProgram(p.p);g.uniformMatrix4fv(pu.uVP,false,vp);g.uniform3fv(pu.uRight,right);g.uniform3fv(pu.uUp,up);g.uniform2f(pu.uPixel,this.h*.5*camera.lensScale,.6*this.sampling);
   g.uniform2f(pu.uSize,this.w,this.h);g.uniform3f(pu.uDepthRange,camera.near,camera.far,alpine?1:0);g.uniform3f(pu.uLightView,dot(sun,right),dot(sun,up),dot(sun,back));g.uniform3fv(pu.uSunLight,light.sunLight);g.uniform3fv(pu.uAmbient,light.ambient);
   g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.sceneDepth);g.uniform1i(pu.uDepth,0);g.bindVertexArray(this.spriteVAO);g.bindBuffer(g.ARRAY_BUFFER,this.spriteBuf);
   if(batches.soft.length){g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.bufferData(g.ARRAY_BUFFER,batches.soft,g.DYNAMIC_DRAW);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,batches.soft.length/SPRITE)}
   // Screen blending keeps added light bounded in the compressed range.
   if(batches.glow.length){g.blendFunc(g.ONE_MINUS_DST_COLOR,g.ONE);g.bufferData(g.ARRAY_BUFFER,batches.glow,g.DYNAMIC_DRAW);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,batches.glow.length/SPRITE)}
   g.disable(g.BLEND);g.bindTexture(g.TEXTURE_2D,null);
  }
  // Depth is rebuilt around the camera's aim, so positions stay precise far down the mountain.
  const origin=camera.aim,post=f.post;
  this.post.render({
   ...post,vao:this.emptyVAO,scene:this.sceneTex,depth:this.sceneDepth,width:this.canvasWidth,height:this.canvasHeight,quality:q,fx:this.fx,camera:{near:camera.near,far:camera.far,eye:eye.map((v,i)=>v-origin[i])},perspective:alpine,
   inverseVP:invert(relative(vp,origin)),project:[camera.lensScale/aspect,camera.lensScale],toCamera:back,viewDir:forward,
   shadowDepth:this.shadows[0].tex,lightVP:relative(near.matrix,origin),sun,sunLight:light.sunLight,ambient:light.ambient,
   ground:[post.ground[0]-origin[1],post.ground[1]-origin[2],post.ground[2],0],bound:[post.bound[0]-origin[0],post.bound[1]-origin[1],post.bound[2]-origin[2],post.bound[3]],time,
   grain:this.reduced?0:Math.floor(time*24)%4096,samples:this.sampling,pixel:this.pixel,scroll,pattern,levels:f.levels||44
  });
  g.activeTexture(g.TEXTURE0);this.frame++;
 }
 reset(){this.clearWorld();this.signature='';this.lastSeed=null;this.trackAtlas.reset()}
}
