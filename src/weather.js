import {biomeBlend,mix,clamp} from './world.js';

// Regional light remains the default. Explicit controls compose on top of the
// same continuous biome blend, so changing weather never changes the mountain.
const PROFILES=[
 {label:'Golden morning',sun:[-.82,.64,-.40],key:[1.0,.89,.69],sky:[.56,.66,.76],mist:[.77,.82,.82],light:.65,fog:.78,snow:.60,wind:.72},
 {label:'Clear alpine light',sun:[-.61,.90,-.28],key:[1.0,.96,.86],sky:[.62,.73,.82],mist:[.79,.86,.90],light:.59,fog:.44,snow:.22,wind:1.15},
 {label:'Glacial blue',sun:[-.71,.61,-.52],key:[.84,.94,1.0],sky:[.52,.66,.81],mist:[.65,.78,.88],light:.55,fog:1.05,snow:1.0,wind:.85},
 {label:'Highland flurries',sun:[-.58,.84,-.42],key:[.92,.97,1.0],sky:[.59,.69,.78],mist:[.71,.79,.86],light:.36,fog:1.48,snow:2.4,wind:2.35},
 {label:'Amber timberline',sun:[-.91,.45,-.24],key:[1.0,.79,.54],sky:[.51,.62,.74],mist:[.79,.79,.75],light:.73,fog:1.04,snow:.78,wind:.60}
];
const LIGHTS={
 day:{label:'Alpine daylight',sun:[-.46,.92,-.31],key:[1.0,.97,.88],sky:[.61,.72,.83],mist:[.78,.86,.92],light:.60,night:0,flare:.65,grade:[1.015,1.005,.99],saturation:1.02},
 golden:{label:'Golden hour',sun:[-.89,.43,-.32],key:[1.0,.76,.43],sky:[.50,.62,.77],mist:[.80,.77,.69],light:.76,night:0,flare:1.0,grade:[1.04,1.005,.96],saturation:1.04},
 blue:{label:'Blue hour',sun:[-.65,.48,-.59],key:[.79,.84,1.0],sky:[.35,.47,.68],mist:[.42,.53,.70],light:.43,night:.38,flare:.22,grade:[1.015,.99,1.035],saturation:.96},
 night:{label:'Moonlit mountain',sun:[-.45,.76,-.46],key:[.54,.72,1.0],sky:[.17,.25,.37],mist:[.12,.21,.34],light:.43,night:1,flare:.17,grade:[.98,1.015,1.04],saturation:.96}
};
export const ATMOSPHERES=PROFILES.map(p=>p.label);
export const TIME_OF_DAY=['auto','day','golden','blue','night'];
export const WEATHER=['auto','clear','flurries','snow'];

export function weatherAt(z,seed,override=null,conditions={}){
 const blend=biomeBlend(z),manual=Number.isInteger(override)&&override>=0&&override<PROFILES.length;
 const a=PROFILES[manual?override:blend.a],b=PROFILES[manual?override:blend.b],t=manual?0:blend.t;
 const arr=k=>a[k].map((v,i)=>mix(v,b[k][i],t)),num=k=>mix(a[k],b[k],t);
 const timeOfDay=TIME_OF_DAY.includes(conditions?.timeOfDay)?conditions.timeOfDay:'auto';
 const weather=WEATHER.includes(conditions?.weather)?conditions.weather:'auto';
 const result={label:t>.5?b.label:a.label,sun:arr('sun'),key:arr('key'),sky:arr('sky'),mist:arr('mist'),light:num('light'),fog:num('fog'),snow:num('snow'),wind:num('wind'),night:0,flare:.66,grade:[1.025,1.005,.98],saturation:1.02,timeOfDay,weather};
 if(timeOfDay!=='auto'){
  const preset=LIGHTS[timeOfDay];
  // Return fresh arrays: callers may prepare uniforms without mutating presets.
  Object.assign(result,preset,{sun:[...preset.sun],key:[...preset.key],sky:[...preset.sky],mist:[...preset.mist],grade:[...preset.grade]});
 }
 if(weather==='clear'){result.snow=0;result.fog*=.42;result.wind*=.65}
 if(weather==='flurries'){result.snow=.82;result.fog=Math.max(.68,result.fog*.85);result.wind=Math.max(.72,result.wind*.75)}
 if(weather==='snow'){result.snow=2.65;result.fog=Math.max(1.45,result.fog);result.wind=Math.max(1.75,result.wind)}
 result.cloud=weather==='clear'?0:weather==='snow'?.82:weather==='flurries'?.30:clamp((result.snow-.3)/2.65,0,.72);
 result.light*=1-result.cloud*.29;
 result.flare*=1-result.cloud*.83;
 result.shadow=.86-result.cloud*.39;
 result.wind*=.90+.14*Math.sin(z*.014+seed%21);
 result.snowTint=result.night>.65?[.59,.76,.98]:result.night>.1?[.76,.84,1.0]:[.94,.97,1.0];
 if(weather!=='auto'){
  const adjective=result.night>.65?'Moonlit':timeOfDay==='blue'?'Blue hour':timeOfDay==='golden'?'Golden':timeOfDay==='day'?'Alpine':'Mountain';
  result.label=weather==='snow'?adjective+' snowfall':weather==='flurries'?adjective+' flurries':timeOfDay==='auto'?'Clear mountain':result.label;
 }
 return result;
}
