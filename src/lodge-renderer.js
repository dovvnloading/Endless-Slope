import {clamp,hash} from './world.js';
import {firelight,lodgeCamera,targets,projectPoint,floorPoint,COMPANION,walker} from './lodge.js';
import {createLodge} from './lodge-model.js';
import {SHELL,FIRE,lampData,readLighting} from './lodge-light.js';
import {poseWalking,poseSeated,IDENTITY3} from './rider.js';
import {lookAt,mul,ortho,norm,cross,sub} from './math.js';
import {houseVert,houseFrag,depthFrag,fleckVert,fleckFrag,quadVert,blurFrag,finishFrag} from './lodge-shaders.js';

function geometry(g,data,layout){
 const vao=g.createVertexArray(),buffer=g.createBuffer(),width=layout.reduce((a,b)=>a+b);
 g.bindVertexArray(vao);
 g.bindBuffer(g.ARRAY_BUFFER,buffer);
 g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);
 let offset=0;
 layout.forEach((size,i)=>{
  g.enableVertexAttribArray(i);g.vertexAttribPointer(i,size,g.FLOAT,false,width*4,offset*4);
  offset+=size;
 });
 return {vao,count:data.length/width};
}

async function texture(g,url,wrap=g.REPEAT){
 const image=new Image();
 image.src=url.href;
 await image.decode();
 const id=g.createTexture();
 g.activeTexture(g.TEXTURE0);
 g.bindTexture(g.TEXTURE_2D,id);
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,image);
 g.generateMipmap(g.TEXTURE_2D);
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,wrap);
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,wrap);
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
 return id;
}

async function lightmap(g,buffer,parts,meshes){
 const bake=readLighting(buffer,parts);
 // These four independent transport channels are data, not a colour with
 // transparency. Never let the browser multiply the lighting by occlusion.
 const image=await createImageBitmap(new Blob([bake.image],{type:'image/webp'}),{
  colorSpaceConversion:'none',premultiplyAlpha:'none',imageOrientation:'none'
 });
 const id=g.createTexture();
 try{
  if(image.width!==bake.width||image.height!==bake.height)throw Error('Invalid lightmap dimensions');
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,id);
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,image);
  // Each island has edge padding for bilinear sampling. Generating mips
  // across unrelated islands would pull light through walls at a distance.
  for(const filter of [g.TEXTURE_MAG_FILTER,g.TEXTURE_MIN_FILTER])g.texParameteri(g.TEXTURE_2D,filter,g.LINEAR);
  for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,axis,g.CLAMP_TO_EDGE);
 }finally{image.close()}
 for(const key of SHELL){
  g.bindVertexArray(meshes[key].vao);
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER,bake.uv[key],g.STATIC_DRAW);
  g.enableVertexAttribArray(5);g.vertexAttribPointer(5,2,g.UNSIGNED_SHORT,true,0,0);
 }
 g.bindVertexArray(null);
 return id;
}

// A small seamless field, trilinearly sampled by the fire, wood and water.
function turbulence(g){
 const id=g.createTexture();
 g.bindTexture(g.TEXTURE_3D,id);
 const data=Uint8Array.from({length:32**3},(_,i)=>hash(i,89,717)*256);
 g.texImage3D(g.TEXTURE_3D,0,g.R8,32,32,32,0,g.RED,g.UNSIGNED_BYTE,data);
 g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MIN_FILTER,g.LINEAR);
 g.bindTexture(g.TEXTURE_3D,null);
 return id;
}


