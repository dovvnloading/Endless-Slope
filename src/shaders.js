// Native WebGL 2 shaders. The scene alpha channel carries emission only; it is
// never used for canvas transparency and keeps bloom selective on dark nights.
export const sceneVert = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in vec4 aInstance;
layout(location=4) in vec4 aRotation;
uniform mat4 uVP;
uniform mat4 uLightVP;
uniform float uLean;
uniform mat3 uPoseMatrix;
uniform vec3 uPoseOffset;
uniform float uTime;
uniform float uWind;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vColor;
out float vEmission;
out vec4 vLight;
vec3 rotateY(vec3 p){return vec3(p.x*aRotation.x+p.z*aRotation.y,p.y,-p.x*aRotation.y+p.z*aRotation.x);}
void main(){
 vec3 p=uPoseMatrix*aPosition+uPoseOffset;
 p.x+=p.y*uLean;
 float wind=sin(uTime*.64+aInstance.x*.13+aInstance.z*.08)+.32*sin(uTime*1.71+aInstance.z*.21);
 p.x+=aRotation.w*wind*max(p.y-.65,0.0)*.022*uWind;
 p.z+=aRotation.w*wind*max(p.y-.65,0.0)*.012*uWind;
 vWorld=rotateY(p*aInstance.w)+aInstance.xyz;
 vNormal=rotateY(normalize(uPoseMatrix*aNormal));
 vColor=aColor*aRotation.z;
 // Test the original material, before per-instance color variation.
 vEmission=max(max(aColor.r,max(aColor.g,aColor.b))-1.05,0.0);
 vLight=uLightVP*vec4(vWorld,1.0);
 gl_Position=uVP*vec4(vWorld,1.0);
}`;

export const sceneFrag = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vColor;
in float vEmission;
in vec4 vLight;
uniform vec3 uSun;
uniform vec3 uCamera;
// Samplers have their own precision; depth must survive the texture lookup.
uniform highp sampler2D uShadow;
uniform vec2 uShadowTexel;
uniform float uKind;
uniform float uTime;
uniform float uAtmosphere;
uniform mat4 uLightVP;
uniform vec3 uSunColor;
uniform vec3 uAmbientColor;
uniform vec3 uMistColor;
uniform float uLightStrength;
uniform float uShadowStrength;
uniform float uNight;
uniform float uCloud;
uniform float uRecovery;
uniform int uLampCount;
uniform vec4 uLamps[4];
uniform sampler2D uTracks;
uniform vec2 uTrackOrigin;
uniform float uTrackSpan;
uniform float uTrackTexel;
out vec4 color;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);
}
// Filter sub-pixel noise before sampling it. The texture is anchored to
// world space rather than the camera, including during frozen photo zoom.
float filteredNoise(vec2 p){
 float footprint=max(length(dFdx(p)),length(dFdy(p)));
 return mix(noise(p),.5,smoothstep(.28,1.15,footprint));
}
float snowRelief(vec2 p){
 return filteredNoise(p*.48)*.52+filteredNoise(p*1.8)*.31+filteredNoise(p*5.8)*.17;
}
float vein(vec2 p){
 // Warped cell boundaries form branching fractures rather than a tiled grid.
 vec2 q=p+vec2(noise(p*.41),noise(p*.37+13.0))*.72;
 vec2 cell=floor(q),f=fract(q);float first=9.0,second=9.0;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 offset=vec2(float(x),float(y)),id=cell+offset;
  vec2 point=offset+vec2(hash(id),hash(id+31.7))*.76+.12-f;
  float d=dot(point,point);
  if(d<first){second=first;first=d;}else second=min(second,d);
 }
 float edge=(sqrt(second)-sqrt(first));
 return 1.0-smoothstep(.012,.048,edge);
}
vec2 trackAt(vec2 uv){
 if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return vec2(0.0);
 return texture(uTracks,uv).rg;
}
float trackHeight(vec2 uv){vec2 t=trackAt(uv);return t.g*.085-t.r*.11;}
float shadow(vec3 n){
 vec3 p=vLight.xyz/vLight.w*.5+.5;
 if(p.x<0.001||p.x>0.999||p.y<0.001||p.y>0.999||p.z<0.0||p.z>1.0)return 1.0;
 float bias=max(.00043,.00165*(1.0-dot(n,uSun))),s=0.0,radius=mix(1.15,1.8,uCloud);
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
  float d=texture(uShadow,p.xy+vec2(float(x),float(y))*uShadowTexel*radius).r;
  s+=step(p.z-bias,d);
 }
 float edge=min(min(p.x,1.0-p.x),min(p.y,1.0-p.y));return mix(1.0,s/9.0,uShadowStrength*smoothstep(.002,.035,edge));
}
float visibilityAt(vec3 world){
 vec4 clip=uLightVP*vec4(world,1.0);vec3 p=clip.xyz/clip.w*.5+.5;
 if(p.x<0.001||p.x>0.999||p.y<0.001||p.y>0.999||p.z<0.0||p.z>1.0)return 1.0;
 return step(p.z-.0014,texture(uShadow,p.xy).r);
}
void main(){
 vec3 n=normalize(vNormal),base=vColor;
 float snowMaterial=smoothstep(.55,.79,max(vColor.r,max(vColor.g,vColor.b)));
 vec2 track=vec2(0.0);
 if(uKind<.5){
  vec2 tuv=(vWorld.xz-uTrackOrigin)/uTrackSpan;track=trackAt(tuv);
  float tx=(trackHeight(tuv+vec2(uTrackTexel,0.0))-trackHeight(tuv-vec2(uTrackTexel,0.0)))*.55/uTrackSpan/uTrackTexel;
  float tz=(trackHeight(tuv+vec2(0.0,uTrackTexel))-trackHeight(tuv-vec2(0.0,uTrackTexel)))*.55/uTrackSpan/uTrackTexel;
  n=normalize(n+vec3(-tx,0.0,-tz));
  vec2 p=vWorld.xz;
  float relief=snowRelief(p),macro=filteredNoise(p*.065),grain=filteredNoise(p*12.0);
  // Broad wind-packed ripples and irregular drifts, with fine crystals that
  // fade out instead of sparkling incoherently below the pixel footprint.
  float wind=sin(p.x*.86+p.y*3.3+filteredNoise(p*.23)*4.8);
  float wave=sin(p.x*.24+p.y*.38+filteredNoise(p*.09)*5.0);
  float softSnow=.90+relief*.13+macro*.055+wave*.009;
  base*=softSnow+(grain-.5)*.024;
  float gx=filteredNoise((p+vec2(.09,0.0))*1.8)-filteredNoise((p-vec2(.09,0.0))*1.8);
  float gz=filteredNoise((p+vec2(0.0,.09))*1.8)-filteredNoise((p-vec2(0.0,.09))*1.8);
  n=normalize(n+vec3(-gx*.20,0.0,-gz*.20)+vec3(.008,0.0,.030)*wind);
  float ice=smoothstep(.045,.135,vColor.b-vColor.r);
  float cracks=ice>.01?vein(p*.35)*ice*(1.0-smoothstep(.45,1.3,max(length(dFdx(p*.35)),length(dFdy(p*.35))))):0.0;
  base=mix(base,base*vec3(.89,1.015,1.07)+grain*.016,ice*.68);
  base=mix(base,base*vec3(.66,.77,.84),cracks*.37)+cracks*vec3(.012,.018,.024);
  float footprint=max(length(dFdx(p*15.0)),length(dFdy(p*15.0)));
  float crystal=smoothstep(.985,.999,hash(floor(p*15.0)))*(1.0-smoothstep(.18,.8,footprint));
  vec3 halfDir=normalize(uSun+normalize(uCamera-vWorld));
  base+=vec3(.12,.15,.18)*crystal*pow(max(dot(n,halfDir),0.0),12.0)*(1.0-uCloud*.8);
  base=mix(base,base*vec3(.66,.76,.85),track.r*.54);
  base=mix(base,vec3(.94,.96,.97),track.g*.66);
  base=mix(vColor,base,snowMaterial);
  n=normalize(mix(vNormal,n,snowMaterial));
 }
 if(vEmission>.0)base/=max(max(base.r,max(base.g,base.b)),1.0);
 float nl=max(dot(n,uSun),0.0),shade=shadow(n);
 // Sky and snow-bounce light preserve detail under branches and on shadowed
 // faces. Soft cloud banks modulate direct light only, not emissive windows.
 float skyFacing=.5+.5*n.y;
 vec3 ambient=uAmbientColor*(.66+.34*skyFacing);
 float cloudBank=noise(vWorld.xz*.033+vec2(uTime*.008,-uTime*.004));
 float direct=mix(1.0,.70+.30*smoothstep(.24,.77,cloudBank),uCloud);
 vec3 lit=base*(ambient+uSunColor*nl*shade*uLightStrength*direct);
 lit+=base*vec3(.065,.060,.055)*max(-n.y,0.0);
 if(uKind<.5){
  vec3 h=normalize(uSun+normalize(uCamera-vWorld));
  float ice=smoothstep(.045,.135,vColor.b-vColor.r);
  float spec=pow(max(dot(n,h),0.0),mix(18.0,68.0,ice));
  float grazing=pow(1.0-max(dot(n,normalize(uCamera-vWorld)),0.0),3.0);
  lit+=uSunColor*mix(.025,.085,ice)*spec*shade*(1.0-uCloud*.7)*snowMaterial;
  lit+=base*uAmbientColor*grazing*mix(.028,.066,ice)*snowMaterial;
  lit*=mix(.92+filteredNoise(vWorld.xz*.7+vWorld.y*.6)*.12,1.0,snowMaterial);
 }
 if(uKind>.5&&uKind<1.5){
  float detail=filteredNoise(vWorld.xz*6.0+vWorld.y*vec2(2.1,3.7));
  float strata=filteredNoise(vWorld.xz*.8+vec2(vWorld.y*1.8,vWorld.y*.35));
  lit*=.94+detail*.07+strata*.06;
 }
 // Four bounded local lights turn windows and trail lanterns into warm pools.
 // Their height and normal term keep vertical faces and snow responding differently.
 for(int i=0;i<4;i++){
  if(i>=uLampCount)break;
  vec3 toLamp=uLamps[i].xyz-vWorld;
  float strength=uLamps[i].w,distance=length(toLamp),radius=6.0+strength*1.8;
  float falloff=pow(max(1.0-distance/radius,0.0),2.0);
  float diffuse=max(dot(n,toLamp/max(distance,.01)),0.0);
  lit+=base*vec3(1.0,.50,.18)*falloff*(.18+diffuse*.82)*strength*(.12+.88*uNight);
 }
 if(uKind>1.5&&uKind<2.5){
  float rim=pow(1.0-max(dot(n,normalize(uCamera-vWorld)),0.0),2.0);
  lit+=base*(.035+.12*uNight)+vec3(.30,.52,.72)*rim*(.035+.10*uNight);
  // A gentle recovery wash preserves the rider silhouette; never blink it away.
  lit=mix(lit,lit+vec3(.28,.40,.45),uRecovery*(.12+rim*.18));
 }
 float distance=length((vWorld-uCamera).xz);
 float haze=smoothstep(32.0,145.0,distance)*(.20+.30*uCloud);
 if(uKind>2.5)haze=max(haze,1.0-exp(-max(0.0,distance-70.0)*(.00155+.0028*uCloud)));
 lit=mix(lit,uMistColor,haze);
 if(uAtmosphere>.05&&uKind<2.5){
  vec3 ray=normalize(uCamera-vWorld),scatter=vec3(0.0);
  float extinction=0.0,jitter=hash(floor(vWorld.xz*7.0))*.65;
  float bank=.35+.65*noise(vWorld.xz*.043+vec2(uTime*.018,-uTime*.009));
  for(int i=0;i<6;i++){
   float t=(float(i)+.5+jitter)*1.65;
   float density=exp(-t*.17)*(.008+.007*bank)*uAtmosphere;
   float vis=visibilityAt(vWorld+ray*t);
   vec3 fogColor=mix(uMistColor,uSunColor*(.72+.12*uNight),vis*(.28+.20*uLightStrength));
   scatter+=fogColor*density;extinction+=density;
  }
  lit=lit*(1.0-extinction)+scatter;
 }
 if(vEmission>.0){
  vec3 lamp=pow(base,vec3(.82));
  lit+=lamp*(.66+vEmission*.75)*(.50+.50*uNight);
 }
 // A shoulder preserves the color of bright windows and the texture of white snow.
 lit=lit/(1.0+max(lit-vec3(.78),vec3(0.0))*.88);
 color=vec4(lit,clamp(vEmission*.85,0.0,1.0));
}`;

