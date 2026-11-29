import {hash} from './world.js';
import {spruce,boulder,fallenLog,stump} from './voxel-art.js';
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
 const col=Array.isArray(color)?color:rgb(palette[color]||color);
 for(const [n,vs] of faces){const p=vs.map(v=>[x+(v[0]-.5)*w,y+v[1]*h,z+(v[2]-.5)*d]);this.quad(...p,n,col)}
 return this
 }
 finish(){return new Float32Array(this.data)}
}
function tuft(v){const b=new Builder();for(let j=0;j<7;j++){const x=(hash(j,v,12)-.5)*.85,z=(hash(j,v,13)-.5)*.85;const h=.16+hash(j,v,14)*.35;b.box(x,0,z,.065,h,.065,j%2?'8d8b68':'756d51');if(j%3===0)b.box(x,h-.04,z,.12,.07,.12,'snow')}return b.finish()}
function cabin(){
 const b=new Builder();b.box(0,0,0,4.8,.35,4.2,'rockDark');b.box(0,.34,0,4.35,2.45,3.7,'woodDark');
 for(let j=0;j<9;j++){b.box(0,.37+j*.26,0,4.47,.15,3.79,j%2?'wood':'8c6b50')}
 // Timber gables and a continuous pitched roof, with a thick irregular snow
 // blanket. The footprint and chimney location remain unchanged.
 for(const side of [-1,1]){
  const front=side*1.86;
  b.tri([-2.18,2.77,front],[2.18,2.77,front],[0,4.20,front],[0,0,side],rgb('805e46'));
 }
 for(const side of [-1,1]){
  const x=side*2.70,peak=4.29,eave=2.78,n=[side*.488,.873,0];
  b.quad([0,peak,-2.42],[x,eave,-2.42],[x,eave,2.42],[0,peak,2.42],n,rgb('4b4540'));
  b.quad([x,eave-.13,-2.42],[x,eave,-2.42],[x,eave,2.42],[x,eave-.13,2.42],[side,0,0],rgb('624d3e'));
  for(let j=0;j<12;j++){
   const z0=-2.50+j*5/12,z1=z0+5/12;
   const edge=z=>side*(2.72+.05*Math.sin(z*8+side));
   const rim=z=>eave+.085+.035*Math.cos(z*8+side);
   const ridge=peak+.15;
   const col=rgb(j%3===0?'e4edf0':'f1f3ed');
   b.quad([0,ridge,z0],[edge(z0),rim(z0),z0],[edge(z1),rim(z1),z1],[0,ridge,z1],n,col);
   b.quad([edge(z0),rim(z0),z0],[edge(z0),eave-.035,z0],[edge(z1),eave-.035,z1],[edge(z1),rim(z1),z1],[side,0,0],rgb('cfdee0'));
  }
  for(const end of [-1,1]){
   const z=end*2.42;
   b.quad([0,peak-.14,z],[x,eave-.14,z],[x,eave+.02,z],[0,peak+.02,z],[0,0,end],rgb('59483b'));
  }
 }
 b.box(0,4.25,0,.15,.14,4.98,'snowLight');
 b.box(1.12,3.25,-.77,.52,1.62,.52,'granite').box(1.12,4.83,-.77,.73,.17,.73,'snow');
 for(const x of [-1.35,1.35]){b.box(x,1.18,1.91,.91,.91,.10,'woodDark').box(x,1.24,1.98,.66,.69,.08,[2.2,1.25,.5]).box(x,1.25,2.04,.065,.68,.07,'woodDark');b.box(x,1.54,2.04,.69,.065,.07,'woodDark').box(x,1.13,2.07,1.0,.13,.26,'wood').box(x,1.24,2.11,1.03,.10,.29,'snowLight');}
 b.box(0,.38,1.97,.82,1.51,.13,'barkDark').box(.25,1.03,2.05,.07,.08,.07,'gold').box(0,.12,2.34,1.4,.17,.65,'wood').box(0,.29,2.18,1.3,.12,.44,'snow');
 // Hand-built details remain one instanced mesh: corner joinery, frosted gable,
 // shutters, tucked firewood, and irregular eave snow rather than new draws.
 for(const x of [-2.08,2.08])for(let j=0;j<8;j++)b.box(x,.39+j*.29,1.87,.30,.20,.22,j%2?'barkDark':'wood');
 b.box(0,2.95,1.89,.63,.61,.10,'woodDark').box(0,3.03,1.95,.43,.42,.04,[1.8,.95,.30]).box(0,3.0,1.99,.055,.47,.04,'barkDark').box(0,3.22,1.99,.45,.055,.04,'barkDark');
 for(const x of [-1.35,1.35])for(const side of [-1,1])b.box(x+side*.55,1.23,1.98,.20,.76,.10,'pineDark').box(x+side*.55,1.39,2.04,.21,.055,.035,'pineLight');
 for(const side of [-1,1])for(let j=0;j<11;j++){const z=-2.28+j*.45,h=.07+hash(j,31,909+side)*.26;b.box(side*2.67,2.76-h,z,.045,h,.055,'c7dce0')}
 for(let j=0;j<7;j++){const x=-1.84+(j%3)*.27,y=.37+Math.floor(j/3)*.23;b.box(x,y,-1.91,.22,.20,.62,'barkDark').box(x,y+.025,-2.23,.17,.15,.025,j%2?'cream':'wood')}
 b.box(-1.55,1.02,-1.91,1.15,.16,.69,'snow').box(1.12,4.69,-.77,.79,.09,.79,'charcoal');
 b.box(.69,1.74,2.08,.075,.28,.09,'charcoal').box(.69,1.61,2.11,.17,.20,.15,[2.2,1.25,.5]).box(.69,1.82,2.11,.24,.055,.20,'barkDark');
 return b.finish();
}
function marker(){const b=new Builder();b.box(0,.02,0,.12,1.08,.12,'barkDark').box(0,.69,0,.14,.38,.14,'cream').box(.20,1.0,0,.55,.30,.16,'rust').box(.20,1.24,0,.52,.055,.18,'gold').box(0,1.32,0,.18,.12,.18,[1.8,.95,.30]).box(0,1.44,0,.22,.065,.22,'snowLight');return b.finish()}
function lantern(){
 const b=new Builder();b.box(0,0,0,.40,.16,.38,'rockDark').box(0,.14,0,.14,1.22,.14,'woodDark').box(0,1.31,0,.44,.09,.38,'charcoal').box(0,1.40,0,.30,.29,.26,[2.2,1.25,.5]);
 for(const x of [-.17,.17])for(const z of [-.15,.15])b.box(x,1.39,z,.045,.35,.045,'charcoal');
 b.box(0,1.73,0,.46,.09,.40,'charcoal').box(0,1.82,0,.31,.07,.29,'barkDark').box(0,1.89,0,.37,.09,.34,'snowLight').box(0,.05,0,.54,.10,.51,'snow');return b.finish();
}
function sign(){
 const b=new Builder();b.box(0,0,0,.18,1.63,.18,'woodDark').box(0,1.22,0,1.22,.38,.18,'wood').box(0,1.27,.10,1.05,.24,.03,'cream').box(.31,1.34,.125,.32,.07,.04,'pineDark').box(.43,1.28,.125,.08,.19,.04,'pineDark').box(0,1.60,0,1.27,.10,.23,'snowLight').box(-.20,.76,0,.68,.27,.18,'rust').box(-.20,1.02,0,.71,.07,.22,'snow');return b.finish();
}
function cairn(){
 const b=new Builder();b.box(0,0,0,.88,.19,.72,'rockDark').box(-.08,.18,.03,.62,.18,.57,'granite').box(.06,.35,-.02,.45,.18,.43,'969c8d').box(.02,.53,.01,.26,.18,.25,'granite').box(.02,.70,.01,.28,.075,.27,'snowLight').box(-.29,.16,.18,.31,.07,.22,'snow');return b.finish();
}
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
export function createModels(){const map=new Map();for(let i=0;i<6;i++){map.set('tree'+i,spruce(i));map.set('treeLOD'+i,spruce(i,true))}for(let i=0;i<4;i++)map.set('rock'+i,boulder(i));for(let i=0;i<2;i++){map.set('log'+i,fallenLog(i));map.set('stump'+i,stump(i))}for(let i=0;i<3;i++)map.set('tuft'+i,tuft(i));map.set('cabin0',cabin());map.set('lantern0',lantern());map.set('sign0',sign());map.set('cairn0',cairn());for(let i=0;i<3;i++)map.set('marker'+i,marker());map.set('ski',rider('ski'));map.set('board',rider('board'));return map}
