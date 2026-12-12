// Offline diffuse transport for the static shell. Embree is a build tool
// on the Actions runner only. The game consumes UVs and one RGBA texture.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <vector>
#include <webp/encode.h>
#include <webp/decode.h>
#if __has_include(<embree4/rtcore.h>)
#include <embree4/rtcore.h>
#else
#include <embree3/rtcore.h>
#endif

struct V {
 float x,y,z;
 float &operator[](int i){return i==0?x:i==1?y:z;}
 float operator[](int i)const{return i==0?x:i==1?y:z;}
};
static V operator+(V a,V b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
static V operator-(V a,V b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
static V operator*(V a,float t){return {a.x*t,a.y*t,a.z*t};}
static V operator/(V a,float t){return a*(1.f/t);}
static float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static float length(V a){return std::sqrt(dot(a,a));}
static V norm(V a){return a/std::max(length(a),1.e-12f);}
struct Vertex {V p,n,c;float material;};
struct Sample {V p,n;int chart;};
struct Lamp {V p;float power;};
static_assert(sizeof(Vertex)==40 && sizeof(Lamp)==16);

#include "charts.hpp"

// Trace both sides. Some pieces of joinery use opposite winding on
// opposing faces, so lighting always follows the authored normals.
struct Scene {
 RTCDevice device=rtcNewDevice(nullptr);
 RTCScene scene=rtcNewScene(device);
 std::vector<unsigned> faces;
 Scene(const std::vector<Vertex>& vertices){
  struct Triangle{unsigned a,b,c;};
  for(unsigned i=0;i<vertices.size();i+=3){
   int m=int(vertices[i].material);
   if(m!=11 && m!=12)faces.push_back(i); // lamp glass and luminous coals
  }
  RTCGeometry g=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
  rtcSetSharedGeometryBuffer(g,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,
                             vertices.data(),0,sizeof(Vertex),vertices.size());
  auto *ids=(Triangle*)rtcSetNewGeometryBuffer(g,RTC_BUFFER_TYPE_INDEX,0,
                                             RTC_FORMAT_UINT3,sizeof(Triangle),faces.size());
  for(size_t i=0;i<faces.size();++i){
   unsigned v=faces[i];ids[i]={v,v+1,v+2};
  }
  rtcCommitGeometry(g);
  rtcAttachGeometry(scene,g);
  rtcReleaseGeometry(g);
  rtcCommitScene(scene);
  if(rtcGetDeviceError(device)!=RTC_ERROR_NONE)throw std::runtime_error("Cannot trace lodge");
 }
 ~Scene(){rtcReleaseScene(scene);rtcReleaseDevice(device);}
 static RTCRay ray(V origin,V dir,float far){
  RTCRay r{};
  r.org_x=origin.x;r.org_y=origin.y;r.org_z=origin.z;
  r.dir_x=dir.x;r.dir_y=dir.y;r.dir_z=dir.z;
  r.tnear=.0008f;r.tfar=far;r.mask=0xffffffffu;
  return r;
 }
 bool clear(V p,V to)const{
  // Parametric rather than unit-length rays: stop just short of the emitter.
  RTCRay r=ray(p,to,.999f);
#if RTC_VERSION_MAJOR >= 4
  rtcOccluded1(scene,&r);
#else
  RTCIntersectContext ctx;rtcInitIntersectContext(&ctx);rtcOccluded1(scene,&ctx,&r);
#endif
  return r.tfar>=0;
 }
 RTCRayHit trace(V p,V dir)const{
  RTCRayHit h{};
  h.ray=ray(p,dir,24);h.hit.geomID=RTC_INVALID_GEOMETRY_ID;
#if RTC_VERSION_MAJOR >= 4
  rtcIntersect1(scene,&h);
#else
  RTCIntersectContext ctx;rtcInitIntersectContext(&ctx);rtcIntersect1(scene,&ctx,&h);
#endif
  return h;
 }
};

static float saturate(float t){return std::clamp(t,0.f,1.f);}
static float smooth(float t){t=saturate(t);return t*t*(3-2*t);}
static float noise(uint32_t n){
 n^=n>>16;n*=0x7feb352du;n^=n>>15;n*=0x846ca68bu;n^=n>>16;
 return float(n>>8)*(1.f/16777216.f);
}
// Golden-angle discs. Rotate each sequence per texel to avoid repeating
// structured bands at the edges of soft shadows.
static constexpr int samples=64;
static std::array<V,samples> disc(int count){
 std::array<V,samples> out{};
 for(int i=0;i<count;++i){
  float t=(i+.5f)/count,r=std::sqrt(t),a=i*2.39996323f;
  out[i]={r*std::cos(a),r*std::sin(a),std::sqrt(1-t)};
 }
 return out;
}
static const auto hemisphere=disc(samples),largeDisc=disc(24),smallDisc=disc(8),farDisc=disc(4);
struct Basis {
 V x,y;
 Basis(V normal,float angle){
  V u=norm(cross(normal,std::abs(normal.y)<.9f?V{0,1,0}:V{1,0,0}));
  V v=cross(normal,u);
  float c=std::cos(angle),s=std::sin(angle);
  x=u*c+v*s;y=v*c-u*s;
 }
 V disk(V v)const{return x*v.x+y*v.y;}
};

static float irradiance(const Scene& scene,V p,V n,Lamp light,bool fire,float angle){
 V d=light.p-p;
 float d2=dot(d,d);
 if(d2>=37.f)return 0.f;
 float dist=std::sqrt(d2+.0001f);
 V l=d/dist;
 // A grate, a wide ring of chandelier candles and the smaller lanterns.
 float radius=fire?.43f:light.p.y>2.90f?.74f:light.power>.95f?.185f:.092f;
 float facing=dot(n,l);
 if(facing*dist < -radius && facing<-.15f)return 0.f;
 float falloff=light.power/(.38f+d2)*(1-smooth((d2-19.f)/18.f));
 if(fire)falloff*=.52f+.48f*smooth((p.z+4.41f)/1.02f);
 int count=fire||radius>.5f?24:d2<7.f?8:4;
 const auto &pattern=count==24?largeDisc:count==8?smallDisc:farDisc;
 Basis axes(fire?V{0,0,1}:norm(l),angle);
 float sum=0;
 for(int j=0;j<count;++j){
  V offset=axes.disk(pattern[j])*radius;
  if(fire){offset.x*=1.14f;offset.y*=.59f;}
  V to=d+offset;
  float cosine=dot(n,to)/std::sqrt(dot(to,to)+.0001f);
  if(cosine>-.14f && scene.clear(p,to))sum+=std::max(0.f,cosine+.085f);
 }
 return falloff*sum/count;
}

// Sample direct irradiance at the nearest visible surface for one diffuse
// bounce. Keep lamp and grate coefficients separate all the way to the GPU.
static V bounce(const RTCHit& hit,unsigned i,const std::vector<Vertex>& vertices,
                const Atlas& atlas,const std::vector<V>& direct){
 float a=1.f-hit.u-hit.v;
 auto index=[&](int axis,int size){
  const uint16_t *uv=&atlas.uv[i*2+axis];
  return std::clamp(int((uv[0]*a+uv[2]*hit.u+uv[4]*hit.v)*(size/65535.f)),0,size-1);
 };
 int j=index(0,atlas.width)+index(1,atlas.height)*atlas.width;
 V albedo=vertices[i].c*a+vertices[i+1].c*hit.u+vertices[i+2].c*hit.v;
 V incident=direct[j];
 // Limit energy reflected by tiny bright details and tint the bounce
 // according to how much of each emitter's spectrum the surface reflects.
 float warm=albedo.x*albedo.x*.60f+albedo.y*albedo.y*.32f+albedo.z*albedo.z*.08f;
 float reflectance=std::clamp(warm,.025f,.74f);
 return {std::min(incident.x,3.f)*reflectance,std::min(incident.y,5.f)*reflectance,0};
}

struct Energy {V light;float access;};
static void bake(const Atlas& atlas,const Scene& scene,const std::vector<Vertex>& vertices,
                 const std::vector<Lamp>& lamps,const Lamp& fire){
 const int w=atlas.width,h=atlas.height,size=w*h;
 std::vector<V> direct(size);
 std::vector<Energy> radiance(size);
 std::cerr<<"Direct lighting for "<<w<<" x "<<h<<" atlas, "<<lamps.size()<<" fixtures\n";
 #pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<size;i++){
  const Sample &s=atlas.texels[i];if(s.chart<0)continue;
  V n=norm(s.n),p=s.p+n*.003f;
  float angle=noise(i)*6.2831853f;
  float lampsLit=0;
  for(auto lamp:lamps)lampsLit+=irradiance(scene,p,n,lamp,false,angle);
  direct[i]={lampsLit,irradiance(scene,p,n,fire,true,angle),0};
 }
 std::cerr<<"Tracing cosine-weighted sky, contact occlusion and diffuse bounce\n";
 #pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<size;i++){
  const Sample &s=atlas.texels[i];if(s.chart<0)continue;
  V n=norm(s.n),p=s.p+n*.003f;
  Basis axes(n,noise(i+12321u)*6.2831853f);
  V indirect{};float access=0;
  for(auto v:hemisphere){
   V direction=axes.disk(v)+n*v.z;
   auto hit=scene.trace(p,direction);
   if(hit.hit.geomID==RTC_INVALID_GEOMETRY_ID){
    // Rays through the window openings see a cooler sky or snow fill.
    indirect.z+=.42f+.58f*saturate(direction.y*1.38f+.24f);
    access+=1;
   }else{
    float t=hit.ray.tfar;
    access+=smooth(t/.85f);
    indirect=indirect+bounce(hit.hit,scene.faces[hit.hit.primID],vertices,atlas,direct);
   }
  }
  radiance[i]={direct[i]+indirect/float(samples),access/samples};
 }
 // Denoise within each chart. Reject edges across deep creases and
 // preserve tiny contact shadows that would be lost to a mip chain.
 std::vector<uint8_t> rgba(size*4);
 // WebP may substitute neighbouring RGB in fully transparent pixels.
 // Encode even unused atlas space as zero access (byte 1) so a byte-for-
 // byte verification includes the empty regions between charts.
 for(int i=0;i<size;i++)rgba[4*i+3]=1;
 int occupied=0,invalid=0;
 double steady=0,hearth=0,sky=0,occlusion=0;
 #pragma omp parallel for reduction(+:occupied,invalid,steady,hearth,sky,occlusion)
 for(int i=0;i<size;i++){
  const Sample &s=atlas.texels[i];if(s.chart<0)continue;
  int x=i%w,y=i/w;
  V sum{};float access=0,weights=0;
  for(int v=std::max(y-2,0);v<=std::min(y+2,h-1);++v){
   for(int u=std::max(x-2,0);u<=std::min(x+2,w-1);++u){
    int j=v*w+u;
    if(atlas.texels[j].chart!=s.chart)continue;
    float nd=dot(s.n,atlas.texels[j].n);
    float delta=radiance[i].access-radiance[j].access;
    float weight=std::exp(-.61f*((x-u)*(x-u)+(y-v)*(y-v))-9.f*delta*delta-8.f*(1-nd));
    weights+=weight;access+=radiance[j].access*weight;sum=sum+radiance[j].light*weight;
   }
  }
  sum=sum/weights;access/=weights;
  if(!std::isfinite(sum.x+sum.y+sum.z+access)){invalid++;continue;}
  occupied++;steady+=sum.x;hearth+=sum.y;sky+=sum.z;occlusion+=1-access;
  // Square-root transfer for extra precision in the shadows. Alpha is
  // kept non-zero so WebP always preserves the RGB of occupied texels.
  auto encode=[](float v){return uint8_t(std::lround(255*std::sqrt(saturate(v))));};
  rgba[4*i]=encode(sum.x/6);rgba[4*i+1]=encode(sum.y/12);
  rgba[4*i+2]=encode(sum.z);rgba[4*i+3]=uint8_t(1+std::lround(254*saturate(access)));
 }
 if(invalid || !occupied || std::min({steady,hearth,sky,occlusion})<=0)
  throw std::runtime_error("Missing or invalid lighting samples");
 std::cerr<<occupied<<" occupied texels. Encoding lossless RGBA\n";
 uint8_t *webp=nullptr;
 size_t bytes=WebPEncodeLosslessRGBA(rgba.data(),w,h,w*4,&webp);
 int width=0,height=0;
 uint8_t *check=bytes?WebPDecodeRGBA(webp,bytes,&width,&height):nullptr;
 if(!check || width!=w || height!=h)throw std::runtime_error("Invalid WebP dimensions");
 auto difference=std::mismatch(rgba.begin(),rgba.end(),check);
 if(difference.first!=rgba.end()){
  std::cerr<<"Mismatch at "<<difference.first-rgba.begin()<<": "<<int(*difference.first)<<" vs "<<int(*difference.second)<<"\n";
  throw std::runtime_error("Lighting did not survive encoding");
 }
 WebPFree(check);
 std::ofstream("lighting.webp",std::ios::binary).write((char*)webp,bytes);
 WebPFree(webp);
 std::ofstream("uv.dat",std::ios::binary).write((const char*)atlas.uv.data(),atlas.uv.size()*2);
 std::ofstream("trace.json")<<"{\"width\":"<<w<<",\"height\":"<<h<<",\"occupied\":"<<occupied
  <<",\"lights\":"<<lamps.size()<<",\"meanLamp\":"<<steady/occupied<<",\"meanFire\":"<<hearth/occupied
  <<",\"meanSky\":"<<sky/occupied<<",\"meanOcclusion\":"<<occlusion/occupied<<"}\n";
}

int main(){
 std::ifstream in("scene.dat",std::ios::binary);
 in.exceptions(std::ios::badbit|std::ios::failbit);
 uint32_t count,lights;Lamp fire;
 in.read((char*)&count,4);in.read((char*)&lights,4);in.read((char*)&fire,sizeof fire);
 std::vector<Lamp> lamps(lights);std::vector<Vertex> vertices(count);
 in.read((char*)lamps.data(),lights*sizeof(Lamp));
 in.read((char*)vertices.data(),count*sizeof(Vertex));
 Scene scene(vertices);
 auto atlas=makeAtlas(vertices);
 if(atlas.uv.size()!=vertices.size()*2 || atlas.texels.size()!=size_t(atlas.width*atlas.height))
  throw std::runtime_error("Incomplete lightmap charts");
 bake(atlas,scene,vertices,lamps,fire);
}
