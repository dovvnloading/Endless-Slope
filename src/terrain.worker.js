import {generateChunk} from './world.js';
import {terrain} from './terrain.js';
import {landscape,distantTrees} from './landscape.js';

// Yield between jobs so new physics requests and generation changes can be
// received before another scenic mesh begins. Each queue stays bounded even
// if a rider teleports or starts several new runs while work is in flight.
const chunks=new Map(),scenery=new Map();
let generation=-1,seed=null,scheduled=false;
function schedule(){if(!scheduled&&(chunks.size||scenery.size)){scheduled=true;setTimeout(drain,0)}}
function drain(){
 scheduled=false;
 const queue=chunks.size?chunks:scenery,data=queue.values().next().value;
 if(!data)return;queue.delete(data.index);
 const {id,seed,index,generation,kind}=data,reply={id,seed,index,generation,kind};
 try{
  if(kind==='landscape'){
   const mesh=landscape(index,seed),trees=distantTrees(index,seed);
   self.postMessage({...reply,mesh,trees},[mesh.buffer,trees.buffer]);
  }else{
   const chunk=generateChunk(index,seed),mesh=terrain(index,seed,2);
   self.postMessage({...reply,chunk,mesh},[mesh.buffer]);
  }
 }catch(error){self.postMessage({...reply,error:String(error?.message||error)})}
 schedule();
}
self.onmessage=({data})=>{
 if(!Number.isInteger(data.generation)||data.generation<generation)return;
 if(data.kind!=='chunk'&&data.kind!=='landscape')return;
 if(data.generation>generation){generation=data.generation;seed=data.seed;chunks.clear();scenery.clear()}
 if(data.seed!==seed)return;
 const queue=data.kind==='landscape'?scenery:chunks,limit=data.kind==='landscape'?3:6;
 if(!queue.has(data.index)&&queue.size>=limit){
  const stale=queue.values().next().value;queue.delete(stale.index);
  self.postMessage({...stale,error:'Discarded outside the worker prefetch budget'});
 }
 queue.set(data.index,data);schedule();
};
