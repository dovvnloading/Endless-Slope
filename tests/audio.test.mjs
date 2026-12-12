import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,readdir,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {MUSIC,PLAYLISTS,SCENES,LOOPS,SHOTS,audioFiles,Soundscape,fillFire,FIRE_RATE} from '../src/audio.js';
import {createDevServer} from '../tools/serve.mjs';

const ROOT=resolve(import.meta.dirname,'..');
async function walk(dir){const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())out.push(...await walk(p));else out.push(p)}return out}

test('every score and sound effect the engine requests ships, and nothing ships unused',async()=>{
 const files=audioFiles();
 assert.equal(new Set(files).size,files.length);
 for(const file of files){const info=await stat(join(ROOT,'assets','audio',file));assert.ok(info.size>2000,file+' is unexpectedly small')}
 const shipped=(await walk(join(ROOT,'assets','audio'))).map(p=>p.slice(join(ROOT,'assets','audio').length+1).replaceAll('\\','/')).sort();
 assert.deepEqual(shipped,[...files].sort());
 const worker=await readFile(join(ROOT,'sw.js'),'utf8');
 for(const file of files)assert.ok(worker.includes("'./assets/audio/"+file+"'"),'offline shell is missing '+file);
});

test('each descent mode and menu has music, loops cover every snow surface',()=>{
 for(const list of Object.values(PLAYLISTS)){assert.ok(list.length);for(const track of list)assert.ok(MUSIC[track],track)}
 for(const scene of ['home','results','endless','daily','zen'])assert.ok(PLAYLISTS[SCENES[scene]],scene);
 for(const loop of ['wind','carve','powder','ice','rush'])assert.ok(LOOPS.includes(loop));
 for(const event of ['jump','land','collect','near','stumble','crash','recovered','brake','spin'])assert.ok(SHOTS[event]>0,event);
});

test('fire has a shared low bed and separate stereo transients with mixing headroom',()=>{
 let seed=71;
 const left=new Float32Array(3*FIRE_RATE),right=left.slice();
 fillFire(left,right,()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296));
 assert.notDeepEqual(left,right);
 for(const channel of [left,right]){
  const rms=Math.sqrt(channel.reduce((total,x)=>total+x*x,0)/channel.length);
  const peak=channel.reduce((max,x)=>Math.max(max,Math.abs(x)),0);
  assert.ok(rms>.01&&rms<.08&&peak>rms*3&&peak<1);
 }
});

test('sound stays optional before a gesture creates an audio context',()=>{
 const sound=new Soundscape();
 assert.doesNotThrow(()=>{sound.cue('crash');sound.ui('best');sound.update(null,false);sound.setScene('endless');sound.setScene('paused');sound.setMix(2,-1);sound.setEnabled(false);sound.setHidden(true)});
 assert.equal(sound.list,'endless');assert.equal(sound.music,1);assert.equal(sound.sfx,0);
});

test('development server streams audio with byte ranges like a static host',async()=>{
 const server=await createDevServer(ROOT);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const url='http://127.0.0.1:'+server.address().port+'/assets/audio/sfx/jump-1.mp3';
  const full=await fetch(url);assert.equal(full.status,200);assert.equal(full.headers.get('content-type'),'audio/mpeg');const size=(await full.arrayBuffer()).byteLength;
  const part=await fetch(url,{headers:{Range:'bytes=10-19'}});assert.equal(part.status,206);assert.equal(part.headers.get('content-range'),'bytes 10-19/'+size);assert.equal((await part.arrayBuffer()).byteLength,10);
  assert.equal((await fetch(url,{headers:{Range:'bytes='+(size+5)+'-'}})).status,416);
  for(const path of ['/assets/audio/../../package.json','/assets/audio/sfx/missing.mp3','/assets/audio/raw/take.wav'])assert.equal((await fetch('http://127.0.0.1:'+server.address().port+path)).status,404,path);
 }finally{await new Promise(r=>server.close(r))}
});
