import assert from 'node:assert/strict';
import test from 'node:test';
import {weatherAt,TIME_OF_DAY,WEATHER} from '../src/weather.js';
import {snowField,planCamera} from '../src/renderer.js';

test('lighting and precipitation controls compose independently with bounded, deterministic uniforms',()=>{
 for(const timeOfDay of TIME_OF_DAY)for(const weather of WEATHER)for(const z of [0,649.9,1300,3249.9,90000]){
  const conditions={timeOfDay,weather},a=weatherAt(z,1234,null,conditions),b=weatherAt(z,1234,null,conditions);
  assert.deepEqual(a,b);
  for(const key of ['sun','key','sky','mist','grade','snowTint'])assert.ok(a[key].length===3&&a[key].every(Number.isFinite),key);
  for(const key of ['light','fog','snow','wind','night','flare','shadow','cloud','saturation'])assert.ok(Number.isFinite(a[key])&&a[key]>=0,key);
  assert.ok(a.snow<=2.65&&a.night<=1&&a.cloud<=1&&a.shadow<=1);
  if(weather==='clear')assert.equal(a.snow,0);
  if(timeOfDay==='night'){assert.equal(a.night,1);assert.ok(a.sky[2]>a.sky[0]);assert.ok(a.sky[1]>.20,'night shadows must retain readable snow illumination')}
 }
 const goldenSnow=weatherAt(120,9,null,{timeOfDay:'golden',weather:'snow'});
 const goldenClear=weatherAt(120,9,null,{timeOfDay:'golden',weather:'clear'});
 assert.deepEqual(goldenSnow.sun,goldenClear.sun);
 assert.ok(goldenSnow.light<goldenClear.light&&goldenSnow.flare<goldenClear.flare);
});

test('automatic regional transitions remain continuous and manual snapshots cannot mutate later weather',()=>{
 for(const boundary of [650,1300,1950,2600,3250]){
  const before=weatherAt(boundary-.001,17),after=weatherAt(boundary+.001,17);
  for(const key of ['sun','key','sky','mist'])for(let i=0;i<3;i++)assert.ok(Math.abs(before[key][i]-after[key][i])<.001,key+' must blend across chunked regions');
  for(const key of ['light','fog','snow','wind'])assert.ok(Math.abs(before[key]-after[key])<.001,key);
 }
 const a=weatherAt(1,1,4,{timeOfDay:'night',weather:'snow'});a.key[0]=99;a.grade[0]=99;
 const b=weatherAt(1,1,4,{timeOfDay:'night',weather:'snow'});
 assert.ok(b.key[0]<1&&b.grade[0]<2);
 assert.deepEqual(weatherAt(1,1,null,{timeOfDay:'unknown',weather:'unknown'}),weatherAt(1,1));
 assert.equal(weatherAt(999,1,0).label,'Golden morning');
});

test('snow is immediately available and frozen in Photo Studio, with strict quality and motion budgets',()=>{
 const run={x:4,z:800,seed:1234,time:27.25},camera=planCamera(null,run,0,1000/650,{zoom:1.2,panX:2});
 const snow=weatherAt(run.z,run.seed,null,{timeOfDay:'night',weather:'snow'}),clear=weatherAt(run.z,run.seed,null,{timeOfDay:'night',weather:'clear'});
 let previous=0;
 for(const quality of ['low','medium','high','ultra']){
  const first=snowField(run,snow,camera,quality),again=snowField(run,snow,camera,quality),reduced=snowField(run,snow,camera,quality,true);
  assert.ok(first.length>previous&&first.length<=1100*8);previous=first.length;
  assert.deepEqual(first,again,'frozen simulation time must produce the same photograph');
  assert.ok(first.every(Number.isFinite));
  assert.ok(reduced.length<first.length*.4&&reduced.length>0);
  assert.equal(snowField(run,clear,camera,quality).length,0);
 }
 assert.notDeepEqual(snowField(run,snow,camera),snowField({...run,time:run.time+1},snow,camera),'flakes drift when simulation advances');
});

test('explicit snowfall has readable near flakes while regional weather and reduced motion stay quiet',()=>{
 const run={x:0,z:800,seed:1234,time:27.25},camera=planCamera(null,run,0,1000/650);
 const snow=weatherAt(run.z,run.seed,null,{timeOfDay:'night',weather:'snow'});
 const auto={...snow,weather:'auto'},flurries=weatherAt(run.z,run.seed,null,{timeOfDay:'night',weather:'flurries'});
 const summary=data=>{
  let near=0,middle=0,largest=0;
  for(let i=0;i<data.length;i+=8){const size=data[i+3];if(size>=.15)near++;else if(size>=.075)middle++;largest=Math.max(largest,size)}
  return {count:data.length/8,near,middle,largest};
 };
 for(const quality of ['low','medium','high','ultra']){
  const full=summary(snowField(run,snow,camera,quality)),regional=summary(snowField(run,auto,camera,quality));
  const light=summary(snowField(run,flurries,camera,quality));
  assert.ok(full.count>=regional.count*1.5&&full.count>light.count*4,'Snow should read as a denser condition than regional flurries');
  assert.ok(full.near>=full.count*.12&&full.middle>=full.count*.20,'near and middle flakes must remain visible at every quality');
  assert.ok(full.largest>.27&&full.largest<=.30,'foreground flakes need a bounded soft optical footprint');
  assert.ok(regional.count<=660&&light.count<=205,'automatic conditions keep the original ambient budget');
  assert.deepEqual(snowField(run,snow,camera,quality,true),snowField(run,auto,camera,quality,true),'Reduced Motion must not acquire the denser or larger Snow treatment');
 }
});

test('zooming a frozen photograph preserves the world-space snowfall composition',()=>{
 const run={x:0,z:800,seed:1234,time:27.25};
 const weather=weatherAt(run.z,run.seed,null,{timeOfDay:'night',weather:'snow'});
 for(const aspect of [390/844,1000/650,3440/1440,5]){
  const wide=planCamera(null,run,0,aspect,{zoom:.82});
  const original=snowField(run,weather,wide,'high');
  for(const zoom of [1,1.2,1.65]){
   const view=planCamera(null,run,0,aspect,{zoom});
   assert.equal(view.snowSpan,wide.snowSpan);
   assert.ok(view.halfWidth<=wide.halfWidth,'camera still zooms normally');
   assert.deepEqual(snowField(run,weather,view,'high'),original,'zoom must preserve each flake position, size, and opacity');
  }
  // Terrain-edge clamps can move the camera while zooming. Flakes inside the
  // common view must still remain fixed; only offscreen wraparound may change.
  const edge={...run,x:90},wideEdge=planCamera(null,edge,0,aspect,{zoom:.82}),tightEdge=planCamera(null,edge,0,aspect,{zoom:1.65});
  const before=snowField(edge,weather,wideEdge,'high'),after=snowField(edge,weather,tightEdge,'high');
  const left=Math.max(wideEdge.lookX-wideEdge.halfWidth,tightEdge.lookX-tightEdge.halfWidth);
  const right=Math.min(wideEdge.lookX+wideEdge.halfWidth,tightEdge.lookX+tightEdge.halfWidth);
  let visible=0;
  for(let i=0;i<before.length;i+=8)if(before[i]>=left&&before[i]<=right){
   visible++;assert.deepEqual(after.slice(i,i+8),before.slice(i,i+8));
  }
  assert.ok(visible>0,'regression must compare visible flakes');
 }
});
