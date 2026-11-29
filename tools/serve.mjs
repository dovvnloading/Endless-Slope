// Local development only. Expose the runtime application, never the entire checkout.
import http from 'node:http';
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const ROOT=resolve(import.meta.dirname,'..');
const PUBLIC=new Set(['/index.html','/styles.css','/favicon.svg','/manifest.webmanifest','/sw.js','/release.json','/LICENSE']);
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json'};
export function runtimePath(pathname){
 const path=decodeURIComponent(pathname);
 if(path==='/')return '/index.html';
 return PUBLIC.has(path)||/^\/src\/[a-z0-9][a-z0-9.-]*\.js$/.test(path)||/^\/assets\/icons\/[a-z0-9-]+\.png$/.test(path)?path:null;
}
export async function createDevServer(root=ROOT,{basePath='/'}={}){
 if(!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(basePath))throw Error('basePath must be an absolute directory path ending in /');
 const rootPath=await realpath(root);
 return http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control','no-store');
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return}
  try{
   const url=new URL(req.url,'http://localhost');
   if(basePath!=='/'&&url.pathname===basePath.slice(0,-1)){res.writeHead(308,{Location:basePath+url.search});res.end();return}
   if(!url.pathname.startsWith(basePath))throw Error('not found');
   const p=runtimePath('/'+url.pathname.slice(basePath.length));
   if(!p)throw Error('not found');
   const file=await realpath(resolve(rootPath,'.'+p));
   if(!file.startsWith(rootPath+sep)||!(await stat(file)).isFile())throw Error('not found');
   // No symlink aliases: only the named public file is served.
   if(file!==resolve(rootPath,'.'+p))throw Error('not found');
   const data=await readFile(file);
   res.writeHead(200,{'Content-Type':MIME[extname(file)]||'application/octet-stream','Content-Length':data.length});
   res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end(req.method==='HEAD'?undefined:'Not found')}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const basePath=process.env.BASE_URL_PATH||'/';
 const server=await createDevServer(resolve(ROOT,process.env.STATIC_DIRECTORY||'.'),{basePath});
 const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||4173);
 server.listen(port,host,()=>console.log('Endless Slope: http://'+host+':'+port+basePath));
}
