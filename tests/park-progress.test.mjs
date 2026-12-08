import test from 'node:test';
import assert from 'node:assert/strict';
import {PARK_GOALS,parkGoals,goalProgress,nextMedal,normalizeParkJournal,recordParkSession,parkAdvice} from '../src/park-progress.js';

const ride=(patch={})=>({park:true,gear:'board',seed:42,score:6400,distance:1500,finished:true,tricks:8,bestTrick:2100,bails:0,bestChain:3,parkStats:{stomped:4,clean:3,sketchy:1,perfectPops:2,railMetres:22.5,unique:5,longestCombo:3},...patch});

test('local park journal recovers corrupted saves and rejects forged skill keys',()=>{
 for(const value of [null,undefined,'broken',[],27])assert.deepEqual(normalizeParkJournal(value),normalizeParkJournal({}));
 const journal=normalizeParkJournal({runs:3,completed:8,bestTrick:Infinity,lastSeed:-3,bestByGear:{board:NaN,ski:-9},goals:['first-tracks','first-tracks','unknown',{}]});
 assert.equal(journal.completed,3);assert.equal(journal.bestTrick,0);assert.equal(journal.lastSeed,null);
 assert.deepEqual(journal.bestByGear,{board:0,ski:0});assert.deepEqual(journal.goals,['first-tracks']);
});

test('park results keep equipment records separate and preserve earned skills',()=>{
 const first=recordParkSession({},ride());
 assert.equal(first.personalBest,true);assert.equal(first.newGoals.length,PARK_GOALS.length);
 assert.deepEqual(first.journal.bestByGear,{board:6400,ski:0});assert.equal(first.journal.completed,1);
 const old=structuredClone(first.journal),second=recordParkSession(first.journal,ride({gear:'ski',score:4200,finished:false,distance:400}));
 assert.deepEqual(first.journal,old,'recording must not mutate the prior saved object');
 assert.deepEqual(second.journal.bestByGear,{board:6400,ski:4200});assert.deepEqual(second.newGoals,[]);
 assert.equal(second.journal.runs,2);assert.equal(second.journal.completed,1);
 assert.equal(recordParkSession(second.journal,ride({score:12})).personalBest,false);
});

test('non-park, invalid and unstarted runs never write a park result',()=>{
 const before=normalizeParkJournal({runs:8,bestByGear:{board:20000,ski:8000}});
 for(const invalid of [null,ride({park:false}),ride({distance:0}),ride({score:Infinity}),ride({score:-1})]){
  const result=recordParkSession(before,invalid);assert.deepEqual(result.journal,before);assert.deepEqual(result.newGoals,[]);
 }
});

test('skills use actual landed totals and do not credit a near miss',()=>{
 const goals=parkGoals(ride({tricks:0,bestChain:2.5,parkStats:{stomped:2,perfectPops:1,railMetres:19.99,unique:3,longestCombo:2.5}}));
 assert.equal(goals.filter(g=>g.done).length,0);
 assert.equal(parkGoals(ride()).filter(g=>g.done).length,6);
 assert.equal(parkGoals(ride({parkStats:{railMetres:100}})).find(g=>g.id==='rail-rider').value,20);
});

test('medal target advances at exact boundaries and stays bounded past gold',()=>{
 assert.deepEqual(nextMedal(3499),{name:'bronze',target:3500,remaining:1,progress:3499/3500});
 assert.equal(nextMedal(3500).name,'silver');assert.equal(nextMedal(8000).name,'gold');
 assert.equal(nextMedal(15000).remaining,0);assert.equal(nextMedal(999999).progress,1);
 assert.equal(nextMedal(NaN).remaining,3500);
});

test('unfinished fractional skills never display a rounded completed target',()=>{
 const goals=parkGoals(ride({bestChain:2.75,parkStats:{railMetres:19.99}}));
 const flow=goals.find(g=>g.id==='flow-state'),rail=goals.find(g=>g.id==='rail-rider');
 assert.equal(flow.done,false);assert.equal(goalProgress(flow),'×2.75 / ×3');
 assert.equal(rail.done,false);assert.equal(goalProgress(rail),'19.9 / 20 m');
});

test('debrief gives a concrete next step based on the completed line',()=>{
 assert.match(parkAdvice(ride({bails:2})),/finish your flip/);
 assert.match(parkAdvice(ride({parkStats:{unique:1}})),/different grab/);
 assert.match(parkAdvice(ride({parkStats:{unique:5,perfectPops:0}})),/kicker lip/);
 assert.match(parkAdvice(ride()),/other equipment/);
});
