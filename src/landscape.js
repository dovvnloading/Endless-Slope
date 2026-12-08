// The distant Alps are real, seeded geometry. They extend the same heightfield
// beyond the riding area without adding collision or expanding world storage.
import {CHUNK,HALF,hash,height,noise,smooth,mix,generateChunk} from './world.js';
import {norm} from './math.js';
import {terrainSample,terrainColor} from './terrain.js';

export function mountainHeight(x,z,seed=1){
 const outside=Math.max(0,Math.abs(x)-HALF);
 // Leave a broad foothill belt. Tall faces immediately outside the playing
 // area read as canyon walls and hide the summits from the low Alpine lens.
 const rise=smooth(100,660,outside);
 const ridge=1-Math.abs(noise(x*.0032,z*.0028,seed+601)*2-1);
 const massif=55+Math.pow(ridge,1.5)*145+noise(x*.008,z*.007,seed+607)*32;
 const folds=1-Math.abs(noise(x*.012,z*.010,seed+613)*2-1);
 // A second range breaks the silhouette instead of repeating a single wall.
 const crest=.38+.62*Math.sin(z*.0038+x*.0042+seed%73)**2;
 const foothill=smooth(12,170,outside)*(1-smooth(260,540,outside))*noise(x*.009,z*.007,seed+631)*20;
 return height(x,z,seed)+foothill+rise*(massif*crest+folds*17);
}

export function landscapeSample(x,z,seed){
 if(Math.abs(x)<=HALF)return terrainSample(x,z,seed);
 const y=mountainHeight(x,z,seed),epsilon=mix(.25,3,smooth(HALF,240,Math.abs(x)));
 const n=norm([mountainHeight(x-epsilon,z,seed)-mountainHeight(x+epsilon,z,seed),epsilon*2,mountainHeight(x,z-epsilon,seed)-mountainHeight(x,z+epsilon,seed)]);
 const outside=smooth(HALF,HALF+80,Math.abs(x));
 const exposure=(1-smooth(.54,.88,n[1]))*outside;
 const strata=noise(x*.034,z*.027,seed+619);
 const snow=[.88,.918,.94],stone=[.34+strata*.12,.387+strata*.11,.43+strata*.10];
 const color=snow.map((v,i)=>mix(v,stone[i],exposure));
 // The foothill belt blends from the actual shared terrain palette instead
 // of changing materials abruptly at the last physical vertex.
 const join=smooth(HALF,HALF+48,Math.abs(x));
 if(join<1){const near=terrainColor(x,z,seed,n);for(let i=0;i<3;i++)color[i]=mix(near[i],color[i],join)}
 return [x,y,z,...n,...color];
}

