import {mix,clamp,smooth} from './world.js';

// The mountain keeps its own rhythm. A descent begins at dusk, under the
// lanterns, rides through the night to first light, and then through a day. Explicit controls compose on top of the same
// continuous blend, so changing the light never changes the mountain.
//
// `key` is the sun or moon and `sky` the ambient dome; their ratio sets how deep
// the shadows fall. `mist` (horizon and fog), `zenith` and `glow` are written as
// they should reach the film, relative to sunlit snow at about 1.1. `exposure`
// trims each mood. The sun stays low, as it does in an alpine winter.
const PROFILES=[
 {label:'Golden morning',sun:[-.80,.44,-.40],key:[1.0,.80,.52],sky:[.28,.46,.90],mist:[.94,.85,.72],zenith:[.20,.40,.80],glow:[1.0,.72,.42],light:.80,fog:.95,snow:.18,wind:.70,night:0,lamps:.10,stars:0,aurora:0,flare:.90,grade:[1.035,1.005,.965],saturation:1.06,exposure:1.0},
 {label:'Clear alpine light',sun:[-.66,.62,-.38],key:[1.0,.96,.88],sky:[.33,.54,1.0],mist:[.72,.84,.98],zenith:[.10,.28,.74],glow:[1.0,.93,.80],light:.84,fog:.38,snow:.12,wind:1.15,night:0,lamps:.03,stars:0,aurora:0,flare:.70,grade:[1.01,1.005,1.0],saturation:1.07,exposure:1.0},
 {label:'Glacial blue',sun:[-.70,.52,-.50],key:[.86,.95,1.0],sky:[.30,.52,.86],mist:[.64,.80,.92],zenith:[.20,.42,.70],glow:[.84,.95,1.0],light:.60,fog:1.05,snow:1.0,wind:.85,night:0,lamps:.08,stars:0,aurora:0,flare:.45,grade:[.975,1.01,1.04],saturation:1.03,exposure:1.0},
 {label:'Highland flurries',sun:[-.58,.70,-.42],key:[.93,.96,1.0],sky:[.50,.61,.77],mist:[.70,.77,.85],zenith:[.42,.50,.62],glow:[.92,.95,1.0],light:.40,fog:1.48,snow:2.4,wind:2.35,night:0,lamps:.30,stars:0,aurora:0,flare:.25,grade:[.99,1.0,1.02],saturation:.98,exposure:1.0},
 {label:'Amber timberline',sun:[-.88,.30,-.36],key:[1.0,.62,.33],sky:[.24,.36,.80],mist:[.98,.70,.54],zenith:[.26,.30,.66],glow:[1.0,.50,.26],light:.86,fog:1.04,snow:.50,wind:.60,night:.06,lamps:.50,stars:0,aurora:0,flare:1.0,grade:[1.05,1.0,.955],saturation:1.10,exposure:.90},
 {label:'Dusk in the pines',sun:[-.82,.34,-.46],key:[1.0,.55,.40],sky:[.15,.19,.62],mist:[.36,.25,.46],zenith:[.07,.08,.30],glow:[1.0,.50,.40],light:.86,fog:.80,snow:.30,wind:.60,night:.42,lamps:1,stars:.30,aurora:0,flare:.55,grade:[1.03,.98,1.05],saturation:1.14,exposure:.78},
 {label:'Moonlit meadows',sun:[-.52,.62,-.58],key:[.60,.66,1.0],sky:[.17,.20,.52],mist:[.060,.065,.20],zenith:[.016,.020,.090],glow:[.50,.66,1.0],light:.48,fog:.50,snow:0,wind:.90,night:1,lamps:1,stars:1,aurora:.25,flare:.20,grade:[1.0,.97,1.08],saturation:1.14,exposure:1.0},
 {label:'Aurora basin',sun:[-.60,.52,-.60],key:[.48,.76,.98],sky:[.11,.24,.42],mist:[.040,.095,.17],zenith:[.010,.030,.075],glow:[.42,.86,.80],light:.42,fog:.80,snow:.40,wind:.75,night:1,lamps:1,stars:.9,aurora:1,flare:.16,grade:[.96,1.01,1.06],saturation:1.08,exposure:1.0},
 {label:'Rose dawn',sun:[-.78,.34,-.52],key:[1.0,.66,.63],sky:[.36,.38,.70],mist:[.72,.52,.58],zenith:[.20,.22,.50],glow:[1.0,.56,.54],light:.38,fog:1.20,snow:1.2,wind:1.40,night:.30,lamps:.85,stars:.22,aurora:0,flare:.35,grade:[1.03,.995,1.01],saturation:1.04,exposure:.80},
 {label:'First light',sun:[-.84,.26,-.48],key:[1.0,.70,.40],sky:[.32,.44,.84],mist:[.98,.78,.58],zenith:[.22,.36,.74],glow:[1.0,.62,.30],light:.88,fog:1.30,snow:.20,wind:.55,night:.08,lamps:.35,stars:.04,aurora:0,flare:1.0,grade:[1.045,1.0,.96],saturation:1.07,exposure:1.0}
];
const LIGHTS={
 day:{label:'Alpine daylight',sun:[-.66,.60,-.40],key:[1.0,.96,.88],sky:[.33,.54,1.0],mist:[.72,.84,.98],zenith:[.10,.28,.74],glow:[1.0,.93,.80],light:.84,night:0,lamps:.03,stars:0,aurora:0,flare:.70,grade:[1.01,1.005,1.0],saturation:1.07,exposure:1.0},
 golden:{label:'Golden hour',sun:[-.87,.32,-.37],key:[1.0,.66,.36],sky:[.24,.37,.82],mist:[.98,.72,.55],zenith:[.26,.32,.70],glow:[1.0,.54,.27],light:.88,night:.04,lamps:.40,stars:0,aurora:0,flare:1.0,grade:[1.05,1.0,.955],saturation:1.10,exposure:.90},
 blue:{label:'Blue hour',sun:[-.72,.42,-.55],key:[.62,.68,1.0],sky:[.15,.29,.74],mist:[.20,.25,.50],zenith:[.045,.09,.30],glow:[.92,.52,.56],light:.34,night:.42,lamps:1,stars:.38,aurora:0,flare:.22,grade:[1.0,.995,1.04],saturation:1.04,exposure:.64},
 night:{label:'Moonlit mountain',sun:[-.50,.66,-.56],key:[.60,.66,1.0],sky:[.17,.21,.52],mist:[.060,.065,.20],zenith:[.016,.020,.090],glow:[.48,.72,.96],light:.48,night:1,lamps:1,stars:1,aurora:.7,flare:.18,grade:[1.0,.97,1.08],saturation:1.14,exposure:1.0}
};
const VECTORS=['sun','key','sky','mist','zenith','glow','grade'];
const SCALARS=['light','fog','snow','wind','night','lamps','stars','aurora','flare','saturation','exposure'];
const REGION=650,DUSK=5;
export const ATMOSPHERES=PROFILES.map(p=>p.label);
export const TIME_OF_DAY=['auto','day','golden','blue','night'];
export const WEATHER=['auto','clear','flurries','snow'];

