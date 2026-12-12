// Native WebGL 2 shaders. The scene is lit in linear, scene-referred light and
// stored range-compressed, so multisample resolves stay clean and devices
// without float render targets still keep their highlights.
const HEAD=`#version 300 es
precision highp float;
precision highp int;
`;

// Integer lattice hashing stays stable hundreds of kilometres down the mountain,
// where sine-based hashes collapse into bands.
const LIB=`
const float TAU=6.2831853;
float hash12(ivec2 c){
 uint n=uint(c.x)*374761393u^uint(c.y)*668265263u;
 n=(n^(n>>13u))*1274126177u;
 return float(n^(n>>16u))*2.3283064365386963e-10;
}
float noise(vec2 p){
 vec2 i=floor(p),f=p-i;f=f*f*(3.0-2.0*f);ivec2 c=ivec2(i);
 return mix(mix(hash12(c),hash12(c+ivec2(1,0)),f.x),mix(hash12(c+ivec2(0,1)),hash12(c+ivec2(1,1)),f.x),f.y);
}
float fbm(vec2 p){
 float a=.5,s=0.0;
 for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}
 return s;
}
// Interleaved gradient noise: a fixed, well distributed screen pattern.
float ign(vec2 px){return fract(52.9829189*fract(dot(px,vec2(.06711056,.00583715))));}
vec2 vogel(int i,float count,float phi){
 float r=sqrt((float(i)+.5)/count),a=float(i)*2.39996323+phi;
 return r*vec2(cos(a),sin(a));
}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 encodeHDR(vec3 c){c=max(c,vec3(0.0));return c/(1.0+max(c.r,max(c.g,c.b)));}
vec3 decodeHDR(vec3 e){return e/max(1.0-max(e.r,max(e.g,e.b)),.0125);}
`;

// The same analytic sky colours the dome, the fog and reflections on ice, so
// distant terrain dissolves into exactly the sky that is behind it.
const SKY=`
uniform vec3 uSun;
uniform vec3 uSunLight;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform float uNight;
uniform float uCloud;
uniform float uTime;
vec3 atmosphere(vec3 d){
 float h=clamp(d.y,0.0,1.0),mu=max(dot(d,uSun),0.0),clear=1.0-uCloud*.72;
 // The horizon warms toward the light and cools away from it.
 float side=.5+.5*dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4));
 vec3 horizon=uHorizon*mix(.80,1.0,side)+uGlow*pow(side,3.0)*.50*clear;
 vec3 sky=mix(uZenith,horizon,pow(1.0-h,3.6));
 sky=mix(sky,horizon*.84,smoothstep(0.0,-.30,d.y));
 sky+=uGlow*(pow(mu,7.0)*.26+pow(mu,56.0)*.72)*clear;
 return sky;
}
`;

export const sceneVert=HEAD+`
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in vec4 aInstance;
layout(location=4) in vec4 aRotation;
uniform mat4 uVP;
uniform mat4 uLightVP0;
uniform mat4 uLightVP1;
uniform mat3 uPoseMatrix;
uniform vec3 uPoseOffset;
uniform vec3 uSun;
uniform vec2 uNormalOffset;
uniform float uTime;
uniform float uWind;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vFace;
out vec3 vColor;
out vec3 vShadow0;
out vec3 vShadow1;
out float vEmission;
out float vCanopy;
out float vTree;
out float vFur;
flat out float vResort;
out vec3 vLocal;
vec3 rotateY(vec3 p){return vec3(p.x*aRotation.x+p.z*aRotation.y,p.y,-p.x*aRotation.y+p.z*aRotation.x);}
void main(){
 vec3 p=uPoseMatrix*aPosition+uPoseOffset;
 // Trees lean with the gusts and shiver at their tips.
 float sway=sin(uTime*.64+aInstance.x*.13+aInstance.z*.08)+.32*sin(uTime*1.71+aInstance.z*.21);
 float flutter=sin(uTime*3.1+aInstance.x*1.7+p.y*2.3)*.18;
 float tree=max(aRotation.w,0.0);
 float lift=max(p.y-.65,0.0)*tree*uWind;
 p.x+=(sway+flutter)*lift*.022;
 p.z+=(sway-flutter)*lift*.012;
 vWorld=rotateY(p*aInstance.w)+aInstance.xyz;
 vNormal=rotateY(normalize(uPoseMatrix*aNormal));vFace=vNormal;
 vColor=aColor*aRotation.z;
 // Test the original material, before per-instance colour variation.
 vEmission=max(max(aColor.r,max(aColor.g,aColor.b))-1.05,0.0);
 // The foot of a tree sits in the shade of its own boughs.
 vCanopy=mix(1.0,.55+.45*smoothstep(.2,1.3,p.y),tree);vTree=tree;
 vResort=1.0-step(-1.5,aRotation.w);
 vFur=(1.0-step(-.5,aRotation.w))*(1.0-vResort);vLocal=aPosition;
 vec3 offset=vFace*(1.0-clamp(dot(vFace,uSun),0.0,1.0));
 vShadow0=(uLightVP0*vec4(vWorld+offset*uNormalOffset.x,1.0)).xyz*.5+.5;
 vShadow1=(uLightVP1*vec4(vWorld+offset*uNormalOffset.y,1.0)).xyz*.5+.5;
 gl_Position=uVP*vec4(vWorld,1.0);
}`;

export const depthFrag=HEAD+`
void main(){}`;

