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
 // Select genuinely generated landmarks on the shipped terrain. These are
 // photographs of normal placements, not scaled art-gallery stand-ins.
 {name:'life-rest-skis-classic',seed:7,lifeLandmark:{type:'rest',variant:0},camera:'classic',quality:'high',photo:{zoom:1.65}},
 {name:'life-patrol-alpine-golden',seed:42,lifeLandmark:{type:'rest',variant:1},timeOfDay:'golden',quality:'high',photo:{zoom:1.65}},
 {name:'life-map-mobile-night',seed:1234,lifeLandmark:{type:'wayboard'},camera:'classic',viewport:{width:390,height:844},timeOfDay:'night',quality:'medium',reduced:true,photo:{zoom:1.4}},
 {name:'life-rest-snow-landscape',seed:7,lifeLandmark:{type:'rest',variant:0},viewport:{width:844,height:390},timeOfDay:'night',weather:'snow',quality:'medium',photo:{zoom:1.4}},
 {name:'life-guests-alpine',seed:42,z:700,runTime:80,lifeGuests:true,quality:'high'},
 {name:'life-guests-classic-mobile',seed:42,z:700,runTime:80,lifeGuests:true,camera:'classic',viewport:{width:390,height:844},quality:'medium'},
 {name:'wilds-gallery-day',z:860,camera:'classic',wildGallery:true},
 {name:'wilds-gallery-golden',z:860,camera:'classic',wildGallery:true,timeOfDay:'golden'},
 ...['branch','snag','sapling','rootplate','fox','hare'].map((type,i)=>({name:'wilds-detail-'+type,z:860,camera:'classic',wildAsset:type,wildScale:i>=4?4.4:2.6,photo:{zoom:1.65},quality:'ultra'})),
 {name:'alps-mobile',z:80,viewport:{width:390,height:844},quality:'medium'},
 {name:'alps-mobile-snow',z:2220,viewport:{width:320,height:568},quality:'low',weather:'snow',reduced:true},
 {name:'alps-landscape',z:860,viewport:{width:844,height:390},quality:'medium'},
 {name:'alps-granite-ridge',seed:45,x:-90,z:2100},
 {name:'granite-joint-planes-golden',seed:1234,x:48.324,z:2318,timeOfDay:'golden',quality:'ultra'},
 {name:'granite-joint-planes-classic',seed:26,x:-53.102,z:2165,camera:'classic',quality:'high'},
 {name:'granite-joint-planes-mobile',seed:25,x:71.996,z:2267,viewport:{width:390,height:844},quality:'low',weather:'flurries'},
 {name:'alps-lake-shore',seed:25,x:-65.85,z:1709.89},
 ...[-90,90].map(x=>({name:'alps-wide-edge-'+(x<0?'left':'right'),z:2220,x,viewport:{width:2400,height:1000},photo:{zoom:.82,panX:Math.sign(x)*12,panZ:12}})),
 {name:'alps-mobile-edge',z:1540,x:90,viewport:{width:390,height:844},photo:{zoom:.82,panX:12,panZ:-12}}
];
let browser;
const errors=[],summaries=[],failures=[];
await mkdir('artifacts',{recursive:true});
try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 for(const spec of scenarios.filter(s=>(!process.env.WILDS_ONLY||s.wildGallery||s.wildAsset)&&(!process.env.LIFE_ONLY||s.lifeLandmark||s.lifeGuests))){
  let context,page,result;
  const caseFailures=[];
  const check=fn=>{try{fn()}catch(error){caseFailures.push(error)}};
  try{
  context=await browser.newContext({viewport:spec.viewport||{width:1280,height:800},deviceScaleFactor:1,serviceWorkers:'block'});
  page=await context.newPage();page.setDefaultTimeout(90000);
  page.on('pageerror',e=>errors.push(spec.name+': '+String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(spec.name+': '+m.text())});
  page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)errors.push(spec.name+': '+r.status()+' '+r.url())});
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:fixture}));
  await page.goto(url,{waitUntil:'load'});
  result=await page.evaluate(async spec=>{
   const [{Renderer},{Run,route,alpineLake,height,generateChunk},{planCamera},{mountainGuests,mountainTracks}]=await Promise.all([import('./src/renderer.js'),import('./src/world.js'),import('./src/camera.js'),import('./src/mountain-life.js')]);
   const canvas=document.querySelector('#scene');
   const run=new Run(spec.seed??1234,'board','zen'),lake=alpineLake(1600,run.seed);
   let landmark=null;
   if(spec.lifeLandmark){
    for(let index=1;index<70&&!landmark;index++)landmark=generateChunk(index,run.seed).items.find(o=>o.type===spec.lifeLandmark.type&&(spec.lifeLandmark.variant===undefined||o.variant===spec.lifeLandmark.variant));
    if(!landmark)throw Error('No generated living-mountain landmark for '+JSON.stringify(spec.lifeLandmark));
   }
   run.z=landmark?landmark.z-8:spec.lake?lake.z:spec.z;run.x=landmark?landmark.x:spec.lake?lake.x:(spec.x??route(run.z,run.seed));
   run.distance=run.z;run.time=spec.runTime??42;run.speed=15;run.world.ensure(run.z);
   if(spec.wildGallery||spec.wildAsset){
    // Deliberate art review lineup in the production renderer, not normal spawning.
    for(const chunk of run.world.chunks.values())chunk.items=[];
    const kinds=spec.wildAsset?[spec.wildAsset]:['branch','snag','sapling','rootplate','fox','hare'];
    for(const [i,type] of kinds.entries()){
     const x=spec.wildAsset?run.x+1.3:run.x+(i%3-1)*5.5,z=spec.wildAsset?run.z+8.8:run.z+3+Math.floor(i/3)*6.5;
     run.world.chunks.get(Math.floor(z/48)).items.push({id:'gallery:'+i,type,x,z,y:height(x,z,run.seed),scale:spec.wildScale||1.20,variant:spec.timeOfDay==='golden'?1:0,rot:spec.wildAsset?1.0:.55,radius:0});
    }
   }
   const renderer=new Renderer(canvas,{quality:spec.quality||'high',camera:spec.camera||'alpine',timeOfDay:spec.timeOfDay||'day',weather:spec.weather||'clear',fx:true,lens:.45,reduced:!!spec.reduced});
   renderer.photo={zoom:1,panX:0,panZ:0,...spec.photo};
   const camera=planCamera(null,run,0,canvas.width/canvas.height,renderer.photo,{view:spec.camera||'alpine',reduced:!!spec.reduced}),matrix=camera.vp;
   const project=(x,z)=>{const y=height(x,z,run.seed)+1,w=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];return [(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/w,(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/w]};
   const rider=project(run.x,run.z),hazard=project(run.x,run.z+18);
   const life={landmark,projected:landmark?project(landmark.x,landmark.z):null,guests:mountainGuests(run,!!spec.reduced),trackPoints:mountainTracks(run,!!spec.reduced).length};
   const g=renderer.gl;
   const pixels=()=>{const out=new Uint8Array(canvas.width*canvas.height*4);g.readPixels(0,0,canvas.width,canvas.height,g.RGBA,g.UNSIGNED_BYTE,out);return out};
   const fingerprint=bytes=>{let hash=2166136261;for(const b of bytes)hash=Math.imul(hash^b,16777619);return hash>>>0};
   const state=()=>({chunks:[...renderer.chunkMeshes.keys()],models:[...renderer.modelMeshes].map(([key,m])=>({key,instances:m.n,vertices:m.count})),guests:[...renderer.guestMeshes].map(([key,m])=>({key,instances:m.n,vertices:m.count})),signature:renderer.signature,camera:{projection:renderer.currentCamera.projectionKind,eye:renderer.currentCamera.eye,aim:renderer.currentCamera.aim,matrix:Array.from(renderer.currentCamera.vp)}});
   const difference=(before,after)=>{
    let changedPixels=0,changedBytes=0,maximumDelta=0,totalDelta=0,squaredDelta=0,left=canvas.width,right=-1,top=canvas.height,bottom=-1;
    for(let i=0;i<before.length;i+=4){
     let changed=false;
     for(let channel=0;channel<4;channel++){
      const delta=Math.abs(before[i+channel]-after[i+channel]);
      if(delta){changed=true;changedBytes++}maximumDelta=Math.max(maximumDelta,delta);totalDelta+=delta;squaredDelta+=delta*delta;
     }
     if(changed){const x=(i/4)%canvas.width,y=canvas.height-1-Math.floor(i/4/canvas.width);changedPixels++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
    }
    return {changedPixels,changedBytes,maximumDelta,meanAbsoluteDelta:totalDelta/before.length,rootMeanSquareDelta:Math.sqrt(squaredDelta/before.length),bounds:changedPixels?{left,top,right,bottom}:null};
   };
   // Encode the pixels we actually asserted, before the browser can discard
   // its default framebuffer. WebGL rows run bottom-to-top; PNG rows do not.
   const png=bytes=>{
    const image=document.createElement('canvas');image.width=canvas.width;image.height=canvas.height;
    const ctx=image.getContext('2d'),rgba=new Uint8ClampedArray(bytes.length),stride=canvas.width*4;
    for(let y=0;y<canvas.height;y++)rgba.set(bytes.subarray((canvas.height-1-y)*stride,(canvas.height-y)*stride),y*stride);
    ctx.putImageData(new ImageData(rgba,canvas.width,canvas.height),0,0);return image.toDataURL('image/png').split(',')[1];
   };
   renderer.render(run,0,false);
   const first=pixels(),initial=fingerprint(first),renderError=g.getError(),initialState=state();
   renderer.render(run,0,false);const repeatPixels=pixels(),repeated=fingerprint(repeatPixels),repeatedState=state();
   // A real camera switch must change the image; returning must recover the
   // exact frozen composition, including its seeded snowfall and sky.
   renderer.settings({camera:spec.camera==='classic'?'alpine':'classic'});renderer.render(run,0,false);
   const alternate=fingerprint(pixels()),alternateState=state();
   renderer.settings({camera:spec.camera||'alpine'});renderer.render(run,0,false);
   const restoredPixels=pixels(),restored=fingerprint(restoredPixels),restoredState=state();
   const differences={repeated:difference(first,repeatPixels),restored:difference(first,restoredPixels)};
   const captures={initial:png(first)};
   if(differences.repeated.changedPixels)captures.repeated=png(repeatPixels);
   if(differences.restored.changedPixels){
    captures.restored=png(restoredPixels);
    const delta=new Uint8Array(first.length);
    for(let i=0;i<first.length;i+=4){for(let c=0;c<3;c++)delta[i+c]=Math.min(255,Math.abs(first[i+c]-restoredPixels[i+c])*16);delta[i+3]=255}
    captures.difference=png(delta);
   }
   let minimum=255,maximum=0,total=0,red=0,blue=0;
   for(let i=0;i<first.length;i+=4){const y=first[i]*.2126+first[i+1]*.7152+first[i+2]*.0722;minimum=Math.min(minimum,y);maximum=Math.max(maximum,y);total+=y;red+=first[i];blue+=first[i+2]}
   // Read geometry coverage from the real scene depth texture, not from a
   // guessed snow color. Sky leaking through missing chunks/terrain edges in
   // the bottom quarter is a regression even if the color image looks bright.
   const compile=(type,source)=>{const shader=g.createShader(type);g.shaderSource(shader,source);g.compileShader(shader);if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader));return shader};
   const vertex=compile(g.VERTEX_SHADER,'#version 300 es\nprecision highp float;out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}');
   const fragment=compile(g.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;in vec2 uv;uniform highp sampler2D depth;out vec4 outColor;void main(){float covered=1.-step(.999999,texture(depth,uv).r);outColor=vec4(vec3(covered),1.);}');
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
   return {initial,repeated,alternate,restored,renderError,coverageError,bottomCoverage:bottom/(w*25),topSky:1-top/(w*10),range:maximum-minimum,mean:total/(first.length/4),red:red/(first.length/4),blue:blue/(first.length/4),width:canvas.width,height:canvas.height,seed:run.seed,x:run.x,z:run.z,rider,hazard,life,worldChunks:run.world.chunks.size,differences,states:{initial:initialState,repeated:repeatedState,alternate:alternateState,restored:restoredState},captures};
  },spec);
  const {captures}=result;delete result.captures;
  await Promise.all(Object.entries(captures).map(([phase,png])=>writeFile('artifacts/'+spec.name+(phase==='initial'?'':'-'+phase)+'.png',Buffer.from(png,'base64'))));
  check(()=>assert.equal(result.renderError,0,spec.name+': WebGL render error'));check(()=>assert.equal(result.coverageError,0,spec.name+': depth readback error'));
  check(()=>assert.ok(result.range>35&&result.mean>12,spec.name+': rendered scene must have visible detail'));
  check(()=>assert.equal(result.initial,result.repeated,spec.name+': frozen photo must not drift between frames'));
  check(()=>assert.notEqual(result.initial,result.alternate,spec.name+': Alpine and Classic must produce distinct framing'));
  check(()=>assert.equal(result.initial,result.restored,spec.name+': switching back must restore the frozen image'));
  check(()=>assert.equal(result.differences.repeated.changedPixels,0,spec.name+': repeated frozen frame must preserve every pixel'));
  check(()=>assert.equal(result.differences.restored.changedPixels,0,spec.name+': restored frozen frame must preserve every pixel'));
  check(()=>assert.ok(result.bottomCoverage>.98,spec.name+': terrain must cover the bottom of the viewport, got '+result.bottomCoverage));
  if(['alps-pines-day','alps-meadow-day','alps-lake-day'].includes(spec.name))check(()=>assert.ok(result.topSky>.4,spec.name+': the panorama must reveal sky and summits instead of cropped canyon walls'));
  if(spec.lifeLandmark){
   check(()=>assert.ok(result.life.projected.every(v=>Math.abs(v)<.8),spec.name+': generated landmark must be visible in its photograph'));
   check(()=>assert.ok(result.states.initial.models.some(m=>m.key.startsWith(spec.lifeLandmark.type)&&m.instances>=1),spec.name+': generated landmark was not rendered'));
  }
  if(spec.lifeGuests){
   const guests=result.states.initial.guests,instances=guests.reduce((sum,m)=>sum+m.instances,0),triangles=guests.reduce((sum,m)=>sum+m.instances*m.vertices/3,0);
   check(()=>assert.ok(instances>=1&&instances<=3,spec.name+': scenic skier instance budget'));
   check(()=>assert.ok(triangles<=18000,spec.name+': scenic skier triangle budget'));
   check(()=>assert.ok(result.life.trackPoints>110&&result.life.trackPoints<190,spec.name+': bounded old/fresh track field'));
   check(()=>assert.deepEqual(result.states.initial.guests,result.states.repeated.guests,spec.name+': frozen skier transforms cannot reschedule models'));
   check(()=>assert.deepEqual(result.states.initial.guests,result.states.restored.guests,spec.name+': camera roundtrip cannot reschedule skiers'));
  }
  if(spec.wildGallery)for(const type of ['branch','snag','sapling','rootplate','fox','hare'])check(()=>assert.ok(result.states.initial.models.some(m=>m.key===type+(spec.timeOfDay==='golden'?1:0)&&m.instances===1),spec.name+': missing detailed '+type+' in art lineup'));
  if(spec.wildAsset)check(()=>assert.ok(result.states.initial.models.some(m=>m.key===spec.wildAsset+'0'&&m.instances===1),spec.name+': missing close-up model'));
  check(()=>assert.ok(result.worldChunks<=6,spec.name+': render must not grow simulation chunks'));
  check(()=>assert.ok([...result.rider,...result.hazard].every(Number.isFinite),spec.name+': projected riding line must be finite'));
  if(!spec.photo)check(()=>assert.ok([...result.rider,...result.hazard].every(v=>Math.abs(v)<1),spec.name+': rider and nearby riding line must remain in frame'));
  if(spec.timeOfDay==='night')check(()=>assert.ok(result.blue>result.red,spec.name+': moonlight should keep a cool palette'));
  }catch(error){
   caseFailures.push(error);
   if(page)await page.screenshot({path:'artifacts/'+spec.name+'-error.png'}).catch(()=>{});
  }finally{
   await context?.close();
   const messages=caseFailures.map(error=>error.message);
   summaries.push({name:spec.name,...result,failures:messages});failures.push(...caseFailures);
   if(caseFailures.length)console.error('Scenic frame failed:',spec.name,JSON.stringify({failures:messages,differences:result?.differences}));
   else console.log('Scenic frame passed:',spec.name,'coverage',result.bottomCoverage.toFixed(3));
  }
 }
 try{assert.deepEqual(errors,[],'Unexpected scenic browser errors')}catch(error){failures.push(error)}
 if(failures.length)throw new AggregateError(failures,'Alpine scenic review failed; all available frames and pixel diagnostics were saved.');
 console.log('Alpine scenic review passed: '+summaries.length+' scenarios; frozen photo restoration and complete foreground geometry.');
}finally{
 await writeFile('artifacts/scenic-review.json',JSON.stringify({scenarios:summaries,errors,failures:failures.map(error=>error.message)},null,2)+'\n');
 await browser?.close();await new Promise(done=>server.close(done));
}
