export const CHUNK=48, HALF=96, STEP=1/120;

export function clamp(x,a,b){return Math.min(b,Math.max(a,x))}

export function mix(a,b,t){return a+(b-a)*t}

export function hash(x,z,s=1){let n=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^Math.imul(s|0,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296}

export function route(z,seed=1){let p=seed%999*.017;return Math.sin(z*.012+p)*15+Math.sin(z*.027+p*.7)*5}

export function height(x,z,seed=1){const d=x-route(z,seed),p=seed%91*.1;return -z*.155+Math.sin(z*.042+p)*1.35+Math.sin(x*.12+z*.038+p)*.75+Math.cos(x*.058-z*.053)*.6+Math.min(4,d*d*.00085)+Math.sin(x*.35+z*.24)*.075+Math.sin(x*.21+z*.28+Math.sin(z*.026)*2)*.16}

export function biome(z){return Math.floor(Math.max(z,0)/850)%3}

export function surface(x,z,seed){const v=Math.sin(z*.038+x*.065+seed%13)+Math.cos(x*.09-z*.018);return v>1.48?'ice':v<-.65?'powder':'packed'}

export function generateChunk(index,seed){
  const z0=index*CHUNK,items=[];let serial=0;
  const put=(type,x,z,scale,variant=0)=>{items.push({id:index+':'+serial++,type,x,z,y:height(x,z,seed),scale,variant,rot:hash(Math.floor(x*100),Math.floor(z*100),seed)*Math.PI*2,radius:(type==='tree'?.72:type==='rock'?.76:type==='cabin'?2.65:0)*scale})};
  for(let iz=0;iz<12;iz++)for(let ix=0;ix<48;ix++){
    let a=ix+index*57,b=iz+index*17;let x=-HALF+ix*4+hash(a,b,seed)*3.4,z=z0+iz*4+hash(a,b,seed+7)*3.4;
    const dist=Math.abs(x-route(z,seed)),r=hash(a,b,seed+17),density=biome(z)===1?.46:biome(z)===2?.57:.83;
    // The continuous 24m-wide corridor is deliberately free of blocking geometry.
    if(dist<12.5) {if(dist>10.3&&r<.20)put('tree',x,z,.64+hash(a,b,seed+27)*.26,ix%4);else if(r>.88&&dist>6.8)put('tuft',x,z,.55+hash(a,b,seed+34)*.6,ix%3);continue}
    const cluster=.68+.27*Math.sin(x*.12+z*.08)*Math.cos(z*.1);
    if(r<density*cluster){let scale=.65+hash(a,b,seed+27)*1.05;put('tree',x,z,scale,Math.floor(hash(a,b,seed+31)*4))}
    else if(r>.94)put('rock',x,z,.45+hash(a,b,seed+21)*1.25,ix%2)
    else if(r>.81)put('tuft',x,z,.55+hash(a,b,seed+38)*.65,ix%3)
  }
  if(index%7===3){const z=z0+24,x=route(z,seed)+((index%2)?-1:1)*24; // remove vegetation around cabin
    for(let i=items.length-1;i>=0;i--)if(Math.hypot(items[i].x-x,items[i].z-z)<6)items.splice(i,1);
    put('cabin',x,z,1,0);
  }
  for(let j=0;j<3;j++){let z=z0+10+j*14,x=route(z,seed)+Math.sin(z*.05+seed)*7;put('marker',x,z,1.2,j)}
  return {index,z0,items};
}

export class World{
 constructor(seed=1){this.seed=seed;this.chunks=new Map()}
 ensure(z){const n=Math.floor(z/CHUNK);for(let i=n-2;i<=n+3;i++)if(!this.chunks.has(i))this.chunks.set(i,generateChunk(i,this.seed));for(const k of this.chunks.keys())if(k<n-2||k>n+3)this.chunks.delete(k)}
 nearby(x,z,r){const list=[];for(let k=Math.floor((z-r)/CHUNK);k<=Math.floor((z+r)/CHUNK);k++){const c=this.chunks.get(k);if(c)for(const o of c.items)if(Math.abs(o.x-x)<r+o.radius&&Math.abs(o.z-z)<r+o.radius)list.push(o)}return list}
}

export class Run{
 constructor(seed=1,gear='board',mode='endless'){this.seed=seed;this.gear=gear;this.mode=mode;this.world=new World(seed);this.x=route(0,seed);this.z=0;this.heading=0;this.speed=9;this.air=0;this.vy=0;this.time=0;this.distance=0;this.score=0;this.combo=1;this.crashed=false;this.collected=new Set();this.tracks=[];this.trackClock=0;this.land=0;this.turn=0;this.events=[];this.world.ensure(0)}
 tick(dt,input={}){
  if(this.crashed)return;
  const steer=clamp(input.steer||0,-1,1),s=surface(this.x,this.z,this.seed),ice=s==='ice',powder=s==='powder',ski=this.gear==='ski';
  this.time+=dt;this.land=Math.max(0,this.land-dt*3);this.turn=mix(this.turn,steer,1-Math.exp(-dt*9));
  const grip=(ice?.63:powder?.86:1)*(ski?1.2:1);
  const target=steer*(ski?1.03:1.15)*(input.brake?.9:1);
  this.heading=mix(this.heading,target,1-Math.exp(-dt*(this.air>0?1.1:grip*3.1)));
  const max=input.tuck?29:23,drag=powder?1.0:ice?.19:.48;
  const gradient=(height(this.x,this.z-.35,this.seed)-height(this.x,this.z+.35,this.seed))/.7;
  this.speed=clamp(this.speed+(2.5+Math.max(-.6,gradient)*8.2-drag-this.speed*.12-Math.abs(steer)*1.25-(input.brake?7.2:0)+(input.tuck?2.5:0))*dt,4.2,max);
  if(input.jump&&this.air===0&&this.vy===0){this.vy=5.4;this.air=.01;this.events.push('jump')}
  if(this.air>0){this.vy-=11.5*dt;this.air+=this.vy*dt;if(this.air<=0){this.air=0;this.vy=0;this.land=1;this.score+=20;this.events.push('land')}}
  const ox=this.x,oz=this.z;
  this.x=clamp(this.x+Math.sin(this.heading)*this.speed*dt,-HALF+6,HALF-6);this.z+=Math.cos(this.heading)*this.speed*dt;
  this.distance+=Math.hypot(this.x-ox,this.z-oz);
  this.world.ensure(this.z);
  this.score+=dt*this.speed*(.45+Math.abs(steer)*.35)*this.combo;
  this.combo=mix(this.combo,1+Math.abs(steer)*2.2,dt*1.2);
  for(const o of this.world.nearby(this.x,this.z,3)){
   let d=Math.hypot(o.x-this.x,o.z-this.z);
   if(o.type==='marker'&&d<1.5&&!this.collected.has(o.id)){this.collected.add(o.id);this.score+=125;this.events.push('collect')}
   else if(o.radius&&d<o.radius+.36&&(this.air<(o.type==='rock'?.95:3))){
    if(this.mode==='zen'){this.speed=Math.max(5,this.speed*.9);this.x=clamp(this.x+(this.x>=o.x?1:-1)*.6,-HALF+6,HALF-6)}
    else{this.crashed=true;this.events.push('crash');break}
   }
  }
  if(this.collected.size>240){const min=Math.floor(this.z/CHUNK)-3;for(const id of this.collected)if(Number(id.split(':')[0])<min)this.collected.delete(id)}
  this.trackClock+=dt;
  if(this.trackClock>=.037){this.trackClock=0;this.tracks.push({x:this.x,z:this.z,h:this.heading,air:this.air>0});if(this.tracks.length>720)this.tracks.shift()}
 }
 drain(){return this.events.splice(0)}
}