// TIER: 0 efficient, 1 balanced, 2 cinematic, 3 fine detail.
export const sceneFrag=tier=>HEAD+`#define TIER ${tier}
`+LIB+SKY+`
in vec3 vWorld;
in vec3 vNormal;
in vec3 vFace;
in vec3 vColor;
in vec3 vShadow0;
in vec3 vShadow1;
in float vEmission;
in float vCanopy;
in float vTree;
in float vFur;
flat in float vResort;
in vec3 vLocal;
uniform vec3 uCamera;
uniform vec3 uViewDir;
uniform float uOrtho;
uniform float uKind;
uniform float uMountain;
uniform vec4 uRiderLine;
// Zero during downhill rendering; otherwise inverse room film exposure.
uniform float uRoomExposure;
uniform float uRoomMaterial;
uniform vec3 uAmbient;
uniform vec3 uBounce;
uniform float uShadowStrength;
uniform float uAurora;
uniform vec2 uLampPower;
uniform float uRecovery;
uniform vec4 uFog;
uniform int uLampCount;
uniform vec4 uLamps[16];
uniform sampler2D uTracks;
uniform vec2 uTrackOrigin;
uniform float uTrackSpan;
uniform float uTrackTexel;
uniform highp sampler2DShadow uShadow0;
uniform highp sampler2D uShadowDepth0;
uniform highp sampler2DShadow uShadow1;
uniform vec4 uShadowInfo;
uniform float uCascades;
out vec4 color;

// Filter noise below the pixel footprint instead of letting it shimmer.
float soft(vec2 p,float scale,float f){return mix(noise(p*scale),.5,smoothstep(.30,1.1,f*scale));}
// Wind-packed snow: broad swells, drifts drawn out along the wind, fine grain.
float snowHeight(vec2 p,float f){
 vec2 w=vec2(p.x*.39+p.y*.92,p.y*.39-p.x*.92);
 float warp=soft(p,.05,f),swell=soft(p,.085,f),drift=soft(w*vec2(.40,.125)+warp*2.6,1.0,f);
 float h=swell*.70+drift*drift*.34;
#if TIER>0
 h+=soft(w*vec2(1.45,.52)+warp,1.0,f)*.085+soft(p,5.3,f)*.030+soft(p,11.0,f)*.012;
#endif
 return h;
}
float vein(vec2 p){
 // Warped cell boundaries form branching fractures rather than a tiled grid.
 vec2 q=p+vec2(noise(p*.41),noise(p*.37+13.0))*.72;
 vec2 cell=floor(q),f=fract(q);float first=9.0,second=9.0;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 offset=vec2(float(x),float(y));ivec2 id=ivec2(cell+offset);
  vec2 point=offset+vec2(hash12(id),hash12(id+ivec2(31,17)))*.76+.12-f;
  float d=dot(point,point);
  if(d<first){second=first;first=d;}else second=min(second,d);
 }
 return 1.0-smoothstep(.012,.048,sqrt(second)-sqrt(first));
}
// Ice crystals. Each cell holds one tilted facet that fires only when it lines
// up between the eye and the light, and breathes slowly so still frames live.
// Cells follow the pixel footprint, so near and far slopes glitter alike.
float crystals(vec2 p,float cell,vec3 n,vec3 h,int salt){
 vec2 g=p/cell;ivec2 c=ivec2(floor(g))+ivec2(salt*131,salt*71);vec2 q=g-floor(g);
 float a=hash12(c),b=hash12(c+ivec2(57,113)),e=hash12(c+ivec2(19,71)),k=hash12(c+ivec2(7,29));
 vec3 facet=normalize(n+vec3(a-.5,0.0,k-.5)*1.6);
 float flash=pow(max(dot(facet,h),0.0),420.0);
 float breathe=.55+.45*sin(uTime*(.8+e*2.4)+a*97.0);
 float d=length(q-(vec2(b,e)*.6+.2));
 return flash*breathe*exp(-d*d*70.0);
}
float glitter(vec2 p,vec3 n,vec3 h,float f){
 float lod=log2(max(f,1e-4)*4.0),base=floor(lod);
 return mix(crystals(p,exp2(base),n,h,int(base)),crystals(p,exp2(base+1.0),n,h,int(base)+1),lod-base);
}
vec2 trackAt(vec2 uv){
 if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return vec2(0.0);
 return texture(uTracks,uv).rg;
}
float trackHeight(vec2 uv){vec2 t=trackAt(uv);return t.g*.085-t.r*.11;}

float cascadeFar(vec3 p){
 if(p.x<=0.002||p.x>=.998||p.y<=0.002||p.y>=.998||p.z>=1.0)return 1.0;
 float t=uShadowInfo.y,z=p.z-.0011,s=0.0;
 s+=texture(uShadow1,vec3(p.xy+vec2(-.5,-.5)*t,z));s+=texture(uShadow1,vec3(p.xy+vec2(.5,-.5)*t,z));
 s+=texture(uShadow1,vec3(p.xy+vec2(-.5,.5)*t,z));s+=texture(uShadow1,vec3(p.xy+vec2(.5,.5)*t,z));
 float edge=min(min(p.x,1.0-p.x),min(p.y,1.0-p.y));
 return mix(1.0,s*.25,smoothstep(.002,.05,edge));
}
// Contact-hardening shadows: crisp where a trunk meets the snow, softening
// along the length of the shadow as the caster gets further away.
float sunShadow(){
 vec3 p=vShadow0;
 float beyond=uCascades>.5?cascadeFar(vShadow1):1.0;
 if(p.x<=0.001||p.x>=.999||p.y<=0.001||p.y>=.999||p.z>=1.0||p.z<=0.0)return beyond;
 float texel=uShadowInfo.x,z=p.z-.00035,s=0.0;
#if TIER>=2
 // A fixed, dense disc: smooth, and perfectly still under a moving camera.
 float reach=uShadowInfo.z,sum=0.0,hits=0.0;
 const float SEARCH=TIER>2?14.0:10.0,TAPS=TIER>2?32.0:22.0;
 for(int i=0;i<int(SEARCH);i++){
  float d=texture(uShadowDepth0,p.xy+vogel(i,SEARCH,1.1)*reach).r;
  if(d<z){sum+=d;hits+=1.0;}
 }
 if(hits<.5)s=1.0;
 else if(hits>SEARCH-.5&&texture(uShadow0,vec3(p.xy,z))<.01)s=0.0;
 else{
  float radius=clamp((p.z-sum/hits)*uShadowInfo.w,texel*1.2,reach);
  for(int i=0;i<int(TAPS);i++)s+=texture(uShadow0,vec3(p.xy+vogel(i,TAPS,.4)*radius,z));
  s/=TAPS;
 }
#elif TIER==1
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=texture(uShadow0,vec3(p.xy+vec2(float(x),float(y))*texel*1.3,z));
 s/=9.0;
#else
 s+=texture(uShadow0,vec3(p.xy+vec2(-.6,-.6)*texel,z));s+=texture(uShadow0,vec3(p.xy+vec2(.6,-.6)*texel,z));
 s+=texture(uShadow0,vec3(p.xy+vec2(-.6,.6)*texel,z));s+=texture(uShadow0,vec3(p.xy+vec2(.6,.6)*texel,z));
 s*=.25;
#endif
 float edge=min(min(p.x,1.0-p.x),min(p.y,1.0-p.y));
 return mix(beyond,s,smoothstep(.002,.04,edge));
}

void main(){
 vec3 n=normalize(vNormal),tint=vColor;
 vec3 view=uOrtho>.5?-uViewDir:normalize(uCamera-vWorld);
 // Open a soft sightline through scenery in front of the rider. Shadows
 // stay continuous under a passing car and visibility is stable when paused.
 if(vResort>.5){
  vec3 toEye=uOrtho>.5?-uViewDir:normalize(uCamera-uRiderLine.xyz);
  vec3 relative=vWorld-uRiderLine.xyz;
  float distanceAlong=dot(relative,toEye);
  float radius=length(relative-toEye*max(distanceAlong,0.0));
  float keep=smoothstep(1.65,3.2,radius);
  if(keep<1.0&&keep<=ign(gl_FragCoord.xy))discard;
 }
 float brightest=max(tint.r,max(tint.g,tint.b));
 // Bright, cool vertex colours are snow; warm cream paint and timber are not.
 float snow=smoothstep(.56,.80,brightest)*(1.0-smoothstep(.10,.15,tint.r-tint.b))*(1.0-vFur);
 bool room=uRoomExposure>0.0;
 // Interior/exterior membership is authored in the mesh, including the
 // walls, rather than guessed by position. No discontinuities across logs.
 float inside=float(room&&uRoomMaterial>.5);
 snow*=1.0-inside;
 float ice=0.0,cracks=0.0,groove=0.0,stone=0.0;
 vec2 p=vWorld.xz;
 float footprint=max(length(dFdx(p)),length(dFdy(p)));
 // Oblique rock joint planes follow the same strike as the terrain relief.
 // Compute derivatives before divergent material branches.
 vec2 plate=vec2(dot(p,vec2(.886,.464)),vWorld.y+.12*dot(p,vec2(-.464,.886)));
 float plateFoot=max(length(dFdx(plate)),length(dFdy(plate)));
 float terrainLocal=uKind<.5?1.0:(uKind>2.5&&uKind<3.5?1.0-smoothstep(HALF_WIDTH,HALF_WIDTH+48.0,abs(vWorld.x)):0.0);
 // Paint is authored for display; snow keeps a higher, slightly cool albedo.
 vec3 albedo=mix(pow(max(tint,vec3(0.0)),vec3(2.2)),pow(max(tint,vec3(0.0)),vec3(1.45))*vec3(.985,.995,1.0),snow);
 if(uKind<.5||(uKind>2.5&&uKind<3.5)){
  // Sculpt the drifts into the normal. A low winter sun does the rest.
  float e=max(.07,footprint*1.2),h0=snowHeight(p,footprint);
  vec2 grad=vec2(snowHeight(p+vec2(e,0.0),footprint)-h0,snowHeight(p+vec2(0.0,e),footprint)-h0)/e;
  float strength=mix(.9,.52,terrainLocal);
  stone=1.0-smoothstep(.58,.85,brightest);
  // The landscape inside the playable width uses the same vertex materials
  // as the near mesh. It must not lose ice or change snow relief at a seam.
  if(terrainLocal>.001){
   ice=smoothstep(.050,.125,tint.b-tint.r+(soft(p,.9,footprint)+soft(p,2.7,footprint)*.5-.75)*.085)*terrainLocal;
   stone*=mix(1.0,1.0-smoothstep(.02,.07,tint.b-tint.r),terrainLocal);
  }
  if(uKind<.5){
   // Follow the same centre line as route() in world.js. Broad snowcat
   // passes survive the overhead view. Fine comb marks fade below a pixel.
   float phase=uRiderLine.w;
   float line=13.0*sin(p.y*.014+phase)+5.0*sin(p.y*.029+phase*.70)+4.0*sin(p.y*.0062-phase);
   float across=p.x-line;
   float halfRun=6.8+.65*sin(.033*p.y+phase);
   float lane=abs(across)-halfRun;
   float groom=(1.0-smoothstep(-.55,.35,lane))*(1.0-ice)*uMountain;
   float bank=(1.0-smoothstep(.08,1.38,abs(lane-.44)))*(1.0-ice)*uMountain;
   float relief=1.0-smoothstep(.10,.38,footprint);
   float passWidth=halfRun*.5;
   float band=across/passWidth;
   float seam=abs(fract(band+.5)-.5)*passWidth;
   float lip=1.0-smoothstep(.04,.32+footprint,seam);
   float comb=sin(TAU*across/.235)*(1.0-smoothstep(.048,.13,footprint));
   grad*=1.0-.67*groom;
   grad.x+=groom*(.055*comb+.067*relief*lip*sign(fract(band+.5)-.5));
   grad.x-=bank*sign(across)*clamp((lane-.44)*.86,-.36,.36);
   albedo*=1.0+groom*(.022*cos(band*3.141593)-.048*lip+.009*comb)+.053*bank;
   albedo=mix(albedo,albedo*vec3(.923,.956,.991),groom);
   vec2 tuv=(p-uTrackOrigin)/uTrackSpan;vec2 track=trackAt(tuv);
   float tx=(trackHeight(tuv+vec2(uTrackTexel,0.0))-trackHeight(tuv-vec2(uTrackTexel,0.0)))*.5/uTrackSpan/uTrackTexel;
   float tz=(trackHeight(tuv+vec2(0.0,uTrackTexel))-trackHeight(tuv-vec2(0.0,uTrackTexel)))*.5/uTrackSpan/uTrackTexel;
   grad+=vec2(tx,tz)*1.35/strength;
   groove=track.r;
   // Carved snow is denser and bluer; the thrown berm is the brightest powder.
   albedo=mix(albedo,albedo*vec3(.70,.82,.93),track.r*.62*(1.0-ice));
   albedo=mix(albedo,vec3(.90,.92,.95),track.g*.55*(1.0-ice));
  }else if(abs(vWorld.x)>HALF_WIDTH){
   // Distant faces break into rock where they steepen, with snow in the gullies.
   float steep=1.0-smoothstep(.50,.86,n.y+(fbm(p*.021)-.5)*.34);
   float streak=smoothstep(.35,.75,fbm(vec2(p.x*.05,p.y*.012)+vWorld.y*.02));
   stone=max(stone,steep*(.55+.45*streak)*smoothstep(HALF_WIDTH,HALF_WIDTH+90.0,abs(vWorld.x)));
  }
  if(stone>.004){
   if(uMountain>.5&&!room){
    // Rock reads as jointed masses, not a carpet of isotropic noise. Snow
    // stays on shelves and in recesses; broad faces share a coherent tint.
    float mass=soft(plate,.055,plateFoot);
    float shelf=soft(plate*vec2(.58,2.1),.18,plateFoot*2.1);
    float block=soft(p,.22,footprint);
    float outcrop=smoothstep(.16,.68,stone+(mass-.5)*.27+(shelf-.5)*.15);
    outcrop*=smoothstep(.02,.30,stone)*(1.0-ice);
    float joint=(1.0-smoothstep(.04,.14,abs(shelf-.5)))*(1.0-smoothstep(.30,1.05,plateFoot*.38));
    vec3 rock=mix(vec3(.12,.133,.148),vec3(.28,.269,.252),clamp(mass*.58+block*.42,0.0,1.0));
    rock*=1.0-joint*.18;
    float ledge=smoothstep(.04,.42,stone)*(1.0-ice);
    albedo=mix(mix(albedo,vec3(.86,.885,.90),ledge),rock,outcrop);
    snow=max(snow,ledge)*(1.0-outcrop);
    vec2 rough=vec2(soft(p,.58,footprint),soft(p+vec2(19.0,31.0),.58,footprint))-.5;
    grad+=rough*outcrop*.78/strength;
   }else{
    // The lodge's authored stone and paving keep their original treatment.
    float local=float(uKind<.5),grain=mix(.045,.33,local);
    float outcrop=smoothstep(.32,.60,stone*.80+(fbm(p*grain)-.5)*mix(.8,1.0,local)+(noise(p*grain*4.3)-.5)*.26);
    vec3 rock=mix(vec3(.105,.112,.130),vec3(.275,.262,.255),fbm(p*grain*5.0+vWorld.y*.4));
    albedo=mix(mix(albedo,vec3(.86,.885,.90),smoothstep(0.0,.2,stone)),rock,outcrop);snow=max(snow,1.0-stone)*(1.0-outcrop);
    grad+=vec2(noise(p*grain*9.0)-.5,noise(p*grain*9.0+19.0)-.5)*outcrop*1.6/strength;
   }
  }
  n=normalize(n+vec3(-grad.x,0.0,-grad.y)*strength*mix(1.0,.12,ice)*max(snow,.25));
  if(ice>.01){
   float fade=1.0-smoothstep(.45,1.3,footprint*.42);
   // Cracks wander like pressure lines rather than tiling like a net.
   vec2 bent=p+(vec2(fbm(p*.33),fbm(p*.33+vec2(9.1,3.7)))-.5)*5.0;
   cracks=max(vein(bent*.36)*.55,vein(bent*1.15+7.0)*.24)*fade;
   float frost=smoothstep(.34,.64,fbm(p*.26)+soft(p,1.6,footprint)*.12);
   // Clear ice is deep turquoise; the wind leaves frost and old snow across it.
   vec3 glacier=mix(vec3(.15,.37,.47),vec3(.30,.55,.63),noise(p*.2));
   vec3 lake=mix(glacier,vec3(.68,.81,.90),frost*.78);
   lake=mix(lake,vec3(.84,.93,.98),cracks*.42);
   albedo=mix(albedo,lake,ice);snow*=1.0-ice*(1.0-frost*.8);
  }
 }
 if(inside>.5){
  // World-anchored weave and grain; no foliage blotches or snow on furniture.
  vec3 at=vWorld;
  float detail=1.0-smoothstep(.024,.105,footprint);
  float fine=noise(at.xz*28.0+at.y*19.0);
  if(uRoomMaterial>.5&&uRoomMaterial<1.5){
   float fibre=sin(at.x*83.0+at.y*35.0)*sin(at.z*83.0+at.y*29.0);
   albedo*=1.0+detail*(.023*fibre+.055*(fine-.5));
  }else if(uRoomMaterial>2.5&&uRoomMaterial<3.5){
   albedo*=1.0+detail*.06*(fine-.5);
  }else if(uRoomMaterial>3.5){
   float grain=noise(vec2(at.x*2.0+at.z*2.0,at.y*24.0+at.z*14.0));
   albedo*=1.0+detail*.09*(grain-.5);
  }
 }else if(uKind>.5&&uKind<1.5){
  // Real surfaces: needles in sprays with dark gaps, grained timber, speckled
  // stone and lumpy snow. All of it is anchored to the world, not the screen.
  vec3 at=vWorld*vec3(1.0,1.3,1.0);
  float fine=noise(at.xz*11.0+at.y*7.3),coarse=noise(at.xz*3.1+at.y*2.3+17.0),grain=noise(vec2(at.x*2.0+at.z*2.0,at.y*24.0));
  float green=clamp((tint.g-max(tint.r,tint.b))*9.0,0.0,1.0)*(1.0-snow),warm=clamp((tint.r-tint.b)*5.0,0.0,1.0)*(1.0-snow)*(1.0-green),grey=(1.0-snow)*(1.0-green)*(1.0-warm);
  albedo=mix(albedo,albedo*vec3(.90,1.12,1.0)*(.38+1.25*smoothstep(.18,.82,fine)*(.6+.4*coarse)),green);
  // Snow settles wherever a bough faces the sky, in clumps that follow no
  // polygon; some stands carry more of it than others.
  float settle=green*vTree*smoothstep(.76,.86,n.y+(coarse-.5)*.30+(fine-.5)*.14+(noise(p*.06)-.5)*.12);
  albedo=mix(albedo,vec3(.905,.932,.960)*(.93+.07*fine),settle);snow=max(snow,settle);green*=1.0-settle;
  albedo*=mix(1.0,.80+.40*grain*(.6+.4*fine),warm*(1.0-vFur));
  albedo*=mix(1.0,.74+.50*fine*(.55+.45*coarse),grey*(1.0-vFur));
  // Fur has longitudinal guard hairs in model space; never timber bands or
  // the snow sparkle response, even on the palest parts of a winter hare.
  float furGrain=noise(vec2(vLocal.x*27.0+vLocal.z*9.0,vLocal.y*11.0+vLocal.z*19.0));
  float furFade=1.0-smoothstep(.025,.10,max(length(dFdx(vLocal)),length(dFdy(vLocal))));
  albedo*=mix(1.0,.87+.26*furGrain,vFur*furFade);
  vec3 lump=vec3(noise(at.xz*9.0+at.y*5.0),noise(at.xz*9.0+at.y*5.0+31.0),noise(at.xz*9.0+at.y*5.0+67.0))-.5;
  n=normalize(n+lump*((green*.9+snow*.30+grey*.45+warm*.25)*(1.0-vFur)+vFur*.12*furFade));
 }
 if(vEmission>0.0)albedo=tint/max(brightest,1.0);

 float shade=mix(1.0,sunShadow(),uShadowStrength);
 if(uKind>2.5){
  float farShade=mix(1.0,uCascades>.5?cascadeFar(vShadow1):1.0,uShadowStrength);
  shade=mix(shade,farShade,uKind>3.5?1.0:1.0-terrainLocal);
 }
 // Slow cloud shadows cross the snowfield: faint on a clear day, heavy under weather.
 float passing=fbm(p*.011+vec2(uTime*.012,-uTime*.007));
 shade*=mix(1.0,.42+.58*smoothstep(.32,.66,passing),.24+.60*uCloud);
 float nl=dot(n,uSun);
 // Powder scatters light: wrap the terminator and let cyan bleed into the
 // penumbra, where the red has already been absorbed by the snowpack.
 // Everything else is lit softly too, like painted wood and wool.
 float wrap=mix(uKind>.5&&uKind<2.5?.32:.0,.22,snow),wrapped=clamp((nl+wrap)/(1.0+wrap),0.0,1.0);
 vec3 ramp=mix(vec3(shade),pow(vec3(shade),vec3(1.0,.74,.52)),snow);
 float occlusion=vCanopy*(1.0-groove*.30);
 vec3 dome=mix(uBounce,uAmbient,.5+.5*n.y)*occlusion;
 vec3 lit=albedo*(uSunLight*wrapped*ramp*mix(1.0,vCanopy,.55)+dome);
 if(inside>.5){
  // Neutral interior bounce; cool daylight is confined near the rear windows.
  vec3 fill=mix(vec3(.94,.91,.85),vec3(.63,.58,.51),uNight);
  float windowPool=0.0;
  for(int k=0;k<2;k++){
   vec3 windowPos=vec3(k==0?-4.35:3.86,1.86,-3.38);
   vec3 delta=windowPos-vWorld;float d=length(delta);
   float spread=pow(max(1.0-d/3.2,0.0),1.5);
   windowPool+=spread*(.32+.68*max(0.0,dot(n,delta/max(d,.01))));
  }
  vec3 daylight=vec3(.59,.75,1.0)*windowPool*mix(1.40,.18,uNight);
  lit=albedo*(fill*(.76+.24*max(n.y,0.0))+daylight)*uRoomExposure;
 }

 vec3 halfway=normalize(uSun+view);
 float nh=max(dot(n,halfway),0.0),nv=max(dot(n,view),0.0),sunlit=shade*step(0.0,nl);
 if(snow>.01){
  // A broad sheen, a cool sky rim, and the sparkle of individual crystals.
  lit+=uSunLight*pow(nh,18.0)*.11*sunlit*snow;
  lit+=uAmbient*pow(1.0-nv,4.0)*.30*snow;
#if TIER>0
  float flash=glitter(p,n,halfway,footprint);
  lit+=uSunLight*flash*16.0*sunlit*sunlit*snow*(1.0-uCloud*.8)*mix(.5,1.0,terrainLocal);
#endif
 }
 if(uKind>.5&&uKind<2.5&&vEmission<=0.0&&inside<.5){
  // A soft sheen and a rim of sky light give made things a toy-like finish.
  lit+=uSunLight*pow(nh,36.0)*.045*sunlit*(1.0-snow);
  lit+=albedo*uAmbient*pow(1.0-nv,3.0)*.55;
 }
 if(ice>.01){
  // Polished ice mirrors the sky at grazing angles and holds a hard sun glint.
  float fresnel=.04+.96*pow(1.0-nv,5.0);
  vec3 mirror=atmosphere(reflect(-view,n));
  float clearIce=smoothstep(.75,1.0,ice)*(1.0-snow);
  lit=mix(lit,mirror,clearIce*fresnel*(1.0-cracks*.5)*.85);
  lit+=uSunLight*pow(max(dot(normalize(vNormal),halfway),0.0),520.0)*4.0*sunlit*clearIce;
  lit+=albedo*uAmbient*cracks*.35*ice;
 }
 if(uKind>1.5&&uKind<2.5&&inside<.5){
  float rim=pow(1.0-nv,2.2);
  // Keep the rider readable in every light, with a clean separating rim.
  lit+=albedo*(uAmbient*.35+uBounce*.25)+(uAmbient+uSunLight*.12)*rim*.34;
  // A gentle recovery wash preserves the rider silhouette; never blink it away.
  lit=mix(lit,lit+vec3(.50,.82,.95)*(.55+luma(uAmbient)),uRecovery*(.14+rim*.26));
 }
 if(uAurora>.01&&inside<.5){
  // Under the aurora, its light drifts over the snow in slow green curtains.
  float curtain=fbm(vec2(p.x*.018+uTime*.020,p.y*.006))*fbm(p*.030-vec2(uTime*.012,0.0));
  lit+=albedo*vec3(.07,.44,.30)*smoothstep(.17,.44,curtain)*uAurora*(.5+.5*n.y)*luma(uAmbient);
 }
 // Bounded local lights turn windows and trail lanterns into warm pools.
 for(int i=0;i<16;i++){
  if(i>=uLampCount)break;
  vec3 toLamp=uLamps[i].xyz-vWorld;
  float strength=uLamps[i].w,reach=length(toLamp);
  vec3 dir=toLamp/max(reach,.01);
  float diffuse=max(dot(n,dir),0.0);
  if(inside>.5){
   if(i>=6)continue; // path lights do not shine through the walls
   float radius=i==0?4.6:3.35;
   float falloff=pow(max(1.0-reach/radius,0.0),2.0)/(1.0+reach*reach*.065);
   vec3 warmth=i==0?vec3(1.0,.73,.45):vec3(1.0,.90,.74);
   vec3 source=warmth*falloff*strength*uRoomExposure*mix(.80,1.0,uNight);
   lit+=albedo*source*(.24+diffuse*.76);
   if(uRoomMaterial>2.5&&uRoomMaterial<3.5){float shine=pow(max(dot(n,normalize(dir+view)),0.0),23.0);lit+=source*shine*.045;}
  }else{
   if(room&&i<6)continue; // keep the hearth off the snow
   float radius=room?4.1+strength*1.7:7.0+strength*2.2;
   float falloff=pow(max(1.0-reach/radius,0.0),2.0)/(1.0+reach*reach*.05);
   lit+=albedo*(room?vec3(1.0,.73,.43):vec3(1.0,.50,.17))*falloff*(.22+diffuse*.78)*strength*uLampPower.x;
  }
 }
 if(vEmission>0.0){
  vec3 lamp=pow(albedo,vec3(1.35));
  lit=lit*.35+lamp*(1.0+vEmission*(room?.65:1.5))*uLampPower.y;
 }

 // Glass is a view of the exterior, not an emissive lamp.
 if(room&&uRoomMaterial>1.5&&uRoomMaterial<2.5)lit=pow(max(tint,vec3(0.0)),vec3(1.7))*uRoomExposure*.95;

 // Aerial perspective: an exponential haze that takes the colour of the sky
 // behind it, so every ridge recedes toward the light.
 vec3 away=-view;
 float span=uOrtho>.5?max(uCamera.z-vWorld.z-uFog.z,0.0):max(length(vWorld-uCamera)-uFog.z,0.0);
 float haze=1.0-exp(-span*uFog.x);
 haze*=uFog.w;
 if(uMountain>.5&&!room&&(uKind<.5||(uKind>2.5&&uKind<3.5))){
  float distant=max(1.0-terrainLocal,smoothstep(160.0,400.0,span));
  haze=mix(haze,max(haze,1.0-exp(-max(span-40.0,0.0)*uFog.y)),distant);
 }else if(uKind>2.5)haze=max(haze,1.0-exp(-max(span-40.0,0.0)*uFog.y));
 vec3 air=atmosphere(normalize(vec3(away.x,max(away.y,0.0)+.045,away.z)));
 lit=mix(lit,air,clamp(haze,0.0,1.0));
 color=vec4(encodeHDR(lit),1.0);
}`.replace(/HALF_WIDTH/g,'96.0');

