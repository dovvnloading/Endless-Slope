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
 }finally{if(server)await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true})}
});
