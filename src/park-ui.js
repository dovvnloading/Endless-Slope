import {PARK,CHAIN_WINDOW,parkChapter} from './park.js';
import {nextMedal,parkGoals,goalProgress,PARK_GOALS,parkAdvice} from './park-progress.js';

const number=n=>Math.round(n||0).toLocaleString('en-US');
const title=s=>s?String(s)[0].toUpperCase()+String(s).slice(1):'';
// Text changes only when its value changes. In particular, the rapidly changing
// airborne preview is not a live region; only the completed landing is announced.
export class ParkUI{
 constructor(find){this.$=find;this.reset()}
 reset(){this.until=0;this.result=null;this.lastFeature=null}
 text(id,value){const e=this.$(id),text=String(value);if(e.textContent!==text)e.textContent=text}
 event(event,run){
  if(!run.park)return;
  if(event==='trick'){
   const d=run.lastTrickDetail||{},labels=[];
   labels.push(title(d.quality||run.landingQuality||'clean')+' landing');
   if(d.switch)labels.push('Switch');
   if(d.repeat)labels.push('Try a new combination');else if(d.variety>1)labels.push('Variety bonus');
   this.result={name:run.lastTrickName,points:'+'+number(run.lastTrick),detail:labels.join(' · '),quality:d.quality||'clean',phase:'LANDED'};
   this.until=run.time+3;
   this.text('trick-announcer',run.lastTrickName+'. '+labels.join('. ')+'. '+number(run.lastTrick)+' points.');
  }else if(event==='bail'||event==='railslip'){
   this.result={name:event==='railslip'?'Find the centre':'Shake it off',points:'',detail:event==='railslip'?'Use gentle turns to balance.':run.lastTrickDetail?.reason==='impact'?'Find clear snow for the landing.':'Complete the flip before landing.',quality:'bail',phase:'NEXT ONE IS YOURS'};
   this.until=run.time+2.6;this.text('trick-announcer',this.result.name+'. '+this.result.detail);
  }
 }
 update(run,state){
  const park=!!run.park,guide=this.$('park-guide'),card=this.$('trick-card');
  guide.hidden=!park;this.$('chain-meter').hidden=!park;
  if(!park){card.hidden=true;return}
  const chapter=parkChapter(run.z),next=run.featureHint,medal=nextMedal(run.score),active=state==='playing',ski=run.gear==='ski';
  this.text('park-chapter',String(chapter.index+1).padStart(2,'0')+' / '+chapter.name.toUpperCase());
  this.text('park-feature',next?next.name:run.z>=PARK.finish?'Line complete':'Finish arch');
  this.text('park-feature-distance',next?number(Math.max(0,next.distance))+' m':number(Math.max(0,PARK.finish-run.z))+' m');
  const close=!!next&&next.distance<45;
  guide.classList.toggle('feature-near',close);
  this.text('park-feature-hint',next?.type==='rail'?(ski?'Centre the skis':'Centre the board')+' · keep your balance':next?.type==='kicker'?'Ride the ramp · jump at the lip':'Bring your line home');
  this.text('park-medal',medal.remaining?number(medal.remaining)+' to '+title(medal.name):'Gold secured');
  this.$('park-medal-progress').style.width=medal.progress*100+'%';
  this.$('chain-fill').style.width=Math.max(0,Math.min(1,(run.chainTime||0)/CHAIN_WINDOW))*100+'%';
  this.text('chain-caption',run.chain>1?'Keep the line alive':run.switchRiding?'Riding switch':'Find your flow');
  const preview=run.trickPreview,air=!!preview&&(run.air>0||run.grind),landed=this.result&&run.time<this.until;
  card.hidden=!active||(!air&&!landed)||run.recovery>0;
  if(card.hidden)return;
  card.dataset.quality=air?'building':this.result.quality;
  this.text('trick-phase',air?run.grind?'ON THE RAIL':'IN THE AIR':this.result.phase);
  this.text('trick-name',air?preview.name:this.result.name);
  this.text('trick-points',air?number(preview.points)+' pending':this.result.points);
  this.text('trick-detail',air?(run.grind?(Math.abs(run.railBalance)>.65?'Ease back toward centre':run.railStyle?run.railStyle+' · hold your balance':(ski?'Tuck to ski slide':'Tuck to boardslide')+' · jump to exit'):preview.landing==='bail'?'Finish the flip before landing':run.grabActive?'Release the grab to spot your landing':run.takeoffQuality==='perfect'?'Perfect pop · make it count':'Release the turn to line up the landing'):this.result.detail);
  const balance=this.$('rail-balance');balance.hidden=!air||!run.grind;
  if(!balance.hidden){const value=Math.max(-1,Math.min(1,run.railBalance||0));balance.setAttribute('aria-valuenow',String(Math.round(value*100)));this.$('rail-balance-mark').style.left=(value+1)*50+'%';balance.dataset.danger=String(Math.abs(value)>.65)}
 }
 report(run,journal,newGoals=[]){
  const panel=this.$('park-report');panel.hidden=!run.park;
  if(!run.park)return;
  const stats=run.parkStats||{},goals=parkGoals(run);
  this.text('park-report-name',run.bestTrickName||'Your next line starts here');
  this.text('park-report-chain','×'+(run.bestChain||1));
  this.text('park-report-landings',number((stats.stomped||0)+(stats.clean||0)));
  this.text('park-report-variety',number(stats.unique));
  this.text('park-report-advice',parkAdvice(run));
  this.text('park-report-goals',journal.goals.length+' / '+PARK_GOALS.length+' skills learned'+(newGoals.length?' · '+newGoals.length+' new':''));
  this.text('park-report-records','Board best '+(journal.bestByGear?.board?number(journal.bestByGear.board):'—')+' · Ski best '+(journal.bestByGear?.ski?number(journal.bestByGear.ski):'—'));
  this.$('park-goals').replaceChildren(...goals.map(goal=>{
   const li=document.createElement('li'),earned=journal.goals.includes(goal.id);li.className=earned?'earned':'';
   const name=document.createElement('strong');name.textContent=(earned?'✓ ':'')+goal.name;
   const detail=document.createElement('span');detail.textContent=goal.done?'This run':earned?'Learned':goalProgress(goal);
   const hint=document.createElement('small');hint.textContent=goal.hint;
   li.append(name,detail,hint);return li;
  }));
  this.$('park-report-details').open=false;
 }
}
