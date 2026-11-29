import {biomeBlend,mix,clamp} from './world.js';
const PROFILES=[
 {label:'Golden morning',sun:[-.82,.64,-.40],key:[1.0,.90,.73],sky:[.59,.67,.74],mist:[.76,.82,.82],light:.66,fog:.88,snow:.65,wind:.72},
 {label:'Clear alpine light',sun:[-.61,.90,-.28],key:[1.0,.96,.84],sky:[.65,.73,.79],mist:[.80,.85,.86],light:.62,fog:.55,snow:.30,wind:1.15},
 {label:'Glacial blue',sun:[-.71,.61,-.52],key:[.86,.95,1.0],sky:[.55,.68,.80],mist:[.68,.79,.88],light:.56,fog:1.18,snow:1.05,wind:.85},
 {label:'Highland flurries',sun:[-.58,.84,-.42],key:[.92,.96,1.0],sky:[.63,.70,.75],mist:[.73,.79,.82],light:.39,fog:1.52,snow:2.4,wind:2.35},
 {label:'Amber timberline',sun:[-.91,.45,-.24],key:[1.0,.82,.61],sky:[.52,.63,.71],mist:[.80,.81,.77],light:.73,fog:1.20,snow:.82,wind:.60}
];
export const ATMOSPHERES=PROFILES.map(p=>p.label);
export function weatherAt(z,seed,override=null){
 const blend=biomeBlend(z),manual=Number.isInteger(override)&&override>=0&&override<PROFILES.length;
 const a=PROFILES[manual?override:blend.a],b=PROFILES[manual?override:blend.b],t=manual?0:blend.t;
 const arr=k=>a[k].map((v,i)=>mix(v,b[k][i],t)),num=k=>mix(a[k],b[k],t);
 const wind=num('wind')*(.90+.14*Math.sin(z*.014+seed%21));
 return {label:t>.5?b.label:a.label,sun:arr('sun'),key:arr('key'),sky:arr('sky'),mist:arr('mist'),light:num('light'),fog:num('fog'),snow:num('snow'),wind};
}
