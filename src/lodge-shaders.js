// All shading is evaluated in the same metre-scale room as the walker.
export const houseVert=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in float material;
layout(location=5) in vec2 lightUV;
uniform mat4 uVP;
uniform vec3 uBase;
uniform mat3 uTransform;
uniform bool uRider;
out vec3 vP,vN,vColor,vLocal;
out vec2 vLightUV;
flat out int vM;
void main(){
 vP=uBase+uTransform*position;
 // The pose basis is orthogonal, but the limb length changes at joints.
 vec3 scale2=vec3(dot(uTransform[0],uTransform[0]),dot(uTransform[1],uTransform[1]),dot(uTransform[2],uTransform[2]));
 vN=uTransform*(normal/max(scale2,vec3(.0001)));
 vLocal=position;
 vLightUV=lightUV;
 vColor=color;
 vM=uRider?17:int(material+.5);
 gl_Position=uVP*vec4(vP,1.);
}`;
export const depthFrag=`#version 300 es
precision highp float;
void main(){}`;
export const houseFrag=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vP,vN,vColor,vLocal;
in vec2 vLightUV;
uniform highp sampler2D uLightmap;
uniform bool uBaked;
uniform vec4 uHearth;
flat in int vM;
uniform vec3 uEye;
uniform vec4 uWeather;
uniform float uTime,uFire;
uniform vec4 uLamp[24];
uniform int uCount;
uniform vec3 uFoot;
uniform sampler2D uWood,uFloor,uRock,uHide,uTartan,uBrick,uSnow;
uniform sampler2DShadow uShadow;
uniform mat4 uLight;
out vec4 fragColor;

float square(float v){return v*v;}
float shadow(vec3 p){
 vec4 q=uLight*vec4(p,1.);
 vec3 s=q.xyz/q.w*.5+.5;
 if(min(s.x,s.y)<=.001||max(s.x,s.y)>.999)return 1.;
 s.z-=.0017;
 vec2 k=vec2(.00162,.00079);
 return .2*(texture(uShadow,s)+texture(uShadow,s+vec3(k,0.))+texture(uShadow,s-vec3(k,0.))
    +texture(uShadow,s+vec3(k.y,-k.x,0.))+texture(uShadow,s+vec3(-k.y,k.x,0.)));
}
// Indigo rosettes, faded madder and nested vine borders on a worn rug.
float motif(vec2 p,float n){
 float radius=length(p),angle=atan(p.y,p.x+.000001);
 return radius-.041*cos(n*angle);
}
vec3 weave(vec2 p){
 vec2 a=abs(p/vec2(2.82,2.457));
 float border=min(1.-a.x,1.-a.y);
 vec3 red=vec3(.431,.171,.129),blue=vec3(.179,.205,.201),flax=vec3(.684,.493,.343);
 vec2 cell=p*vec2(1.59,1.824);
 vec2 tile=fract(cell+.5)-.5;
 float d=motif(tile,8.),fine=motif(fract(cell*2.)-.5,4.);
 vec3 c=mix(red,blue,.42*smoothstep(.245,.291,d));
 c=mix(c,blue,(1.-smoothstep(.17,.23,d)));
 c=mix(c,flax,.63*(1.-smoothstep(.014,.029,abs(d-.16))));
 c=mix(c,flax,.57*(1.-smoothstep(.008,.036,abs(fine-.194))));
 c=mix(c,flax,.49*(1.-smoothstep(.02,.07,length(tile))));
 float center=motif(p*vec2(.76,.89),12.);
 if(center<1.06)c=mix(blue,c,.30+.16*sin(46.*center));
 if(abs(center-1.09)<.025||abs(center-1.19)<.021)c=flax*.79;
 if(border<.173){
  float rep=fract((a.y>a.x?p.x:p.y)*3.5)-.5;
  c=mix(blue,red,step(.37,abs(rep))*.77);
  if(abs(border-.094-.02*cos(rep*6.28))<.009||motif(vec2(rep,(border-.09)*6.),6.)<.156)c=flax*.83;
  if(abs(border-.152)<.007||abs(border-.036)<.009||abs(border-.018)<.004)c=flax;
 }
 return mix(c,vec3(.43,.24,.189),.16+.11*cos(p.x*6.)*sin(p.y*7.));
}
vec3 coat(vec3 c){
 vec3 x=max(c-.004,vec3(0.));
 return pow(clamp(x*(2.04*x+.076)/(x*(1.94*x+.597)+.133),.0,1.),vec3(.4545));
}
void main(){
 vec3 n=normalize(vN),a=abs(n),p=vP,c=vColor;
 float distToEye=length(uEye-p);
 vec3 view=(uEye-p)/max(distToEye,.001);
 if(vM==11||vM==12){
  fragColor=vec4(min(c*(vM==11?1.29:1.05),vec3(1.)),vM==11?.97:.57);return;
 }
 bool side=a.x>a.z;
 vec2 wall=vec2(side?p.z:p.x,-p.y);
 vec2 st=a.y>max(a.x,a.z)?p.xz:wall;
 vec2 uv=st;
 vec3 tex=vec3(.495,.5,.5);
 float bump=.51,rough=.81,polish=.04;
 if(vM==1||vM==2){
  uv=(vM==1?st.yx:st)*vec2(.78,.38)+fract(vColor.rg*13.6);
  tex=texture(uWood,uv).rgb;rough=.58;polish=.072;bump=.51;
 }else if(vM==3){
  uv=p.xz*vec2(.412,.343);tex=texture(uFloor,uv).rgb;rough=.48;polish=.091;bump=.62;
 }else if(vM==4){
  uv=st*.807;tex=texture(uRock,uv).rgb;bump=1.27;
 }else if(vM==5){
  uv=st*1.85;tex=texture(uHide,uv).rgb;rough=.39;polish=.165;
 }else if(vM==6){
  uv=st*1.18;tex=texture(uTartan,uv).rgb;c*=.5+1.02*tex.r;bump=.38;
 }else if(vM==7){
  uv=st*.294;tex=texture(uBrick,uv).rgb;bump=.95;
 }else if(vM==8){
  uv=st*.23;tex=texture(uSnow,uv).rgb;bump=.57;
 }else if(vM==9){
  uv=st*1.56;c=weave(p.xz+vec2(0.,.52));tex=texture(uHide,uv).rgb;bump=.29;
 }else if(vM==10||vM==16){
  rough=.28;polish=vM==10?.66:.26;
  uv=st*1.67;tex=texture(uHide,uv).rgb;bump=.088;
 }else if(vM==18){
  uv=st*vec2(6.,2.3);tex=texture(uHide,uv).rgb;
  float band=sin(p.x*56.+p.z*6.+sin(p.y*9.)*2.);
  if(p.x>1.51&&p.y>.516&&p.z<-2.68)c*=1.-.41*smoothstep(.57,.995,band);
  bump=.71;
 }else if(vM==19){
  vec2 glass=vec2(p.x*4.1,p.y*6.7);
  float edge=pow(abs(sin(glass.x))*.67+abs(cos(glass.y))*.33,4.);
  c=vec3(.832,.513,.286)*(.54+.36*edge);
  c*=.73+.20*sin(p.x*31.+sin(p.y*7.));
  c+=vec3(.68,.42,.227)*smoothstep(.331,.85,p.y);
  fragColor=vec4(c,.295*edge);return;
 }else if(vM==20){
  float needles=texture(uWood,st*.654).x;
  float cap=smoothstep(.445,.76,n.y+needles*.29-.121);
  c=mix(c,vec3(.71,.839,.941),cap)*(.77+.37*needles);
  uv=st*.367;tex=texture(uRock,uv).rgb;bump=.82;
 }else if(vM==14||vM==17){
  if(vM==17){
   uv=(vLocal.xy+vLocal.z*vec2(.64,.22))*2.72;
   tex=texture(uTartan,uv).rgb;tex.r=mix(.5,tex.r,.067);bump=.084;rough=.61;polish=.073;
  }else{
   uv=st*3.1;tex=texture(uTartan,uv).rgb;tex.r=mix(.5,tex.r,.22);bump=.321;
  }
 }else if(vM==15){
  uv=p.xz*vec2(.17,.82)+vec2(-.047,.025)*uTime;
  tex=texture(uRock,uv).rgb;polish=.76;rough=.25;
 }
 // Cotangent frame for the selected grain orientation. The packed maps
 // contain albedo in R and tangent-space normal XY in G and B.
 vec3 dx=dFdx(p),dy=dFdy(p);
 vec2 du=dFdx(uv),dv=dFdy(uv);
 vec3 q=cross(dy,n),r=cross(n,dx);
 vec3 t=q*du.x+r*dv.x,b=q*du.y+r*dv.y;
 float inv=inversesqrt(max(1.e-12,max(dot(t,t),dot(b,b))));
 n=normalize(n+((tex.g-.5)*t+(.5-tex.b)*b)*inv*bump*2.);
 c*=clamp(.99+(tex.r-.494)*1.79,.246,1.61);
 c*=c;
 float day=uWeather.x;
 vec3 sky=mix(vec3(.096,.17,.385),vec3(.74,.881,1.14),day);
 vec3 warm=vec3(1.,.55,.288),ember=vec3(1.,.322,.083);
 float outdoors=smoothstep(6.49,6.93,abs(p.x));
 outdoors=max(outdoors,smoothstep(4.63,5.04,abs(p.z)));
 if(vM==8||vM==15||vM==20)outdoors=1.;
 float sun=dot(n,normalize(vec3(-.32,.85,.49)));
 float visibility=shadow(p+.027*n);
 vec3 ambient=vec3(.162,.092,.068)+vec3(.051,.052,.054)*max(n.y,0.);
 vec3 light,spec=vec3(0.);
 if(uBaked){
  // Linear irradiance is stored per emitter group. The last channel
  // measures how much of the nearby hemisphere is unobstructed.
  vec4 map=texture(uLightmap,vLightUV);
  vec3 energy=map.rgb*map.rgb*vec3(6.,12.,1.);
  float access=max(0.,(map.a*255.-1.)/254.);
  float contact=mix(.115,1.,access);
  vec3 fixture=warm*energy.r;
  vec3 fire=ember*energy.g*uFire;
  // Keep relief from the fine normal maps as well as view-dependent
  // reflections. The large-scale diffuse lobes are already in the bake.
  vec3 key=normalize(vec3(0.,2.954,-.506)-p);
  vec3 grate=normalize(uHearth.xyz-p);
  vec3 detail=n-normalize(vN);
  float keyGrain=clamp(dot(key,detail),-.43,.39);
  float fireGrain=clamp(dot(grate,detail),-.43,.39);
  vec3 fill=ambient*contact+sky*(.022*contact+.73*energy.b);
  fill=mix(fill,sky*(.36+.39*max(n.y,0.)+.38*max(sun,0.))*contact,outdoors);
  light=fill*(.544+.456*visibility);
  light+=(fixture*(1.07+keyGrain)+fire*(1.04+fireGrain))*(.32+.68*visibility);
  float power=mix(136.,7.,rough);
  float lampGlint=pow(max(0.,dot(normalize(key+view),n)),power);
  float fireGlint=pow(max(0.,dot(normalize(grate+view),n)),power);
  spec=(fixture*lampGlint+fire*fireGlint)*polish*visibility;
 }else{
  // Riders, the tabby, the gear rack contents and exterior can move or
  // change. Evaluate their lighting at their actual world positions.
  float glass=exp(-.35*max(0.,6.6-abs(p.x)))*smoothstep(-3.8,0.,p.z);
  glass+=exp(-.62*max(0.,4.6+p.z))*smoothstep(2.6,5.2,abs(p.x));
  ambient+=sky*(.024+.21*glass)*(.51+.48*abs(n.x));
  ambient=mix(ambient,sky*(.36+.39*max(n.y,0.)+.38*max(sun,0.)),outdoors);
  light=ambient*(.544+.456*visibility);
  for(int i=-1;i<24;i++){
   if(i>=uCount)break;
   vec4 L=i<0?uHearth:uLamp[i];
   vec3 d=L.xyz-p;float d2=dot(d,d);
   if(d2>37.)continue;
   vec3 l=d*inversesqrt(d2+.0001);
   float facing=dot(n,l);
   vec3 radiance=(i<0?ember*uFire:warm)*L.w/(.38+d2);
   radiance*=1.-smoothstep(19.,37.,d2);
   if(i<0)radiance*=smoothstep(-4.52,-3.41,p.z)*(.19+.81*smoothstep(-.76,.17,l.z*-1.));
   float vis=mix(.32,1.,visibility);
   light+=radiance*vis*(max(facing,0.)+.119);
   float h=max(0.,dot(normalize(l+view),n));
   spec+=radiance*max(facing,0.)*pow(h,mix(136.,7.,rough))*polish*vis;
  }
 }
 float contact=length((p.xz-uFoot.xz)*vec2(1.28,1.));
 float foot=mix(1.,.33+.67*smoothstep(.045,.637,contact),1.-smoothstep(.06,.219,p.y));
 vec3 diffuse=c*light;
 if(vM==10)spec*=vec3(1.44,.891,.363);
 float rim=square(1.-max(.0,dot(n,view)));
 spec+=sky*(polish*.27*rim)*(.26+.54*step(.01,n.y));
 vec3 linear=(diffuse+spec)*foot;
 if(vM==18)linear+=vec3(.118,.062,.027)*rim;
 if(vM==5){
  // A broad amber reflection rolls over the leather as the camera turns.
  vec3 reflected=reflect(-view,n);
  float highlight=pow(max(0.,dot(reflected,normalize(vec3(0.,2.88,-.52)-p))),11.);
  linear=linear*vec3(.867,.91,.95)+warm*highlight*.121+vec3(.048,.029,.022)*rim;
 }
 if(vM==4&&p.z<-3.45&&abs(p.x)<1.74){
  vec2 d=vec2(p.x,p.y-.78);
  float spill=exp(-.78*dot(d,d))*smoothstep(-4.2,-3.6,p.z);
  linear+=c*vec3(1.43,.564,.128)*spill*uFire;
 }
 if(vM==14||vM==17)linear+=warm*rim*.025;
 if(vM==15){
  // Cross currents break the blue sky reflection into short glints.
  vec3 wave=texture(uSnow,p.zx*vec2(.62,.21)+vec2(-.016,.031)*uTime).rgb;
  float ripple=clamp(.43+1.65*(wave.g-.5)+1.26*(tex.b-.5)+.53*(wave.r-.5),0.,1.);
  float bank=smoothstep(1.11,1.57,abs(p.z-9.69)+.33*(wave.r-.49));
  linear=mix(linear*.78+sky*(.03+.29*ripple*ripple),sky*.543,bank);
  float shimmer=exp(-6.*square(abs(p.x)-1.27+.113*(tex.r-.5)))*ripple;
  linear+=warm*.28*shimmer;
 }
 if(vM==8)linear*=.838;
 if(vM==13)linear*=.657;
 if(vM==17){
  linear=linear*1.154+c*vec3(.168,.141,.121)+vec3(.121,.071,.045)*rim;
 }
 float fog=smoothstep(8.,38.,distToEye)*outdoors;
 linear=mix(linear,sky*.52,fog*.79);
 vec3 rgb=coat(linear*.815);
 rgb=mix(vec3(dot(rgb,vec3(.265,.66,.075))),rgb,.899);
 fragColor=vec4(rgb,smoothstep(1.06,2.82,max(max(linear.r,linear.g),linear.b))*.52);
}`;
export const fleckVert=`#version 300 es
precision highp float;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 site;
layout(location=2) in vec4 style;
uniform mat4 uVP;
uniform vec3 uRight,uUp;
out vec2 v;
flat out vec3 kind;
void main(){
 vec3 q=site.xyz;
 if(style.y==2.)q+=vec3(corner.x*site.w,corner.y*style.x,0.);
 else q+=uRight*corner.x*site.w+uUp*corner.y*style.x;
 v=corner;
 kind=style.yzw;
 gl_Position=uVP*vec4(q,1.);
}`;
export const fleckFrag=`#version 300 es
precision highp float;
in vec2 v;
flat in vec3 kind;
out vec4 fragColor;
uniform highp sampler3D uNoise;
uniform float uTime;
float noise(vec3 p){return texture(uNoise,p/32.).r;}
void main(){
 float r=dot(v,v),a=kind.y;
 vec3 tint=vec3(1.,.514,.167);
 float hot=.62;
 if(kind.x<.5){
  a*=exp(-r*6.5)*.61+exp(-r*42.)*.29;
  hot=.0;
 }else if(kind.x<1.5){
  a*=1.-smoothstep(.04,1.,r);tint=vec3(.89,.944,1.);hot=0.;
 }else if(kind.x<2.5){
  float t=uTime*2.93,y=v.y*.5+.5;
  vec3 q=vec3(v.x*4.47,y*2.77-t,kind.z*4.8);
  q.x+=(noise(q*.67+vec3(0.,0.,t*.25))-.5)*(2.2+y*2.);
  float f=.55*noise(q)+.294*noise(q*2.47+vec3(5.,.67*t,2.))+.159*noise(q*5.24);
  float field=f*1.37-.333-.72*y-.251*abs(v.x)+.151*cos(q.x*2.95)+.122*(1.-y);
  float gas=smoothstep(-.048,.187,field);
  tint=mix(vec3(1.,.186,.013),vec3(1.,.992,.697),smoothstep(.04,.522,field));
  a*=gas*(1.-smoothstep(.67,1.,abs(v.x)))*(1.-smoothstep(.79,1.,y))*smoothstep(0.,.126,y);
  hot=.996;
 }else if(kind.x<3.5){
  vec2 uv=v*vec2(1.51,2.61);
  float haze=noise(vec3(uv*1.97,uTime*.865));
  a*=exp(-r*3.6)*haze*(1.-smoothstep(.54,1.,r));
  tint=vec3(.904,.848,.791);hot=0.;
 }else if(kind.x<4.5){
  vec2 q=vec2(abs(v.x),-v.y);q.y+=.64*sqrt(q.x)-.30;
  a*=1.-smoothstep(.56,.65,length(q));tint=vec3(1.,.22,.15);
 }else a*=exp(-r*5.);
 fragColor=vec4(tint*a,hot*a);
}`;