const maps=['Wood','Floor','Rock','Hide','Tartan','Brick','Snow'];
const imageFiles=['rough-wood','wood-floor','rock-boulder-dry','brown-leather','wool-boucle','rock-wall-08','snow-02'];
const zero=[0,0,0];
function target(g,w,h,color=true,depth=true){
 const fb=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,fb);
 function attach(z){
  const id=g.createTexture();g.bindTexture(g.TEXTURE_2D,id);
  g.texStorage2D(g.TEXTURE_2D,1,z?g.DEPTH_COMPONENT24:g.RGBA8,w,h);
  for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,axis,g.CLAMP_TO_EDGE);
  for(const filter of [g.TEXTURE_MAG_FILTER,g.TEXTURE_MIN_FILTER])g.texParameteri(g.TEXTURE_2D,filter,z&&color?g.NEAREST:g.LINEAR);
  if(z&&!color)g.texParameteri(g.TEXTURE_2D,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);
  g.framebufferTexture2D(g.FRAMEBUFFER,z?g.DEPTH_ATTACHMENT:g.COLOR_ATTACHMENT0,g.TEXTURE_2D,id,0);
  return id;
 }
 if(!color){g.drawBuffers([g.NONE]);g.readBuffer(g.NONE)}
 const rgb=color?attach(false):null,z=depth?attach(true):null;
 if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Incomplete lodge render target');
 g.bindFramebuffer(g.FRAMEBUFFER,null);
 return {fb,w,h,rgb,z,dispose(){g.deleteTexture(rgb);g.deleteTexture(z);g.deleteFramebuffer(fb)}};
}
function yawPose(yaw,scale){
 const c=Math.cos(yaw)*scale,s=Math.sin(yaw)*scale;
 return [c,0,-s,0,scale,0,s,0,c];
}
function transform(m,v){
 return [0,1,2].map(i=>m[i]*v[0]+m[i+3]*v[1]+m[i+6]*v[2]);
}
export class LodgeRenderer{
 constructor(g,program,riders){
  this.g=g;this.riders=riders;
  this.menuPlayer={...walker(),yaw:.255};
  this.house=program(g,houseVert,houseFrag);
  this.depth=program(g,houseVert,depthFrag);
  this.fx=program(g,fleckVert,fleckFrag);
  this.blur=program(g,quadVert,blurFrag);
  this.finish=program(g,quadVert,finishFrag);
  this.noise=turbulence(g);
  this.shadow=target(g,1024,1024,false,true);
  this.light=mul(ortho(14,11,.1,25),lookAt([.76,11,-1.7],[0,0,0],[0,0,-1]));
  this.points=new Float32Array(1536*8);
  this.quad=geometry(g,new Float32Array([-1,-1,1,-1,-1,1,1,1]),[2]);
  this.instances=g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER,this.instances);
  g.bufferData(g.ARRAY_BUFFER,this.points.byteLength,g.DYNAMIC_DRAW);
  for(let i=1;i<=2;i++){
   g.enableVertexAttribArray(i);g.vertexAttribPointer(i,4,g.FLOAT,false,32,(i-1)*16);
   g.vertexAttribDivisor(i,1);
  }
  this.screen=g.createVertexArray();g.bindVertexArray(null);
 }
 async load(){
  const lighting=fetch(new URL('../assets/lodge/lighting.bin',import.meta.url)).then(response=>{
   if(!response.ok)throw Error('Could not load lodge lighting: '+response.status);
   return response.arrayBuffer();
  });
  const textures=Promise.all(imageFiles.map(name=>texture(this.g,new URL(`../assets/lodge/${name}.webp`,import.meta.url))));
  const {parts,lights,halos}=createLodge();
  this.halos=halos;
  this.parts={};
  for(const [key,mesh] of Object.entries(parts))this.parts[key]=geometry(this.g,mesh,[3,3,3,1]);
  this.lamps=lampData(lights);
  this.g.bindVertexArray(null);
  [this.maps,this.lightmap]=await Promise.all([textures,lighting.then(bytes=>lightmap(this.g,bytes,parts,this.parts))]);
 }
 resize(w,h){
  if(this.scene?.w===w&&this.scene?.h===h)return;
  for(const t of [this.scene,this.a,this.b])t?.dispose();
  this.scene=target(this.g,w,h);
  const small=[Math.ceil(w/4),Math.ceil(h/4)];
  this.a=target(this.g,...small,true,false);
  this.b=target(this.g,...small,true,false);
 }
 hit(x,y){
  const cam=this.camera;
  if(!cam)return null;
  let min=1,key=null;
  for(const [name,object] of Object.entries(targets)){
   const [u,v,,w]=projectPoint(cam,object.position);
   if(w<=0)continue;
   const d=Math.hypot((x-u)*cam.aspect,y-v);
   const range=Math.max(.027,Math.min(.17,({fire:.91,cat:.48,cocoa:.261,gear:.6,door:.998})[name]/w));
   if(d/range<min){key=name;min=d/range}
  }
  return key||floorPoint(cam,x,y);
 }
 drawRoom(shader,vp,room,actors,t,shadow){
  const g=this.g,u=shader.u,parts=this.parts;
  g.useProgram(shader.p);g.uniformMatrix4fv(u.uVP,false,vp);
  const place=(pos,m=IDENTITY3)=>{g.uniform3fv(u.uBase,pos);g.uniformMatrix3fv(u.uTransform,false,m)};
  const draw=mesh=>{g.bindVertexArray(mesh.vao);g.drawArrays(g.TRIANGLES,0,mesh.count)};
  if(!shadow){
   g.uniform1i(u.uRider,0);
   g.uniform1i(u.uBaked,1);
   place(zero);draw(parts.interior);
   if(!room.overhead){draw(parts.front);draw(parts.roof)}
   g.uniform1i(u.uBaked,0);
   draw(parts.ground);
  }
  const breath=.004*Math.sin(t*2.2);
  place([1.625,.32+breath,-2.836],yawPose(-.236,1+breath));draw(parts.cat);
  place([2.27,.022,4.137],yawPose(Math.PI,1));draw(parts[room.gear]);
  if(!shadow)g.uniform1i(u.uRider,1);
  for(const {p,meshes,pose} of actors){
   const rot=yawPose(p.yaw,.834);
   for(const part of pose){
    const m=part.matrix,o=transform(rot,part.offset);
    const joint=[...transform(rot,m.subarray(0,3)),...transform(rot,m.subarray(3,6)),...transform(rot,m.subarray(6,9))];
    place([p.x+o[0],.036+o[1],p.z+o[2]],joint);
    meshes.get(part.key).draw();
   }
  }
 }
 particles(room,t,tier,light,reduced,optics){
  const g=this.g,u=this.fx.u,cam=this.camera,direction=norm(sub(cam.aim,cam.eye));
  const right=norm(cross(direction,[0,1,0])),up=cross(right,direction);
  const buf=this.points;
  let n=0;
  const emit=(x,y,z,w,h,type,a,seed=0)=>{
   buf[n++]=x;buf[n++]=y;buf[n++]=z;buf[n++]=w;
   buf[n++]=h;buf[n++]=type;buf[n++]=a;buf[n++]=seed;
  };
  for(const [x,y,z,r,k] of this.halos)emit(x,y,z+.022,r,r,0,k*(.6+.48*optics));
  for(let i=0;i<4;i++)emit(0,.75,-4.242+i*.159,.814,.506+(room.warmed?.181:.023),2,.914,i);
  emit(0,.691,-3.532,1.52,1.05,0,.47*light);
  for(let i=0;i<31;i++){
   const a=(hash(i,9,431)+t*(.63+hash(i,3,44)*.675))%1;
   emit((hash(i,1,624)-.5)*1.28+.055*Math.sin(t*8+i),.397+a*.885,-3.735,.016,.027,5,1-a);
  }
  for(let i=0;i<14;i++){
   const a=(i/14+t*.51)%1;
   emit(.517+.063*Math.sin(t*1.89+i*.28)*a,.836+a*.472,-.317,.041+a*.078,.114,3,
    Math.sin(a*Math.PI)*(room.cocoa?.028:.162),i);
  }
  const weather=room.weather,count=Math.min(830,Math.round(weather.snow*(75+tier*69)*(reduced?.22:1)));
  if(room.overhead)for(const side of [-1,1])for(let i=0;i<10;i++){
   const u=(i*.1+t*.24)%1,drift=u*(.61+.2*Math.sin(3*u+t)+weather.wind*.37);
   emit(side*.47+drift,5.825+u*2.4,-4.14-.285*u,.175+.616*u,.28+.523*u,3,(1-u)*.298);
  }
  for(let i=0;i<count;i++){
   const a=(hash(i,4,52)+t*(.056+.089*hash(i,3,52)))%1;
   const x=(hash(i,0,52)-.5)*31+weather.wind*(a-.5)*1.47,z=(hash(i,1,52)-.5)*30;
   if(Math.abs(x)<6.86&&Math.abs(z)<4.908)continue;
   const size=.019+.038*hash(i,5,52);
   emit(x,9.42-a*9.95,z,size,size,1,.66);
  }
  for(const event of room.hearts){
   const age=room.time-event.time,pos=targets[event.at==='mug'?'cocoa':event.at]?.position;
   if(!pos||age>1.9)continue;
   emit(pos[0]+(event.seed-.5)*.47,pos[1]+.46+(reduced?0:age*.43),pos[2]+.05,.119,.119,4,Math.min(1,age*8,(1.9-age)*2));
  }
  g.useProgram(this.fx.p);g.uniform3fv(u.uRight,right);g.uniform3fv(u.uUp,up);
  g.uniformMatrix4fv(u.uVP,false,cam.vp);g.uniform1f(u.uTime,t);
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_3D,this.noise);g.uniform1i(u.uNoise,0);
  g.enable(g.BLEND);g.depthMask(false);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
  g.bindVertexArray(this.quad.vao);g.bindBuffer(g.ARRAY_BUFFER,this.instances);
  g.bufferSubData(g.ARRAY_BUFFER,0,buf,0,n);
  g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,n/8);
  g.bindTexture(g.TEXTURE_3D,null);g.disable(g.BLEND);g.depthMask(true);
 }
 render(room,dt,{canvasWidth:w,canvasHeight:h,reduced,lens,fx,rider},tier){
  const g=this.g,cam=this.camera=lodgeCamera(w,h,room,g.canvas.clientHeight);
  const time=reduced?0:room.time,weather=room.weather;
  const light=firelight(time,reduced)*(room.warmed?1.31:1);
  const event=room.walking&&!reduced&&room.hearts.at(-1),age=event?room.time-event.time:Infinity;
  const action=age<1.9&&room.player.speed<.15?{
   at:event.at,amount:clamp(Math.min(age*3.6,(1.9-age)*2.3),0,1)
  }:null;
  // Show the selected rider face-on at the entrance. Opening the menu
  // leaves their actual position and camera intact for the next walk.
  const player=room.walking?room.player:this.menuPlayer;
  const actors=[
   {p:player,meshes:this.riders[rider],pose:poseWalking(player,time,reduced,action)},
   {p:COMPANION,meshes:this.riders[rider==='female'?'male':'female'],pose:poseSeated(time,reduced)}
  ];
  this.resize(w,h);
  const start=target=>{g.bindFramebuffer(g.FRAMEBUFFER,target.fb);g.viewport(0,0,target.w,target.h)};
  const bind=(tex,id,u)=>{g.activeTexture(g.TEXTURE0+id);g.bindSampler(id,null);g.bindTexture(g.TEXTURE_2D,tex);g.uniform1i(u,id)};
  g.disable(g.BLEND);g.disable(g.CULL_FACE);g.enable(g.DEPTH_TEST);g.depthMask(true);
  g.depthFunc(g.LEQUAL);g.clearDepth(1);
  start(this.shadow);g.clear(g.DEPTH_BUFFER_BIT);
  this.drawRoom(this.depth,this.light,room,actors,time,true);
  start(this.scene);
  const day=clamp(1-weather.night*1.384,0,1);
  g.clearColor(.055+.596*day,.107+.647*day,.217+.659*day,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  const u=this.house.u;
  g.useProgram(this.house.p);
  this.maps.forEach((tex,i)=>bind(tex,i,u['u'+maps[i]]));
  bind(this.shadow.z,7,u.uShadow);
  bind(this.lightmap,8,u.uLightmap);
  g.uniform3fv(u.uEye,cam.eye);
  g.uniform3f(u.uFoot,player.x,0,player.z);
  g.uniform4fv(u.uHearth,FIRE);
  g.uniform4fv(u['uLamp[0]'],this.lamps);g.uniform1i(u.uCount,this.lamps.length/4);
  g.uniform1f(u.uTime,time);g.uniform1f(u.uFire,light);
  g.uniformMatrix4fv(u.uLight,false,this.light);
  g.uniform4f(u.uWeather,day,weather.cloud,weather.wind,weather.key[1]);
  this.drawRoom(this.house,cam.vp,room,actors,time,false);
  this.particles(room,time,tier,light,reduced,fx?lens:0);
  g.bindVertexArray(this.screen);g.disable(g.DEPTH_TEST);
  const q=this.blur.u;
  g.useProgram(this.blur.p);
  start(this.a);bind(this.scene.rgb,0,q.uImage);g.uniform2f(q.uStep,1.31/this.a.w,0);g.uniform1i(q.uSource,1);
  g.drawArrays(g.TRIANGLES,0,3);
  start(this.b);bind(this.a.rgb,0,q.uImage);g.uniform2f(q.uStep,0,1.31/this.b.h);g.uniform1i(q.uSource,0);
  g.drawArrays(g.TRIANGLES,0,3);
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,w,h);
  const f=this.finish.u;
  g.useProgram(this.finish.p);bind(this.scene.rgb,0,f.uImage);bind(this.b.rgb,1,f.uBloom);
  g.uniform2f(f.uSize,w,h);g.uniform1f(f.uFx,fx?lens:0.);
  g.drawArrays(g.TRIANGLES,0,3);
  g.bindVertexArray(null);g.activeTexture(g.TEXTURE0);
 }
}
