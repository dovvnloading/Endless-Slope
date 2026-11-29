// Versioned, reproducible UTC challenges. Records remain on this device.
export function dailyKey(date=new Date()){return date.toISOString().slice(0,10)}
export function seedForDay(day){
 let h=2166136261;
 for(const c of 'endless-slope-v2:'+day){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}
 return ((h>>>0)%2147483646)+1;
}
export function challengeRecord(records,day,result){
 const old=records?.[day];const best=!old||result.distance>old.distance||(result.distance===old.distance&&result.score>old.score);
 const next={...(records||{})};if(best)next[day]={distance:Math.max(0,Math.round(result.distance)),score:Math.max(0,Math.round(result.score)),gear:result.gear};
 for(const k of Object.keys(next).sort().reverse().slice(35))delete next[k];
 return {records:next,best};
}
export function parseSharedSeed(value){if(!/^[0-9]{1,10}$/.test(value??''))return null;const n=Number(value);return Number.isInteger(n)&&n>0&&n<2147483647?n:null}
