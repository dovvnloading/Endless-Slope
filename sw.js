// The app is local-first and contains no external runtime assets.
const CACHE='endless-slope-0.15.0';
const PATHS=['./','./index.html','./styles.css','./favicon.svg','./favicon.ico','./manifest.webmanifest',
 './assets/icons/apple-touch-icon.png','./assets/icons/maskable-512.png','./src/riding.js',
 './src/resort.js','./src/lift-art.js','./src/ridge-art.js','./src/village-art.js',
 './assets/lodge/cinzel-license.txt','./assets/lodge/dm-sans-license.txt',
 './src/lodge-model.js','./src/lodge-renderer.js','./src/lodge-shaders.js','./src/lodge-light.js','./assets/lodge/lighting.bin',
 './assets/lodge/rough-wood.webp','./assets/lodge/wood-floor.webp','./assets/lodge/rock-boulder-dry.webp','./assets/lodge/brown-leather.webp',
 './assets/lodge/wool-boucle.webp','./assets/lodge/rock-wall-08.webp','./assets/lodge/snow-02.webp','./assets/lodge/cinzel.woff2','./assets/lodge/dm-sans.woff2',
 './src/boot.js','./src/app.js','./src/assets.js','./src/audio.js','./src/math.js','./src/renderer.js','./src/camera.js','./src/landscape.js','./src/shaders.js','./src/post.js','./src/world.js','./src/scenery.js','./src/alpine-wilds.js','./src/mountain-life.js','./src/sculpt.js','./src/lodge.js','./src/rider.js','./src/rider-model.js','./src/tracks.js','./src/weather.js','./src/terrain.js','./src/terrain.worker.js','./src/chunk-stream.js','./src/challenge.js','./src/park.js','./src/park-progress.js','./src/park-ui.js','./assets/icons/icon-192.png','./assets/icons/icon-512.png',
 './assets/audio/music/basecamp.mp3','./assets/audio/music/descent-1.mp3','./assets/audio/music/descent-2.mp3','./assets/audio/music/zen.mp3','./assets/audio/music/park-1.mp3','./assets/audio/music/park-2.mp3',
 './assets/audio/sfx/wind-loop.mp3','./assets/audio/sfx/carve-loop.mp3','./assets/audio/sfx/powder-loop.mp3','./assets/audio/sfx/ice-loop.mp3','./assets/audio/sfx/rush-loop.mp3','./assets/audio/sfx/grind-loop.mp3',
 './assets/audio/sfx/jump-1.mp3','./assets/audio/sfx/jump-2.mp3','./assets/audio/sfx/jump-3.mp3','./assets/audio/sfx/land-1.mp3','./assets/audio/sfx/land-2.mp3','./assets/audio/sfx/land-3.mp3','./assets/audio/sfx/spin-1.mp3','./assets/audio/sfx/spin-2.mp3','./assets/audio/sfx/collect-1.mp3',
 './assets/audio/sfx/near-1.mp3','./assets/audio/sfx/near-2.mp3','./assets/audio/sfx/near-3.mp3','./assets/audio/sfx/brake-1.mp3','./assets/audio/sfx/brake-2.mp3','./assets/audio/sfx/stumble-1.mp3','./assets/audio/sfx/stumble-2.mp3','./assets/audio/sfx/crash-1.mp3','./assets/audio/sfx/crash-2.mp3',
 './assets/audio/sfx/recovered-1.mp3','./assets/audio/sfx/region-1.mp3','./assets/audio/sfx/click-1.mp3','./assets/audio/sfx/start-1.mp3','./assets/audio/sfx/shutter-1.mp3','./assets/audio/sfx/best-1.mp3','./assets/audio/sfx/results-1.mp3','./assets/audio/sfx/launch-1.mp3','./assets/audio/sfx/launch-2.mp3','./assets/audio/sfx/stomp-1.mp3','./assets/audio/sfx/stomp-2.mp3','./assets/audio/sfx/grab-1.mp3','./assets/audio/sfx/grab-2.mp3','./assets/audio/sfx/flip-1.mp3','./assets/audio/sfx/flip-2.mp3','./assets/audio/sfx/railon-1.mp3','./assets/audio/sfx/railon-2.mp3','./assets/audio/sfx/bail-1.mp3','./assets/audio/sfx/cheer-1.mp3','./assets/audio/sfx/cheer-2.mp3','./assets/audio/sfx/medal-1.mp3',
 './assets/ui/btn-amber-down.png','./assets/ui/btn-amber.png','./assets/ui/btn-paper.png','./assets/ui/btn-pine.png','./assets/ui/btn-walnut.png','./assets/ui/cat.png','./assets/ui/cocoa.png','./assets/ui/frame-s.png','./assets/ui/frame.png','./assets/ui/garland.png','./assets/ui/hearth-bold.woff2','./assets/ui/hearth-display.woff2','./assets/ui/hearth.woff2','./assets/ui/icons-s.png','./assets/ui/icons.png','./assets/ui/icons-park-s.png','./assets/ui/icons-park.png','./assets/ui/lantern.png','./assets/ui/logo.png','./assets/ui/nail.png','./assets/ui/paper.png','./assets/ui/pine.png','./assets/ui/pinecone.png','./assets/ui/plaque.png','./assets/ui/ribbon.png','./assets/ui/rope.png','./assets/ui/skis.png','./assets/ui/snowcap.png','./assets/ui/snowman.png','./assets/ui/tile-amber.png','./assets/ui/tile-wood.png'];
const scope=self.registration.scope;
const index=new URL('./index.html',scope).href,root=new URL('./',scope).href;
const allowed=new Set(PATHS.map(p=>new URL(p,scope).href));
// Install the entire revision before it can serve any file. Do not skip waiting:
// an older open game must continue using its own immutable shell until closed.
// Bypass fresh HTTP-cache entries so a new shell cannot freeze older release bytes.
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PATHS.map(path=>new Request(new URL(path,scope),{cache:'reload'})))))});
// The page asks for this only when the player taps "Update ready" at base camp; it then reloads.
self.addEventListener('message',e=>{if(e.data==='activate')self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('endless-slope-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// Media elements stream music with byte-range requests; answer them from the cached file.
async function partial(response,range){
 const blob=await response.blob(),size=blob.size,m=/^bytes=(\d*)-(\d*)$/.exec(range.trim());
 let start=m&&m[1]!==''?Number(m[1]):m&&m[2]!==''?Math.max(0,size-Number(m[2])):NaN,end=m&&m[1]!==''&&m[2]!==''?Math.min(Number(m[2]),size-1):size-1;
 if(!(start>=0&&start<=end))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 return new Response(blob.slice(start,end+1),{status:206,statusText:'Partial Content',headers:{'Content-Type':response.headers.get('Content-Type')||'audio/mpeg','Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
}
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 if(url.origin!==self.location.origin)return;
 const path=new URL(url.pathname,url.origin).href;
 const key=e.request.mode==='navigate'&&(path===root||path===index)?index:url.href;
 if(!allowed.has(key))return;
 // Once installed, keep the versioned app graph coherent instead of mixing
 // a freshly fetched module with an older cached dependency.
 e.respondWith((async()=>{const cache=await caches.open(CACHE);const cached=await cache.match(key);const range=e.request.headers.get('range');if(cached&&range)return partial(cached,range);return cached||fetch(e.request)})());
});
