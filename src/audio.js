// Studio soundscape. An original score (composed with Suno) streams through two
// crossfading decks; ElevenLabs foley plays as crossfaded ambience loops and
// varied one-shots. Everything is mixed through Web Audio buses and stays optional.
const AUDIO_ROOT='../assets/audio/';
export const MUSIC={basecamp:'music/basecamp.mp3','descent-1':'music/descent-1.mp3','descent-2':'music/descent-2.mp3',zen:'music/zen.mp3','park-1':'music/park-1.mp3','park-2':'music/park-2.mp3'};
export const PLAYLISTS={home:['basecamp'],endless:['descent-1','descent-2'],daily:['descent-2','descent-1'],zen:['zen'],park:['park-1','park-2']};
export const LOOPS=['wind','carve','powder','ice','rush','grind'];
export const SHOTS={jump:3,land:3,spin:2,collect:1,near:3,brake:2,stumble:2,crash:2,recovered:1,region:1,click:1,start:1,shutter:1,best:1,results:1,launch:2,stomp:2,grab:2,flip:2,railon:2,bail:1,cheer:2,medal:1};
export const SCENES={home:'home',results:'home',endless:'endless',daily:'daily',zen:'zen',park:'park'};
export function audioFiles(){return [...Object.values(MUSIC),...LOOPS.map(n=>'sfx/'+n+'-loop.mp3'),...Object.entries(SHOTS).flatMap(([n,count])=>Array.from({length:count},(_,i)=>'sfx/'+n+'-'+(i+1)+'.mp3'))]}
const assetURL=path=>new URL(AUDIO_ROOT+path,import.meta.url).href;
const clamp01=v=>Math.max(0,Math.min(1,v));
// Collecting markers in quick succession climbs a pentatonic ladder.
const LADDER=[0,2,4,7,9,12];
const MUSIC_FADE=2.4,TRACK_TAIL=4.5;

// Make the fire locally, once per audio context. The draught is a low band
// of noise, with short bursts as the wood splits and quieter after-crackles.
// The two channels share the draught, but the embers move across the grate.
export const FIRE_RATE=24000;
export function fillFire(left,right,random=Math.random){
 let low=0,sub=0,air=0,gust=.5;
 for(let i=0;i<left.length;i++){
  const sample=random()*2-1;
  if(i%6000===0)gust=random();
  air+=.0003*(gust-air);
  low+=.044*(sample-low);
  sub+=.017*(low-sub);
  left[i]=right[i]=(low-sub)*(.40+.34*air)+.005*sample;
 }
 for(let i=0;i<left.length;){
  const loud=random()<.16;
  const peak=loud?.22+.24*random():.024+.11*random();
  const pan=.22+.56*random(),decay=loud?.989+random()*.008:.94+random()*.045;
  let wood=0,edge=0;
  for(let j=i,a=peak;j<left.length&&a>.0005;j++,a*=decay){
   const w=random()*2-1;
   edge+=.78*(w-edge);
   wood+=.14*(edge-wood);
   const crack=a*(.94*edge+.6*wood);
   left[j]+=crack*(1.18-pan);
   right[j]+=crack*(.18+pan);
  }
  i+=Math.floor(FIRE_RATE*(.004+Math.pow(random(),2)*.19));
 }
}

