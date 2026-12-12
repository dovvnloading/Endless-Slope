// The game and baker consume the same procedural meshes in the same order.
// Keep the bake out of npm run build and off players' devices.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createLodge} from '../../src/lodge-model.js';
import {SHELL,FIRE,lampData,readLighting} from '../../src/lodge-light.js';

export function bakeInput({parts,lights}){
 const meshes=SHELL.map(name=>parts[name]);
 const counts=meshes.map(mesh=>mesh.length/10);
 const lamps=lampData(lights.filter(([, ,z])=>z<5));
 const header=new Uint32Array([counts.reduce((a,b)=>a+b),lamps.length/4]);
 const chunks=[header,new Float32Array(FIRE),lamps,...meshes].map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength));
 const hash=createHash('sha256');
 for(const chunk of chunks)hash.update(chunk);
 return {chunks,counts,hash:hash.digest()};
}

async function bake(){
 const cwd=resolve('artifacts/lodge-bake');
 await mkdir(cwd,{recursive:true});
 const library=await readFile('/usr/include/embree4/rtcore.h').then(()=>'-lembree4',()=>'-lembree3');
 execFileSync('g++',['-std=c++17','-O3','-fopenmp','-Wall','-Wextra','tools/lodge-bake/trace.cpp',library,'-lwebp','-o',cwd+'/trace'],{stdio:'inherit'});
 const room=createLodge(),{chunks,counts,hash}=bakeInput(room);
 await writeFile(cwd+'/scene.dat',Buffer.concat(chunks));
 execFileSync(cwd+'/trace',[],{cwd,stdio:'inherit'});
 const stats=JSON.parse(await readFile(cwd+'/trace.json','utf8'));
 const uv=await readFile(cwd+'/uv.dat'),map=await readFile(cwd+'/lighting.webp');
 const header=Buffer.alloc(64);
 header.write('LODGE001');
 [stats.width,stats.height,...counts,map.length].forEach((v,i)=>header.writeUInt32LE(v,8+4*i));
 hash.copy(header,32);
 const asset=Buffer.concat([header,uv,map]);
 readLighting(asset.buffer.slice(asset.byteOffset,asset.byteOffset+asset.byteLength),room.parts);
 const summary={...stats,vertices:counts,scene:hash.toString('hex'),commit:process.env.GITHUB_SHA,bytes:asset.length,sha256:createHash('sha256').update(asset).digest('hex')};
 console.log(summary);
 await writeFile(cwd+'/summary.json',JSON.stringify(summary,null,2)+'\n');
 await writeFile(cwd+'/lighting.bin',asset);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await bake();
