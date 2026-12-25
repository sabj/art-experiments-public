// The heavy thinking, off the page's own thread: unpacking a statue, planning its blows, making the sounds.
// The same file is the worker and, where a page may not start one, an ordinary module (run()).
const {sin,cos,min,max,abs,PI,floor,hypot}=Math,clamp=(x,a=0,b=1)=>min(b,max(a,x)),nrm=v=>{const l=hypot(...v)||1;return v.map(x=>x/l)},crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
async function pack(u,on){const r=await fetch(u);if(!r.ok)throw Error(u+' '+r.status);const T=+r.headers.get('content-length')||0,rd=r.body.getReader(),b=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;b.push(value);n+=value.length;on?.(n,T)}
 const raw=atob(JSON.parse(await new Blob(b).text()).z),z=new Uint8Array(raw.length);for(let i=0;i<z.length;i++)z[i]=raw.charCodeAt(i);const B=await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),L=new DataView(B).getUint32(0,true),m=JSON.parse(new TextDecoder().decode(new Uint8Array(B,4,L)));m.d={};for(const [k,o,l] of m.parts)m.d[k]=new Uint8Array(B,4+L+o,l);return m}
const u16=(u,n)=>{const o=new Uint16Array(n);for(let i=0;i<n;i++)o[i]=u[i]|u[i+n]<<8;return o};
const half=(()=>{const f=new Float32Array(1),i=new Int32Array(f.buffer);return x=>{f[0]=x;const v=i[0],s=v>>16&0x8000,e=(v>>23&255)-112;return e<=0?s:s|e<<10|v>>13&1023}})();
export function dice(s){let a=s|0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// one blow as a person would strike it: the arm tires and recovers, the chisel turns in the hand, some blows bite deep and some skid
export function hand(rnd){let arm=0,turn=0,mood=0;const g=()=>Math.sqrt(-2*Math.log(1-rnd()))*cos(2*PI*rnd());return(C,t,n,hl,hw,am,kd,pl)=>{arm+=(g()*.55-arm)*.045;turn+=(g()*.75-turn)*.06;if(rnd()<.012)mood=g()*.35;mood*=.985;
 const rough=kd<2,u=rnd(),odd=u<.045?-1:u>.955?1:0,k=clamp(Math.exp(g()*(rough?.27:.12)+arm*.35+mood*.4)*(odd>0?1.35:1),rough?.80:.90,rough?1.75:1.30),d=clamp(Math.exp(g()*.30+arm*.5)*(odd<0?.45:odd>0?1.5:1),.40,1.9),w=turn*(rough?.45:.16)+g()*(rough?.34:.07),tl=rough?.085:.030,b=crs(n,t),c=cos(w),s=sin(w);
 let T=t.map((x,i)=>x*c+b[i]*s),N=n.map((x,i)=>x+T[i]*g()*tl+b[i]*g()*tl);N=nrm(N);const e=T[0]*N[0]+T[1]*N[1]+T[2]*N[2];T=nrm(T.map((x,i)=>x-N[i]*e));const p=g()*.20*hl,r=g()*.16*hw;return[C.map((x,i)=>x+T[i]*p+b[i]*r),T,N,hl*k*(rough?clamp(1+g()*.16,.75,1.4):1),hw*k*(rough?clamp(1+g()*.16,.75,1.4):1),am*d]}}// finished statue: its mesh, and how far every point is from its surface
async function stone({u,f=1},on){const m=await pack(u,on);
 // f: how many cells of the full stone go into one, on a phone
 const [x,y,z]=m.dim,ext=m.dim.map(k=>k*m.h),gy=Math.ceil(y/4/f)*4,g={y:gy*f};ext[1]=g.y*m.h;
 // finished statue
 const nv=m.nv,d=u16(m.d.mv,nv*5),v=new Uint16Array(nv*5);for(let k=0;k<5;k++){let p=0;for(let i=0;i<nv;i++){const q=d[k*nv+i];p=p+((q>>>1)^-(q&1))&65535;v[i*5+k]=p}}if(ext[1]!==y*m.h)for(let i=0;i<nv;i++)v[i*5+1]=v[i*5+1]*y/g.y;
 let y0=65535,y1=0;const zc=(.03*m.H-m.o[2])/ext[2]*65535;for(let i=0;i<nv;i++)if(v[i*5+2]<zc){const q=v[i*5+1];if(q<y0)y0=q;if(q>y1)y1=q}m.foot=[y0,y1].map(q=>m.o[1]+q/65535*ext[1]);
 const ni=m.ni,ix=new Uint32Array(ni),b=m.d.mi;let hw=0;for(let j=0;j<ni;j++){const q=hw-(b[j]|b[j+ni]<<8|b[j+2*ni]<<16);ix[j]=q;if(q===hw)hw++}
 if(f>1){const t=thin(v,ix,ext,m.h*2.1);m.ni=t.length;m.ix=t}
 // distance to the finished surface, half resolution
 const [a,c,e]=m.dim.map(k=>k>>1),D=m.d.D,o=new Uint8Array(D.length);for(let i=0;i<a;i++)for(let j=0;j<c;j++)for(let k=0;k<e;k++){const q=(i*c+j)*e+k;o[q]=D[q]+(k?o[q-1]+(j?o[q-e]-o[q-e-1]:0):j?o[q-e]:0)}
 const lut=new Uint16Array(256);for(let i=0;i<256;i++){const q=(i-128)/127;lut[i]=half(Math.sign(q)*q*q*.12)}const H=new Uint16Array(a*e*(g.y>>1));H.fill(lut[255]);for(let i=0;i<a;i++)for(let j=0;j<c;j++)for(let k=0;k<e;k++)H[(j*e+k)*a+i]=lut[o[(i*c+j)*e+k]];
 delete m.d;const I=m.ix??ix;return[{...m,x:x/f,y:gy,z:z/f,f,h:m.h*f,ext,v,ix:I,ni:I.length,H16:H},[v.buffer,I.buffer,H.buffer]]}
// fewer triangles: every corner moves to the middlemost one of its small cube, and triangles that close up are dropped
function thin(v,ix,ext,s){const n=v.length/5,q=ext.map(e=>e/65535/s),K=new Map,sum=[],id=new Int32Array(n);const nx=Math.ceil(ext[0]/s)+2,ny=Math.ceil(ext[1]/s)+2;for(let i=0;i<n;i++){const o=i*5,nn=v[o+3]>>15<<1|v[o+4]>>15,k=((floor(v[o+2]*q[2])*ny+floor(v[o+1]*q[1]))*nx+floor(v[o]*q[0]))*4+nn;let c=K.get(k);if(c===undefined){c=sum.length;K.set(k,c);sum.push([0,0,0,0,0,1e18])}id[i]=c;const S=sum[c];S[0]+=v[o];S[1]+=v[o+1];S[2]+=v[o+2];S[3]++}
 for(let i=0;i<n;i++){const S=sum[id[i]],o=i*5,d=((v[o]-S[0]/S[3])*q[0])**2+((v[o+1]-S[1]/S[3])*q[1])**2+((v[o+2]-S[2]/S[3])*q[2])**2;if(d<S[5]){S[5]=d;S[4]=i}}
 const out=new Uint32Array(ix.length);let p=0;for(let t=0;t<ix.length;t+=3){const a=id[ix[t]],b=id[ix[t+1]],c=id[ix[t+2]];if(a===b||b===c||a===c)continue;out[p++]=sum[a][4];out[p++]=sum[b][4];out[p++]=sum[c][4]}return out.slice(0,p)}
// one mode: its blows, falls, polish times and rubble
async function way({u,y,k,n,VISIT,SNAP,f=1},on){const m=await pack(u,on),g={n,y};const N=m.n,s=u16(m.d.s,N*m.cols),s16=new Int16Array(s.buffer),W=2560,rows=Math.ceil(N*5/W),F=new Float32Array(W*rows*4),ext=m.dim.map(q=>q*m.h),yd=y*f>>1,c=(j,i)=>s[j*N+i],q=(j,i)=>s16[j*N+i]/32767;
 const oct=(a,b)=>{let x=a,y=b,z=1-abs(a)-abs(b);if(z<0){x=(1-abs(b))*(a>=0?1:-1);y=(1-abs(a))*(b>=0?1:-1)}const l=hypot(x,y,z);return[x/l,y/l,z/l]};const T=new Float32Array(N),g0=new Uint8Array(N),g1=new Uint8Array(N);
 m.h*=f;const rnd=dice(VISIT+k.length*7919+g.n.length*104729),human=hand(rnd);for(let i=0;i<N;i++){const o=i*20;let C=[0,1,2].map(j=>m.o[j]+c(j,i)/65535*ext[j]),t=oct(q(3,i),q(4,i)),n_=oct(q(5,i),q(6,i)),hl=c(7,i)*2e-5,hw=c(8,i)*2e-5,am=c(9,i)*1e-6,p0=s16[10*N+i],pit=p0<0?p0/1000:p0*2e-6,re=c(11,i)*2e-5,cl=s16[12*N+i]*2e-6,kd=c(13,i)&127,pl=c(13,i)>>7;if(VISIT){const h=human(C,t,n_,hl,hw,am,kd,pl);C=h[0];t=h[1];n_=h[2];hl=h[3];hw=h[4];am=h[5]}F.set([...C,kd,...t,hl,...n_,hw,am,pit,re,cl,rnd()*999,pl,0,0],o);T[i]=c(15,i)/65535;const by=n_[2]*t[0]-n_[0]*t[2],L=1.15*hl+re,lat=kd<2?min(L,abs(t[1])*L+abs(by)*(1.15*hw+re))+m.S*SNAP*1.35:abs(t[1])*hl*1.35+abs(by)*hw*2.3,dn=kd<2?am+.55*max(pit,.014)+4*m.h:4*m.h+2.5*am+(pl?0:.12*hl),up=max(n_[1]*re,-n_[1]*dn),dw=min(n_[1]*re,-n_[1]*dn);
  g0[i]=clamp(floor((C[1]-lat+dw-m.o[1])/m.h)>>2,0,(g.y>>2)-1);g1[i]=clamp(floor((C[1]+lat+up-m.o[1])/m.h)+1>>2,0,(g.y>>2)-1)}
 const w={N,T,g0,g1,st:F,W,rows};
 const [a,b,e]=m.falldim,A=m.d.fall,O=new Uint8Array(a*e*yd);w.ev={};for(let i=0;i<a;i++)for(let j=0;j<b;j++)for(let k2=0;k2<e;k2++){const v=A[(i*b+j)*e+k2];if(v){O[(j*e+k2)*a+i]=v;for(const jj of [max(0,j-1)>>f,min(b-1,j+1)>>f]){const B=((w.ev[v]??={})[jj]??=[1e9,0,1e9,0]);if(i<B[0])B[0]=i;if(i>B[1])B[1]=i;if(k2<B[2])B[2]=k2;if(k2>B[3])B[3]=k2}}}
 w.O=O;w.fd=[a,e];
 const vt=m.d.vt,nv=vt.length/2;w.vt=new Uint8Array(nv*2);for(let i=0;i<nv;i++){w.vt[i*2]=vt[i];w.vt[i*2+1]=vt[nv+i]}
 const nc=m.chips,ch=u16(m.d.chips,nc*9),I=new Uint16Array(nc*10);for(let i=0;i<nc;i++){for(let j=0;j<9;j++)I[i*10+j]=ch[j*nc+i];if(I[i*10+1]>65535*264.5/266)I[i*10+1]=65535}w.nc=nc;w.I=I;
 const [K,k3]=m.grit,gd=m.d.grit,gr=new Uint8Array(gd.length),Z=k3*k3;for(let i=0;i<gr.length;i++)gr[i]=gd[i]+(i>=Z?gr[i-Z]:0);w.gr=gr;w.gk=[K,k3];return[w,[T.buffer,g0.buffer,g1.buffer,F.buffer,O.buffer,w.vt.buffer,I.buffer,gr.buffer]]}
// the sounds, from noise and sines. sr: samples a second
function sounds({sr:SR}){const R=Math.random,env=(t,a,d)=>t<a?t/a:Math.exp(-(t-a)/d),buf=(s,f)=>{const d=new Float32Array(floor(SR*s));f(d,SR,d.length);return d};
function ring(f0,dec,bright,thud,grit){return buf(.42,(d,sr,n)=>{const P=[1,1.51,2.27,2.93,4.12,5.4].map((k,i)=>[f0*k*(1+.02*(R()-.5)),dec/(1+i*.75),(i?bright/(i+.6):1)*(.6+.8*R()),R()*6]);let lp=0,hp=0;const T=[...Array(grit)].map(()=>[.035+R()*.3,.3+.7*R(),3500+R()*4500,.0015+R()*.004]);
 for(let i=0;i<n;i++){const t=i/sr;let v=0;for(const [f,k,a,p] of P)v+=a*Math.sin(6.2832*f*t+p)*Math.exp(-t/k);v*=.20*Math.min(1,t/.0004);const w=R()*2-1;lp+=.35*(w-lp);hp=w-lp;v+=hp*.75*env(t,.0002,.0032)+lp*.9*env(t,.0006,.011);v+=thud*Math.sin(6.2832*(210-90*Math.min(1,t/.03))*t)*env(t,.001,.022);
  for(const [s,a,f,k] of T)if(t>s&&t<s+.03)v+=.10*a*Math.sin(6.2832*f*(t-s))*Math.exp(-(t-s)/k);d[i]=v}})}
 const ir=[0,1].map(()=>new Float32Array(floor(SR*1.5)));for(const d of ir){let l=0;for(let i=0;i<d.length;i++){const t=i/SR,k=.55*Math.exp(-t*2.2)+.05;l+=k*((R()*2-1)-l);d[i]=l*Math.exp(-t/.30)*(t<.012?t/.012*.4:1)}for(let e=0;e<7;e++)d[Math.floor(SR*(.011+R()*.05))]+=.5*(R()-.5)}
 const B={};B.wedge=[1,2,3].map(()=>ring(900+R()*350,.045,.5,.75,14));B.point=[1,2,3,4,5].map(()=>ring(2150+R()*800,.040,.8,.40,8));B.claw=[1,2,3,4].map(()=>ring(2900+R()*900,.026,1,.22,7));B.flat=[1,2,3,4].map(()=>ring(3500+R()*1000,.030,.7,.16,4));
 const ns=buf(3,(d,sr)=>{let a=0,b=0;for(let i=0;i<d.length;i++){const w=R()*2-1;a+=.02*(w-a);b+=.2*(w-b);d[i]=a*3+b*.25}});
 const wn=buf(2,d=>{for(let i=0;i<d.length;i++)d[i]=R()*2-1});
 const boom=n=>buf([.9,2.2,3.4][n],(d,sr)=>{const D=[.09,.30,.55][n],f0=[120,70,52][n],T=[...Array([26,90,130][n])].map(()=>[Math.pow(R(),1.7)*[.5,1.7,2.6][n],.3+.7*R(),300+R()*2600,.004+R()*.02]);let a=0,b=0,c=0;for(let i=0;i<d.length;i++){const t=i/sr,w=R()*2-1;a+=.012*(w-a);b+=.09*(w-b);c+=.45*(w-c);let v=(a*9*Math.exp(-t/D)+b*1.5*Math.exp(-t/(D*.5))+c*.9*Math.exp(-t/(D*.10)))*Math.min(1,t/.0012)+.9*Math.sin(6.2832*(f0+f0*1.4*Math.exp(-t/.03))*t)*Math.exp(-t/(D*.8));d[i]=v*.55}
 for(const [s,g,f,k] of T){const j=Math.floor(s*sr);let l=0;for(let i=0;i<k*7*sr&&j+i<d.length;i++){l+=Math.min(1,f/9000)*((R()*2-1)-l);d[j+i]+=(l*1.6+.25*Math.sin(6.2832*f*i/sr))*g*.34*Math.exp(-i/sr/k)*(1-s/3.2)}}});
 for(const n of [0,1,2])B['boom'+n]=[boom(n),boom(n)];return[{ir,B,ns,wn},[...ir,...Object.values(B).flat(),ns,wn].map(x=>x.buffer)]}
const JOBS={stone,way,sounds},run=async(j,a,on)=>JOBS[j](a,on);
if(typeof document==='undefined')onmessage=async e=>{const [id,j,a]=e.data;try{const [v,t]=await run(j,a,(n,T)=>postMessage([id,'p',n,T]));postMessage([id,'ok',v],t)}catch(x){postMessage([id,'no',String(x?.message??x)])}};
// ---------- the page's side. Two helpers, so a statue's shape and its blows are unpacked at the same time; none if the browser or the site won't have them
let crew=null,turn=0,ids=0;const open=new Map();
function hire(){const n=(navigator.hardwareConcurrency||4)>2?2:1,quit=()=>{if(!crew)return;crew=false;for(const j of open.values())run(j.j,j.a,j.on).then(r=>j.ok(r[0]),j.no);open.clear()};try{crew=[...Array(n)].map(()=>{const w=new Worker(import.meta.url,{type:'module'});w.onerror=quit;w.onmessage=({data:[id,k,...r]})=>{const j=open.get(id);if(!j)return;if(k==='p')return j.on?.(...r);open.delete(id);k==='ok'?j.ok(r[0]):j.no(Error(r[0]))};return w})}catch{crew=false}}
export async function work(j,a,on){if(crew===null)hire();if(!crew)return(await run(j,a,on))[0];return new Promise((ok,no)=>{open.set(++ids,{j,a,on,ok,no});crew[turn++%crew.length].postMessage([ids,j,a])})}
