// A small local riding journal. Scoring stays in the simulation; this module
// only records what the rider has actually landed and explains the next step.
import {MEDALS} from './park.js';

const count=value=>Number.isFinite(value)&&value>=0?Math.min(Number.MAX_SAFE_INTEGER,Math.round(value)):0;
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
export const PARK_GOALS=Object.freeze([
 {id:'first-tracks',name:'First tracks',hint:'Land a scored trick.',target:1,value:r=>r.tricks||0},
 {id:'sure-footed',name:'Sure footed',hint:'Stomp three landings in one run.',target:3,value:r=>r.parkStats?.stomped||0},
 {id:'on-the-lip',name:'On the lip',hint:'Find two perfect takeoffs in one run.',target:2,value:r=>r.parkStats?.perfectPops||0},
 {id:'rail-rider',name:'Rail rider',hint:'Slide 20 metres of rail in one run.',target:20,value:r=>r.parkStats?.railMetres||0},
 {id:'own-your-style',name:'Own your style',hint:'Land four different tricks in one run.',target:4,value:r=>r.parkStats?.unique||0},
 {id:'flow-state',name:'Flow state',hint:'Build a ×3 chain.',target:3,value:r=>r.bestChain||1}
]);

export function parkGoals(run){return PARK_GOALS.map(goal=>({id:goal.id,name:goal.name,hint:goal.hint,target:goal.target,value:Math.min(goal.target,Math.max(0,goal.value(run))),done:goal.value(run)>=goal.target}))}
export function goalProgress(goal){
 if(goal.id==='flow-state')return '×'+goal.value+' / ×'+goal.target;
 if(goal.id==='rail-rider')return (Math.floor(goal.value*10)/10)+' / '+goal.target+' m';
 return Math.floor(goal.value)+' / '+goal.target;
}
export function nextMedal(score){
 const points=count(score),next=[...MEDALS].reverse().find(([,need])=>points<need);
 return next?{name:next[0],target:next[1],remaining:next[1]-points,progress:Math.min(1,points/next[1])}:{name:'gold',target:MEDALS[0][1],remaining:0,progress:1};
}
export function normalizeParkJournal(value){
 const saved=plain(value),best=plain(saved.bestByGear),known=new Set(PARK_GOALS.map(g=>g.id));
 return {version:1,runs:count(saved.runs),completed:Math.min(count(saved.completed),count(saved.runs)),bestByGear:{board:count(best.board),ski:count(best.ski)},bestTrick:count(saved.bestTrick),goals:[...new Set(Array.isArray(saved.goals)?saved.goals.filter(id=>known.has(id)):[])],lastSeed:Number.isInteger(saved.lastSeed)&&saved.lastSeed>0&&saved.lastSeed<2147483647?saved.lastSeed:null};
}
export function recordParkSession(value,run){
 const journal=normalizeParkJournal(value);
 if(!run?.park||!Number.isFinite(run.score)||run.score<0||!(run.distance>0))return {journal,newGoals:[],personalBest:false};
 const gear=run.gear==='ski'?'ski':'board',score=count(run.score),personalBest=score>journal.bestByGear[gear];
 const newGoals=parkGoals(run).filter(goal=>goal.done&&!journal.goals.includes(goal.id)).map(goal=>goal.id);
 journal.runs=count(journal.runs+1);journal.completed=count(journal.completed+Number(!!run.finished));
 journal.bestByGear[gear]=Math.max(journal.bestByGear[gear],score);journal.bestTrick=Math.max(journal.bestTrick,count(run.bestTrick));
 journal.goals.push(...newGoals);journal.lastSeed=Number.isInteger(run.seed)&&run.seed>0&&run.seed<2147483647?run.seed:journal.lastSeed;
 return {journal,newGoals,personalBest};
}
export function parkAdvice(run){
 if(run.bails>0)return 'Release the grab and finish your flip before the snow. A clean landing keeps the line alive.';
 if((run.parkStats?.unique||0)<3)return 'Mix a spin, a different grab and a rail slide. New combinations earn more style.';
 if((run.parkStats?.perfectPops||0)<2)return 'Jump just as you reach the kicker lip. A perfect pop gives your next trick more room.';
 if((run.bestChain||1)<3)return 'Link different clean tricks before the chain meter empties to reach ×3.';
 return 'A beautiful line. Ride this seed again with the other equipment and make it your own.';
}