export class Soundscape{
 constructor(){this.ctx=null;this.enabled=true;this.music=.7;this.sfx=.85;this.list='home';this.index=0;this.muffled=false;this.hidden=false;this.decks=[];this.active=null;this.loops={};this.buffers=new Map();this.loading=null;this.recent={};this.duckUntil=0;this.braking=false;this.brakeAt=0;this.turns=0;this.collectAt=-9;this.collectStep=0;this.flipping=false;this.grabbing=false}
 // Must run inside a user gesture: it creates the context and blesses the music decks.
 async unlock(){if(!this.enabled)return;try{
  if(!this.ctx||this.ctx.state==='closed')this.build();
  this.prime();
  if(this.ctx.state==='suspended'&&!this.hidden)await this.ctx.resume();
  this.load();this.playList(.8);
 }catch{/* Audio is optional. */}}
 build(){
  const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Web Audio is unavailable');
  const c=this.ctx=new C({latencyHint:'interactive'});this.decks=[];this.active=null;this.primed=false;
  const glue=c.createDynamicsCompressor();glue.threshold.value=-12;glue.knee.value=10;glue.ratio.value=3;glue.attack.value=.004;glue.release.value=.22;glue.connect(c.destination);
  this.master=c.createGain();this.master.gain.value=this.enabled?1:0;this.master.connect(glue);
  this.tone=c.createBiquadFilter();this.tone.type='lowpass';this.tone.frequency.value=18000;this.tone.Q.value=.4;
  this.musicBus=c.createGain();this.musicBus.gain.value=this.musicLevel();this.tone.connect(this.musicBus);this.musicBus.connect(this.master);
  this.sfxBus=c.createGain();this.sfxBus.gain.value=this.sfx;this.sfxBus.connect(this.master);
  for(let i=0;i<2;i++){
   const el=new Audio();el.preload='auto';el.setAttribute('playsinline','');
   const g=c.createGain();g.gain.value=0;c.createMediaElementSource(el).connect(g);g.connect(this.tone);
   const deck={el,g,track:null,stopTimer:0};el.addEventListener('ended',()=>{if(deck===this.active)this.advance(.6)});this.decks.push(deck);
  }
  const fade=n=>Float32Array.from({length:n},(_,i)=>Math.sin(i/(n-1)*Math.PI/2));
  this.fadeIn=fade(64);this.fadeOut=this.fadeIn.slice().reverse();
  const hearth=c.createBuffer(2,FIRE_RATE*19,FIRE_RATE);
  fillFire(hearth.getChannelData(0),hearth.getChannelData(1));
  for(const name of [...LOOPS,'hearth']){const f=c.createBiquadFilter(),g=c.createGain();f.type=name==='rush'?'bandpass':'lowpass';f.frequency.value=name==='rush'?2200:3000;f.Q.value=name==='rush'?.7:.5;g.gain.value=0;f.connect(g);g.connect(this.sfxBus);this.loops[name]={f,g,next:0,buffer:name==='hearth'?hearth:null}}
 }
 // iOS only lets a media element start inside a gesture; start both decks silently once.
 prime(){if(this.primed)return;this.primed=true;for(const d of this.decks){if(!d.track){d.track=this.trackFor(0);d.el.src=assetURL(MUSIC[d.track])}const p=d.el.play();if(p)p.then(()=>{if(d!==this.active)d.el.pause()},()=>{})}}
 load(){
  if(this.loading||!this.ctx)return this.loading;const c=this.ctx;
  const decode=data=>new Promise((resolve,reject)=>{const p=c.decodeAudioData(data,resolve,reject);if(p&&p.catch)p.catch(reject)});
  const fetchBuffer=path=>fetch(assetURL(path)).then(r=>{if(!r.ok)throw Error(path);return r.arrayBuffer()}).then(decode);
  const jobs=[...LOOPS.map(name=>fetchBuffer('sfx/'+name+'-loop.mp3').then(b=>{this.loops[name].buffer=b})),
   ...Object.entries(SHOTS).flatMap(([name,count])=>Array.from({length:count},(_,i)=>fetchBuffer('sfx/'+name+'-'+(i+1)+'.mp3').then(b=>{const list=this.buffers.get(name)||[];list[i]=b;this.buffers.set(name,list)})))];
  return this.loading=Promise.allSettled(jobs);
 }
 musicLevel(){return .62*this.music*this.music}
 setMix(music,sfx){this.music=clamp01(music);this.sfx=clamp01(sfx);if(!this.ctx)return;const t=this.ctx.currentTime;this.musicBus.gain.setTargetAtTime(this.musicLevel(),t,.08);this.sfxBus.gain.setTargetAtTime(this.sfx,t,.08);if(this.music>0)this.playList(1.2);else for(const d of this.decks)this.stopDeck(d,.3)}
 setEnabled(value){
  this.enabled=!!value;if(!this.ctx||this.ctx.state==='closed')return;
  this.master.gain.setTargetAtTime(this.enabled?1:0,this.ctx.currentTime,.08);
  if(this.enabled){this.load();this.playList(1.2)}else for(const d of this.decks)this.stopDeck(d,.35);
 }
 setHidden(hidden){
  this.hidden=!!hidden;if(!this.ctx||this.ctx.state==='closed')return;
  if(this.hidden){for(const d of this.decks)d.el.pause();this.ctx.suspend().catch(()=>{})}
  else if(this.enabled){this.ctx.resume().then(()=>{if(this.active&&this.music>0)this.active.el.play().catch(()=>{})},()=>{})}
 }
 // Scenes: home, results, endless, daily, zen, or paused (keeps the current piece, muffled).
 setScene(scene){
  this.muffled=scene==='paused';const list=SCENES[scene];
  if(list&&list!==this.list){this.list=list;this.index=list==='endless'||list==='park'?Math.floor(Math.random()*PLAYLISTS[list].length):0;this.playList(MUSIC_FADE,true)}
  if(this.ctx)this.tone.frequency.setTargetAtTime(this.muffled?720:18000,this.ctx.currentTime,.12);
 }
 trackFor(index){const list=PLAYLISTS[this.list];return list[index%list.length]}
 playList(fade,restart=false){
  if(!this.ctx||!this.enabled||this.hidden||this.music<=0||this.ctx.state==='closed')return;
  const track=this.trackFor(this.index);
  if(!restart&&this.active?.track===track&&!this.active.el.ended){this.rampDeck(this.active,1,fade);if(this.active.el.paused)this.active.el.play().catch(()=>{});return}
  this.crossfade(track,fade);
 }
 advance(fade=TRACK_TAIL){this.index=(this.index+1)%PLAYLISTS[this.list].length;this.crossfade(this.trackFor(this.index),fade)}
 crossfade(track,fade){
  const next=this.decks.find(d=>d!==this.active)||this.decks[0],previous=this.active;if(!next)return;
  clearTimeout(next.stopTimer);
  if(next.track!==track||!next.el.src){next.track=track;next.el.src=assetURL(MUSIC[track])}
  try{next.el.currentTime=0}catch{}
  next.el.play().catch(()=>{});this.active=next;this.rampDeck(next,1,fade,true);
  if(previous&&previous!==next)this.stopDeck(previous,fade);
 }
 rampDeck(d,value,fade,fromSilence=false){const t=this.ctx.currentTime,g=d.g.gain;g.cancelScheduledValues(t);g.setValueAtTime(fromSilence?0:g.value,t);g.linearRampToValueAtTime(value,t+Math.max(.05,fade))}
 stopDeck(d,fade){if(!this.ctx)return;this.rampDeck(d,0,fade);clearTimeout(d.stopTimer);d.stopTimer=setTimeout(()=>{if(d!==this.active||!this.enabled||this.music<=0)d.el.pause()},fade*1000+120)}
 duck(seconds){if(this.ctx)this.duckUntil=Math.max(this.duckUntil,this.ctx.currentTime+seconds)}
 ready(){return !!(this.enabled&&this.ctx&&this.ctx.state==='running')}
 pump(loop){
  const b=loop.buffer;if(!b)return;const c=this.ctx,now=c.currentTime;
  // Skip codec padding at both ends and overlap each pass with an equal-power crossfade.
  const trim=Math.min(.06,b.duration*.05),span=b.duration-trim*2,xf=Math.min(.45,span*.15);
  if(loop.next<now+.02)loop.next=now+.03;
  while(loop.next<now+.6){
   const at=loop.next,s=c.createBufferSource(),g=c.createGain();s.buffer=b;g.gain.value=0;
   g.gain.setValueCurveAtTime(this.fadeIn,at,xf);g.gain.setValueCurveAtTime(this.fadeOut,at+span-xf,xf);
   s.connect(g);g.connect(loop.f);s.start(at,trim,span);s.onended=()=>{s.disconnect();g.disconnect()};loop.next=at+span-xf;
  }
 }
 update(run,active,info={}){
  if(!this.ready())return;const c=this.ctx,t=c.currentTime,L=this.loops;
  for(const name of LOOPS)this.pump(L[name]);
  const d=this.active;if(d&&!d.el.paused&&Number.isFinite(d.el.duration)&&d.el.duration-d.el.currentTime<TRACK_TAIL&&d.el.duration>TRACK_TAIL*2)this.advance();
  this.musicBus.gain.setTargetAtTime(this.musicLevel()*(t<this.duckUntil?.42:1),t,t<this.duckUntil?.06:.6);
  const riding=!!(active&&run),s=riding?clamp01(run.speed/29):0,ground=riding&&run.air===0,turn=riding?Math.abs(run.turn):0,tuck=riding?run.tuck:0,surface=info.surface||'packed';
  const set=(param,value,tc)=>param.setTargetAtTime(value,t,tc);
  const fire=info.hearth||0;
  if(fire)this.pump(L.hearth);
  set(L.hearth.g.gain,fire*.33,.17);
  set(L.hearth.f.frequency,1900+fire*4800,.22);
  set(L.wind.g.gain,riding?.16+s*.42:fire?.11*(1-.82*fire):this.list==='home'?.11:.05,.4);
  set(L.wind.f.frequency,riding?650+s*4800:fire?470:850,.3);
  set(L.rush.g.gain,riding?Math.pow(s,2.1)*(.22+tuck*.42):0,.25);set(L.rush.f.frequency,1300+s*2900,.3);
  const carve=ground?(.14+s*.48+turn*.34)*(run.recovery>0?.55:1)*(info.brake?1.2:1):0;
  for(const [name,match] of [['carve','packed'],['powder','powder'],['ice','ice']]){set(L[name].g.gain,surface===match?carve:0,ground?.09:.025);set(L[name].f.frequency,ground?1800+s*8000+turn*3500:900,.12)}
  // A whoosh for each half rotation while airborne.
  if(riding&&run.air>0){const turns=Math.floor(Math.abs(run.spin)/Math.PI+.15);if(turns>this.turns)this.shot('spin',.55+Math.min(.25,turns*.08),{rate:1+turns*.03});this.turns=turns}else this.turns=0;
  // The park: a log under the board, a whoosh as a flip begins, a slap as a grab is taken.
  const railStress=riding&&run.grind?Math.min(1,Math.abs(run.railBalance||0)):0;
  set(L.grind.g.gain,riding&&run.grind?.20+s*.50+railStress*.08:0,.04);set(L.grind.f.frequency,2600+s*5200+railStress*1600,.1);
  if(riding&&run.park&&run.air>0){const flipping=run.flip>.15,grabbing=run.grab>.28;if(flipping&&!this.flipping)this.shot('flip',.62);if(grabbing&&!this.grabbing)this.shot('grab',.7);this.flipping=flipping;this.grabbing=grabbing}else{this.flipping=false;this.grabbing=false}
  const braking=!!(riding&&ground&&info.brake&&!run.grind);
  if(braking&&!this.braking&&s>.3&&t-this.brakeAt>.75){this.brakeAt=t;this.shot('brake',.45+s*.35)}
  this.braking=braking;
 }
 cue(event,run){
  if(!this.ready())return;const t=this.ctx.currentTime,park=!!run?.park;
  if(event==='jump')this.shot('jump',.7);
  else if(event==='launch')this.shot('launch',.78);
  else if(event==='pop'){const perfect=run.takeoffQuality==='perfect';this.shot('launch',perfect?.92:.80,{rate:perfect?1.14:1.04});this.shot('jump',perfect?.48:.35)}
  else if(event==='grind')this.shot('railon',.85);
  else if(event==='railoff')this.shot('jump',.38,{rate:1.12});
  else if(event==='railstyle')this.shot('grab',.35,{rate:1.08});
  else if(event==='railslip')this.shot('brake',.4,{rate:.88});
  else if(event==='bail'){this.shot('bail',.8);this.shot('stumble',.55);this.duck(1.1)}
  else if(event==='finish')this.shot('cheer',.7);
  else if(event==='land')this.shot(park?'stomp':'land',park?.62:.75);
  // A park trick lands with a stomp and a chime that climbs with the chain; a big one draws cowbells.
  else if(event==='trick'&&park){const quality=run.lastTrickDetail?.quality||'clean',stomped=quality==='stomped';this.shot('stomp',stomped?.95:quality==='sketchy'?.5:.75,{rate:stomped?.94:1.06});this.shot('collect',quality==='sketchy'?.19:.34,{rate:Math.pow(2,LADDER[Math.min(LADDER.length-1,Math.round((run.chain-1)*2))]/12),delay:.07,jitter:0});if(run.lastTrick>=1400&&quality!=='sketchy'){this.shot('cheer',.5,{delay:.16});this.duck(1.3)}}
  else if(event==='trick'){this.shot('land',.9);this.shot('collect',.28,{rate:Math.pow(2,7/12),delay:.06})}
  else if(event==='collect'){this.collectStep=t-this.collectAt<2.4?Math.min(this.collectStep+1,LADDER.length-1):0;this.collectAt=t;this.shot('collect',.62,{rate:Math.pow(2,LADDER[this.collectStep]/12),jitter:0})}
  else if(event==='near')this.shot('near',.62,{pan:(Math.random()-.5)*.9});
  else if(event==='stumble'){this.shot('stumble',.85);this.duck(1.4)}
  else if(event==='crash'){this.shot('crash',.95);this.duck(3)}
  else if(event==='recovered'){this.shot('recovered',.7,{jitter:0});this.duck(1.2)}
 }
 // Interface and moment sounds: click, start, shutter, region, best, results.
 ui(name,{delay=0}={}){
  if(!this.ready())return;
  const gain={click:.32,start:.6,shutter:.6,region:.5,best:.75,results:.62,medal:.8}[name]??.5;
  if(name==='best'||name==='results'||name==='medal')this.duck(3.4+delay);
  this.shot(name,gain,{delay,jitter:name==='click'?.08:0});
 }
 shot(name,gain=1,o={}){
  const c=this.ctx,list=this.buffers.get(name)?.filter(Boolean);
  if(!list?.length){this.synth(name,o.delay||0);return}
  let i=Math.floor(Math.random()*list.length);if(list.length>1&&i===this.recent[name])i=(i+1)%list.length;this.recent[name]=i;
  const s=c.createBufferSource(),g=c.createGain(),jitter=o.jitter??.07;
  s.buffer=list[i];s.playbackRate.value=(o.rate||1)*(1+(Math.random()-.5)*jitter);g.gain.value=gain*(1+(Math.random()-.5)*jitter);
  let out=g;if(o.pan&&c.createStereoPanner){out=c.createStereoPanner();out.pan.value=o.pan;g.connect(out)}
  s.connect(g);out.connect(this.sfxBus);s.onended=()=>{s.disconnect();g.disconnect();out.disconnect()};s.start(c.currentTime+(o.delay||0));
 }
 // Small synthesized stand-ins while recorded sounds are still loading.
 synth(name,delay=0){
  const pairs={collect:[660,880],jump:[280,440],land:[160,90],crash:[120,55],stumble:[185,95],recovered:[523.25,987.77],best:[523.25,1046.5],results:[392,523.25]};
  const pair=pairs[name];if(!pair||!this.ctx)return;
  const c=this.ctx,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type='sine';
  o.frequency.setValueAtTime(pair[0],t);o.frequency.exponentialRampToValueAtTime(pair[1],t+.18);
  g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(name==='crash'?.21:.08,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.29);
  o.connect(g);g.connect(this.sfxBus);o.onended=()=>{o.disconnect();g.disconnect()};o.start(t);o.stop(t+.3);
 }
}
