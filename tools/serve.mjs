import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
http.createServer(async(req,res)=>{
 try{
 const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 let file=resolve(root,'.'+p); if(file!==root&&!file.startsWith(root+sep))throw Error('forbidden');
 if((await stat(file)).isDirectory())file=resolve(file,'index.html');
 const data=await readFile(file);
 res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
 }catch{res.writeHead(404);res.end('Not found')}
}).listen(Number(process.env.PORT||4173),'0.0.0.0',()=>console.log('Endless Slope: http://localhost:'+ (process.env.PORT||4173)));