export const screenVert=HEAD+`
uniform float uPlane;
out vec2 vUV;
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 vUV=p;gl_Position=vec4(p*2.0-1.0,uPlane,1.0);
}`;

export const skyFrag=HEAD+LIB+SKY+`
in vec2 vUV;
out vec4 color;
uniform vec3 uForward;
uniform vec3 uUp;
uniform vec2 uFrustum;
uniform vec3 uAmbient;
uniform float uStars;
uniform float uAurora;
uniform float uScroll;
float ridgeline(float x,float seed){
 float s=0.0,a=.5,f=1.0;
 for(int i=0;i<5;i++){
  float n=1.0-abs(noise(vec2(x*f,seed+float(i)*7.3))*2.0-1.0);
  s+=a*n*n;f*=2.07;a*=.5;
 }
 return s;
}
vec3 starField(vec3 d){
 vec2 uv=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.0,1.0)));vec3 sum=vec3(0.0);
 for(int layer=0;layer<2;layer++){
  float scale=layer==0?150.0:64.0;vec2 g=uv*scale;ivec2 c=ivec2(floor(g))+ivec2(layer*91,7);vec2 f=fract(g)-.5;
  float r=hash12(c),aa=max(fwidth(g.x),fwidth(g.y))*1.5;
  if(r<(layer==0?.90:.955))continue;
  vec2 o=(vec2(hash12(c+ivec2(3,11)),hash12(c+ivec2(17,5)))-.5)*.7;
  float size=(layer==0?.05:.085)*(.6+hash12(c+ivec2(5,1)));
  float core=1.0-smoothstep(size,size+aa,length(f-o));
  float twinkle=.72+.28*sin(uTime*(1.2+r*4.0)+r*90.0);
  vec3 tint=mix(vec3(.72,.84,1.0),vec3(1.0,.90,.74),hash12(c+ivec2(9,9)));
  sum+=tint*core*twinkle*(layer==0?1.3:3.4);
 }
 return sum;
}
vec3 northernLights(vec3 d){
 float h=d.y;if(h<.03)return vec3(0.0);
 vec2 p=d.xz/(h+.28);float t=uTime*.028;
 float x=p.x*1.25+noise(p*1.2+vec2(t,0.0))*1.9;
 float ribbons=pow(.5+.5*sin(x*2.1+noise(vec2(p.y*.8,t*2.0))*4.2),5.0)+.55*pow(.5+.5*sin(x*4.3-t*3.0),9.0);
 float rays=.55+.45*noise(vec2(x*8.0,t*7.0));
 float band=smoothstep(.06,.19,h)*(1.0-smoothstep(.30,.80,h));
 vec3 tint=mix(vec3(.08,1.0,.50),vec3(.40,.30,1.0),smoothstep(.16,.52,h));
 return tint*ribbons*rays*band;
}
void main(){
 vec2 uv=vUV*2.0-1.0;
 vec3 ray=normalize(uForward+vec3(uv.x*uFrustum.x,0.0,0.0)+uUp*uv.y*uFrustum.y);
 vec3 sky=atmosphere(ray);
 float altitude=max(ray.y,0.0),mu=max(dot(ray,uSun),0.0),clear=1.0-uCloud;
 // The Milky Way, a quiet star field and the aurora all follow the view
 // direction, never screen pixels, so they hold still in Photo Studio.
 if(uStars>.01){
  float band=exp(-pow(dot(ray,normalize(vec3(.60,.36,.71)))*4.2,2.0));
  vec2 g=vec2(atan(ray.x,-ray.z),ray.y);
  sky+=vec3(.36,.44,.72)*band*(.35+.65*fbm(g*9.0))*.085*uStars;
  sky+=starField(ray)*uStars*smoothstep(.04,.20,altitude);
 }
 if(uAurora>.01)sky+=northernLights(ray)*uAurora*.75;
 // Sun or moon: a sharp disc that blooms, inside a soft corona.
 float disc=smoothstep(.99955,.99985,mu),corona=pow(mu,900.0)*.5;
 sky+=uSunLight*(disc*mix(26.0,5.5,uNight)+corona*mix(3.0,1.2,uNight))*clear;
 // High cloud drifts with simulation time and freezes with it.
 if(altitude>.012){
  vec2 q=ray.xz/(altitude+.13)*1.45+vec2(uTime*.0035,uScroll*.7);
  float cover=mix(.36,.84,uCloud);
  float body=fbm(q*1.05)+.30*noise(q*3.6+vec2(uTime*.008,0.0));
  float density=smoothstep(1.00-cover*.74,1.24-cover*.52,body);
  // Thin edges take the colour of the light; thick bodies keep the sky's shade.
  vec3 lit=uSunLight*(.13+.50*pow(mu,3.0))+uGlow*.55+uHorizon*.55+uZenith*.35;
  vec3 dark=uHorizon*.52+uZenith*.26;
  vec3 cloud=mix(lit,dark,smoothstep(.25,.95,density)*.75);
  sky=mix(sky,cloud,density*smoothstep(.012,.13,altitude)*(.64+.32*uCloud));
 }
 // Three far ranges beyond the valley head. Nearer ranges drift faster as the
 // route winds, and each sinks further into the haze behind it.
 float azimuth=atan(ray.x,-ray.z),tangent=ray.y/max(length(ray.xz),1e-3),edge=fwidth(tangent)*1.5;
 for(int k=0;k<3;k++){
  float fk=float(k),x=(azimuth+uScroll*(.30+fk*.32))*(2.4+fk*1.6),seed=11.0+fk*37.0;
  float r=ridgeline(x,seed),crest=.112+(.185-fk*.040)*r+(.050-fk*.014);
  float mask=1.0-smoothstep(crest-edge,crest+edge,tangent);
  if(mask<=0.0)continue;
  // Faces are carved by gullies that fall away from the crest; their slope
  // against the light decides which facets hold the sun.
  float depth=clamp((crest-tangent)/max(crest-.09,.02),0.0,1.0);
  vec2 q=vec2(x*5.0,(crest-tangent)*46.0)+seed;
  float carve=fbm(q),lean=(fbm(q+vec2(.11,0.0))-carve)*9.0,fall=(fbm(q+vec2(0.0,.11))-carve)*9.0;
  float broad=(ridgeline(x+.16,seed)-ridgeline(x-.16,seed))*2.4;
  float facing=clamp(.52-(broad+lean*1.6)*sign(uSun.x)*.9+fall*.5,0.0,1.0);
  float rock=smoothstep(.46,.66,carve+depth*.22)*smoothstep(.04,.30,depth);
  vec3 face=mix(vec3(.80,.84,.90),vec3(.13,.14,.18),rock*.80);
  vec3 lit=face*(uSunLight*facing*facing*.55+uAmbient*1.05);
  float veil=mix(.74-fk*.17,.96,smoothstep(.25,1.0,depth));
  sky=mix(sky,mix(lit,atmosphere(normalize(vec3(ray.x,.03,ray.z))),veil),mask);
 }
 color=vec4(encodeHDR(sky),1.0);
}`;

