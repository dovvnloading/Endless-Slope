import {hash} from './world.js';
export const rgb=h=>[parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255];
const palette={snow:'e4e8df',snowLight:'f5f0df',snowBlue:'c0d1d2',pine:'384e42',pineLight:'536b53',pineDark:'293c35',bark:'735c48',barkDark:'4e4437',granite:'777c76',rockDark:'626c68',wood:'98755a',woodDark:'6c5242',cream:'e9dac1',rust:'ba6c52',charcoal:'394b49',gold:'d9aa65'};
const faces=[
 [[1,0,0],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]],
 [[-1,0,0],[[0,0,1],[0,1,1],[0,1,0],[0,0,0]]],
 [[0,1,0],[[0,1,1],[1,1,1],[1,1,0],[0,1,0]]],
 [[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],
 [[0,0,1],[[1,0,1],[1,1,1],[0,1,1],[0,0,1]]],
 [[0,0,-1],[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]]
];
export class Builder{
 constructor(){this.data=[]}
 v(p,n,c){this.data.push(...p,...n,...c)}
 tri(a,b,c,n,col){this.v(a,n,col);this.v(b,n,col);this.v(c,n,col)}
 quad(a,b,c,d,n,col){this.tri(a,b,c,n,col);this.tri(a,c,d,n,col)}
 box(x,y,z,w,h,d,color){
 const col=rgb(palette[color]||color);
 for(const [n,vs] of faces){const p=vs.map(v=>[x+(v[0]-.5)*w,y+v[1]*h,z+(v[2]-.5)*d]);this.quad(...p,n,col)}
 return this
 }
 finish(){return new Float32Array(this.data)}
}
function pine(v){
 const b=new Builder(),r=(i)=>hash(v*13,i,49);
 const h=4.7+v*.32;
 b.box(0,0,0,.34,h*.85,.34,'barkDark').box(0,.05,0,.25,h*.75,.25,'bark');
 for(let j=0;j<6;j++){
  const y=.65+j*h*.137,w=(1-j/6)*(2.4+r(j)*.48)+.18,dep=w*(.86+r(j+16)*.25),dx=(r(j+22)-.5)*.22,dz=(r(j+33)-.5)*.22;
  b.box(dx,y,dz,w*.70,.66,dep*.75,j%2?'pine':'pineDark');
  b.box(dx,y+.09,dz,w,.30,dep*.39,'pine').box(dx,y+.12,dz,w*.36,.30,dep,'pineLight');
  b.box(dx-.12*w,y+.42,dz,w*.70,.13,dep*.67,'snowBlue');
  b.box(dx-.06*w,y+.53,dz,w*.65,.12,dep*.59,'snow');
  b.box(dx+w*.33,y+.34,dz,w*.27,.12,dep*.31,'snowLight');
  b.box(dx,y+.33,dz-dep*.32,w*.36,.13,dep*.29,'snow');
  if(j<4){b.box(dx-w*.38,y+.21,dz+.15*dep,w*.27,.19,dep*.30,'pineLight');b.box(dx-w*.38,y+.40,dz+.15*dep,w*.24,.10,dep*.26,'snow')}
 }
 b.box(0,h-.12,0,.34,.48,.36,'pine').box(-.025,h+.26,0,.21,.15,.23,'snowLight');
 return b.finish();
}
function pineLOD(v){
 const b=new Builder(),h=4.7+v*.32;
 b.box(0,0,0,.29,h*.85,.29,'barkDark');
 for(let j=0;j<5;j++){
  const y=.65+j*h*.166,w=(1-j/5)*2.64+.18,d=w*.87;
  b.box(0,y,0,w*.74,.67,d*.77,'pineDark');
  b.box(0,y+.06,0,w,.28,d*.52,'pine');
  b.box(0,y+.12,0,w*.48,.28,d,'pineLight');
  b.box(-w*.04,y+.60,0,w*.73,.14,d*.73,'snow');
 }
 b.box(0,h-.08,0,.28,.46,.30,'pine').box(0,h+.35,0,.16,.10,.18,'snowLight');return b.finish();
}
function rock(v){const b=new Builder();b.box(0,0,0,1.7,.46,1.5,'rockDark').box(-.15,.35,.07,1.25,.52,1.23,'granite').box(.12,.78,.02,.75,.25,.84,'granite').box(-.16,.84,.05,1.2,.13,1.15,'snowBlue').box(.05,1.02,0,.72,.13,.79,'snow').box(.66,.43,-.1,.41,.19,.49,'snow');if(v)b.box(-.52,.12,.65,.48,.12,.36,'snow');return b.finish()}
function tuft(v){const b=new Builder();for(let j=0;j<7;j++){const x=(hash(j,v,12)-.5)*.85,z=(hash(j,v,13)-.5)*.85;const h=.16+hash(j,v,14)*.35;b.box(x,0,z,.065,h,.065,j%2?'8d8b68':'756d51');if(j%3===0)b.box(x,h-.04,z,.12,.07,.12,'snow')}return b.finish()}
function cabin(){
 const b=new Builder();b.box(0,0,0,4.8,.35,4.2,'rockDark');b.box(0,.34,0,4.35,2.45,3.7,'woodDark');
 for(let j=0;j<9;j++){b.box(0,.37+j*.26,0,4.47,.15,3.79,j%2?'wood':'8c6b50')}
 for(let i=0;i<5;i++){const y=2.78+i*.30,w=5.25-i*.88;b.box(0,y,0,w,.31,4.65,'barkDark');b.box(0,y+.28,0,w+.12,.14,4.82,'snow');}
 b.box(1.12,3.25,-.77,.52,1.62,.52,'granite').box(1.12,4.83,-.77,.73,.17,.73,'snow');
 for(const x of [-1.35,1.35]){b.box(x,1.18,1.91,.81,.83,.09,'charcoal').box(x,1.27,1.97,.59,.62,.08,'gold').box(x,1.25,2.03,.065,.68,.07,'woodDark');b.box(x,1.53,2.03,.62,.07,.07,'woodDark')}
 b.box(0,.38,1.97,.82,1.51,.13,'barkDark').box(.25,1.03,2.05,.07,.08,.07,'gold').box(0,.12,2.34,1.4,.17,.65,'wood').box(0,.29,2.18,1.3,.12,.44,'snow');
 return b.finish();
}
function marker(){const b=new Builder();b.box(0,.02,0,.12,1.08,.12,'barkDark').box(0,.69,0,.14,.38,.14,'cream').box(.20,1.0,0,.55,.30,.16,'rust').box(.20,1.24,0,.52,.055,.18,'gold').box(0,1.32,0,.18,.12,.18,'cream');return b.finish()}
function rider(gear){
 const b=new Builder();
 if(gear==='ski'){for(const x of [-.21,.21]){b.box(x,.035,0,.13,.085,1.69,'woodDark').box(x,.12,0,.105,.035,1.62,'cream').box(x,.15,-.49,.11,.025,.24,'rust')}}
 else{b.box(0,.025,0,.48,.11,1.74,'woodDark').box(0,.135,0,.45,.035,1.65,'rust').box(0,.16,-.45,.41,.025,.35,'cream').box(0,.16,.45,.41,.025,.2,'pine')}
 for(const x of [-.19,.19]){b.box(x,.17,.04,.27,.27,.40,'charcoal').box(x,.42,0,.23,.44,.25,'pineDark')}
 b.box(0,.79,-.05,.66,.59,.39,'rust').box(0,.92,-.25,.53,.35,.12,'9a523e').box(0,1.19,.01,.53,.16,.42,'cream');
 for(const x of [-.43,.43]){b.box(x,.87,.015,.19,.38,.22,'rust').box(x,.73,.14,.20,.19,.23,'charcoal');if(gear==='ski')b.box(x,.10,.30,.047,.71,.047,'barkDark')}
 b.box(0,1.33,.03,.43,.43,.43,'pineDark').box(0,1.62,.02,.40,.16,.40,'rust').box(0,1.74,.02,.25,.09,.25,'cream').box(0,1.44,.255,.39,.16,.09,'charcoal').box(.06,1.49,.308,.23,.06,.025,'a5c0c2').box(-.24,1.24,-.26,.16,.12,.47,'cream');
 return b.finish();
}
export function createModels(){const map=new Map();for(let i=0;i<4;i++){map.set('tree'+i,pine(i));map.set('treeLOD'+i,pineLOD(i))}for(let i=0;i<2;i++)map.set('rock'+i,rock(i));for(let i=0;i<3;i++)map.set('tuft'+i,tuft(i));map.set('cabin0',cabin());for(let i=0;i<3;i++)map.set('marker'+i,marker());map.set('ski',rider('ski'));map.set('board',rider('board'));return map}
