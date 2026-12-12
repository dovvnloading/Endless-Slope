// Buildings on the far side of the valley. The roofs, belfry openings and
// balcony rails carry the silhouettes. The casements use flat inset panels.
import {Sculpt,hex} from './sculpt.js';
import {cross,norm,sub} from './math.js';

const slate=hex('4e5360'),stone=hex('89817b'),lime=hex('e4ca9e'),cedar=hex('9c5033');
const chestnut=hex('6e3826'),beam=hex('482827'),tile=hex('9f3427'),pine=hex('255454');
const copper=hex('367578'),gold=hex('f4b243'),snow=hex('f1f8ff'),blue=hex('afc9e0');
const glass=[1.91,1.07,.41],lamp=[1.55,.70,.22];

// Draw a facade looking out along local +Z, optionally turned a quarter turn.
function facade(s,quarter=0,origin=[0,0,0]){
 const c=[1,0,-1,0][quarter],t=[0,1,0,-1][quarter];
 const turn=([x,y,z])=>[origin[0]+c*x+t*z,origin[1]+y,origin[2]+c*z-t*x];
 function face(col,a,b,d,e){
  const p=turn(a),q=turn(b),r=turn(d),n=norm(cross(sub(q,p),sub(r,p)));
  s.data.push(...p,...n,...col,...q,...n,...col,...r,...n,...col);
  if(e)s.data.push(...p,...n,...col,...r,...n,...col,...turn(e),...n,...col);
 }
 function panel(x,y,z,w,h,col){
  const l=x-w/2,r=x+w/2,b=y-h/2,a=y+h/2;
  face(col,[l,b,z],[r,b,z],[r,a,z],[l,a,z]);
 }
 function box(x,y,z,w,h,d,col){
  const l=x-w/2,r=x+w/2,b=y-h/2,a=y+h/2,f=z+d/2,k=z-d/2;
  panel(x,y,f,w,h,col);
  face(col,[r,b,k],[l,b,k],[l,a,k],[r,a,k]);
  face(col,[l,b,k],[l,b,f],[l,a,f],[l,a,k]);
  face(col,[r,b,f],[r,b,k],[r,a,k],[r,a,f]);
  face(col,[l,a,f],[r,a,f],[r,a,k],[l,a,k]);
  face(col,[l,b,k],[r,b,k],[r,b,f],[l,b,f]);
 }
 function window(x,y,z,w,h,shutter,light){
  panel(x,y,z+.02,w+.18,h+.18,beam);
  panel(x,y,z+.036,w,h,light);
  panel(x,y,z+.05,.07,h,chestnut);
  panel(x,y+.13,z+.056,w,.07,chestnut);
  if(shutter)for(const k of [-1,1])panel(x+k*(w*.5+.225),y,z+.04,.25,h+.18,shutter);
  box(x,y-h*.5-.09,z+.09,w+.32,.105,.23,blue);
 }
 // Closed gable, timber soffit, bright fascia and a rolled lip of snow.
 function roof(half,depth,eave,rise,overhang,wall){
  const peak=eave+rise,run=half+overhang,low=eave-rise*overhang/half;
  for(const k of [-1,1]){
   const z=depth*k;
   face(wall,[-half*k,eave,z],[half*k,eave,z],[0,peak,z]);
  }
  const front=depth+overhang;
  const profile=[[0,peak],[run,low],[run,low+.2],[run+.06,low+.25],
   [run-.03,low+.42],[run-.31,low+.53+rise*.31/half],[0,peak+.53]];
  for(const k of [-1,1])for(let i=0;i<profile.length-1;i++){
   const [x,y]=profile[i],[u,v]=profile[i+1],a=x*k,b=u*k,f=front*k;
   const tint=[beam,tile,blue,blue,snow,snow][i];
   face(tint,[a,y,-f],[b,v,-f],[b,v,f],[a,y,f]);
   for(const end of [-1,1]){
    // A fan on each end closes the overhang under the snow cap.
    if(i===0)continue;
    const z=end*f,p=[a,y,z],q=[b,v,z];
    face(i<3?chestnut:blue,[0,peak,z],end>0?p:q,end>0?q:p);
   }
  }
 }
 return {face,panel,box,window,roof};
}

