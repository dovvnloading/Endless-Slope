// The tricks course: a groomed park of snow kickers and log rails laid down the
// trail, with a start gate and a finish arch. Its shapes are plain functions so
// that the ride, the meshes and the tests all agree on where the snow is.
import {route,height,hash} from './world.js';

export const PARK={start:46,first:150,spacing:108,count:12,finish:1500};
export const CHAIN_WINDOW=11;
export const PARK_CHAPTERS=Object.freeze([
 Object.freeze({name:'Warm-up',index:0,start:0,end:440}),
 Object.freeze({name:'Flow',index:1,start:440,end:870}),
 Object.freeze({name:'Skyline',index:2,start:870,end:PARK.finish})
]);
export function parkChapter(z){return PARK_CHAPTERS.find(c=>z<c.end)||PARK_CHAPTERS[2]}
export function grabName(gear,steer=0){return gear==='ski'?(steer<-.28?'Japan':steer>.28?'Tail grab':'Safety'):(steer<-.28?'Melon':steer>.28?'Tail grab':'Indy')}
// Half turns can land forwards or switch. Releasing the controls gives the
// rider a small spotting assist; a sideways landing is recoverable, not fatal.
export function landingGrade({spin=0,flip=0,grabHeld=false,railSlip=false}){
 const turn=Math.PI*2,part=((flip%turn)+turn)%turn,flipError=Math.min(part,turn-part),yawError=Math.abs(spin-Math.round(spin/Math.PI)*Math.PI);
 if(flipError>1.05)return 'bail';
 if(railSlip||grabHeld||yawError>.70||flipError>.56)return 'sketchy';
 return yawError<.23&&flipError<.24?'stomped':'clean';
}
export function featureName(o){return o.type==='rail'?'Log rail':o.type==='kicker'?['Roller kicker','Tabletop kicker','Skyline kicker'][o.variant]:'Finish arch'}
// The mountain falls about this much per metre. A feature is built for the grade of its own
// stretch of trail, to the nearest of a few, so its snow, logs and trestles sit on the ground.
export const GRADE=.164;
export const GRADES=[.085,.11,.135,.16,.185,.21,.235];
// Kickers by size: length of the run-up, height of the lip, width of the deck.
export const KICKERS=[{length:5.6,lip:1.0,width:4.6},{length:7.6,lip:1.55,width:5.4},{length:9.6,lip:2.15,width:6.2}];
// A peeled log on two trestles, with a snow ramp that carries you on to it.
export const RAIL={length:18,top:.62,ramp:2.6,reach:.75};
export const MEDALS=[['gold',15000],['silver',8000],['bronze',3500]];
export function medalFor(score){return (MEDALS.find(([,need])=>score>=need)||[null])[0]}

const tangent=(z,seed)=>Math.atan((route(z+.5,seed)-route(z-.5,seed)));
// Height of a kicker's deck above the graded trail, `lz` metres before its lip (negative) .
export function kickerRise(variant,lz){const k=KICKERS[variant];if(lz>0||lz<-k.length)return 0;const t=1+lz/k.length;return k.lip*t*t*(1.5-.5*t)}
export function kickerSlope(variant){const k=KICKERS[variant];return 1.5*k.lip/k.length}
// Height of the rail's riding line above the graded trail. `lz` runs from -length/2 to length/2.
export function railRise(lz){const a=-RAIL.length/2;if(lz<a-RAIL.ramp||lz>RAIL.length/2)return 0;return lz<a?RAIL.top*(lz-a+RAIL.ramp)/RAIL.ramp:RAIL.top}
// Where a world point sits in a feature's own frame: lx across, lz along the fall line.
export function local(o,x,z){const c=Math.cos(o.rot),s=Math.sin(o.rot),dx=x-o.x,dz=z-o.z;return [c*dx-s*dz,s*dx+c*dz]}
// Height of a feature's surface above the real snow at a world point; 0 away from it.
export function featureLift(o,x,z,seed){
 const [lx,lz]=local(o,x,z);let rise=0;
 if(o.type==='kicker'){const k=KICKERS[o.variant];if(Math.abs(lx)>k.width/2)return 0;rise=kickerRise(o.variant,lz)}
 else if(o.type==='rail'){if(Math.abs(lx)>RAIL.reach)return 0;rise=railRise(lz)}
 if(rise<=0)return 0;
 return Math.max(0,o.y-(o.grade??GRADE)*lz+rise-height(x,z,seed));
}

