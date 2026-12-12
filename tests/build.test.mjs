import assert from 'node:assert/strict';
import test from 'node:test';
import {cp,mkdtemp,mkdir,readFile,readdir,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {buildGame} from '../tools/build.mjs';

const ROOT=resolve(import.meta.dirname,'..');
const SHA='1234567890abcdef1234567890abcdef12345678';
async function fixture(){
 const root=await mkdtemp(join(tmpdir(),'slope-build-'));
 for(const path of ['index.html','styles.css','favicon.svg','favicon.ico','manifest.webmanifest','sw.js','LICENSE','package.json','src'])await cp(join(ROOT,path),join(root,path),{recursive:true});
 try{await cp(join(ROOT,'assets'),join(root,'assets'),{recursive:true})}catch(error){if(error.code!=='ENOENT')throw error}
 return root;
}
test('Pages artifact ships the complete runtime, provenance and license without checkout files',async()=>{
 const root=await fixture();
 try{
  await mkdir(join(root,'.git'));await writeFile(join(root,'.git','config'),'private checkout');
  await writeFile(join(root,'.env'),'PRIVATE_KEY=never-publish');
  await mkdir(join(root,'dist'));await writeFile(join(root,'dist','old-release.js'),'stale');
  const result=await buildGame({root,revision:SHA});
  const shipped=await readdir(result.directory);
  for(const path of ['index.html','styles.css','src','favicon.svg','favicon.ico','manifest.webmanifest','sw.js','LICENSE','.nojekyll','release.json'])assert.ok(shipped.includes(path),path);
  const ico=await readFile(join(result.directory,'favicon.ico'));
  assert.equal(ico.readUInt32LE(0),0x00010000,'ICO header');
  const sizes=[16,24,32,48,64,128,256];
  assert.equal(ico.readUInt16LE(4),sizes.length);
  for(const [i,size] of sizes.entries()){
   const p=6+i*16,offset=ico.readUInt32LE(p+12),length=ico.readUInt32LE(p+8);
   assert.equal(ico[p]||256,size);
   assert.equal(ico[p+1]||256,size);
   assert.ok(offset+length<=ico.length);
   assert.equal(ico.toString('ascii',offset+1,offset+4),'PNG');
   assert.equal(ico.readUInt32BE(offset+16),size);
   assert.equal(ico.readUInt32BE(offset+20),size);
  }
  const html=await readFile(join(result.directory,'index.html'),'utf8');
  assert.ok(html.includes('rel="icon" href="./favicon.ico"'));
  assert.ok(html.includes('rel="apple-touch-icon" href="./assets/icons/apple-touch-icon.png"'));
  const manifest=JSON.parse(await readFile(join(result.directory,'manifest.webmanifest'),'utf8'));
  assert.equal(manifest.icons.find(icon=>icon.purpose==='maskable')?.src,'./assets/icons/maskable-512.png');
  for(const [name,size] of [['icon-192',192],['icon-512',512],['maskable-512',512],['apple-touch-icon',180]]){
   const png=await readFile(join(result.directory,'assets','icons',name+'.png'));
   assert.equal(png.toString('ascii',1,4),'PNG',name);
   assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[size,size],name);
  }
  for(const path of ['.git','.env','package.json','tests','tools','node_modules','old-release.js'])assert.ok(!shipped.includes(path),path);
  const version=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;
  assert.deepEqual(JSON.parse(await readFile(join(result.directory,'release.json'),'utf8')),{name:'endless-slope',version,commit:SHA});
  assert.equal(await readFile(join(result.directory,'src','terrain.worker.js'),'utf8'),await readFile(join(root,'src','terrain.worker.js'),'utf8'));
  assert.equal(await readFile(join(result.directory,'LICENSE'),'utf8'),await readFile(join(root,'LICENSE'),'utf8'));
 }finally{await rm(root,{recursive:true,force:true})}
});
test('release packaging rejects missing dependencies and incomplete offline revisions before replacing output',async()=>{
 const root=await fixture();
 try{
  await buildGame({root,revision:SHA});
  const before=await readFile(join(root,'dist','release.json'),'utf8');
  const app=await readFile(join(root,'src','app.js'),'utf8');
  await writeFile(join(root,'src','app.js'),"import './missing-release-module.js';\n"+app);
  await assert.rejects(buildGame({root,revision:SHA}),/unshipped module/);
  assert.equal(await readFile(join(root,'dist','release.json'),'utf8'),before);
  await writeFile(join(root,'src','app.js'),app);
  await writeFile(join(root,'src','uncached-feature.js'),'export const feature=true;');
  await assert.rejects(buildGame({root,revision:SHA}),/Offline shell is missing src\/uncached-feature\.js/);
  await rm(join(root,'src','uncached-feature.js'));
  const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));pkg.version='99.0.0';
  await writeFile(join(root,'package.json'),JSON.stringify(pkg));
  await assert.rejects(buildGame({root,revision:SHA}),/cache must match/);
 }finally{await rm(root,{recursive:true,force:true})}
});
test('release packaging refuses symlink aliases and missing manifest assets',async()=>{
 const root=await fixture();
 try{
  await writeFile(join(root,'.env'),'PRIVATE_KEY=never-publish');
  await symlink(join(root,'.env'),join(root,'src','private.js'));
  await assert.rejects(buildGame({root,revision:SHA}),/symlinks/);
  await rm(join(root,'src','private.js'));
  const manifest=JSON.parse(await readFile(join(root,'manifest.webmanifest'),'utf8'));
  manifest.icons.push({src:'./assets/icons/missing.png',sizes:'192x192',type:'image/png'});
  await writeFile(join(root,'manifest.webmanifest'),JSON.stringify(manifest));
  await assert.rejects(buildGame({root,revision:SHA}),/icon is missing/);
 }finally{await rm(root,{recursive:true,force:true})}
});