export function weatherAt(z,seed,override=null,conditions={}){
 const f=Math.max(z,0)/REGION,i=Math.floor(f),manual=Number.isInteger(override)&&override>=0&&override<PROFILES.length;
 // The same late-region blend as the terrain, across the ten moods of a full day.
 const a=PROFILES[manual?override:(i+DUSK)%PROFILES.length],b=PROFILES[manual?override:(i+DUSK+1)%PROFILES.length],t=manual?0:smooth(.77,1,f-i);
 const timeOfDay=TIME_OF_DAY.includes(conditions?.timeOfDay)?conditions.timeOfDay:'auto';
 const weather=WEATHER.includes(conditions?.weather)?conditions.weather:'auto';
 const result={label:t>.5?b.label:a.label,timeOfDay,weather};
 for(const k of VECTORS)result[k]=a[k].map((v,n)=>mix(v,b[k][n],t));
 for(const k of SCALARS)result[k]=mix(a[k],b[k],t);
 if(timeOfDay!=='auto'){
  const preset=LIGHTS[timeOfDay];
  // Return fresh arrays: callers may prepare uniforms without mutating presets.
  Object.assign(result,preset);for(const k of VECTORS)result[k]=[...preset[k]];
 }
 if(weather==='clear'){result.snow=0;result.fog*=.42;result.wind*=.65}
 if(weather==='flurries'){result.snow=.82;result.fog=Math.max(.68,result.fog*.85);result.wind=Math.max(.72,result.wind*.75)}
 if(weather==='snow'){result.snow=2.65;result.fog=Math.max(1.45,result.fog);result.wind=Math.max(1.75,result.wind)}
 result.cloud=weather==='clear'?0:weather==='snow'?.82:weather==='flurries'?.30:clamp((result.snow-.3)/2.65,0,.72);
 result.light*=1-result.cloud*.29;
 result.flare*=1-result.cloud*.83;
 result.shadow=.86-result.cloud*.39;
 // Cloud hides the stars and the aurora before it dims the lanterns.
 result.stars*=1-result.cloud;result.aurora*=1-result.cloud*.9;
 result.wind*=.90+.14*Math.sin(z*.014+seed%21);
 result.snowTint=[.94,.97,1.0].map((v,n)=>mix(v,[.59,.76,.98][n],clamp(result.night*1.25,0,1)));
 if(weather!=='auto'){
  const adjective=result.night>.65?'Moonlit':timeOfDay==='blue'?'Blue hour':timeOfDay==='golden'?'Golden':timeOfDay==='day'?'Alpine':'Mountain';
  result.label=weather==='snow'?adjective+' snowfall':weather==='flurries'?adjective+' flurries':timeOfDay==='auto'?'Clear mountain':result.label;
 }
 return result;
}
