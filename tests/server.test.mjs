import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDevServer,runtimePath} from '../tools/serve.mjs';
test('development server serves runtime files only, refuses repository data and aliases',async()=>{
 const root=await mkdtemp(join(tmpdir(),'slope-server-'));
 let server;
 try{
  await mkdir(join(root,'src'));await mkdir(join(root,'.git'));
  await writeFile(join(root,'index.html'),'hello');await writeFile(join(root,'src','app.js'),'export {}');
  await writeFile(join(root,'.git','config'),'secret');await writeFile(join(root,'.env'),'PRIVATE_KEY=demo');
  await writeFile(join(root,'package.json'),'{}');await symlink(join(root,'.env'),join(root,'src','leak.js'));
  server=await createDevServer(root);await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
  const ok=await fetch(url+'/');assert.equal(ok.status,200);assert.equal(await ok.text(),'hello');
  const js=await fetch(url+'/src/app.js');assert.equal(js.status,200);assert.match(js.headers.get('content-type'),/javascript/);
  assert.equal(js.headers.get('x-content-type-options'),'nosniff');
  for(const path of ['/.git/config','/.env','/package.json','/src/leak.js','/src/%2e%2e%2f.env','/src/%2fetc%2fpasswd','/README.md','/tools/serve.mjs'])assert.equal((await fetch(url+path)).status,404,path);
  const head=await fetch(url+'/',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');assert.equal(head.headers.get('content-length'),'5');
  assert.equal((await fetch(url+'/',{method:'POST'})).status,405);
  assert.throws(()=>runtimePath('/%ZZ'));
  assert.equal(runtimePath('/assets/lodge/lighting.bin'),'/assets/lodge/lighting.bin');
  assert.equal(runtimePath('/assets/lodge/scene.bin'),null);
  // Interface art and its typeface are runtime files; nothing else under assets/ui is.
  for(const path of ['/assets/ui/logo.png','/assets/ui/btn-amber.png','/assets/ui/hearth-display.woff2','/assets/lodge/rough-wood.webp','/assets/lodge/cinzel.woff2'])assert.equal(runtimePath(path),path);
  for(const path of ['/assets/ui/notes.txt','/assets/ui/../../package.json','/assets/ui/Logo.PNG','/assets/ui/x/logo.png','/assets/lodge/draft.png','/assets/lodge/draft/source.webp'])assert.equal(runtimePath(path),null,path);
 }finally{if(server)await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true})}
});

test('production preview preserves the Pages project path and rejects paths outside it',async()=>{
 const root=await mkdtemp(join(tmpdir(),'slope-subpath-'));
 let server;
 try{
  await mkdir(join(root,'src'));await writeFile(join(root,'index.html'),'project root');await writeFile(join(root,'src','app.js'),'export {}');
  await writeFile(join(root,'favicon.ico'),'icon');
  server=await createDevServer(root,{basePath:'/Endless-Slope/'});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
  const redirect=await fetch(url+'/Endless-Slope?seed=1234',{redirect:'manual'});assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),'/Endless-Slope/?seed=1234');
  assert.equal(await (await fetch(url+'/Endless-Slope/?seed=1234')).text(),'project root');
  assert.equal((await fetch(url+'/Endless-Slope/src/app.js')).status,200);
  const icon=await fetch(url+'/Endless-Slope/favicon.ico');
  assert.equal(icon.headers.get('content-type'),'image/x-icon');assert.equal(await icon.text(),'icon');
  assert.equal((await fetch(url+'/favicon.ico')).status,404);
  for(const path of ['/','/src/app.js','/Endless-Slope-other/src/app.js','/Endless-Slope/../src/app.js','/Endless-Slope/%2e%2e%2fsrc/app.js'])assert.equal((await fetch(url+path)).status,404,path);
  await assert.rejects(createDevServer(root,{basePath:'//bad/'}),/basePath/);
 }finally{if(server)await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true})}
});
