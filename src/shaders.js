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
uniform sampler2D uShadow;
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
float vein(vec2 p){
 vec2 q=p+vec2(noise(p*.61),noise(p*.47+13.0))*.54;
 float a=abs(fract(q.x+q.y*.42)-.5),b=abs(fract(q.y-q.x*.21)-.5);
 return 1.0-smoothstep(.009,.043,min(a,b));
}
vec2 trackAt(vec2 uv){
 if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return vec2(0.0);
 return texture(uTracks,uv).rg;
}
float trackHeight(vec2 uv){vec2 t=trackAt(uv);return t.g*.085-t.r*.11;}
float shadow(vec3 n){
 vec3 p=vLight.xyz/vLight.w*.5+.5;
 if(p.x<0.001||p.x>0.999||p.y<0.001||p.y>0.999||p.z<0.0||p.z>1.0)return 1.0;
 float bias=max(.00045,.0019*(1.0-dot(n,uSun))),s=0.0;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
  float d=texture(uShadow,p.xy+vec2(float(x),float(y))*uShadowTexel).r;
  s+=step(p.z-bias,d);
 }
 return mix(1.0,s/9.0,uShadowStrength);
}
float visibilityAt(vec3 world){
 vec4 clip=uLightVP*vec4(world,1.0);vec3 p=clip.xyz/clip.w*.5+.5;
 if(p.x<0.001||p.x>0.999||p.y<0.001||p.y>0.999||p.z<0.0||p.z>1.0)return 1.0;
 return step(p.z-.0014,texture(uShadow,p.xy).r);
}
void main(){
 vec3 n=normalize(vNormal),base=vColor;
 vec2 track=vec2(0.0);
 if(uKind<.5){
  vec2 tuv=(vWorld.xz-uTrackOrigin)/uTrackSpan;track=trackAt(tuv);
  float tx=(trackHeight(tuv+vec2(uTrackTexel,0.0))-trackHeight(tuv-vec2(uTrackTexel,0.0)))*.55/uTrackSpan/uTrackTexel;
  float tz=(trackHeight(tuv+vec2(0.0,uTrackTexel))-trackHeight(tuv-vec2(0.0,uTrackTexel)))*.55/uTrackSpan/uTrackTexel;
  n=normalize(n+vec3(-tx,0.0,-tz));
  float grain=hash(floor(vWorld.xz*9.0)),fine=hash(floor(vWorld.xz*22.0));
  base*=.978+grain*.044;
  float crystalline=step(.994,fine)*(.30+.70*pow(max(dot(n,normalize(uSun+normalize(uCamera-vWorld))),0.0),9.0));
  base+=vec3(.13,.15,.17)*crystalline*(1.0-uCloud*.6);
  float powder=noise(vWorld.xz*.39)*.63+noise(vWorld.xz*1.52)*.25+noise(vWorld.xz*5.1)*.12;
  base*=.93+powder*.13;
  float ripples=sin(vWorld.x*.85+vWorld.z*3.7+noise(vWorld.xz*.29)*4.7);
  base+=powder*pow(max(ripples,0.0),3.0)*.018;
  base+=sin(vWorld.x*.42+vWorld.z*.82)*sin(vWorld.z*.43)*.017;
  base+=sin(vWorld.x*1.3+vWorld.z*4.4+sin(vWorld.x*.38)*3.0)*.007;
  base+=sin(vWorld.x*.24+sin(vWorld.z*.12)*1.8)*sin(vWorld.z*.29+vWorld.x*.06)*.014;
  float ice=smoothstep(.028,.09,vColor.b-vColor.r),cracks=vein(vWorld.xz*.63)*ice;
  base=mix(base,base*vec3(.95,1.01,1.035)+.018*grain,ice*.50);
  base=mix(base,base*vec3(.64,.80,.89),cracks*.32)+cracks*vec3(.016,.020,.022);
  base=mix(base,base*vec3(.66,.76,.85),track.r*.54);
  base=mix(base,vec3(.94,.94,.91),track.g*.72);
 }
 if(vEmission>.0)base/=max(max(base.r,max(base.g,base.b)),1.0);
 float nl=max(dot(n,uSun),0.0),shade=shadow(n);
 vec3 ambient=uAmbientColor*(.70+.30*max(n.y,0.0));
 vec3 lit=base*(ambient+uSunColor*nl*shade*uLightStrength);
 lit+=base*vec3(.065,.060,.055)*max(-n.y,0.0);
 if(uKind<.5){
  vec3 h=normalize(uSun+normalize(uCamera-vWorld));
  float spec=pow(max(dot(n,h),0.0),32.0);
  lit+=uSunColor*.028*spec*shade*(1.0-uCloud*.5);
 }
 if(uKind>.5&&uKind<1.5){
  float detail=hash(floor(vWorld.xz*9.0)+floor(vWorld.y*9.0));
  lit*=.96+detail*.08;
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
 if(uKind>1.5){
  float rim=pow(1.0-max(dot(n,normalize(uCamera-vWorld)),0.0),2.0);
  lit+=base*(.035+.12*uNight)+vec3(.30,.52,.72)*rim*(.035+.10*uNight);
  // A gentle recovery wash preserves the rider silhouette; never blink it away.
  lit=mix(lit,lit+vec3(.28,.40,.45),uRecovery*(.12+rim*.18));
 }
 float distance=length((vWorld-uCamera).xz);
 float haze=smoothstep(27.0,105.0,distance)*(.19+.08*uCloud);
 lit=mix(lit,uMistColor,haze);
 if(uAtmosphere>.05){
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
 gl_PointSize=clamp(aPosition.w*uPixelScale,1.0,15.0);
 vColor=aColor;vSoft=smoothstep(.09,.20,aPosition.w);
}`;

export const pointsFrag = `#version 300 es
precision highp float;
in vec4 vColor;
in float vSoft;
out vec4 color;
void main(){
 vec2 p=abs(gl_PointCoord-.5);
 float edge=max(p.x,p.y);
 if(vSoft<.5){
  if(edge>.49||p.x+p.y>.79)discard;
  color=vec4(vColor.rgb,vColor.a*(1.0-smoothstep(.27,.5,edge)));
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

export const screenFrag = `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 color;
uniform sampler2D uScene;
uniform sampler2D uDepth;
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
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec2 snapUV(vec2 uv){return (floor(uv*uSize)+.5)/uSize;}
vec3 scene(vec2 uv){return texture(uScene,snapUV(uv)).rgb;}
float dep(vec2 uv){return texture(uDepth,snapUV(uv)).r;}
float aperture(vec2 p){
 p=abs(p);
 return max(p.y,dot(p,vec2(.866025,.5)));
}
void main(){
 vec2 uv=snapUV(vUV),px=1.0/uSize;
 vec3 c=scene(uv);
 float d=dep(uv);
 if(uFX>.1&&d<.9999){
  float ao=0.0;
  for(int i=0;i<8;i++){
   float a=float(i)*.785398;
   vec2 q=vec2(cos(a),sin(a))*px*(i%2==0?2.5:4.5);
   float dz=(d-dep(uv+q))*180.0;
   ao+=smoothstep(.045,.40,dz)*(1.0-smoothstep(1.4,4.0,dz));
  }
  c*=1.0-ao*.031*uFX;
 }
 vec2 offCenter=vUV-vec2(.5,.64);
 float peripheral=smoothstep(.32,.72,length(offCenter*vec2(.9,1.0)));
 if(uDOF>.01&&d<.9999){
  float defocus=smoothstep(4.5,19.0,abs(d-uFocus)*180.0)*peripheral*uDOF;
  if(defocus>.015){
   vec3 b=c*2.0;float w=2.0;
   for(int i=0;i<8;i++){
    float a=float(i)*.785398;
    vec2 q=vec2(cos(a),sin(a))*px*(1.7+3.6*defocus);
    float weight=exp(-abs(dep(uv+q)-d)*450.0);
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
  c+=(hash(floor(vUV*uSize))-.5)*.004;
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
