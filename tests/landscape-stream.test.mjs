import assert from 'node:assert/strict';
import test from 'node:test';
import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import {ChunkStream} from '../src/chunk-stream.js';
import {landscape,distantTrees} from '../src/landscape.js';

function mocked(){
 const sent=[],worker={postMessage(data){sent.push(data)},terminate(){this.terminated=true}};
 return {sent,worker,stream:new ChunkStream(()=>worker)};
}
function reply(task){return {...task,mesh:new Float32Array(9),...(task.kind==='landscape'?{trees:new Float32Array(8)}:{chunk:{index:task.index}})}}

test('scenery prefetch is separate from collision chunks and consuming it releases its buffers',()=>{
 const {stream,sent}=mocked();stream.reset(17);stream.prepare(0,new Map());
 assert.equal(sent[0].kind,'chunk','collision work is queued first');
 assert.deepEqual(sent.filter(d=>d.kind==='landscape').map(d=>d.index),[0,1,2]);
 const task=sent.find(d=>d.kind==='landscape'),result=reply(task);stream.receive(result);
 assert.equal(stream.ready.size,0,'scenery cannot masquerade as a physical chunk');
 assert.equal(stream.peekLandscape(0).mesh,result.mesh);
 assert.equal(stream.peekLandscape(0).trees,result.trees);
 assert.equal(stream.peekLandscape(0),stream.peekLandscape(0),'peeking does not consume scenery');
 const scenery=stream.takeLandscape(0);assert.equal(scenery.mesh,result.mesh);
 assert.equal(stream.peekLandscape(0),null);assert.equal(stream.landscapeReady.size,0);
 assert.equal(stream.snapshot().landscapeHits,1);
});

test('scenery rejects stale generations, task identifiers, seeds, and late replies after a jump',()=>{
 const {stream,sent}=mocked();stream.reset(17);stream.prepare(0,new Map());
 const old=sent.find(d=>d.kind==='landscape');
 stream.reset(17);stream.prepare(0,new Map());
 const current=sent.find(d=>d.kind==='landscape'&&d.generation===stream.generation);
 for(const task of [old,{...current,id:current.id+100},{...current,seed:999},{...current,generation:current.generation-1}])stream.receive(reply(task));
 assert.equal(stream.landscapeReady.size,0);
 assert.equal(stream.landscapePending.size,3,'invalid replies cannot consume the current requests');
 stream.prepare(4800,new Map());stream.receive(reply(current));
 assert.equal(stream.landscapeReady.size,0,'outdated scenery cannot fill the new camera window');
});

test('forward, backward, and distant travel keep every worker buffer window bounded',()=>{
 const {stream,sent}=mocked();stream.reset(1234);let cursor=0;
 for(const center of [0,1,2,100,101,-2,30,0]){
  stream.prepare(center*48,new Map());
  assert.ok(stream.pending.size<=6&&stream.landscapePending.size<=3);
  for(const task of sent.slice(cursor))stream.receive(reply(task));cursor=sent.length;
  assert.ok(stream.landscapeReady.size<=3&&stream.landscapePending.size<=3);
  for(const index of stream.landscapeReady.keys())assert.ok(index>=center&&index<=center+2);
  assert.ok(stream.takeLandscape(center),'the current view is eligible after every direction change');
 }
 stream.reset(9);assert.equal(stream.landscapeReady.size,0);assert.equal(stream.landscapePending.size,0);
});

test('startup waits for initial scenery, and worker failure releases both prefetch windows',async()=>{
 const {stream,sent,worker}=mocked();let done=false;
 const primed=stream.prime(17).then(()=>{done=true});
 assert.equal(sent.length,7);assert.ok(sent.slice(0,6).every(d=>d.kind==='chunk'));
 for(const task of sent.filter(d=>d.kind==='chunk'))stream.receive(reply(task));
 await new Promise(resolve=>setTimeout(resolve,25));assert.equal(done,false,'six terrain chunks alone must not end scenery priming');
 stream.receive(reply(sent.find(d=>d.kind==='landscape')));await primed;
 assert.ok(stream.takeLandscape(0));
 stream.prepare(48,new Map());worker.onerror();
 assert.equal(worker.terminated,true);assert.equal(stream.worker,null);
 assert.equal(stream.pending.size+stream.ready.size+stream.landscapePending.size+stream.landscapeReady.size,0);
 assert.equal(stream.takeLandscape(1),null,'renderer can use its deterministic fallback');
 const unavailable=new ChunkStream(()=>{throw Error('Workers unavailable')});await unavailable.prime(17);
 assert.equal(unavailable.takeLandscape(0),null);
});

test('worker scheduler prioritizes physical chunks and transfers deterministic current-generation scenery',{timeout:15000},async t=>{
 const worker=new Worker(`
  const {parentPort,workerData}=require('node:worker_threads');
  globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};
  import(workerData).then(()=>{
   parentPort.on('message',batch=>{for(const data of batch)self.onmessage({data})});
   parentPort.postMessage({ready:true});
  });
 `,{eval:true,workerData:new URL('../src/terrain.worker.js',import.meta.url).href});
 t.after(()=>worker.terminate());
 const [ready]=await once(worker,'message');assert.equal(ready.ready,true);
 const replies=[],complete=new Promise((resolve,reject)=>{
  worker.on('error',reject);worker.on('message',data=>{replies.push(data);if(replies.length===3)resolve()});
 });
 worker.postMessage([
  {kind:'landscape',id:1,seed:9,index:0,generation:1},
  {kind:'landscape',id:2,seed:17,index:0,generation:2},
  {kind:'landscape',id:3,seed:17,index:1,generation:2},
  {kind:'chunk',id:4,seed:17,index:0,generation:2}
 ]);
 await complete;
 assert.deepEqual(replies.map(d=>d.id),[4,2,3],'old scenery is discarded and collision data finishes before new scenery');
 assert.ok(replies[0].chunk&&replies[0].mesh instanceof Float32Array);
 for(const data of replies.slice(1)){
  assert.equal(data.error,undefined);assert.equal(data.generation,2);
  assert.ok(data.mesh instanceof Float32Array&&data.trees instanceof Float32Array);
  assert.deepEqual(data.mesh,landscape(data.index,17));
  assert.deepEqual(data.trees,distantTrees(data.index,17));
 }
});
