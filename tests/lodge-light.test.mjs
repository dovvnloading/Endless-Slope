import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLodge} from '../src/lodge-model.js';
import {readLighting,SHELL} from '../src/lodge-light.js';
import {bakeInput} from '../tools/lodge-bake/bake.mjs';

test('the shipped lightmap matches the static triangles, emitters and vertex order',async()=>{
 const room=createLodge();
 const data=await readFile(new URL('../assets/lodge/lighting.bin',import.meta.url));
 const bytes=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
 const {width,height,hash,uv,image}=readLighting(bytes,room.parts);
 assert.deepEqual(Buffer.from(hash),bakeInput(room).hash,'Run Bake lodge lighting on GitHub and refresh lighting.bin');
 assert.deepEqual(Object.keys(uv),['interior','front','roof']);
 for(const name of SHELL){
  assert.equal(uv[name].length,room.parts[name].length/5);
  assert.ok(uv[name].every(value=>value>0&&value<65535),'padded UVs on '+name);
 }
 const webp=Buffer.from(image);
 assert.equal(webp.toString('ascii',8,16),'WEBPVP8L');
 assert.equal(webp.readUInt32LE(4)+8,webp.length);
 assert.equal(webp[20],0x2f);
 const dimensions=webp.readUInt32LE(21);
 assert.equal(1+(dimensions&0x3fff),width);
 assert.equal(1+((dimensions>>>14)&0x3fff),height);
 assert.throws(()=>readLighting(bytes.slice(0,bytes.byteLength-1),room.parts),/Incomplete/);
 assert.throws(()=>readLighting(bytes,{...room.parts,front:new Float32Array()}),/out of date/);
});
