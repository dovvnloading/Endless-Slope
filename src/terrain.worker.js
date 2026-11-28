import {generateChunk} from './world.js';
import {terrain} from './terrain.js';
self.onmessage=({data})=>{
 const {id,seed,index}=data;
 try {
  const chunk=generateChunk(index,seed),mesh=terrain(index,seed,2);
  self.postMessage({id,seed,index,chunk,mesh},[mesh.buffer]);
 } catch (error) { self.postMessage({id,seed,index,error:String(error?.message||error)}) }
};
