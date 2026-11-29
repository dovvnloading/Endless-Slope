import {HALF,clamp,height} from './world.js';
import {lookAt,mul,ortho,perspective} from './math.js';

const radians=degrees=>degrees*Math.PI/180;

// Preserve the complete returned state between frames. Pace is filtered
// separately from position so acceleration never becomes a sudden zoom.
// Alpine looks uphill, like Classic: +X remains right and the descent comes
// toward the viewer. Neither camera rolls, bobs with jumps, or tracks a spin.
export function planCamera(previous,target,dt,aspect,photo=null,{view='classic',reduced=false}={}){
 const elapsed=photo?0:Number.isFinite(dt)?Math.max(0,dt):0;
 const ratio=Number.isFinite(aspect)&&aspect>0?aspect:1;
 const follow=1-Math.exp(-elapsed*5);
 const x=previous?previous.x+(target.x-previous.x)*follow:target.x;
 const z=previous?previous.z+(target.z-previous.z)*follow:target.z;
 const alpine=view==='alpine';
 const wanted=reduced||!alpine?0:clamp(((Number.isFinite(target.speed)?target.speed:9)-9)/20,0,1);
 const prior=Number.isFinite(previous?.pace)?previous.pace:wanted;
 const pace=reduced||!alpine?0:prior+(wanted-prior)*(1-Math.exp(-elapsed*1.6));
 const zoom=Number.isFinite(photo?.zoom)?clamp(photo.zoom,.82,1.65):1;
 const panX=Number.isFinite(photo?.panX)?clamp(photo.panX,-12,12):0;
 const panZ=Number.isFinite(photo?.panZ)?clamp(photo.panZ,-12,12):0;
 const lookZ=z+8.8+pace*2.8+panZ,near=.1,far=alpine?1400:180;
 const eyeOffset=alpine?[0,13,48]:[0,62,29];
 const distance=Math.hypot(...eyeOffset);
 // A raised aim, rather than a steep downward tilt, exposes a true horizon
 // while retaining 18–30m of foreground in which to choose the next turn.
 const tangent=Math.tan(radians((ratio<1?68:64)+pace*2.5)*.5);
 const span=alpine?2*distance*tangent:ratio<1?52:43;
 const vh=Math.min(span/zoom,(HALF*2-4)/ratio),halfWidth=vh*ratio*.5;
 // Alpine's continuous outer scenery fills the sides of the mountain. Keep
 // the rider centered there: Classic's old edge clamp would push nearby
 // hazards out of a perspective frustum on an ultrawide display.
 const lookX=alpine?x+panX:clamp(x+panX,-HALF+halfWidth+1,HALF-halfWidth-1);
 // Frame the rider's elevation, not a tall bank at the clamped view center.
 // Photo panning follows the mountain's broad grade, keeping its pitch level.
 const groundY=alpine?height(x,z,target.seed)-.164*(lookZ-z):height(lookX,lookZ,target.seed);
 const aim=[lookX,groundY+(alpine?5:0),lookZ];
 const eye=aim.map((v,i)=>v+eyeOffset[i]);
 const projection=alpine?perspective(2*Math.atan(vh/(2*distance)),ratio,near,far):ortho(vh*ratio,vh,near,far);
 const vp=mul(projection,lookAt(eye,aim,[0,0,-1]));
 // Snow occupies the widest supported photo view independent of current
 // zoom. Reframing a frozen photograph must never reshuffle its flakes.
 const snowSpan=Math.max(82,Math.min(span/.82,(HALF*2-4)/ratio)*ratio+30);
 return {x,z,lookX,lookZ,vh,halfWidth,snowSpan,pace,eyeOffset,eye,aim,vp,groundY,near,far,
  lensScale:projection[5],projectionKind:alpine?'perspective':'orthographic'};
}