export const depthFrag = `#version 300 es
precision highp float;
void main(){}`;

export const pointsVert = `#version 300 es
precision highp float;
layout(location=0) in vec4 aPosition;
layout(location=1) in vec4 aColor;
uniform mat4 uVP;
uniform float uPixelScale;
out vec4 vColor;
out float vSoft;
void main(){
 gl_Position=uVP*vec4(aPosition.xyz,1.0);
 gl_PointSize=clamp(aPosition.w*uPixelScale/max(gl_Position.w,.1),1.0,15.0);
 vColor=aColor;vSoft=smoothstep(.09,.20,aPosition.w);
}`;

export const pointsFrag = `#version 300 es
precision highp float;
in vec4 vColor;
in float vSoft;
out vec4 color;
void main(){
 vec2 p=abs(gl_PointCoord-.5);
 float d0=length(p)*2.0;
 if(vSoft<.5){
  if(d0>1.0)discard;
  color=vec4(vColor.rgb,vColor.a*(1.0-smoothstep(.38,1.0,d0)));
 }else{
  float d=length(p)*2.0;
  float a=exp(-d*d*3.8)*(1.0-smoothstep(.68,1.0,d));
  color=vec4(vColor.rgb,vColor.a*a);
 }
}`;

export const screenVert = `#version 300 es
precision highp float;
out vec2 vUV;
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 vUV=p;gl_Position=vec4(p*2.0-1.0,0.0,1.0);
}`;

