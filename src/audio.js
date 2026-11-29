// Procedural audio: two independently filtered noise layers and short event tones.
export class Soundscape{
 constructor(){this.ctx=null;this.enabled=true;this.master=null}
 async unlock(){if(!this.enabled)return;try{if(!this.ctx||this.ctx.state==='closed'){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=this.ctx=new C();const buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate),d=buffer.getChannelData(0);let last=0;for(let i=0;i<d.length;i++){const white=Math.random()*2-1;last=(last+.035*white)/1.02;d[i]=last*.8+white*.2}
 this.master=c.createGain();this.master.gain.value=.27;this.master.connect(c.destination);
 const layer=(type,freq,gain)=>{const s=c.createBufferSource();s.buffer=buffer;s.loop=true;const f=c.createBiquadFilter();f.type=type;f.frequency.value=freq;const g=c.createGain();g.gain.value=gain;s.connect(f);f.connect(g);g.connect(this.master);s.start();return {f,g}};
 this.wind=layer('lowpass',430,.08);this.snow=layer('bandpass',1300,0);
 }if(this.ctx.state==='suspended')await this.ctx.resume()}catch{/* Audio is optional. */}}
 setEnabled(value){this.enabled=!!value;if(this.master&&this.ctx.state!=='closed')this.master.gain.setTargetAtTime(this.enabled?.27:0,this.ctx.currentTime,.08)}
 update(run,active){if(!this.ctx||!this.wind||this.ctx.state!=='running')return;active=!!(active&&run);const t=this.ctx.currentTime,s=active?Math.max(0,Math.min(1,run.speed/29)):0;
 this.wind.g.gain.setTargetAtTime(active?.045+s*.27:0,t,.2);this.wind.f.frequency.setTargetAtTime(300+s*1200,t,.2);this.snow.g.gain.setTargetAtTime(active&&run.air===0?.045+s*.13+Math.abs(run.turn)*.13:0,t,.06);this.snow.f.frequency.setTargetAtTime(850+s*1800,t,.1)}
 cue(event){
  if(!this.enabled||!this.ctx||!this.master||this.ctx.state!=='running')return;
  const c=this.ctx,pair=event==='collect'?[660,880]:event==='jump'?[280,440]:event==='land'?[160,90]:event==='crash'?[120,55]:event==='stumble'?[185,95]:[330,440];
  // A soft low thump marks a stumble; a small rising bell rewards a clean line.
  const notes=event==='recovered'?[[523.25,659.25,0],[783.99,987.77,.13]]:[[...pair,0]];
  for(const [from,to,delay] of notes){
   const t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type='sine';
   o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+.18);
   g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(event==='crash'?.21:event==='stumble'?.065:event==='recovered'?.05:.10,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.29);
   o.connect(g);g.connect(this.master);o.onended=()=>{o.disconnect();g.disconnect()};o.start(t);o.stop(t+.3);
  }
 }
}