// Billboarded sprites: powder, smoke, snowfall, glints and lamp halos share one
// instanced quad and a manual, soft depth test against the resolved scene.
export const spriteVert=HEAD+`
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aPosition;
layout(location=2) in vec4 aColor;
layout(location=3) in vec4 aShape;
uniform mat4 uVP;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uPixel;
out vec2 vCorner;
out vec4 vColor;
out vec4 vShape;
out float vDepth;
void main(){
 float size=aPosition.w,turn=aShape.y,c=cos(turn),s=sin(turn);
 vec2 q=vec2(aCorner.x*c-aCorner.y*s,aCorner.x*s+aCorner.y*c)*vec2(1.0,aShape.z);
 vec4 centre=uVP*vec4(aPosition.xyz,1.0);
 // Never let a flake shrink below a pixel and sparkle in and out of existence.
 float pixels=size*uPixel.x/max(centre.w,.05),grow=max(1.0,uPixel.y/max(pixels,1e-4));
 vec3 world=aPosition.xyz+(uRight*q.x+uUp*q.y)*size*grow;
 gl_Position=uVP*vec4(world,1.0);
 vCorner=aCorner;vColor=vec4(aColor.rgb,aColor.a/(grow*grow));vShape=aShape;
 vDepth=gl_Position.z/gl_Position.w*.5+.5;
}`;

