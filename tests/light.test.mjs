import assert from 'node:assert/strict';
import test from 'node:test';
import {weatherAt,ATMOSPHERES,TIME_OF_DAY,WEATHER} from '../src/weather.js';
import {illumination,planCamera} from '../src/renderer.js';
import {invert,mul} from '../src/math.js';

const REGION=650;

test('the mountain follows a full day, beginning at dusk under the lanterns',()=>{
 assert.equal(ATMOSPHERES.length,10);
 // Region 0 is dusk; listing the regions from there walks the palette in order.
 const moods=ATMOSPHERES.map((_,i)=>weatherAt(((i+5)%10)*REGION+100,7));
 assert.deepEqual(moods.map(m=>m.label),ATMOSPHERES);
 assert.equal(weatherAt(100,7).label,'Dusk in the pines');
 // Daylight for the first lap, real night in the second, and morning again after it.
 for(const m of moods.slice(0,4))assert.equal(m.night,0);
 assert.equal(moods[6].night,1);assert.equal(moods[7].night,1);assert.ok(moods[7].aurora>moods[6].aurora);
 assert.ok(moods[5].night>0&&moods[5].night<1&&moods[8].night>0&&moods[8].night<1,'dusk and dawn sit between day and night');
 assert.deepEqual(weatherAt(10*REGION+100,7),{...weatherAt(100,7),wind:weatherAt(10*REGION+100,7).wind},'the rhythm repeats after ten regions');
 // Every hand-over between moods is continuous, including night back into morning.
 for(let boundary=REGION;boundary<=REGION*20;boundary+=REGION){
  const before=weatherAt(boundary-.001,17),after=weatherAt(boundary+.001,17);
  for(const key of ['sun','key','sky','mist','zenith','glow','grade'])for(let i=0;i<3;i++)assert.ok(Math.abs(before[key][i]-after[key][i])<.001,key+' at '+boundary);
  for(const key of ['light','fog','snow','night','lamps','stars','aurora','exposure','saturation'])assert.ok(Math.abs(before[key]-after[key])<.001,key+' at '+boundary);
 }
 // Lanterns are lit whenever it is dark, and cloud hides the stars.
 for(const m of moods)if(m.night>.4)assert.ok(m.lamps>.8);
 assert.equal(weatherAt(6*REGION+100,7,null,{weather:'snow'}).stars<moods[6].stars,true);
});

test('scene light is finite, keyed to the snow, and keeps night darker than day',()=>{
 const luma=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
 for(const timeOfDay of TIME_OF_DAY)for(const weather of WEATHER)for(const z of [0,700,2700,3900,4600,5900,90000]){
  const w=weatherAt(z,1234,null,{timeOfDay,weather}),light=illumination(w);
  for(const key of ['sun','sunLight','ambient','bounce','glow','zenith','horizon'])assert.ok(light[key].length===3&&light[key].every(v=>Number.isFinite(v)&&v>=0||key==='sun'&&Number.isFinite(v)),key);
  assert.ok(Math.abs(Math.hypot(...light.sun)-1)<1e-9);assert.ok(light.sun[1]>.2,'the light must stay above the horizon');
  assert.ok(Number.isFinite(light.exposure)&&light.exposure>0&&light.exposure<40);
  assert.ok(light.target>.1&&light.target<1.3);
  // Sunlit, level snow lands on the exposure target for every mood.
  const wrapped=(light.sun[1]+.22)/1.22,snow=light.sunLight.map((v,i)=>.9*(v*wrapped+light.ambient[i]));
  assert.ok(Math.abs(luma(snow)*light.exposure-light.target)<1e-9);
  // Shadows keep readable sky light: never black, never as bright as the sun.
  assert.ok(luma(light.ambient)>0&&luma(light.ambient)<luma(light.sunLight));
 }
 const day=illumination(weatherAt(0,1,null,{timeOfDay:'day',weather:'clear'})),night=illumination(weatherAt(0,1,null,{timeOfDay:'night',weather:'clear'}));
 assert.ok(night.target<day.target*.3);assert.ok(night.exposure>day.exposure,'the film opens up at night');
 assert.ok(night.ambient[2]>night.ambient[0],'moonlit shadows stay cool');
});

test('matrix inversion reconstructs world positions for both cameras',()=>{
 for(const view of ['classic','alpine']){
  const camera=planCamera(null,{x:4,z:800,speed:20,seed:1234},0,16/9,null,{view}),inverse=invert(camera.vp),product=mul(camera.vp,inverse);
  for(let i=0;i<16;i++)assert.ok(Math.abs(product[i]-(i%5===0?1:0))<2e-3,view+' element '+i);
 }
 assert.ok(Array.from(invert(new Float32Array(16))).every(v=>v===0),'a singular matrix must not produce NaN');
});
