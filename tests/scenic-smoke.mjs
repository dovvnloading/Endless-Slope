// Deterministic browser render fixtures. The fixture replaces only the HTML;
// every scene imports the same built modules that GitHub Pages will publish.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {createDevServer} from '../tools/serve.mjs';

const basePath=process.env.BASE_URL_PATH||'/';
const server=await createDevServer(resolve(process.env.STATIC_DIRECTORY||'.'),{basePath});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
const origin='http://127.0.0.1:'+server.address().port,url=origin+basePath;
const fixture='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Alpine rendering review</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#283b48}canvas{display:block;width:100%;height:100%}</style></head><body><canvas id="scene"></canvas></body></html>';
const scenarios=[
 {name:'alps-pines-day',z:80},
 {name:'alps-meadow-day',z:860},
 {name:'alps-lake-day',lake:true},
 {name:'alps-granite-day',z:2220},
 {name:'alps-outskirts-day',z:2840},
 {name:'alps-pines-golden',z:80,timeOfDay:'golden'},
 {name:'alps-lake-blue',lake:true,timeOfDay:'blue',weather:'flurries'},
 {name:'alps-outskirts-night',z:2840,timeOfDay:'night'},
 {name:'alps-granite-snow',z:2220,weather:'snow'},
 {name:'alps-classic',z:860,camera:'classic'},
 {name:'alps-mobile',z:80,viewport:{width:390,height:844},quality:'medium'},
 {name:'alps-mobile-snow',z:2220,viewport:{width:320,height:568},quality:'low',weather:'snow',reduced:true},
 {name:'alps-landscape',z:860,viewport:{width:844,height:390},quality:'medium'},
 {name:'alps-granite-ridge',seed:45,x:-90,z:2100},
 {name:'alps-lake-shore',seed:25,x:-65.85,z:1709.89},
 ...[-90,90].map(x=>({name:'alps-wide-edge-'+(x<0?'left':'right'),z:2220,x,viewport:{width:2400,height:1000},photo:{zoom:.82,panX:Math.sign(x)*12,panZ:12}})),
 {name:'alps-mobile-edge',z:1540,x:90,viewport:{width:390,height:844},photo:{zoom:.82,panX:12,panZ:-12}}
];
let browser;
const errors=[],summaries=[];
await mkdir('artifacts',{recursive:true});
try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 for(const spec of scenarios){
  const context=await browser.newContext({viewport:spec.viewport||{width:1280,height:800},deviceScaleFactor:1,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(90000);
  page.on('pageerror',e=>errors.push(spec.name+': '+String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(spec.name+': '+m.text())});
  page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)errors.push(spec.name+': '+r.status()+' '+r.url())});
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:fixture}));
  await page.goto(url,{waitUntil:'load'});
  const result=await page.evaluate(async spec=>{
   const [{Renderer},{Run,route,alpineLake,height},{planCamera}]=await Promise.all([import('./src/renderer.js'),import('./src/world.js'),import('./src/camera.js')]);
   const canvas=document.querySelector('#scene');
   const run=new Run(spec.seed??1234,'board','zen'),lake=alpineLake(1600,run.seed);
   run.z=spec.lake?lake.z:spec.z;run.x=spec.lake?lake.x:(spec.x??route(run.z,run.seed));
   run.distance=run.z;run.time=42;run.speed=15;run.world.ensure(run.z);
   const renderer=new Renderer(canvas,{quality:spec.quality||'high',camera:spec.camera||'alpine',timeOfDay:spec.timeOfDay||'day',weather:spec.weather||'clear',fx:true,lens:.45,reduced:!!spec.reduced});
   renderer.photo={zoom:1,panX:0,panZ:0,...spec.photo};
   const camera=planCamera(null,run,0,canvas.width/canvas.height,renderer.photo,{view:spec.camera||'alpine',reduced:!!spec.reduced}),matrix=camera.vp;
   const project=(x,z)=>{const y=height(x,z,run.seed)+1,w=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];return [(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/w,(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/w]};
   const rider=project(run.x,run.z),hazard=project(run.x,run.z+18);
   const g=renderer.gl;
   const pixels=()=>{const out=new Uint8Array(canvas.width*canvas.height*4);g.readPixels(0,0,canvas.width,canvas.height,g.RGBA,g.UNSIGNED_BYTE,out);return out};
   const fingerprint=bytes=>{let hash=2166136261;for(const b of bytes)hash=Math.imul(hash^b,16777619);return hash>>>0};
   renderer.render(run,0,false);
   const first=pixels(),initial=fingerprint(first),renderError=g.getError();
   renderer.render(run,0,false);const repeated=fingerprint(pixels());
   // A real camera switch must change the image; returning must recover the
   // exact frozen composition, including its seeded snowfall and sky.
   renderer.settings({camera:spec.camera==='classic'?'alpine':'classic'});renderer.render(run,0,false);
   const alternate=fingerprint(pixels());
   renderer.settings({camera:spec.camera||'alpine'});renderer.render(run,0,false);
   const restored=fingerprint(pixels());
   let minimum=255,maximum=0,total=0,red=0,blue=0;
   for(let i=0;i<first.length;i+=4){const y=first[i]*.2126+first[i+1]*.7152+first[i+2]*.0722;minimum=Math.min(minimum,y);maximum=Math.max(maximum,y);total+=y;red+=first[i];blue+=first[i+2]}
   // Read geometry coverage from the real scene depth texture, not from a
   // guessed snow color. Sky leaking through missing chunks/terrain edges in
   // the bottom quarter is a regression even if the color image looks bright.
   const compile=(type,source)=>{const shader=g.createShader(type);g.shaderSource(shader,source);g.compileShader(shader);if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader));return shader};
   const vertex=compile(g.VERTEX_SHADER,'#version 300 es\nprecision highp float;out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}');
   const fragment=compile(g.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;in vec2 uv;uniform sampler2D depth;out vec4 outColor;void main(){float covered=1.-step(.999999,texture(depth,uv).r);outColor=vec4(vec3(covered),1.);}');
   const program=g.createProgram();g.attachShader(program,vertex);g.attachShader(program,fragment);g.linkProgram(program);if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));
   const target=g.createFramebuffer(),texture=g.createTexture(),w=160,h=100;
   g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,texture);g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,w,h,0,g.RGBA,g.UNSIGNED_BYTE,null);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST);
   g.bindFramebuffer(g.FRAMEBUFFER,target);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,texture,0);if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Depth review framebuffer is incomplete');
   g.viewport(0,0,w,h);g.useProgram(program);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,renderer.sceneDepth);g.uniform1i(g.getUniformLocation(program,'depth'),1);g.bindVertexArray(renderer.emptyVAO);g.disable(g.DEPTH_TEST);g.drawArrays(g.TRIANGLES,0,3);
   const coverage=new Uint8Array(w*h*4);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,coverage);
   let bottom=0;for(let i=0;i<w*25;i++)bottom+=coverage[i*4]>127?1:0;
   let top=0;for(let i=w*(h-10);i<w*h;i++)top+=coverage[i*4]>127?1:0;
   const coverageError=g.getError();g.bindFramebuffer(g.FRAMEBUFFER,null);g.bindVertexArray(null);g.deleteFramebuffer(target);g.deleteTexture(texture);g.deleteProgram(program);g.deleteShader(vertex);g.deleteShader(fragment);
   // Restore the production framebuffer and viewport before the screenshot.
   renderer.render(run,0,false);
   return {initial,repeated,alternate,restored,renderError,coverageError,bottomCoverage:bottom/(w*25),topSky:1-top/(w*10),range:maximum-minimum,mean:total/(first.length/4),red:red/(first.length/4),blue:blue/(first.length/4),width:canvas.width,height:canvas.height,seed:run.seed,x:run.x,z:run.z,rider,hazard,worldChunks:run.world.chunks.size};
  },spec);
  await page.screenshot({path:'artifacts/'+spec.name+'.png'});
  summaries.push({name:spec.name,...result});
  assert.equal(result.renderError,0,spec.name+': WebGL render error');assert.equal(result.coverageError,0,spec.name+': depth readback error');
  assert.ok(result.range>35&&result.mean>12,spec.name+': rendered scene must have visible detail');
  assert.equal(result.initial,result.repeated,spec.name+': frozen photo must not drift between frames');
  assert.notEqual(result.initial,result.alternate,spec.name+': Alpine and Classic must produce distinct framing');
  assert.equal(result.initial,result.restored,spec.name+': switching back must restore the frozen image');
  assert.ok(result.bottomCoverage>.98,spec.name+': terrain must cover the bottom of the viewport, got '+result.bottomCoverage);
  if(['alps-pines-day','alps-meadow-day','alps-lake-day'].includes(spec.name))assert.ok(result.topSky>.4,spec.name+': the panorama must reveal sky and summits instead of cropped canyon walls');
  assert.ok(result.worldChunks<=6,spec.name+': render must not grow simulation chunks');
  assert.ok([...result.rider,...result.hazard].every(Number.isFinite),spec.name+': projected riding line must be finite');
  if(!spec.photo)assert.ok([...result.rider,...result.hazard].every(v=>Math.abs(v)<1),spec.name+': rider and nearby riding line must remain in frame');
  if(spec.timeOfDay==='night')assert.ok(result.blue>result.red,spec.name+': moonlight should keep a cool palette');
  await context.close();console.log('Scenic frame passed:',spec.name,'coverage',result.bottomCoverage.toFixed(3));
 }
 assert.deepEqual(errors,[],'Unexpected scenic browser errors');
 console.log('Alpine scenic review passed: five regions, frozen lake, four light conditions, snowfall, both cameras, three mobile layouts, world edges, frozen photo restoration and complete foreground geometry.');
}finally{
 await writeFile('artifacts/scenic-review.json',JSON.stringify({scenarios:summaries,errors},null,2)+'\n');
 await browser?.close();await new Promise(done=>server.close(done));
}