export const skyFrag = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 color;
uniform vec3 uHorizon;
uniform vec3 uSkyColor;
uniform vec3 uSunColor;
uniform vec3 uSun;
uniform vec3 uForward;
uniform vec3 uUp;
uniform vec2 uFrustum;
uniform float uNight;
uniform float uCloud;
uniform float uTime;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
 vec2 uv=vUV*2.0-1.0;
 vec3 ray=normalize(uForward+vec3(uv.x*uFrustum.x,0,0)+uUp*uv.y*uFrustum.y);
 float altitude=max(ray.y,0.0),gradient=smoothstep(.035,.65,altitude);
 vec3 zenith=mix(uSkyColor*vec3(.66,.83,1.02),uSkyColor*vec3(.20,.31,.51),uNight);
 vec3 sky=mix(uHorizon,zenith,gradient);
 float alignment=max(dot(ray,uSun),0.0);
 sky+=uSunColor*pow(alignment,12.0)*(.14-.10*uNight)*(1.0-uCloud*.8);
 // A quiet, stationary star field follows view direction, never screen pixels.
 vec2 starUV=vec2(atan(ray.x,-ray.z),asin(clamp(ray.y,-1.0,1.0)))*115.0;
 vec2 cell=floor(starUV),offset=fract(starUV)-.5;
 float star=hash(cell),radius=.035+hash(cell+7.0)*.045;
 float aa=max(fwidth(starUV.x),fwidth(starUV.y));
 float glint=(1.0-smoothstep(radius,radius+aa,length(offset)))*step(.989,star);
 sky+=vec3(.65,.77,1.0)*glint*uNight*smoothstep(.05,.23,altitude)*(1.0-uCloud);
 // Thin high clouds drift with simulation time and freeze in Photo Studio.
 vec2 cloudUV=ray.xz/max(.12,altitude)*1.1+vec2(uTime*.0015,0.0);
 float wisps=noise(cloudUV*1.7)*.58+noise(cloudUV*4.3)*.28+noise(cloudUV*10.0)*.14;
 float cloud=smoothstep(.52-uCloud*.17,.78, wisps)*smoothstep(.015,.16,altitude)*(.18+uCloud*.65);
 sky=mix(sky,mix(uHorizon,uSunColor,.17*(1.0-uNight)),cloud);
 sky=sky/(1.0+max(sky-vec3(.78),vec3(0.0))*.88);
 color=vec4(sky,0.0);
}`;

export const screenFrag = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 color;
uniform sampler2D uScene;
uniform highp sampler2D uDepth;
uniform sampler2D uBloom;
uniform vec2 uSize;
uniform float uFX;
uniform float uLens;
uniform float uDOF;
uniform float uFocus;
uniform float uExposure;
uniform float uNight;
uniform float uFlare;
uniform vec2 uLightUV;
uniform vec3 uLightTint;
uniform vec3 uGrade;
uniform float uSaturation;
uniform vec3 uDepthRange;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec2 snapUV(vec2 uv){return (floor(uv*uSize)+.5)/uSize;}
vec3 scene(vec2 uv){return texture(uScene,clamp(uv,vec2(0.0),vec2(1.0))).rgb;}
float dep(vec2 uv){return texture(uDepth,snapUV(uv)).r;}
float viewDepth(float d){
 float n=uDepthRange.x,f=uDepthRange.y;
 return uDepthRange.z>.5?(2.0*n*f)/(f+n-(d*2.0-1.0)*(f-n)):mix(n,f,d);
}
float aperture(vec2 p){
 p=abs(p);
 return max(p.y,dot(p,vec2(.866025,.5)));
}
void main(){
 vec2 uv=vUV,px=1.0/uSize,depthUV=snapUV(uv);
 vec3 c=scene(uv);
 float d=dep(depthUV);
 // Perspective depth loses precision far away. Fade contact shading before
 // distant slopes quantize into stripes or inherit a screen-space grid.
 float contactFade=uDepthRange.z>.5?1.0-smoothstep(55.0,105.0,viewDepth(d)):1.0;
 if(uFX>.1&&d<.9999&&contactFade>.001){
  float ao=0.0;
  for(int i=0;i<8;i++){
   float a=float(i)*.785398;
   // Integer offsets around the depth texel center avoid an output-pixel
   // phase pattern when the internal render target is scaled to the screen.
   vec2 q=round(vec2(cos(a),sin(a))*(i%2==0?3.0:4.5))*px;
   float dz=viewDepth(d)-viewDepth(dep(depthUV+q));
   ao+=smoothstep(.045,.40,dz)*(1.0-smoothstep(1.4,4.0,dz));
  }
  c*=1.0-ao*.031*uFX*contactFade;
 }
 vec2 offCenter=vUV-vec2(.5,.64);
 float peripheral=smoothstep(.32,.72,length(offCenter*vec2(.9,1.0)));
 if(uDOF>.01&&d<.9999){
  float defocus=smoothstep(4.5,19.0,abs(viewDepth(d)-viewDepth(uFocus)))*peripheral*uDOF;
  if(defocus>.015){
   vec3 b=c*2.0;float w=2.0;
   for(int i=0;i<8;i++){
    float a=float(i)*.785398;
    vec2 q=vec2(cos(a),sin(a))*px*(1.7+3.6*defocus);
    float weight=exp(-abs(viewDepth(dep(depthUV+q))-viewDepth(d))*2.5);
    b+=scene(uv+q)*weight;w+=weight;
   }
   c=mix(c,b/w,defocus*.56);
  }
 }
 if(uFX>.1){
  vec3 bloom=texture(uBloom,vUV).rgb;
  c+=bloom*(.17+.19*uLens+.10*uNight);
  vec2 aspect=vec2(uSize.x/uSize.y,1.0);
  vec2 light=(vUV-uLightUV)*aspect;
  vec2 axis=(vec2(.5)-uLightUV);
  float veil=exp(-dot(light,light)*3.8)*.040;
  float streak=exp(-abs(light.y)*110.0-abs(light.x)*3.5)*.010;
  float ghost1=aperture((vUV-(vec2(.5)+axis*.37))*aspect);
  float ghost2=aperture((vUV-(vec2(.5)-axis*.20))*aspect);
  float ghosts=(1.0-smoothstep(.055,.11,ghost1))*.004
             +(1.0-smoothstep(.018,.045,abs(ghost2-.10)))*.0025;
  c+=uLightTint*(veil+streak+ghosts)*uFlare*uLens;
  float luminance=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(luminance),c,uSaturation);
  c*=uGrade;
  // Subtle cool shadow separation leaves warm emissive highlights intact.
  float shadows=1.0-smoothstep(.12,.67,luminance);
  c*=mix(vec3(1.0),vec3(.94,1.005,1.045),shadows*(.30+.35*uNight));
  c=(c-.5)*(1.025+.015*uNight)+.5;
  float vignette=1.0-smoothstep(.30,.79,length((vUV-.5)*vec2(.93,1.0)))*(.13+.045*uNight);
  c*=vignette;
  c+=(hash(floor(vUV*uSize))-.5)*.002;
 }
 c*=exp2(uExposure);
 color=vec4(clamp(c,0.0,1.0),1.0);
}`;

export const bloomFrag = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uDir;
uniform float uExtract;
uniform float uNight;
vec3 sampleGlow(vec2 uv){
 vec4 source=texture(uSource,uv);
 if(uExtract<.5)return source.rgb;
 float l=dot(source.rgb,vec3(.2126,.7152,.0722));
 float threshold=mix(.79,.67,uNight);
 float highlight=smoothstep(threshold,.99,l);
 float emission=source.a*.95;
 return source.rgb*max(highlight*.45,emission);
}
void main(){
 vec3 c=sampleGlow(vUV)*.227027;
 c+=(sampleGlow(vUV+uDir*1.384615)+sampleGlow(vUV-uDir*1.384615))*.316216;
 c+=(sampleGlow(vUV+uDir*3.230769)+sampleGlow(vUV-uDir*3.230769))*.070270;
 color=vec4(c,0.0);
}`;