export const spriteFrag=HEAD+LIB+`
in vec2 vCorner;
in vec4 vColor;
in vec4 vShape;
in float vDepth;
uniform highp sampler2D uDepth;
uniform vec2 uSize;
uniform vec3 uDepthRange;
uniform vec3 uLightView;
uniform vec3 uSunLight;
uniform vec3 uAmbient;
out vec4 color;
float viewDepth(float d){
 float n=uDepthRange.x,f=uDepthRange.y;
 return uDepthRange.z>.5?(2.0*n*f)/(f+n-(d*2.0-1.0)*(f-n)):mix(n,f,d);
}
void main(){
 float r=length(vCorner);if(r>1.0)discard;
 float scene=texture(uDepth,gl_FragCoord.xy/uSize).r;
 float gap=viewDepth(scene)-viewDepth(vDepth);
 if(gap<=0.0)discard;
 float kind=vShape.x,alpha=vColor.a,additive=0.0;vec3 rgb=vColor.rgb;
 if(kind<.5){
  // Powder and smoke: lit like small spheres so plumes read as volume.
  vec3 n=vec3(vCorner,sqrt(max(1.0-r*r,0.0)));
  float wrap=clamp(dot(n,uLightView)*.5+.5,0.0,1.0);
  rgb*=uAmbient*.95+uSunLight*(.16+.62*wrap*wrap);
  alpha*=exp(-r*r*2.6)*(1.0-smoothstep(.72,1.0,r))*smoothstep(0.0,vShape.w,gap);
 }else if(kind<1.5){
  // Snowfall: a soft crystal up close, a lens disc when it drifts out of focus.
  float bokeh=clamp(vShape.w,0.0,1.0);
  float crisp=exp(-r*r*3.6),ring=(1.0-smoothstep(.80,1.0,r))*(.55+.45*smoothstep(.45,.95,r));
  rgb*=uAmbient*1.9+uSunLight*.62;
  alpha*=mix(crisp,ring,bokeh)*smoothstep(0.0,.35,gap);
 }else if(kind<2.5){
  // A four-point glint for crystals thrown into the light.
  vec2 a=abs(vCorner);float star=exp(-r*r*14.0)+.6*exp(-min(a.x,a.y)*26.0)*exp(-r*3.2);
  rgb*=uSunLight*3.2+uAmbient;alpha*=star;additive=1.0;
 }else if(kind<3.5){
  // Lamp halo: warm air around a flame, hidden behind anything in front of it.
  alpha*=exp(-r*r*4.2)*(1.0-smoothstep(.75,1.0,r))*smoothstep(0.0,max(vShape.w,.04),gap);additive=1.0;
 }else if(kind>4.5){
  // Tapered hearth flames, with a warm edge and a pale inner tongue.
  float t=clamp(vCorner.y*.5+.5,0.0,1.0),width=.66*pow(max(1.0-t,0.0),.72)*smoothstep(0.0,.15,t);
  float bend=.15*sin(t*3.14159),d=abs(vCorner.x-bend)/max(width,.01);
  alpha*=(1.0-smoothstep(.54,1.0,d))*smoothstep(0.0,.08,t)*(1.0-smoothstep(.87,1.0,t));
  rgb*=mix(vec3(1.0,1.17,1.4),vec3(1.0,.62,.24),smoothstep(.25,.9,d));additive=1.0;
 }else{
  // A small heart, for the cat: solid, so it stays pink over firelight.
  vec2 h=vec2(abs(vCorner.x)*.62,vCorner.y*.62+.52);
  float d=h.x+h.y>1.0?length(h-vec2(.25,.75))-.3535534:sqrt(min(dot(h-vec2(0.0,1.0),h-vec2(0.0,1.0)),dot(h-.5*max(h.x+h.y,0.0),h-.5*max(h.x+h.y,0.0))))*sign(h.x-h.y);
  alpha*=smoothstep(.035,-.035,d);
 }
 // Premultiplied output lets soft and additive sprites share one blend state.
 color=vec4(encodeHDR(rgb)*alpha,alpha*(1.0-additive));
}`;

