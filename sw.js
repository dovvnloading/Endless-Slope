// The app is local-first and contains no external runtime assets.
const CACHE='endless-slope-0.5.1';
const PATHS=['./','./index.html','./styles.css','./favicon.svg','./manifest.webmanifest',
 './src/boot.js','./src/app.js','./src/assets.js','./src/audio.js','./src/math.js','./src/renderer.js','./src/camera.js','./src/landscape.js','./src/shaders.js','./src/world.js','./src/voxel-art.js','./src/rider.js','./src/tracks.js','./src/weather.js','./src/terrain.js','./src/terrain.worker.js','./src/chunk-stream.js','./src/challenge.js','./assets/icons/icon-192.png','./assets/icons/icon-512.png'];
const scope=self.registration.scope;
const index=new URL('./index.html',scope).href,root=new URL('./',scope).href;
const allowed=new Set(PATHS.map(p=>new URL(p,scope).href));
// Install the entire revision before it can serve any file. Do not skip waiting:
// an older open game must continue using its own immutable shell until closed.
// Bypass fresh HTTP-cache entries so a new shell cannot freeze older release bytes.
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PATHS.map(path=>new Request(new URL(path,scope),{cache:'reload'})))))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('endless-slope-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 if(url.origin!==self.location.origin)return;
 const path=new URL(url.pathname,url.origin).href;
 const key=e.request.mode==='navigate'&&(path===root||path===index)?index:url.href;
 if(!allowed.has(key))return;
 // Once installed, keep the versioned app graph coherent instead of mixing
 // a freshly fetched module with an older cached dependency.
 e.respondWith((async()=>{const cache=await caches.open(CACHE);const cached=await cache.match(key);return cached||fetch(e.request)})());
});