export const quadVert=`#version 300 es
precision highp float;
out vec2 v;
void main(){
 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(v*2.-1.,0.,1.);
}`;
export const blurFrag=`#version 300 es
precision highp float;
in vec2 v;
uniform sampler2D uImage;
uniform vec2 uStep;
uniform bool uSource;
out vec4 fragColor;
void main(){
 vec3 sum=vec3(0.);float weight=0.;
 for(int k=-6;k<=6;k++){
  float w=exp(-float(k*k)/14.);
  vec4 c=texture(uImage,v+float(k)*uStep);
  sum+=c.rgb*(uSource?max(c.a,smoothstep(.88,1.,c.g)*.36):1.)*w;
  weight+=w;
 }
 fragColor=vec4(sum/weight,1.);
}`;

// Contact occlusion is in the lightmap. Only the view-dependent glow
// and anti-aliasing need a screen pass.
export const finishFrag=`#version 300 es
precision highp float;
in vec2 v;
uniform sampler2D uImage,uBloom;
uniform vec2 uSize;
uniform float uFx;
out vec4 fragColor;
void main(){
 vec2 inv=1./uSize;
 vec4 scene=texture(uImage,v);
 vec3 c=scene.rgb;
 vec3 up=texture(uImage,v+vec2(0.,inv.y)).rgb,down=texture(uImage,v-vec2(0.,inv.y)).rgb;
 vec3 left=texture(uImage,v-vec2(inv.x,0.)).rgb,right=texture(uImage,v+vec2(inv.x,0.)).rgb;
 vec3 lum=vec3(.299,.587,.114);
 vec2 grad=vec2(dot(right-left,lum),dot(up-down,lum));
 vec2 tangent=vec2(-grad.y,grad.x)/(length(grad)+.0001)*inv;
 vec3 aa=.5*(texture(uImage,v+tangent*.69).rgb+texture(uImage,v-tangent*.69).rgb);
 c=mix(c,aa,smoothstep(.082,.36,length(grad))*.64);
 vec3 glow=texture(uBloom,v).rgb;
 c+=glow*(.25+.52*uFx)*(1.-.6*c);
 c*=1.-(.24+.25*uFx)*dot(v-.5,v-.5);
 c=clamp((c-.39)*1.054+.39,.0,1.);
 fragColor=vec4(c,1.);
}`;