// ---------------------------------------------------------------- post chain
const DEPTH=`
uniform highp sampler2D uDepth;
uniform vec3 uDepthRange;
uniform mat4 uInverseVP;
float viewDepth(float d){
 float n=uDepthRange.x,f=uDepthRange.y;
 return uDepthRange.z>.5?(2.0*n*f)/(f+n-(d*2.0-1.0)*(f-n)):mix(n,f,d);
}
vec3 worldAt(vec2 uv,float d){vec4 w=uInverseVP*vec4(uv*2.0-1.0,d*2.0-1.0,1.0);return w.xyz/w.w;}
`;

// Ambient obscurance from the depth buffer alone, in world units, so trunks,
// boulders and cabin walls settle into the snow under any camera.
export const occlusionFrag=HEAD+LIB+DEPTH+`
in vec2 vUV;
out vec4 color;
uniform vec2 uProject;
uniform vec3 uToCamera;
uniform vec3 uEye;
uniform float uSamples;
void main(){
 float d=texture(uDepth,vUV).r;
 vec3 p=worldAt(vUV,d);
 vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(0.0,1e-6,0.0));
 if(d>=.99999){color=vec4(1.0);return;}
 vec3 toEye=uDepthRange.z>.5?normalize(uEye-p):uToCamera;
 if(dot(n,toEye)<0.0)n=-n;
 float z=viewDepth(d),phi=ign(gl_FragCoord.xy)*TAU,sum=0.0;
 const float RADIUS=1.7;
 vec2 reach=RADIUS*.5*uProject/(uDepthRange.z>.5?z:1.0);
 for(int i=0;i<int(uSamples);i++){
  vec2 uv=vUV+vogel(i,uSamples,phi)*reach;
  float sd=texture(uDepth,uv).r;
  vec3 v=worldAt(uv,sd)-p;float dd=dot(v,v);
  sum+=max(dot(n,v)-.045,0.0)/(dd+.06)*(1.0-smoothstep(RADIUS*RADIUS*.6,RADIUS*RADIUS*1.6,dd));
 }
 float fade=uDepthRange.z>.5?1.0-smoothstep(90.0,220.0,z):1.0;
 color=vec4(vec3(mix(1.0,clamp(1.0-sum*2.3/uSamples,0.0,1.0),fade)),1.0);
}`;

