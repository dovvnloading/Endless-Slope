// Pixel-level regression for the actual scene shader, independent of game
// assets and camera framing. Near and distant terrain receive the same input.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {sceneVert,sceneFrag} from '../src/shaders.js';

const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:64,height:64}});
 const report=await page.evaluate(({vert,frags})=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;document.body.append(canvas);
  const gl=canvas.getContext('webgl2',{antialias:false,preserveDrawingBuffer:true});
  function check(v,msg){if(!v)throw Error(msg)}
  check(gl,'WebGL 2 is required for the material regression');
  function shader(kind,src){const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);check(gl.getShaderParameter(s,gl.COMPILE_STATUS),gl.getShaderInfoLog(s));return s}
  const I4=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],I3=[1,0,0,0,1,0,0,0,1];
  const center=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1];
  function texture(unit,depth=false,compare=false,depthValue=65535){
   gl.activeTexture(gl.TEXTURE0+unit);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
   if(depth)gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT16,1,1,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_SHORT,new Uint16Array([depthValue]));
   else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   if(depth){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,compare?gl.COMPARE_REF_TO_TEXTURE:gl.NONE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL)}
   check(gl.getError()===gl.NO_ERROR,'texture setup');return t;
  }
  // The near cascade is deliberately shadowed; the far cascade is lit.
  // This exposes accidental switches in shadow selection at the mesh seam.
  const textures=[texture(0,true,true,16384),texture(1),texture(2,true,false,16384),texture(3,true,true)];
  const result=[];gl.viewport(0,0,64,64);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  for(let tier=0;tier<frags.length;tier++){
   const vs=shader(gl.VERTEX_SHADER,vert),fs=shader(gl.FRAGMENT_SHADER,frags[tier]),prog=gl.createProgram();
   gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);check(gl.getProgramParameter(prog,gl.LINK_STATUS),gl.getProgramInfoLog(prog));gl.useProgram(prog);
   const u=n=>gl.getUniformLocation(prog,n),f=(n,x)=>gl.uniform1f(u(n),x),i=(n,x)=>gl.uniform1i(u(n),x),
    v2=(n,x)=>gl.uniform2fv(u(n),x),v3=(n,x)=>gl.uniform3fv(u(n),x),v4=(n,x)=>gl.uniform4fv(u(n),x),m4=(n,x)=>gl.uniformMatrix4fv(u(n),false,x);
   gl.uniformMatrix3fv(u('uPoseMatrix'),false,I3);v3('uPoseOffset',[0,0,0]);v2('uNormalOffset',[0,0]);f('uWind',0);f('uTime',2);
   v3('uSun',[.4,.85,.3428]);v3('uSunLight',[1.6,1.4,1.25]);v3('uAmbient',[.23,.26,.30]);v3('uBounce',[.14,.18,.22]);
   v3('uZenith',[.3,.45,.7]);v3('uHorizon',[.6,.65,.7]);v3('uGlow',[.4,.22,.1]);f('uNight',0);f('uCloud',.05);
   f('uOrtho',1);v3('uViewDir',[0,-1,0]);f('uShadowStrength',.8);f('uAurora',0);v2('uLampPower',[1,1]);f('uRecovery',0);
   v4('uFog',[.0007,.0008,28,1]);i('uLampCount',0);f('uCascades',2);v4('uShadowInfo',[1,1,.02,1]);
   v2('uTrackOrigin',[1e7,1e7]);f('uTrackSpan',100);f('uTrackTexel',1/128);
   i('uShadow0',0);i('uTracks',1);i('uShadowDepth0',2);i('uShadow1',3);
   const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
   for(let k=1;k<5;k++)gl.disableVertexAttribArray(k);
   gl.vertexAttrib3f(1,.34,.9,.27);gl.vertexAttrib4f(3,0,0,0,1);gl.vertexAttrib4f(4,1,0,1,0);
   function render(kind,tint,mountain=1,x0=40,z0=2200,shadowed=false,distance=100,roomExposure=0,roomMaterial=0){
    const w=20,h=20,y=-360;
    m4('uLightVP0',shadowed?center:I4);m4('uLightVP1',shadowed?center:I4);
    v3('uCamera',[x0+10,y+20,z0+distance]);m4('uVP',[2/w,0,0,0,0,0,0,0,0,2/h,0,0,-2*x0/w-1,-2*z0/h-1,0,1]);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([x0,y,z0,x0+w,y-6,z0,x0,y-3,z0+h,x0+w,y-6,z0,x0+w,y-9,z0+h,x0,y-3,z0+h]),gl.STATIC_DRAW);
    gl.vertexAttrib3fv(2,tint);f('uKind',kind);f('uMountain',mountain);f('uRoomExposure',roomExposure);f('uRoomMaterial',roomMaterial);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,6);const a=new Uint8Array(64*64*4);gl.readPixels(0,0,64,64,gl.RGBA,gl.UNSIGNED_BYTE,a);
    check(gl.getError()===gl.NO_ERROR,'draw/read error tier '+tier);check(a.every((v,j)=>j%4!==3||v===255),'incomplete fixture geometry');return a;
   }
   const stats=a=>{let s=[0,0,0];for(let k=0;k<a.length;k+=4)for(let c=0;c<3;c++)s[c]+=a[k+c];return s.map(v=>+(v/(64*64)).toFixed(2))};
   const delta=(a,b)=>{let max=0,n=0;for(let k=0;k<a.length;k++){const d=Math.abs(a[k]-b[k]);max=Math.max(max,d);if(d)n++}return {max,n}};
   const swatches={rock:[.46,.479,.48],snow:[.91,.93,.95],ice:[.675,.767,.838],mixed:[.72,.75,.76]},comparisons={};
   for(const [name,tint] of Object.entries(swatches)){
    const a=render(0,tint),b=render(3,tint),c=render(0,tint),seam=delta(a,b),repeat=delta(a,c);
    check(seam.max<=1,'near/far material discontinuity: '+name+' '+JSON.stringify(seam));check(repeat.max===0,'unstable repeated frame');
    comparisons[name]={mean:stats(a),seam,repeat};
   }
   check(comparisons.rock.mean[0]+30<comparisons.snow.mean[0],'rock and snow must be distinct');
   check(comparisons.ice.mean[2]>comparisons.ice.mean[0],'ice must retain its cool signature');
   const shadowA=render(0,swatches.rock,1,40,2200,true),shadowB=render(3,swatches.rock,1,40,2200,true),open=render(0,swatches.rock);
   const shadow=delta(shadowA,shadowB);check(shadow.max<=1,'cascade seam');check(delta(shadowA,open).n>0,'shadow fixture not active');
   const fogA=render(0,swatches.snow,1,40,2200,false,320),fogB=render(3,swatches.snow,1,40,2200,false,320),haze=delta(fogA,fogB);
   check(haze.max<=1,'haze seam');
   const lodge=render(0,swatches.rock,0),mountain=render(0,swatches.rock,1);
   check(delta(lodge,mountain).n>0,'lodge material branch must remain separate');
   const cloth=[.63,.38,.24];
   const indoor=render(1,cloth,0,0,0,false,100,1,1);
   const outdoor=render(1,cloth,1,0,0);
   check(delta(indoor,outdoor).n>0,'room material fixture must change the image');
   const restored=render(0,swatches.rock,1);
   check(delta(mountain,restored).max===0,'returning from the room must restore the mountain pixels');
   const outer=render(3,swatches.rock,1,140,2200);
   result.push({tier,comparisons,shadow,haze,lodge:stats(lodge),outer:stats(outer)});
   gl.deleteBuffer(buf);gl.deleteVertexArray(vao);gl.deleteProgram(prog);gl.deleteShader(vs);gl.deleteShader(fs);
  }
  for(const t of textures)gl.deleteTexture(t);
  return result;
 },{vert:sceneVert,frags:[0,1,2,3].map(sceneFrag)});
 assert.equal(report.length,4);
 console.log('Terrain material review passed:',JSON.stringify(report));
}finally{await browser.close()}
