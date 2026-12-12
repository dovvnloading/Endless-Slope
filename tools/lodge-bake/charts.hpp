#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <limits>
#include <map>
#include <numeric>
#include <stdexcept>
#include <tuple>
#include <utility>
#include <vector>

// The array order is the same as gl.drawArrays, including vertices duplicated
// at UV seams. Texture coordinates address pixel centres in upload order.
struct Atlas {
    int width, height;
    std::vector<uint16_t> uv;
    std::vector<Sample> texels;
};

namespace lodge_charts {
struct Chart {
    std::vector<int> faces;
    int u, v, x, y, w, h;
    float left, top, spanU, spanV, density;
};

// Weld the non-indexed soup at shared edges only. The same box emits both
// positive and negative faces with the same winding, so use the supplied
// normals to orient each triangle before choosing its projection.
inline std::vector<Chart> unwrap(const std::vector<Vertex>& vertices) {
    const int count = int(vertices.size()/3);
    std::vector<int> parent(count), plane(count);
    std::iota(parent.begin(),parent.end(),0);
    const auto root = [&](int i) {
        while (parent[i]!=i) i=parent[i]=parent[parent[i]];
        return i;
    };
    using Point = std::array<int,3>;
    const auto key = [](V p) -> Point {
        return {int(std::lround(p.x*100000)),int(std::lround(p.y*100000)),int(std::lround(p.z*100000))};
    };
    // Store each edge with the side on which its triangle lies. This keeps
    // coincident faces and folds from sharing the same projection by mistake.
    using Edge = std::tuple<int,int,Point,Point>;
    std::map<Edge,std::pair<int,bool>> edges;
    for (int i=0; i<count; ++i) {
        const Vertex* a=&vertices[3*i];
        const V g=cross(a[1].p-a[0].p,a[2].p-a[0].p);
        const V s=a[0].n+a[1].n+a[2].n;
        const V n=dot(g,g)<1e-20f ? s : dot(g,s)<0 ? g*(-1.f) : g;
        int axis=0;
        for (int j=1; j<3; ++j) if (std::abs(n[j])>std::abs(n[axis])) axis=j;
        plane[i]=2*axis+(n[axis]<0);
        for (int j=0; j<3; ++j) {
            Point p=key(a[j].p), q=key(a[(j+1)%3].p);
            if (p==q) continue;
            bool side=g[axis]>0;
            if (p>q) {std::swap(p,q); side=!side;}
            auto [it,inserted]=edges.emplace(Edge{plane[i],int(a->material),p,q},std::make_pair(i,side));
            if (!inserted && it->second.second!=side) {
                parent[root(i)]=root(it->second.first);
                edges.erase(it);
            }
        }
    }

    std::vector<Chart> charts;
    std::vector<int> ids(count,-1);
    for (int i=0; i<count; ++i) {
        int& id=ids[root(i)];
        if (id<0) {id=int(charts.size()); charts.push_back({});}
        charts[id].faces.push_back(i);
    }
    for (Chart& c:charts) {
        const int first=c.faces.front(), axis=plane[first]/2;
        V lo=vertices[3*first].p, hi=lo;
        for (int i:c.faces) for (int j=0; j<3; ++j) {
            const V p=vertices[3*i+j].p;
            for (int k=0; k<3; ++k) {
                lo[k]=std::min(lo[k],p[k]);
                hi[k]=std::max(hi[k],p[k]);
            }
        }
        const V size=hi-lo, centre=(lo+hi)*.5f;
        c.u=(axis+1)%3; c.v=(axis+2)%3;
        if (size[c.u]<size[c.v]) std::swap(c.u,c.v);
        c.left=lo[c.u]; c.top=lo[c.v];
        c.spanU=size[c.u]; c.spanV=size[c.v];

        // Protect the close-up seating, tabletop and contact shadows on the
        // floor. Outside faces, lamp filaments and high rafters need less.
        const int m=int(vertices[3*first].material);
        const float sign=plane[first]%2 ? -1.f : 1.f;
        const bool outside=(axis==0 && sign*centre.x>6.56f) || (axis==2 && sign*centre.z>4.55f);
        if (outside || centre.y<-.01f || m==11 || m==12) c.density=15;
        else if (centre.y>3.4f || (axis==1 && sign<0 && centre.y<1.4f)) c.density=32;
        else if (m==9 || m==3 || (std::abs(centre.x)<1 && std::abs(centre.z+.52f)<.65f)) c.density=76;
        else if (std::abs(centre.x)>6.4f || std::abs(centre.z)>4.4f) c.density=44;
        else c.density=60;
    }
    return charts;
}

// First-fit descending shelves with a one-texel guard on all four sides.
// The caps apply to the entire room, including the lifted front and roof.
inline int pack(std::vector<Chart>& charts,int width,float scale) {
    for (Chart& c:charts) {
        c.w=2+std::max(1,int(std::ceil(c.spanU*c.density*scale)));
        c.h=2+std::max(1,int(std::ceil(c.spanV*c.density*scale)));
        if (c.w>width) return width+1;
    }
    std::sort(charts.begin(),charts.end(),[](const Chart& a,const Chart& b) {
        if (a.h!=b.h) return a.h>b.h;
        if (a.w!=b.w) return a.w>b.w;
        return a.faces.front()<b.faces.front();
    });
    struct Shelf {int x,y;};
    std::vector<Shelf> shelves;
    int height=0;
    for (Chart& c:charts) {
        auto row=std::find_if(shelves.begin(),shelves.end(),[&](Shelf r){return r.x+c.w<=width;});
        if (row==shelves.end()) {
            shelves.push_back({0,height});
            row=shelves.end()-1;
            height+=c.h;
        }
        c.x=row->x; c.y=row->y;
        row->x+=c.w;
    }
    return height;
}

inline float area(V a,V b) {return a.x*b.y-a.y*b.x;}

// Rasterize the actual quantized coordinates. In a bilinear footprint that
// straddles an edge, use the closest point on the chart to shade the guard
// texel. Even a triangle smaller than one texel gets valid lighting.
inline void rasterize(const Chart& c,int id,const std::vector<Vertex>& vertices,Atlas& atlas) {
    std::vector<float> distances(c.w*c.h,std::numeric_limits<float>::infinity());
    for (int i:c.faces) {
        const Vertex* a=&vertices[3*i];
        V t[3];
        int x0=c.x+c.w, y0=c.y+c.h, x1=c.x, y1=c.y;
        for (int k=0; k<3; ++k) {
            const auto coord=[](float value,int dimension,uint16_t& out) {
                out=uint16_t(std::lround(value/dimension*65535.f));
                return float(out)*dimension/65535.f-.5f;
            };
            const float u=c.spanU>0 ? (a[k].p[c.u]-c.left)/c.spanU : .5f;
            const float v=c.spanV>0 ? (a[k].p[c.v]-c.top)/c.spanV : .5f;
            const int idx=2*(3*i+k);
            const float x=coord(c.x+1+u*(c.w-2),atlas.width,atlas.uv[idx]);
            const float y=coord(c.y+1+v*(c.h-2),atlas.height,atlas.uv[idx+1]);
            t[k]={x,y,0};
            x0=std::min(x0,int(std::floor(x))); y0=std::min(y0,int(std::floor(y)));
            x1=std::max(x1,int(std::ceil(x))); y1=std::max(y1,int(std::ceil(y)));
        }
        if (x0<c.x || x1>=c.x+c.w || y0<c.y || y1>=c.y+c.h)
            throw std::runtime_error("Lightmap UV outside its guard band");
        const V u=t[1]-t[0], v=t[2]-t[0];
        const float det=area(u,v);
        for (int y=y0; y<=y1; ++y) for (int x=x0; x<=x1; ++x) {
            float& nearest=distances[(y-c.y)*c.w+x-c.x];
            if (nearest==0) continue;
            const V p{float(x),float(y),0};
            V bary{};
            if (std::abs(det)>1e-10f) {
                bary.y=area(p-t[0],v)/det;
                bary.z=area(u,p-t[0])/det;
                bary.x=1-bary.y-bary.z;
            }
            if (std::abs(det)>1e-10f && bary.x>=0 && bary.y>=0 && bary.z>=0) nearest=0;
            else {
                float best=std::min(nearest,2.1f);
                bool found=false;
                for (int j=0; j<3; ++j) {
                    const int k=(j+1)%3;
                    const V e=t[k]-t[j], r=p-t[j];
                    const float f=std::clamp(dot(r,e)/std::max(dot(e,e),1e-16f),0.f,1.f);
                    const V d=r-e*f;
                    if (dot(d,d)<best) {
                        best=dot(d,d); found=true;
                        bary={}; bary[j]=1-f; bary[k]=f;
                    }
                }
                if (!found) continue;
                nearest=best;
            }
            const V pos=a[0].p*bary.x+a[1].p*bary.y+a[2].p*bary.z;
            const V normal=a[0].n*bary.x+a[1].n*bary.y+a[2].n*bary.z;
            atlas.texels[y*atlas.width+x]={pos,dot(normal,normal)>1e-12f?norm(normal):a[0].n,id};
        }
    }
}
} // namespace lodge_charts

inline Atlas makeAtlas(const std::vector<Vertex>& vertices) {
    if (vertices.empty() || vertices.size()%3) throw std::runtime_error("Expected static lodge triangles");
    auto charts=lodge_charts::unwrap(vertices);
    constexpr int limit=3072;
    float scale=1;
    int height;
    while ((height=lodge_charts::pack(charts,limit,scale))>limit) {
        scale*=.94f;
        if (scale<.1f) throw std::runtime_error("Too many lightmap charts");
    }
    Atlas atlas{limit,height,{},{}};
    atlas.uv.resize(2*vertices.size());
    atlas.texels.resize(atlas.width*height,Sample{{},{},-1});
    for (int id=0; id<int(charts.size()); ++id) lodge_charts::rasterize(charts[id],id,vertices,atlas);
    return atlas;
}