export function landscape(index,seed){
 const origin=index*CHUNK,back=(index-2)*CHUNK,front=(index+4)*CHUNK;
 const xs=[-1280,-1088,-896,-736,-608,-496,-400,-320,-256,-208,-176,-152,-128,-112,-104];
 for(let x=-HALF;x<=HALF;x+=6)xs.push(x);
 xs.push(104,112,128,152,176,208,256,320,400,496,608,736,896,1088,1280);
 const zs=[];
 // World-anchored sampling prevents distant summits from changing shape
 // when the rider crosses a 48m chunk and the scenery window advances.
 for(let z=Math.floor((origin-1536)/96)*96;z<origin-480;z+=96)zs.push(z);
 for(let z=origin-480;z<back-CHUNK;z+=16)zs.push(z);
 // A just-retired physical chunk becomes a 6x4m grid, not a 8x16m grid.
 // This retains large rock and snow forms without touching the far mountains.
 for(let z=back-CHUNK;z<back;z+=4)zs.push(z);
 for(let z=back;z<=front;z+=8)zs.push(z);
 for(let z=front+8;z<=front+32;z+=8)zs.push(z);
 zs.push(front+96,front+192,front+384);
 const grid=zs.map(z=>xs.map(x=>landscapeSample(x,z,seed))),vertices=[];
 for(let j=0;j<zs.length-1;j++)for(let i=0;i<xs.length-1;i++){
  // Leave an exact hole for the six physical chunks; neither z-fighting nor
  // a second, conflicting surface can appear under the rider.
  if(xs[i]>=-HALF&&xs[i+1]<=HALF&&zs[j]>=back&&zs[j+1]<=front)continue;
  const a=grid[j][i],b=grid[j][i+1],c=grid[j+1][i+1],d=grid[j+1][i];
  const left=xs[i+1]===-HALF&&zs[j]>=back&&zs[j+1]<=front;
  const right=xs[i]===HALF&&zs[j]>=back&&zs[j+1]<=front;
  const rear=zs[j+1]===back&&xs[i]>=-HALF&&xs[i+1]<=HALF;
  const ahead=zs[j]===front&&xs[i]>=-HALF&&xs[i+1]<=HALF;
  if(left||right||rear||ahead){
   // Stitch the coarse outer grid directly to every physical 2m edge vertex.
   // A downward skirt alone cannot hide a coarse edge that sits above snow.
   const ring=[a];
   if(right)for(let z=zs[j]+2;z<zs[j+1];z+=2)ring.push(landscapeSample(xs[i],z,seed));
   ring.push(d);
   if(rear)for(let x=xs[i]+2;x<xs[i+1];x+=2)ring.push(landscapeSample(x,zs[j+1],seed));
   ring.push(c);
   if(left)for(let z=zs[j+1]-2;z>zs[j];z-=2)ring.push(landscapeSample(xs[i+1],z,seed));
   ring.push(b);
   if(ahead)for(let x=xs[i+1]-2;x>xs[i];x-=2)ring.push(landscapeSample(x,zs[j],seed));
   const center=landscapeSample((xs[i]+xs[i+1])*.5,(zs[j]+zs[j+1])*.5,seed);
   for(let k=0;k<ring.length;k++)for(const v of [center,ring[k],ring[(k+1)%ring.length]])vertices.push(...v);
   continue;
  }
  for(const v of [a,d,c,a,c,b])vertices.push(...v);
 }
 return new Float32Array(vertices);
}

// Far trees use the very same chunk placements as the forest they join.
// Only the silhouette mesh changes at distance, with a fixed upper budget.
export function distantTrees(index,seed){
 const instances=[];
 for(let k=index-9;k<index-2;k++)for(const o of generateChunk(k,seed).items){
  if(o.type!=='tree')continue;
  const tint=.90+hash(Math.floor(o.x*10),Math.floor(o.z*10),123)*.16;
  const scale=o.scale*(4.25+o.variant*.29)/(4.25+2*.29);
  instances.push(o.x,o.y,o.z,scale,Math.cos(o.rot),Math.sin(o.rot),tint,0);
 }
 return new Float32Array(instances);
}

export function distantPine(variant=2){
 const out=[],sides=7;
 const heightScale=(4.25+variant*.29)/5.24,radiusScale=(1.38+(variant%3)*.20)/1.52;
 // Each tier is one ring of triangles with the smooth normals of a cone.
 // Needles at the rim rise to a snow cap, so the far forest matches the trees
 // it turns into.
 for(let tier=0;tier<4;tier++){
  const y=(.55+tier*.93)*heightScale,top=(.55+tier*.93+1.9)*heightScale,radius=(1.52-tier*.29)*radiusScale,rise=top-y;
  for(let i=0;i<sides;i++){
   const a=i/sides*Math.PI*2,b=(i+1)/sides*Math.PI*2,m=(a+b)/2,rim=i%3===1?[.22,.36,.29]:[.13,.26,.21],cap=i%3===2?[.80,.86,.90]:[.93,.95,.96];
   out.push(Math.cos(a)*radius,y,Math.sin(a)*radius,...norm([Math.cos(a)*rise,radius,Math.sin(a)*rise]),...rim);
   out.push(0,top,0,...norm([Math.cos(m)*rise,radius,Math.sin(m)*rise]),...cap);
   out.push(Math.cos(b)*radius,y,Math.sin(b)*radius,...norm([Math.cos(b)*rise,radius,Math.sin(b)*rise]),...rim);
  }
 }
 return new Float32Array(out);
}
