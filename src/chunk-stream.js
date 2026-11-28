// A single worker per app, bounded prefetch window, generation token to discard
// stale work after changing runs. Collision-critical data is always available
// through the synchronous deterministic fallback in World.ensure().
export class ChunkStream{
 constructor(workerFactory=()=>new Worker(new URL('./terrain.worker.js',import.meta.url),{type:'module'})){
  this.worker=null;this.seed=null;this.pending=new Map();this.ready=new Map();this.generation=0;this.serial=0;this.min=0;this.max=0;this.failed=false;this.hits=0;this.misses=0;
  try{this.worker=workerFactory();this.worker.onmessage=e=>this.receive(e.data);this.worker.onerror=()=>this.disable()}catch{this.failed=true}
 }
 disable(){this.worker?.terminate();this.worker=null;this.failed=true;this.pending.clear();this.ready.clear()}
 reset(seed){this.seed=seed;this.generation++;this.pending.clear();this.ready.clear();this.min=0;this.max=0;this.hits=0;this.misses=0}
 receive(d){
  const task=this.pending.get(d.index);
  if(!task||task.id!==d.id||task.generation!==this.generation||d.seed!==this.seed)return;
  this.pending.delete(d.index);if(d.error||!d.chunk||!d.mesh)return;
  if(d.index<this.min||d.index>this.max)return;
  d.chunk.mesh=d.mesh;this.ready.set(d.index,d.chunk);
 }
 request(index){
  if(!this.worker||this.pending.has(index)||this.ready.has(index)||this.pending.size>=6)return;
  const id=++this.serial;this.pending.set(index,{id,generation:this.generation});
  this.worker.postMessage({id,seed:this.seed,index});
 }
 prepare(z,known){
  const center=Math.floor(z/48);this.min=center-2;this.max=center+6;
  for(const k of this.ready.keys())if(k<this.min||k>this.max||known?.has(k))this.ready.delete(k);
  for(const k of this.pending.keys())if(k<this.min||k>this.max)this.pending.delete(k);
  // Prioritize the next newly visible chunk; farther chunks are prepared only
  // when the bounded queue has room.
  for(let k=center+2;k<=center+6;k++)if(!known?.has(k))this.request(k);
 }
 take(index){const c=this.ready.get(index);if(c){this.ready.delete(index);this.hits++;return c}this.misses++;return null}
 prime(seed,indices=[-2,-1,0,1,2,3],timeout=1800){
  this.reset(seed);if(!this.worker)return Promise.resolve();
  this.min=Math.min(...indices);this.max=Math.max(...indices);for(const i of indices)this.request(i);
  const generation=this.generation,started=performance.now();
  return new Promise(resolve=>{
   const poll=()=>{if(generation!==this.generation||!this.worker||indices.every(i=>this.ready.has(i))||performance.now()-started>=timeout)resolve();else setTimeout(poll,20)};
   poll();
  });
 }
 snapshot(){return {worker:!!this.worker,ready:this.ready.size,pending:this.pending.size,hits:this.hits,misses:this.misses}}
}
