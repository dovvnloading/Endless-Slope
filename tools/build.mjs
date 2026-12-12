// GitHub Pages needs only the browser application, not the development checkout.
import {copyFile,lstat,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {dirname,extname,join,posix,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const ROOT=resolve(import.meta.dirname,'..');
const ROOT_FILES=['index.html','styles.css','favicon.svg','favicon.ico','manifest.webmanifest','sw.js','LICENSE'];
const LODGE_FILES=new Set(['assets/lodge/cinzel-license.txt','assets/lodge/dm-sans-license.txt','assets/lodge/lighting.bin']);
const ASSET_EXTENSIONS=new Set(['.png','.svg','.webp','.avif','.jpg','.jpeg','.gif','.ogg','.mp3','.wav','.woff2']);

async function collect(root,directory,accept){
 const files=[];
 let entries;
 try{
  const info=await lstat(join(root,directory));
  if(info.isSymbolicLink())throw Error('Runtime symlinks are not supported: '+directory);
  if(!info.isDirectory())throw Error('Expected a runtime directory: '+directory);
  entries=await readdir(join(root,directory),{withFileTypes:true});
 }
 catch(error){if(error.code==='ENOENT'&&directory==='assets')return files;throw error}
 for(const entry of entries.sort((a,b)=>a.name.localeCompare(b.name))){
  const path=posix.join(directory,entry.name);
  if(entry.isSymbolicLink())throw Error('Runtime symlinks are not supported: '+path);
  if(entry.isDirectory())files.push(...await collect(root,path,accept));
  else if(entry.isFile()&&accept(path))files.push(path);
  else throw Error('Unexpected file in runtime directory: '+path);
 }
 return files;
}

function relativeFile(from,reference){
 if(!reference.startsWith('./')&&!reference.startsWith('../'))throw Error('Expected a relative runtime URL: '+reference);
 const path=posix.normalize(posix.join(posix.dirname(from),reference.split(/[?#]/)[0]));
 if(path.startsWith('../')||path.startsWith('/'))throw Error('Runtime URL escapes the application: '+reference);
 return path;
}

export async function buildGame({root=ROOT,revision=process.env.GITHUB_SHA||null}={}){
 const source=resolve(root),destination=join(source,'dist');
 if(revision!==null&&!/^[a-f0-9]{40}$/i.test(revision))throw Error('Release commit must be a full Git SHA');
 const pkg=JSON.parse(await readFile(join(source,'package.json'),'utf8'));
 if(!/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(pkg.version))throw Error('A valid release version is required');
 const files=[...ROOT_FILES,...await collect(source,'src',path=>extname(path)==='.js'),...await collect(source,'assets',path=>LODGE_FILES.has(path)||ASSET_EXTENSIONS.has(extname(path).toLowerCase()))];
 const included=new Set(files),contents=new Map();
 for(const path of files){
  if(!(await lstat(join(source,path))).isFile())throw Error('Expected a regular runtime file: '+path);
  if(/\.(?:js|html|css|webmanifest)$/.test(path))contents.set(path,await readFile(join(source,path),'utf8'));
 }

 // Check the shipped graph before touching the previous successful output.
 for(const [path,content] of contents){
  if(!path.endsWith('.js')||path==='sw.js')continue;
  const references=content.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\bnew\s+URL\s*\(\s*)(['"])(\.[^'"]+)\1/g);
  for(const match of references){
   const dependency=relativeFile(path,match[2]);
   if(!included.has(dependency))throw Error(path+' references an unshipped module: '+dependency);
  }
 }
 const manifest=JSON.parse(contents.get('manifest.webmanifest'));
 if(manifest.start_url!=='./'||manifest.scope!=='./')throw Error('Manifest must remain relative to the GitHub Pages project path');
 for(const icon of manifest.icons||[]){
  const path=relativeFile('manifest.webmanifest',icon.src);
  if(!included.has(path))throw Error('Manifest icon is missing: '+path);
 }
 const worker=contents.get('sw.js');
 const cacheName=worker.match(/\bconst\s+CACHE\s*=\s*(['"])([^'"]+)\1/)?.[2];
 if(cacheName!=='endless-slope-'+pkg.version)throw Error('Service worker cache must match package version '+pkg.version);
 for(const path of files.filter(path=>!['sw.js','LICENSE'].includes(path))){
  if(!worker.includes("'./"+path+"'")&&!worker.includes('"./'+path+'"'))throw Error('Offline shell is missing '+path);
 }
 const release={name:pkg.name,version:pkg.version,commit:revision};
 await rm(destination,{recursive:true,force:true});
 await mkdir(destination,{recursive:true});
 for(const path of files){
  await mkdir(dirname(join(destination,path)),{recursive:true});
  await copyFile(join(source,path),join(destination,path));
 }
 await writeFile(join(destination,'.nojekyll'),'');
 await writeFile(join(destination,'release.json'),JSON.stringify(release,null,2)+'\n');
 return {directory:destination,release,files:[...files,'.nojekyll','release.json']};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const result=await buildGame();
 console.log('Built Endless Slope '+result.release.version+' ('+result.files.length+' files) in '+result.directory);
}