function chalet(inn){
 const s=new Sculpt(),{box,roof}=facade(s);
 const width=inn?3.34:3,depth=2.3,eave=inn?4.78:4.36;
 box(0,-.81,0,2*width+.18,2.94,4.76,slate);
 box(0,1.67,0,2*width,2.02,4.6,inn?lime:stone);
 box(0,(eave+2.68)/2,0,2*width,eave-2.68,4.6,inn?cedar:lime);
 box(0,2.68,0,2*width+.16,.19,4.75,beam);
 roof(width,depth,eave,inn?1.72:2.52,.46,inn?chestnut:cedar);
 for(let k=0;k<4;k++){
  const {box,panel,window}=facade(s,k),end=k%2===0,d=end?depth:width;
  for(const sign of [-1,1]){
   const x=sign*(end?2.04:1.12);
   window(x,1.66,d,.84,1.04,inn?pine:tile,sign===1&&k===2?pine:glass);
   window(x,3.54,d,.76,.93,inn?pine:tile,(k===1&&sign<0)?slate:lamp);
   if(end)box(sign*(width-.09),2.63,d,.18,4.14,.19,chestnut);
  }
  if(!end)continue;
  window(0,3.61,d,.72,.99,inn?pine:tile,glass);
  panel(0,1.13,d+.04,1.14,2.36,beam);
  panel(0,1.06,d+.06,.89,2.12,inn?pine:chestnut);
  panel(0,1.65,d+.08,.55,.53,lamp);
  if(inn){
   window(0,5.19,d,.64,.67,null,glass);
   box(0,2.51,d+.39,6.64,.2,.96,beam);
   box(0,2.62,d+.41,6.65,.06,.93,blue);
   for(let i=-8;i<=8;i++)box(i*.39,2.93,d+.78,.17,.74,.105,i%4===0?beam:chestnut);
   box(0,3.34,d+.78,6.59,.12,.19,cedar);
   box(0,3.43,d+.78,6.61,.10,.22,snow);
   for(const sign of [-1,1])box(sign*3.12,3.34,d+.36,.13,.13,.85,beam);
  }else{
   window(0,5.33,d,.78,.94,null,glass);
   box(0,2.35,d+.34,1.93,.17,.84,beam);
   box(0,2.5,d+.34,2.04,.16,.9,snow);
  }
 }
 if(!inn){
  // A cross gable projects out of the eastern pitch.
  const wing=facade(s,1,[1.81,0,0]);
  wing.box(0,4.39,0,1.94,.74,3.18,cedar);
  wing.roof(.97,1.59,4.76,1.13,.18,cedar);
  wing.window(0,4.86,1.59,.57,.66,null,lamp);
 }
 const x=inn?-1.88:-1.39,h=inn?6.65:7.18;
 box(x,h-1.14,-.84,.73,2.28,.78,stone);
 box(x,h,-.84,.94,.23,.95,beam);
 box(x,h+.18,-.84,.98,.15,1.01,snow);
 box(x,h+.31,-.84,.49,.15,.47,slate);
 return s.finish();
}

function bellTower(){
 const s=new Sculpt(),{box}=facade(s);
 box(0,-.42,0,3.76,3.7,3.76,slate);
 box(0,4.09,0,3.24,5.4,3.24,lime);
 box(0,1.47,0,3.67,.26,3.67,stone);
 box(0,4.42,0,3.48,.19,3.48,chestnut);
 box(0,6.87,0,3.99,.28,3.99,chestnut);
 box(0,7.06,0,4.03,.11,4.03,snow);
 for(let i=0;i<4;i++){
  const {panel,box,face}=facade(s,i);
  box(-1.51,4.2,1.51,.37,5.08,.37,stone);
  panel(0,2.97,1.64,.53,1.59,chestnut);
  panel(0,2.97,1.66,.29,1.34,lamp);
  // A raised bronze rim, enamel dial and hands visible from both directions.
  for(const [r,z,col] of [[.956,1.67,beam],[.84,1.7,gold],[.74,1.73,lime]]){
   const at=j=>[r*Math.cos(j*Math.PI/8),5.63+r*Math.sin(j*Math.PI/8),z];
   for(let j=0;j<16;j++)face(col,[0,5.63,z],at(j),at(j+1));
  }
  for(const k of [-1,1]){
   panel(k*.626,5.63,1.75,.13,.08,beam);
   panel(0,5.63+k*.626,1.75,.08,.13,beam);
  }
  panel(0,5.87,1.76,.10,.56,beam);
  face(beam,[-.036,5.61,1.77],[.343,5.29,1.77],[.404,5.39,1.77],[.018,5.7,1.77]);
  box(-1.37,7.91,1.37,.34,1.84,.34,beam);
  box(0,8.61,1.37,3.2,.26,.4,cedar);
 }
 // Open timber canopy with a hanging bell and a steep copper steeple.
 s.lathe([[.12,7.21],[.12,7.42],[.73,7.42],[.57,7.66],[.45,8.17],[.16,8.34],[.08,8.86]],gold,{around:10});
 box(0,8.82,0,4.07,.24,4.07,chestnut);
 for(let i=0;i<4;i++){
  const {face}=facade(s,i);
  const rows=[[2.09,8.94],[1.93,9.17],[1.15,9.62],[.84,10.11],[.06,12.77]];
  for(let j=1;j<rows.length;j++){
   const [w,h]=rows[j-1],[a,b]=rows[j];
   face([null,blue,snow,copper,pine][j],[-w,h,w],[w,h,w],[a,b,a],[-a,b,a]);
  }
  face(snow,[-.85,10.09,.858],[-.56,10.09,.858],[-.08,12.66,.101]);
 }
 s.ball([0,12.84,0],.23,gold,{around:8,up:4});
 s.lathe([[.086,12.94],[.014,13.42]],gold,{around:6});
 return s.finish();
}

export function addVillageModels(map){
 map.set('chalet0',chalet(true));
 map.set('chalet1',chalet(false));
 map.set('bellTower0',bellTower());
}