// The whole course for a seed: every feature in order down the hill.
export function parkFeatures(seed){
 const list=[];let serial=0;
 // A feature is built on an even grade. Each one is seated where the real snow is closest to
 // that grade along its whole length, so the log wall and the trestles stand on the ground.
 const seat=(type,z,offset,variant)=>{
  const span=type==='rail'?[-RAIL.length/2-RAIL.ramp,RAIL.length/2]:type==='kicker'?[-KICKERS[variant].length,1.2]:[0,0];let best=null;
  for(let shift=type==='gate'?0:-10;shift<=(type==='gate'?0:10);shift+=2){
   const cz=z+shift,cx=route(cz,seed)+offset,rot=tangent(cz,seed);
   const at=[],high=[];for(let i=0;i<=8;i++){const lz=span[0]+(span[1]-span[0])*i/8;at.push(lz);high.push(height(cx+Math.sin(rot)*lz,cz+Math.cos(rot)*lz,seed))}
   // The straight line that best follows the snow gives the grade; the nearest built grade is used.
   const mz=at.reduce((a,b)=>a+b,0)/9,mh=high.reduce((a,b)=>a+b,0)/9,spread=at.reduce((a,v)=>a+(v-mz)**2,0),fall=spread?-at.reduce((a,v,i)=>a+(v-mz)*(high[i]-mh),0)/spread:GRADE;
   const bucket=GRADES.reduce((b,g,i)=>Math.abs(g-fall)<Math.abs(GRADES[b]-fall)?i:b,0),grade=GRADES[bucket],levels=high.map((h,i)=>h+grade*at[i]);
   const y=levels.reduce((a,b)=>a+b,0)/levels.length,uneven=Math.max(...levels.map(v=>Math.abs(v-y)));
   if(!best||uneven<best.uneven)best={x:cx,z:cz,y,rot,uneven,grade,bucket};
  }
  return best;
 };
 const put=(type,z,offset,variant=0)=>{const s=seat(type,z,offset,variant);list.push({id:'park:'+serial++,type,chapter:parkChapter(s.z).name,x:s.x,z:s.z,y:s.y,scale:1,variant,rot:s.rot,radius:0,grade:s.grade,model:type==='gate'?'gate'+variant:type+variant+'g'+s.bucket})};
 put('gate',PARK.start,0,0);
 for(let i=0;i<PARK.count;i++){
  const z=PARK.first+i*PARK.spacing+(hash(i,3,seed+501)-.5)*16,side=(hash(i,5,seed+501)-.5)*3.6,roll=hash(i,7,seed+501);
  // The course opens with a small kicker and saves its biggest for the end.
  if(i===0)put('kicker',z,side,0);
  else if(i===PARK.count-1)put('kicker',z,side*.4,2);
  // Every third feature is a rail, so no stretch of the park is all one thing.
  else if(i%3===2)put('rail',z,side);
  else if(roll<.34){put('kicker',z-32,side,i<7?0:1);put('kicker',z+24,side,i<7?1:2)}
  else put('kicker',z,side,i<3?0:i<7?1:2);
 }
 put('gate',PARK.finish,0,1);
 return list;
}
// The features that belong to one chunk of the mountain.
export function parkItems(index,seed,chunk=48){return parkFeatures(seed).filter(o=>Math.floor(o.z/chunk)===index)}

// Points. Spins and flips grow faster than their count; a grab is worth more the longer it is held.
export function trickPoints({spins=0,onSpins=0,flips=0,grab=0,rail=0,air=0,railStyle='',railStyled=0}){
 let points=0,kinds=0;
 if(spins||onSpins){const turns=spins+onSpins;points+=50*turns*(turns+3)/2;kinds++}
 if(flips){points+=300*flips+100*flips*flips;kinds++}
 if(grab>=.3){points+=100+150*Math.min(grab,1.2);kinds++}
 if(rail>=2){points+=30+rail*8+(railStyle?Math.min(rail,railStyled)*3:0);kinds++}
 points+=Math.min(air,2.5)*40;
 return Math.round(points*(1+.25*Math.max(0,kinds-1)));
}
export function trickName({spins=0,onSpins=0,flips=0,grab=0,rail=0,direction=0,grabName:grabLabel='',railStyle='',switch:fromSwitch=false}){
 const parts=[];
 if(rail>=2&&onSpins)parts.push(String(onSpins*180)+' on');
 if(rail>=2)parts.push(railStyle||'Rail slide');
 if(spins)parts.push((direction?(direction>0?'Frontside ':'Backside '):'')+String(spins*180));
 if(flips)parts.push(flips>1?(flips===2?'Double':'Triple')+' backflip':'Backflip');
 if(grab>=.3)parts.push(grabLabel||'Grab');
 return (fromSwitch&&parts.length?'Switch ':'')+(parts.join(' · ')||'Clean air');
}
