// The app is local-first and contains no external runtime assets.
const CACHE='endless-slope-0.2.0';
const PATHS=['./','./index.html','./styles.css','./favicon.svg','./manifest.webmanifest',
 './src/app.js','./src/assets.js','./src/audio.js','./src/math.js','./src/renderer.js','./src/shaders.js','./src/world.js','./src/voxel-art.js','./src/rider.js','./src/tracks.js','./src/weather.js','./src/terrain.js','./src/terrain.worker.js','./src/chunk-stream.js','./src/challenge.js'];
const scope=self.registration.scope,allowed=new Set(PATHS.map(p=>new URL(p,scope).href));
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PATHS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('endless-slope-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;const url=new URL(e.request.url);
 if(url.origin!==self.location.origin)return;
 const key=e.request.mode==='navigate'?new URL('./index.html',scope).href:url.href;
 if(!allowed.has(key))return;
 e.respondWith((async()=>{const cache=await caches.open(CACHE);try{const r=await fetch(e.request);if(r.ok)await cache.put(key,r.clone());return r}catch(error){const cached=await cache.match(key);if(cached)return cached;throw error}})());
});
