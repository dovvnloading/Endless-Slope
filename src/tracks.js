// A camera-local terrain-space track atlas. Each strip stores two independent
// channels: compressed groove (R) and displaced powder ridge (G). Reprojection
// uses absolute world coordinates; the atlas never follows screen coordinates.
import {RIDER_SCALE,SKI_CENTRE,BOARD_EDGE} from './riding.js';
export const TRACK_SPAN=78;
export const trackVert = '#version 300 es\nprecision highp float;\nlayout(location=0) in vec4 aStamp;\nuniform vec2 uOrigin;uniform float uSpan;\nout vec2 vStamp;\nvoid main(){vStamp=aStamp.zw;gl_Position=vec4((aStamp.xy-uOrigin)/uSpan*2.0-1.0,0.0,1.0);}';
export const trackFrag = '#version 300 es\nprecision highp float;in vec2 vStamp;out vec4 color;\nvoid main(){float a=abs(vStamp.x);float groove=(1.0-smoothstep(.20,.59,a))*vStamp.y;float berm=smoothstep(.45,.68,a)*(1.0-smoothstep(.73,1.0,a))*vStamp.y; color=vec4(groove,berm,0.0,1.0);}';
export function trackVertices(tracks,gear,origin,span=TRACK_SPAN){
 const out=[],ski=gear==='ski',lanes=ski?[-1,1]:[0];
 // Resolve both ends from the history. Adjacent triangles share the same
 // edge when a carve tightens or a braking skid opens into a wide scrape.
 function strip(p,lane){
  const brake=p.brakeBlend||0,turn=(p.turn||0)*(1-brake)+(p.brakeSide||1)*brake*.74;
  const load=Math.abs(turn),land=p.land||0;
  const material=p.surface==='ice'?.35:p.surface==='powder'?1:.76;
  const force=1-.55*Math.max(0,lane*turn)+.17*Math.max(0,-lane*turn)+land*.19;
  const strength=material*(p.strength??1)*force;
  const width=((ski?.139:.29)*(1-load*(ski?.15:.48))+(ski?.34:.68)*brake+.085*land)*(p.surface==='powder'?1.18:1);
  const centre=RIDER_SCALE*(ski?lane*SKI_CENTRE:turn*BOARD_EDGE*.8*(1-brake));
  const c=Math.cos(p.h),s=Math.sin(p.h);
  return [-1,1].map(side=>{
   const off=centre+side*width;
   return [p.x+c*off,p.z-s*off,side,strength];
  });
 }
 let prev;
 for(let i=1;i<tracks.length;i++){
  const a=tracks[i-1],b=tracks[i];
  if(a.air||b.air||Math.hypot(b.x-a.x,b.z-a.z)>3||
     b.x<origin[0]-2||b.x>origin[0]+span+2||b.z<origin[1]-2||b.z>origin[1]+span+2){prev=null;continue}
  const next=lanes.map(lane=>strip(b,lane));
  for(let j=0;j<lanes.length;j++){
   const [p,q]=prev?prev[j]:strip(a,lanes[j]),[t,r]=next[j];
   out.push(...p,...q,...r,...p,...r,...t);
  }
  prev=next;
 }
 return new Float32Array(out);
}
export class TrackAtlas{
 constructor(gl,program,textureFactory,size){
  this.gl=gl;this.program=program;this.size=size;this.origin=[0,0];this.stamp=null;this.gear='';this.textureFactory=textureFactory;
  this.vao=gl.createVertexArray();this.buf=gl.createBuffer();gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buf);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);gl.bindVertexArray(null);this.resize(size);
 }
 resize(size){
  const g=this.gl;if(this.texture){g.deleteTexture(this.texture);g.deleteFramebuffer(this.fb)}
  this.size=size;this.texture=this.textureFactory(g,size,size,g.RGBA8,g.RGBA,g.UNSIGNED_BYTE,g.LINEAR);this.fb=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.texture,0);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Track atlas framebuffer incomplete');
  g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.bindFramebuffer(g.FRAMEBUFFER,null);this.stamp=undefined;this.ambientStamp=undefined;
 }
 update(run,ambient=[]){
  const x=Math.floor(run.x/12)*12-TRACK_SPAN/2+6,z=Math.floor(run.z/12)*12-TRACK_SPAN/2+6;
  const stamp=run.tracks.at(-1)||null,ambientStamp=ambient.length?(ambient.stamp??run.seed+'|'+run.time+'|'+ambient.length):'';
  if(stamp===this.stamp&&x===this.origin[0]&&z===this.origin[1]&&this.gear===run.gear&&this.ambientStamp===ambientStamp)return;
  this.origin=[x,z];this.stamp=stamp;this.gear=run.gear;this.ambientStamp=ambientStamp;
  const g=this.gl,p=this.program,player=trackVertices(run.tracks,run.gear,this.origin),other=trackVertices(ambient,'ski',this.origin),data=new Float32Array(player.length+other.length);data.set(player);data.set(other,player.length);
  // Unit 1 was sampled during the previous frame. Unbind it before attaching.
  g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,null);g.activeTexture(g.TEXTURE0);
  g.bindFramebuffer(g.FRAMEBUFFER,this.fb);g.viewport(0,0,this.size,this.size);g.disable(g.DEPTH_TEST);g.disable(g.BLEND);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
  if(data.length){g.useProgram(p.p);g.uniform2fv(p.u.uOrigin,this.origin);g.uniform1f(p.u.uSpan,TRACK_SPAN);g.bindVertexArray(this.vao);g.bindBuffer(g.ARRAY_BUFFER,this.buf);g.bufferData(g.ARRAY_BUFFER,data,g.DYNAMIC_DRAW);g.enable(g.BLEND);g.blendEquation(g.MAX);g.blendFunc(g.ONE,g.ONE);g.drawArrays(g.TRIANGLES,0,data.length/4);g.disable(g.BLEND);g.blendEquation(g.FUNC_ADD)}
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.enable(g.DEPTH_TEST);
 }
 reset(){this.stamp=undefined;this.ambientStamp=undefined;this.gear=''}
}
