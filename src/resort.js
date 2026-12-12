// Distant structures and lift traffic belong to the scene, outside the
// collision world. Coordinates are absolute so photo pans never move a village.
import {CHUNK,biome,route,hash,lakeAt,creekDistance,scenicGround} from './world.js';
import {Sculpt} from './sculpt.js';
import {addLiftModels,MAST_EXTENSION} from './lift-art.js';
import {addVillageModels} from './village-art.js';
import {addRidgeModels} from './ridge-art.js';

const cache=new WeakMap();
const gauge=1.85,deck=12+MAST_EXTENSION;
const clearance={tree:1.32,cabin:4.6,rock:1.35,log:1.9,rest:3.8,rootplate:1.8,branch:1.6,sapling:1.2};
const footprint=o=>(clearance[o.type]??.58)*(o.scale||1);

function terminal(){
 // The return wheel sits inside a covered gallery. The sides are open
 // under the roof so cars can come in on one side and leave on the other.
 const s=new Sculpt();
 const box=(p,size,c)=>s.block(p,size,c,{around:8,up:4,soft:.17});
 box([0,1.85-MAST_EXTENSION/2,0],[6.1,8.2+MAST_EXTENSION,7.1],'5b6570');
 box([0,6.18,0],[7.25,.6,8.15],'33455a');
 box([0,6.63,0],[7.32,.34,8.28],'e8f5fe');
 for(const x of [-3.03,3.03]){
  for(const z of [-3.47,0,3.47])box([x,9.5,z],[.35,6.1,.37],'304458');
  box([x,8,0],[.25,2.4,7.15],'91432d');
  box([x,9.84,0],[.23,1.29,6.84],[1.49,.93,.37]);
 }
 box([0,11.96,0],[7.55,1.38,8.56],'c33b26');
 box([0,12.73,0],[7.74,.52,8.68],'f3f8ff');
 for(const z of [-4.25,4.25])box([0,11.97,z],[6.4,.23,.14],'fff3be');
 return s.finish();
}

export function addResortModels(map){
 addLiftModels(map);
 addVillageModels(map);
 addRidgeModels(map);
 map.set('liftStation0',terminal());
}

// The actual wire and the grip of each car sample the same sagging span.
function cableAt(line,d,lane){
 const {x,z,dx,dz,nodes}=line;
 let i=1;
 while(i<nodes.length-1&&d>nodes[i].d)i++;
 const a=nodes[i-1],b=nodes[i],span=b.d-a.d,t=(d-a.d)/span;
 const y=a.y+(b.y-a.y)*t-.088*span*t*(1-t);
 return [x+d*dx+lane*gauge*dz,y,z+d*dz-lane*gauge*dx];
}

function crossing(k,seed,items,put){
 const z=k*CHUNK+24,x=route(z,seed);
 const angle=(k%2?1:-1)*(.21+.19*hash(k,3,seed+1611));
 const dx=Math.cos(angle),dz=Math.sin(angle),rot=Math.atan2(dx,dz);
 const nodes=[];
 for(const stop of [-2,-1,1,2]){
  const end=Math.abs(stop)===2,side=Math.sign(stop);
  let best;
  // Site the pair of pylons outside the piste. Compare alternative pads
  // against the actual trunks, refuges and furniture already on this slope.
  for(let i=0;i<21;i++){
   const d=side*((end?52:14)+i*.92),px=x+d*dx,pz=z+d*dz;
   if(Math.abs(px)>88||Math.abs(px-route(pz,seed))<12||lakeAt(px,pz,seed)>.01)continue;
   let cost=i*.036+(creekDistance(px,pz,seed)<2.8?5:0);
   for(const o of items){
    if(o.type==='tuft'||o.type==='bootprint')continue;
    const gap=Math.hypot(o.x-px,o.z-pz)-footprint(o)-(end?4.4:1);
    if(gap<0)cost+=(-gap+1)*(o.type==='cabin'?100:1);
   }
   if(!best||cost<best.cost)best={cost,d,x:px,z:pz};
   if(cost<=i*.036)break;
  }
  if(!best)return null;
  const y=scenicGround(best.x,best.z,seed);
  nodes.push({...best,y:y+deck,end});
 }
 for(const n of nodes)put(n.end?'liftStation0':'liftTower0',n.x,n.y-deck+(n.end?MAST_EXTENSION:0),n.z,rot,1);
 const line={x,z,dx,dz,nodes,rot,phase:hash(k,1,seed+1613)};
 const s=new Sculpt();
 for(const lane of [-1,1]){
  const path=[];
  for(let i=1;i<nodes.length;i++){
   const a=nodes[i-1].d,b=nodes[i].d;
   for(let j=0;j<12;j++)path.push(cableAt(line,a+(b-a)*j/12,lane));
  }
  path.push(cableAt(line,nodes.at(-1).d,lane));
  s.rope(path,.044,'344558',{around:5});
 }
 line.wire=s.finish();
 return line;
}

