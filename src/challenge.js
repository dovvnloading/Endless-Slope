// Versioned, reproducible UTC challenges. Records remain on this device.
export function dailyKey(date=new Date()){return date.toISOString().slice(0,10)}
export function seedForDay(day){
 let h=2166136261;
 for(const c of 'endless-slope-v2:'+day){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}
 return ((h>>>0)%2147483646)+1;
}
function validDay(day){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
 const d=new Date(day+'T12:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===day;
}
function normalizedResult(result){
 if(!result||typeof result!=='object')return null;
 const {distance,score}=result;
 if(![distance,score].every(n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER))return null;
 return {distance:Math.round(distance),score:Math.round(score),gear:result.gear==='ski'?'ski':'board'};
}
export function normalizeRecords(records){
 if(!records||typeof records!=='object'||Array.isArray(records))return {};
 const next={};
 for(const day of Object.keys(records).filter(validDay).sort().reverse()){
  const result=normalizedResult(records[day]);if(result)next[day]=result;
  if(Object.keys(next).length===35)break;
 }
 return next;
}
export function challengeRecord(records,day,result){
 const next=normalizeRecords(records),candidate=normalizedResult(result);
 if(!validDay(day)||!candidate)return {records:next,best:false};
 const old=next[day];
 // Compare exactly the same displayed, persisted units on both sides.
 const best=!old||candidate.distance>old.distance||(candidate.distance===old.distance&&candidate.score>old.score);
 if(best)next[day]=candidate;
 for(const k of Object.keys(next).sort().reverse().slice(35))delete next[k];
 return {records:next,best};
}
export function parseSharedSeed(value){if(!/^[0-9]{1,10}$/.test(value??''))return null;const n=Number(value);return Number.isInteger(n)&&n>0&&n<2147483647?n:null}
