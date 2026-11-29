// A single worker per app, bounded prefetch windows, generation token to
// discard stale work after changing runs. Collision-critical data always has
// a synchronous deterministic fallback in World.ensure().
export class ChunkStream{
 constructor(workerFactory=()=>new Worker(new URL('./terrain.worker.js',import.meta.url),{type:'module'})){
  this.worker=null;this.seed=null;this.pending=new Map();this.ready=new Map();this.landscapePending=new Map();this.landscapeReady=new Map();this.generation=0;this.serial=0;this.min=0;this.max=0;this.landscapeMin=0;this.landscapeMax=0;this.failed=false;this.hits=0;this.misses=0;this.landscapeHits=0;this.landscapeMisses=0;
  try{this.worker=workerFactory();this.worker.onmessage=e=>this.receive(e.data);this.worker.onerror=()=>this.disable()}catch{this.failed=true}
 }
 disable(){this.worker?.terminate();this.worker=null;this.failed=true;this.pending.clear();this.ready.clear();this.landscapePending.clear();this.landscapeReady.clear()}
 reset(seed){this.seed=seed;this.generation++;this.pending.clear();this.ready.clear();this.landscapePending.clear();this.landscapeReady.clear();this.min=0;this.max=0;this.landscapeMin=0;this.landscapeMax=0;this.hits=0;this.misses=0;this.landscapeHits=0;this.landscapeMisses=0}
 receive(d){
  const scenic=d.kind==='landscape',pending=scenic?this.landscapePending:this.pending;
  const task=pending.get(d.index);
  if(!task||task.id!==d.id||task.generation!==this.generation||d.generation!==this.generation||d.seed!==this.seed)return;
  pending.delete(d.index);if(d.error||!d.mesh)return;
  if(scenic){
   if(!d.trees||d.index<this.landscapeMin||d.index>this.landscapeMax)return;
   this.landscapeReady.set(d.index,{mesh:d.mesh,trees:d.trees});return;
  }
  if(!d.chunk||d.index<this.min||d.index>this.max)return;
  d.chunk.mesh=d.mesh;this.ready.set(d.index,d.chunk);
 }
 request(index){
  if(!this.worker||this.pending.has(index)||this.ready.has(index)||this.pending.size>=6)return;
  const id=++this.serial,generation=this.generation;this.pending.set(index,{id,generation});
  try{this.worker.postMessage({kind:'chunk',id,seed:this.seed,index,generation})}catch{this.disable()}
 }
 requestLandscape(index){
  if(!this.worker||this.landscapePending.has(index)||this.landscapeReady.has(index)||this.landscapePending.size>=3)return;
  const id=++this.serial,generation=this.generation;this.landscapePending.set(index,{id,generation});
  try{this.worker.postMessage({kind:'landscape',id,seed:this.seed,index,generation})}catch{this.disable()}
 }
 prepare(z,known){
  const center=Math.floor(z/48);this.min=center-2;this.max=center+6;
  for(const k of this.ready.keys())if(k<this.min||k>this.max||known?.has(k))this.ready.delete(k);
  for(const k of this.pending.keys())if(k<this.min||k>this.max)this.pending.delete(k);
  // Physical chunks enter the worker before scenery; the worker also drains
  // them first between background jobs, including after a distant jump.
  for(let k=center+2;k<=center+6;k++)if(!known?.has(k))this.request(k);
  this.landscapeMin=center;this.landscapeMax=center+2;
  for(const k of this.landscapeReady.keys())if(k<center||k>center+2)this.landscapeReady.delete(k);
  for(const k of this.landscapePending.keys())if(k<center||k>center+2)this.landscapePending.delete(k);
  for(let k=center;k<=center+2;k++)this.requestLandscape(k);
 }
 take(index){const c=this.ready.get(index);if(c){this.ready.delete(index);this.hits++;return c}this.misses++;return null}
 takeLandscape(index){const c=this.landscapeReady.get(index);if(c){this.landscapeReady.delete(index);this.landscapeHits++;return c}this.landscapeMisses++;return null}
 peekLandscape(index){return this.landscapeReady.get(index)||null}
 prime(seed,indices=[-2,-1,0,1,2,3],timeout=1800){
  this.reset(seed);if(!this.worker)return Promise.resolve();
  this.min=Math.min(...indices);this.max=Math.max(...indices);for(const i of indices)this.request(i);
  this.landscapeMin=0;this.landscapeMax=2;this.requestLandscape(0);
  const generation=this.generation,started=performance.now();
  return new Promise(resolve=>{
   const poll=()=>{if(generation!==this.generation||!this.worker||(indices.every(i=>this.ready.has(i))&&this.landscapeReady.has(0))||performance.now()-started>=timeout)resolve();else setTimeout(poll,20)};
   poll();
  });
 }
 snapshot(){return {worker:!!this.worker,ready:this.ready.size,pending:this.pending.size,hits:this.hits,misses:this.misses,landscapeReady:this.landscapeReady.size,landscapePending:this.landscapePending.size,landscapeHits:this.landscapeHits,landscapeMisses:this.landscapeMisses}}
}
