// The sound of the work, made from scratch: steel on marble, crumbs falling, files, and the room around it.
import {work} from './work.js';
let C=null,out,wet,tone,rasp,raspG,on=true,B={},next=0,beat=[0,0,0];const R=Math.random;
const buf=(...d)=>{const b=C.createBuffer(d.length,d[0].length,C.sampleRate);d.forEach((x,i)=>b.copyToChannel(x,i));return b};
export function start(){if(C){C.resume?.();return}const A=window.AudioContext||window.webkitAudioContext;if(!A)return;C=new A();out=C.createGain();out.gain.value=on?.9:0;const comp=C.createDynamicsCompressor();comp.threshold.value=-16;comp.ratio.value=5;out.connect(comp).connect(C.destination);
 const cv=C.createConvolver();wet=C.createGain();wet.gain.value=.55;wet.connect(cv).connect(out);
 raspG=C.createGain();raspG.gain.value=0;raspG.connect(out);raspG.connect(wet);
 // the sounds are made on another thread: the first click must not wait for them
 work('sounds',{sr:C.sampleRate}).then(q=>{cv.buffer=buf(...q.ir);const N=q.ns,W=q.wn;for(const k in q.B)B[k]=q.B[k].map(x=>buf(x));
  tone=C.createBufferSource();tone.buffer=buf(N);tone.loop=true;const tg=C.createGain(),tf=C.createBiquadFilter();tf.type='lowpass';tf.frequency.value=420;tg.gain.value=.045;tone.connect(tf).connect(tg).connect(out);tone.start();
  rasp=C.createBufferSource();rasp.buffer=buf(W);rasp.loop=true;const bp=C.createBiquadFilter();bp.type='bandpass';bp.frequency.value=2600;bp.Q.value=.8;rasp.connect(bp).connect(raspG);rasp.start()},()=>{})}
// breaking stone: n 0 a hammer blow, 1 a piece hitting the floor, 2 a charge
export function smash(n,gain=1,pan=0){if(!C||!on)return;hit('boom'+n,gain,pan)}
// tools that run, each a motor, its gears, and the noise of the stone. load 0 to 1 pulls the motor down and brings the stone up. 0 stops
let run=null;const MOT={saw:{f:[236,473,1190],w:'sawtooth',n:[2300,5400],q:.8,sag:.30,m:.085,s:.62},drill:{f:[74,148,611],w:'square',n:[900,3300],q:.7,sag:.22,m:.075,s:.60},fuse:{f:[],n:[5200],q:.6,sag:0,m:0,s:.16}};
export function motor(kind,load=1){if(!C||!on||!kind||!rasp){if(run){run.g.gain.setTargetAtTime(0,C.currentTime,.07);for(const o of run.o){o.frequency.setTargetAtTime(30,C.currentTime,.16);o.stop(C.currentTime+.6)}run=null}return}const T=C.currentTime,m=MOT[kind];if(run?.kind!==kind){motor(0);const g=C.createGain(),mg=C.createGain(),sg=C.createGain(),lp=C.createBiquadFilter();g.gain.value=0;mg.gain.value=0;sg.gain.value=0;lp.type='lowpass';lp.frequency.value=2600;mg.connect(lp).connect(g);sg.connect(g);g.connect(out);g.connect(wet);for(const f of m.n){const b=C.createBiquadFilter();b.type='bandpass';b.frequency.value=f;b.Q.value=m.q;rasp.connect(b).connect(sg)}
  const o=m.f.map((f,i)=>{const o=C.createOscillator(),q=C.createGain();o.type=i===2?'triangle':m.w;o.frequency.setValueAtTime(f*.3,T);q.gain.value=[1,.45,.5][i];o.connect(q).connect(mg);o.start();return o});run={kind,g,mg,sg,o}}
 const hum=1-m.sag*load+.012*Math.sin(T*43)+.02*R();run.o.forEach((o,i)=>o.frequency.setTargetAtTime(m.f[i]*hum,T,kind==='saw'?.09:.05));run.g.gain.setTargetAtTime(1,T,.05);run.mg.gain.setTargetAtTime(m.m*(1-.25*load),T,.05);const knock=kind==='drill'?.45+.55*Math.max(0,Math.sin(T*150)):.82+.18*Math.sin(T*61);run.sg.gain.setTargetAtTime(kind==='fuse'?m.s:(.06+m.s*load)*knock,T,.012)}
export function hit(kind,gain=1,pan=0,when=0){const L=B[kind];if(!C||!on||!L)return;const s=C.createBufferSource(),g=C.createGain(),p=C.createStereoPanner?.();s.buffer=L[Math.floor(R()*L.length)];s.playbackRate.value=.93+R()*.14;g.gain.value=gain*(.8+.4*R());s.connect(g);if(p){p.pan.value=Math.max(-.8,Math.min(.8,pan));g.connect(p);p.connect(out);p.connect(wet)}else{g.connect(out);g.connect(wet)}s.start(C.currentTime+when)}
// while time runs fast: three carvers, each keeping a loose rhythm
export function busy(kind,level,polish,pan){if(!C||!on)return;const T=C.currentTime;raspG.gain.setTargetAtTime(polish*.24*(.5+.5*Math.sin(T*17))*(.6+.4*Math.sin(T*2.1)),T,.02);if(level<=0)return;for(let i=0;i<3;i++){if(beat[i]<T)beat[i]=T+R()*.1;if(beat[i]<T+.05){hit(kind,level*(.10+.16*R())*(R()<.12?1.7:1),pan+(i-1)*.3,beat[i]-T);beat[i]+=(.17+.05*i)*(.85+.3*R())*(R()<.06?4:1)}}}
export function quiet(){if(C&&raspG)raspG.gain.setTargetAtTime(0,C.currentTime,.05)}
export function toggle(){on=!on;if(!C&&on)start();if(C)out.gain.setTargetAtTime(on?.9:0,C.currentTime,.03);return on}
export const state=()=>on;