export function liftCars(line,time){
 const start=line.nodes[0].d,length=line.nodes.at(-1).d-start,cars=[];
 // Follow the return loop in both directions. Direction changes are
 // concealed under the station canopy, including in a frozen photograph.
 const arc=Math.PI*gauge,half=length+arc;
 const count=Math.round(2*half/33),spacing=2*half/count;
 for(let i=0;i<count;i++){
  const u=(4.3*time+(i+line.phase)*spacing)%(2*half);
  const lane=u<half?1:-1,along=u%half,progress=Math.min(length,along);
  const angle=(along-progress)/gauge,around=lane*gauge*Math.sin(angle);
  const d=start+(lane===1?progress:length-progress);
  const [x,y,z]=cableAt(line,d,lane*Math.cos(angle));
  cars.push({model:'gondola'+(i%3===1?1:0),x:x+line.dx*around,y,z:z+line.dz*around,
   rot:line.rot+(lane===1?0:Math.PI)-angle,scale:1});
 }
 return cars;
}

function landmarks(chunk,seed,put){
 const {index:k,items}=chunk,z0=k*CHUNK,z=z0+24;
 const region=biome(z),start=Math.floor(z/650)*650,slot=k-Math.ceil((start-24)/CHUNK);
 const random=(a,b)=>hash(k*47+a,b,seed+1621);
 const side=random(0,0)>.5?1:-1;
 // The lift leaves the forest for open pasture. The basin is deliberately
 // quiet before the high traverse and the descent into the village.
 if((region===0&&(slot===0||slot===7))||(region===1&&(slot===3||slot===11))||
    (region===3&&slot===8)||(region===4&&slot===5)){
  return crossing(k,seed,items,put);
 }
 const occupied=[];
 function place(model,bank,centre,scale,ordinal){
  const rock=model==='serac0'||model==='buttress0';
  const radius=(rock?5.45:model==='bellTower0'?2.42:4.62)*scale;
  for(let j=0;j<32;j++){
   const offset=10.5+radius+random(j,ordinal+1)*(j<16?9:30);
   const pz=z0+centre+(random(j,ordinal+2)-.5)*10,px=route(pz,seed)+bank*offset;
   if(lakeAt(px,pz,seed)>.03||creekDistance(px,pz,seed)<radius+.5)continue;
   if(occupied.some(q=>Math.hypot(q.x-px,q.z-pz)<radius+q.radius+.65))continue;
   const rot=-bank*((rock?.72:.33)+random(j,ordinal+3)*.60);
   const c=Math.cos(rot),s=Math.sin(rot);
   if(items.some(o=>{
    if(o.type==='tuft'||o.type==='bootprint')return false;
    if(rock&&['rock','cairn','stump'].includes(o.type))return false;
    const u=o.x-px,v=o.z-pz;
    if(Math.abs(u)>radius+6||Math.abs(v)>radius+6)return false;
    const tower=model==='bellTower0',padding=footprint(o);
    return Math.abs(c*u-s*v)<(tower?2:rock?5.25:3.72)*scale+padding&&
     Math.abs(s*u+c*v)<(tower?2:rock?2.13:2.79)*scale+padding;
   }))continue;
   const y=scenicGround(px,pz,seed);
   // Step the settlement down the slope. A foundation must meet the
   // downhill bank without burying the uphill windows.
   const r=radius*.78;
   const heights=[[-r,0],[r,0],[0,-r],[0,r]].map(([u,v])=>scenicGround(px+u,pz+v,seed));
   if(Math.max(...heights)-Math.min(...heights)>(rock?4.7:2.6)*scale)continue;
   put(model,px,y,pz,rot,scale);
   occupied.push({x:px,z:pz,radius});
   return;
  }
 }
 if(region===2||region===3){
  const model=region===2?'serac0':'buttress0';
  if(slot%4!==3){
   place(model,side,16,1+random(1,9)*.48,10);
   place(model,side,33,.65+random(1,8)*.35,20);
   if(slot%4===1)place(model,-side,24,.98,30);
  }
 }else if(region===4||(region===1&&slot%4===1)||(region===0&&slot===11)){
  if(slot%4===1||slot===8)place('bellTower0',side,24,1,10);
  place('chalet0',side,11,.94,20);
  place('chalet1',side,37,.96,30);
  if(region===4){
   place('chalet1',side,24,.83,40);
   place('chalet0',-side,20,.83,50);
  }
 }
 return null;
}

export function resortChunk(chunk,seed){
 let scene=cache.get(chunk);
 if(!scene){
  const items=[];
  const put=(model,x,y,z,rot,scale)=>items.push({model,x,y,z,rot,scale});
  const lift=chunk.index<0?null:landmarks(chunk,seed,put);
  scene={items,lift};
  cache.set(chunk,scene);
 }
 return scene;
}