// Light through the air. Mist pools along the valley floor; trees and ridges
// cut it into shafts wherever they stand between it and the sun.
export const shaftsFrag=HEAD+LIB+DEPTH+`
in vec2 vUV;
out vec4 color;
uniform highp sampler2D uShadowDepth0;
uniform mat4 uLightVP0;
uniform vec3 uEye;
uniform vec3 uViewDir;
uniform vec3 uSun;
uniform vec3 uSunLight;
uniform vec3 uAmbient;
uniform vec4 uGround;
uniform vec4 uMist;
uniform vec4 uBound;
uniform vec3 uBoundHalf;
uniform float uSteps;
uniform float uTime;
void main(){
 float d=texture(uDepth,vUV).r;
 vec3 end=worldAt(vUV,min(d,.99999)),start=uDepthRange.z>.5?uEye:worldAt(vUV,0.0);
 vec3 ray=end-start;float len=length(ray);vec3 dir=ray/max(len,1e-3);
 // Only the air near the valley floor holds mist: march just that part.
 float reach=min(len,uMist.z);start=end-dir*reach;
 if(uDepthRange.z>.5){reach=min(len,uMist.w);start=uEye;}
 float stride=reach/uSteps,jitter=ign(gl_FragCoord.xy);
 float mu=dot(dir,uSun),g=.62,phase=(1.0-g*g)/pow(1.0+g*g-2.0*g*mu,1.5)*.25+.30;
 vec3 scatter=vec3(0.0);float through=1.0;
 for(int i=0;i<int(uSteps);i++){
  vec3 s=start+dir*stride*(float(i)+jitter);
  float above=uDepthRange.z>.5?s.y-(uGround.x+(s.z-uGround.y)*uGround.z):s.y-end.y-(s.z-end.z)*uGround.z;
  float wisps=.55+.90*noise(s.xz*.043+vec2(uTime*.021,-uTime*.012));
  float density=uMist.x*wisps*exp(-max(above,0.0)/uMist.y)*smoothstep(-6.0,0.5,above);
  // Indoors the air ends at the walls.
  if(uBound.w>0.0){vec3 inside=abs(s-uBound.xyz)/uBoundHalf;density*=1.0-smoothstep(.90,1.0,max(inside.x,max(inside.y,inside.z)));}
  vec4 l=uLightVP0*vec4(s,1.0);vec3 q=l.xyz*.5+.5;
  float lit=1.0;
  if(q.x>0.002&&q.x<.998&&q.y>0.002&&q.y<.998&&q.z<1.0)lit=step(q.z-.0012,texture(uShadowDepth0,q.xy).r);
  float step_=density*stride;
  scatter+=through*step_*(uSunLight*phase*lit+uAmbient*1.20);
  through*=exp(-step_*.85);
 }
 color=vec4(scatter,through);
}`;

// Depth-aware separable blur for the half and quarter resolution passes.
export const smoothFrag=HEAD+DEPTH+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uStep;
uniform float uSharpness;
void main(){
 float centre=viewDepth(texture(uDepth,vUV).r);
 vec4 sum=texture(uSource,vUV)*.30;float weight=.30;
 for(int i=1;i<=3;i++){
  float w=i==1?.24:i==2?.13:.06;
  for(int side=-1;side<=1;side+=2){
   vec2 uv=vUV+uStep*float(i*side);
   float k=w*exp(-abs(viewDepth(texture(uDepth,uv).r)-centre)*uSharpness);
   sum+=texture(uSource,uv)*k;weight+=k;
  }
 }
 color=sum/weight;
}`;

// Bloom: a soft-knee prefilter with firefly suppression, a 13-tap downsample
// pyramid, then a tent-filtered walk back up. No rings, no boxes.
export const bloomDownFrag=HEAD+LIB+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uFirst;
uniform float uExposure;
uniform vec2 uKnee;
vec3 tap(vec2 uv){
 vec3 c=texture(uSource,uv).rgb;
 if(uFirst<.5)return c;
 c=decodeHDR(c)*uExposure;
 float b=max(c.r,max(c.g,c.b)),s=clamp(b-uKnee.x+uKnee.y,0.0,2.0*uKnee.y);
 s=s*s/(4.0*uKnee.y+1e-4);
 return c*max(s,b-uKnee.x)/max(b,1e-4);
}
vec3 group(vec3 a,vec3 b,vec3 c,vec3 d){
 if(uFirst<.5)return (a+b+c+d)*.25;
 // Weighting each group by its luminance stops single hot pixels flickering.
 float wa=1.0/(1.0+luma(a)),wb=1.0/(1.0+luma(b)),wc=1.0/(1.0+luma(c)),wd=1.0/(1.0+luma(d));
 return (a*wa+b*wb+c*wc+d*wd)/(wa+wb+wc+wd);
}
void main(){
 vec2 t=uTexel;
 vec3 a=tap(vUV+t*vec2(-2,-2)),b=tap(vUV+t*vec2(0,-2)),c=tap(vUV+t*vec2(2,-2));
 vec3 d=tap(vUV+t*vec2(-2,0)),e=tap(vUV),f=tap(vUV+t*vec2(2,0));
 vec3 g=tap(vUV+t*vec2(-2,2)),h=tap(vUV+t*vec2(0,2)),i=tap(vUV+t*vec2(2,2));
 vec3 j=tap(vUV+t*vec2(-1,-1)),k=tap(vUV+t*vec2(1,-1)),l=tap(vUV+t*vec2(-1,1)),m=tap(vUV+t*vec2(1,1));
 vec3 sum=group(j,k,l,m)*.5+(group(a,b,d,e)+group(b,c,e,f)+group(d,e,g,h)+group(e,f,h,i))*.125;
 color=vec4(min(sum,vec3(48.0)),1.0);
}`;

