// Exercise the real built worker against fresh HTTP-cache responses. Routing
// mocks disable Chromium's HTTP cache, so this fixture uses an actual server.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {runtimePath} from '../tools/serve.mjs';

const root=resolve(process.env.STATIC_DIRECTORY||'dist'),base='/Endless-Slope/';
const worker=await readFile(resolve(root,'sw.js'),'utf8');
const currentCache=worker.match(/\bconst\s+CACHE\s*=\s*['"]([^'"]+)['"]/)?.[1];
assert.match(currentCache||'',/^endless-slope-\d+\.\d+\.\d+$/);
const previous='0.5.0',current=currentCache.slice('endless-slope-'.length),oldCache='endless-slope-'+previous;
assert.notEqual(current,previous,'Build the new release before running the upgrade regression');
const camera=await readFile(resolve(root,'src/camera.js'),'utf8');
const marker=revision=>'export const UPGRADE_FIXTURE_REVISION='+JSON.stringify(revision)+';';
const html=revision=>'<!doctype html><html><head><meta charset="utf-8"><title>Offline upgrade fixture</title></head><body data-release="'+revision+'"><h1>Release '+revision+'</h1><script type="module">import {UPGRADE_FIXTURE_REVISION} from "./src/camera.js";document.body.dataset.moduleRelease=UPGRADE_FIXTURE_REVISION;</script></body></html>';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const hits=new Map(),report={previous,current,stages:[]};
let served=previous,browser;
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  hits.set(pathname,(hits.get(pathname)||0)+1);
  if(pathname==='/control.html'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
   res.end('<!doctype html><title>Upgrade control</title><p>Outside the worker scope</p>');return;
  }
  if(pathname==='/favicon.ico'){res.writeHead(204);res.end();return}
  if(!pathname.startsWith(base))throw Error('not found');
  const path=runtimePath('/'+pathname.slice(base.length));if(!path)throw Error('not found');
  let data;
  if(path==='/sw.js')data=worker.replace(currentCache,'endless-slope-'+served);
  else if(path==='/index.html')data=html(served);
  else if(path==='/src/camera.js')data=camera+'\n'+marker(served)+'\n';
  else data=await readFile(resolve(root,'.'+path));
  res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':path==='/sw.js'?'no-store':'public, max-age=3600','X-Content-Type-Options':'nosniff'});
  res.end(data);
 }catch{res.writeHead(404,{'Cache-Control':'no-store'});res.end('Not found')}
});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
const origin='http://127.0.0.1:'+server.address().port,app=origin+base;
const paths=[base,base+'index.html',base+'src/camera.js'];
const counts=()=>paths.map(path=>hits.get(path)||0);
const readResponses=(page,urls)=>page.evaluate(async urls=>Promise.all(urls.map(async url=>(await fetch(url)).text())),urls);
const assertRevision=(responses,revision)=>{
 assert.match(responses[0],new RegExp('data-release="'+revision.replaceAll('.','\\.')+'"'));
 assert.match(responses[1],new RegExp('data-release="'+revision.replaceAll('.','\\.')+'"'));
 assert.ok(responses[2].includes(marker(revision)),'module bytes must belong to '+revision);
};
try{
 browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
 const context=await browser.newContext({serviceWorkers:'allow'});
 context.setDefaultTimeout(8000);context.setDefaultNavigationTimeout(8000);
 const control=await context.newPage();await control.goto(origin+'/control.html');
 assert.equal(await control.evaluate(()=>navigator.serviceWorker.controller),null);
 const urls=paths.map(path=>origin+path);
 assertRevision(await readResponses(control,urls),previous);
 const warmed=counts();assertRevision(await readResponses(control,urls),previous);
 assert.deepEqual(counts(),warmed,'warm responses must come from the browser HTTP cache');
 const oldPage=await context.newPage();await oldPage.goto(app);
 await oldPage.waitForFunction(revision=>document.body.dataset.moduleRelease===revision,previous);
 await oldPage.evaluate(async()=>{
  localStorage.setItem('endless-slope.upgrade-sentinel','saved-player-data');
  await navigator.serviceWorker.register('./sw.js',{scope:'./'});
 });
 await oldPage.waitForFunction(()=>navigator.serviceWorker.controller!==null);
 assertRevision(await readResponses(oldPage,urls),previous);
 report.stages.push('old worker installed; HTML and imported module are coherent');

 served=current;
 // Prove the defect's precondition after the server changes: the uncontrolled
 // page still obtains OLD bytes without contacting the now-NEW server.
 const beforeTrap=counts();assertRevision(await readResponses(control,urls),previous);
 assert.deepEqual(counts(),beforeTrap,'the old HTTP responses must remain fresh during the upgrade');
 assert.equal(await control.evaluate(()=>navigator.serviceWorker.controller),null);
 report.stages.push('fresh old HTTP-cache trap verified after server revision changed');
 await control.evaluate(async app=>{const registration=await navigator.serviceWorker.getRegistration(app);if(!registration)throw Error('Missing old registration');await registration.update()},app);
 await control.waitForFunction(async app=>(await navigator.serviceWorker.getRegistration(app))?.waiting?.state==='installed',app);
 const installed=await control.evaluate(async({cache,urls})=>{
  const storage=await caches.open(cache);
  return Promise.all(urls.map(async url=>{const response=await storage.match(url);if(!response)throw Error('Missing precache entry: '+url);return response.text()}));
 },{cache:currentCache,urls});
 assertRevision(installed,current);
 assert.ok(counts().every((count,i)=>count>beforeTrap[i]),'install must refetch every tagged resource despite HTTP freshness');
 // Fetch through the still-controlled old client, not merely its old DOM.
 assertRevision(await readResponses(oldPage,urls),previous);
 assert.equal(await oldPage.locator('body').getAttribute('data-module-release'),previous);
 assert.equal(await control.evaluate(async app=>(await navigator.serviceWorker.getRegistration(app)).waiting?.state,app),'installed');
 report.stages.push('waiting cache contains new bytes; open old client still serves old shell');

 await oldPage.close();
 await control.waitForFunction(async({app,oldCache,currentCache})=>{
  const registration=await navigator.serviceWorker.getRegistration(app),keys=await caches.keys();
  return registration?.active?.state==='activated'&&!registration.waiting&&keys.includes(currentCache)&&!keys.includes(oldCache);
 },{app,oldCache,currentCache});
 await context.setOffline(true);
 const fresh=await context.newPage();await fresh.goto(app);
 await fresh.waitForFunction(revision=>document.body.dataset.moduleRelease===revision,current);
 assert.equal(await fresh.locator('body').getAttribute('data-release'),current);
 assertRevision(await readResponses(fresh,urls),current);
 assert.equal(await fresh.evaluate(()=>localStorage.getItem('endless-slope.upgrade-sentinel')),'saved-player-data');
 assert.ok(await fresh.evaluate(()=>!!navigator.serviceWorker.controller));
 report.stages.push('new worker activates after old client closes; offline HTML/module and saved data verified');
 report.passed=true;
 console.log('Service-worker upgrade passed: fresh HTTP cache bypass, coherent waiting shell, offline activation, and saved-player-data preservation.');
}catch(error){report.passed=false;report.error=String(error);throw error}
finally{
 await browser?.close();server.closeAllConnections();await new Promise(done=>server.close(done));
 await mkdir('artifacts',{recursive:true});await writeFile('artifacts/sw-upgrade-review.json',JSON.stringify(report,null,2)+'\n');
}
