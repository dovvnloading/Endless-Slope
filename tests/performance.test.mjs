import assert from 'node:assert/strict';
import test from 'node:test';
import {resolutionScale} from '../src/renderer.js';

function governor(samples=2){
 const pace={slow:0,steady:0,hold:8};let scale=1;
 return {pace,get scale(){return scale},get samples(){return Math.round(samples*scale)},
  tick(ms,eligible=true){scale=resolutionScale(pace,scale,samples,ms,eligible);return Math.round(samples*scale)}};
}

test('repeated multi-second frames lower the actual rendering workload',()=>{
 const g=governor();
 assert.equal(g.tick(2500),2);assert.equal(g.tick(2500),2);
 assert.equal(g.tick(2500),1,'the slowest devices must not be excluded from adaptation');
 for(let i=0;i<20;i++)assert.equal(g.tick(4000),1,'sampling cannot fall below one');
});

test('every downscale changes the integer sample count including Ultra',()=>{
 const g=governor(3),changed=[];let previous=g.samples;
 for(let i=0;i<20;i++){const next=g.tick(120);if(next!==previous){changed.push(next);previous=next}}
 assert.deepEqual(changed,[2,1]);assert.equal(g.scale,1/3);
 const low=governor(1);for(let i=0;i<100;i++)assert.equal(low.tick(400),1);
});

test('one isolated stall cannot lower quality when subsequent frames recover',()=>{
 const g=governor();g.tick(6000);
 for(let i=0;i<300;i++)assert.equal(g.tick(1000/60),2);
 assert.equal(g.pace.slow,0);
});

test('sustained moderate overload adapts and recovery has a long stable hold',()=>{
 const g=governor();for(let i=0;i<44;i++)assert.equal(g.tick(25),2);
 assert.equal(g.tick(25),1);assert.equal(g.pace.hold,16);
 for(let i=0;i<900;i++)assert.equal(g.tick(1000/60),1,'fifteen seconds must not recover early');
 for(let i=0;i<100;i++)g.tick(1000/60);
 assert.equal(g.samples,2);
 for(let i=0;i<180;i++)assert.equal(g.tick(1000/60),2,'recovery cannot exceed the selected fidelity');
});

test('inactive and first resumed samples discard old pressure and idle gaps',()=>{
 const g=governor();g.tick(2500);g.tick(2500);assert.equal(g.pace.slow,30);
 assert.equal(g.tick(120000,false),2);assert.equal(g.pace.slow,0);assert.equal(g.pace.steady,0);
 assert.equal(g.tick(1000/60),2);
 for(const value of [0,-1,NaN,Infinity])assert.equal(g.tick(value),2);
});