export const bloomUpFrag=HEAD+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uSpread;
void main(){
 vec2 t=uTexel*uSpread;
 vec3 sum=texture(uSource,vUV).rgb*4.0;
 sum+=(texture(uSource,vUV+vec2(t.x,0)).rgb+texture(uSource,vUV-vec2(t.x,0)).rgb+texture(uSource,vUV+vec2(0,t.y)).rgb+texture(uSource,vUV-vec2(0,t.y)).rgb)*2.0;
 sum+=texture(uSource,vUV+t).rgb+texture(uSource,vUV-t).rgb+texture(uSource,vUV+vec2(t.x,-t.y)).rgb+texture(uSource,vUV+vec2(-t.x,t.y)).rgb;
 color=vec4(sum/16.0,1.0);
}`;

// Develop the frame: focus, air, glow, the lens, then film.
export const developFrag=HEAD+LIB+DEPTH+`
in vec2 vUV;
out vec4 color;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uOcclusion;
uniform sampler2D uShafts;
uniform vec2 uSize;
uniform float uFX;
uniform float uLens;
uniform float uDOF;
uniform float uFocus;
uniform float uExposure;
uniform float uNight;
uniform float uFlare;
uniform float uUseOcclusion;
uniform float uUseShafts;
uniform float uGrain;
uniform vec2 uLightUV;
uniform vec3 uLightTint;
uniform vec3 uGrade;
uniform float uSaturation;
vec3 scene(vec2 uv){return decodeHDR(texture(uScene,clamp(uv,vec2(0.0),vec2(1.0))).rgb);}
float aperture(vec2 p){p=abs(p);return max(p.y,dot(p,vec2(.866025,.5)));}
// ACES filmic fit (Stephen Hill): the RRT and ODT in one curve, with the gentle
// highlight desaturation that keeps sunlit snow white rather than clipped.
vec3 filmic(vec3 c){
 const mat3 IN=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
 const mat3 OUT=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
 c=IN*c;
 c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
 return clamp(OUT*c,0.0,1.0);
}
void main(){
 vec2 px=1.0/uSize;
 vec3 c=scene(vUV);
 float d=texture(uDepth,vUV).r;
 if(uDOF>.01){
  // The eye stays on the rider. Only the edge of the frame and whatever stands
  // close to the lens soften, and bright points there open into discs.
  vec2 offCentre=vUV-vec2(.5,.58);
  float edge=smoothstep(.40,.86,length(offCentre*vec2(.84,1.0)));
  float close=d<.99999?smoothstep(10.0,42.0,viewDepth(uFocus)-viewDepth(d)):0.0;
  float blur=clamp(edge*.50+close*.60,0.0,1.0)*uDOF;
  if(blur>.02){
   float phi=ign(gl_FragCoord.xy)*TAU,spread=uSize.y/900.0;vec3 sum=c;float weight=1.0;
   for(int i=0;i<12;i++){
    vec3 s=scene(vUV+vogel(i,12.0,phi)*px*(1.0+4.2*blur)*spread);
    float w=1.0+luma(s)*.6;sum+=s*w;weight+=w;
   }
   c=mix(c,sum/weight,smoothstep(.02,.30,blur));
  }
 }
 if(uUseOcclusion>.5){
  // Occlusion on snow is sky-blue, not grey.
  float ao=texture(uOcclusion,vUV).r;
  c*=mix(vec3(1.0),pow(vec3(ao),vec3(1.0,.86,.66)),.82);
 }
 if(uUseShafts>.5){vec4 air=texture(uShafts,vUV);c=c*air.a+air.rgb;}
 c*=uExposure;
 if(uFX>.1){
  vec3 bloom=texture(uBloom,vUV).rgb;
  c+=bloom*(.045+.085*uLens+.03*uNight);
  // Warm halation gathers around the brightest light, as it does on film.
  c+=bloom*vec3(1.0,.42,.20)*.022*uLens;
  vec2 aspect=vec2(uSize.x/uSize.y,1.0),light=(vUV-uLightUV)*aspect,axis=vec2(.5)-uLightUV;
  float veil=exp(-dot(light,light)*2.6)*.085,streak=exp(-abs(light.y)*90.0-abs(light.x)*3.2)*.020;
  float ghost1=aperture((vUV-(vec2(.5)+axis*.37))*aspect),ghost2=aperture((vUV-(vec2(.5)-axis*.20))*aspect);
  float ghosts=(1.0-smoothstep(.055,.11,ghost1))*.008+(1.0-smoothstep(.018,.045,abs(ghost2-.10)))*.005;
  c+=uLightTint*(veil+streak+ghosts)*uFlare*uLens;
 }
 c=filmic(c);
 float l=luma(c);
 c=mix(vec3(l),c,uSaturation);
 c*=uGrade;
 if(uFX>.1){
  // Split toning: cool, clean shadows under warm highlights.
  float shadows=1.0-smoothstep(.05,.55,l),highs=smoothstep(.55,1.0,l);
  c*=mix(vec3(1.0),vec3(.955,1.0,1.06),shadows*(.55+.30*uNight));
  c*=mix(vec3(1.0),vec3(1.022,1.004,.968),highs*.7*(1.0-uNight));
  c=mix(c,smoothstep(0.0,1.0,c),.10);
  float vignette=1.0-smoothstep(.34,.98,length((vUV-.5)*vec2(.92,1.0)))*(.17+.07*uNight)*(.6+.4*uLens);
  c*=vignette;
 }
 c=pow(clamp(c,0.0,1.0),vec3(1.0/2.2));
 // Fine grain in display space, and enough dither to keep skies free of banding.
 float grain=hash12(ivec2(gl_FragCoord.xy)+ivec2(int(uGrain)*131,int(uGrain)*71))-.5;
 c+=grain*(uFX>.1?.011:.004);
 color=vec4(clamp(c,0.0,1.0),luma(c));
}`;

// Pixel art from a realistic frame. Each art pixel is the average of the
// samples beneath it, set onto a limited ladder of tones with an ordered
// dither. The dither pattern travels with the world, so it never crawls.
export const pixelFrag=HEAD+`
out vec4 color;
uniform sampler2D uSource;
uniform int uSamples;
uniform float uLevels;
uniform ivec2 uPattern;
const float BAYER[16]=float[16](0.0,8.0,2.0,10.0,12.0,4.0,14.0,6.0,3.0,11.0,1.0,9.0,15.0,7.0,13.0,5.0);
void main(){
 ivec2 cell=ivec2(gl_FragCoord.xy),base=cell*uSamples;vec3 sum=vec3(0.0);
 for(int y=0;y<4;y++)for(int x=0;x<4;x++){
  if(x>=uSamples||y>=uSamples)continue;
  sum+=texelFetch(uSource,base+ivec2(x,y),0).rgb;
 }
 vec3 c=sum/float(uSamples*uSamples);
 ivec2 q=(cell+uPattern)&3;
 c=floor(c*uLevels+(BAYER[q.x+q.y*4]+.5)/16.0)/uLevels;
 color=vec4(c,1.0);
}`;

// Present: each art pixel becomes a crisp square. The picture slides by the
// fraction of a pixel the camera has moved, so scrolling stays smooth.
export const presentFrag=HEAD+`
out vec4 color;
uniform sampler2D uArt;
uniform float uPixel;
uniform vec2 uScroll;
void main(){
 color=vec4(texelFetch(uArt,ivec2(floor((gl_FragCoord.xy+uScroll)/uPixel))+1,0).rgb,1.0);
}`;
