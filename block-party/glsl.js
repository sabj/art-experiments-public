import {HATCHING} from './stone.js';
import {SHEET} from './sheet.js';
// Shaders. Lengths are metres, z is up. The stone is a distance field: below zero is marble, and tools can only raise it.
export const HEAD=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp usampler3D;precision highp sampler2DArray;
`;
export const NOISE=`
float hsh(ivec3 p,int s){uint n=uint(p.x)*73856093u^uint(p.y)*19349663u^uint(p.z)*83492791u^uint(s)*2654435761u;n=(n^(n>>13))*1274126177u;n^=n>>16;return float(n&0xffffu)/32767.5-1.;}
float vn(vec3 p,int s){ivec3 i=ivec3(floor(p));vec3 f=p-floor(p);f=f*f*(3.-2.*f);float r=0.;for(int c=0;c<8;c++){ivec3 o=ivec3(c&1,(c>>1)&1,c>>2);vec3 w=mix(1.-f,f,vec3(o));r+=w.x*w.y*w.z*hsh(i+o,s);}return r;}
float fb(vec3 p,int o,int s){float a=1.,r=0.;for(int i=0;i<o;i++){r+=a*vn(p,s+i);p*=2.07;a*=.5;}return r;}
`;
export const BLOCK=`
uniform vec3 uLo,uHi;uniform float uS;
// the quarried block: sawn faces, and one corner left as it broke from the bed. y of the result is 1 on that corner
vec2 block(vec3 p){vec3 a=max(uLo-p,p-uHi);float d=max(a.x,max(a.y,a.z));vec3 q=p/uS;
 float bed=(p.x-uHi.x)*.42+(p.y-uHi.y)*.62+(p.z-uHi.z)*.66+.105*uS;
 float v=d+uS*(.0010+.0013*fb(q/.11,3,3))+vn(p*55.,6)*.0006;
 if(bed>-.12*uS){bed+=uS*(.030*fb(q/.10,3,9)+.006*fb(q/.018,2,10));if(bed>v)return vec2(bed,1.);}
 return vec2(v,0.);}
`;
export const GRID=`
uniform vec3 uO,uExt;uniform float uH;uniform sampler3D tPhi,tD;
vec3 uvw(vec3 p){return ((p-uO)/uExt).xzy;}
float Dist(vec3 p){vec3 c=clamp(p,uO+uH,uO+uExt-uH);return textureLod(tD,uvw(c),0.).r+length(p-c);}
`;
export const QUAD=`out vec2 vU;void main(){vU=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(vU*2.-1.,0.,1.);}`;

// ---- cutting: one quad per blow per group of four slices, blended with MAX
export const CUT_V=`
layout(location=0) in uint aId;uniform sampler2D tS;uniform vec3 uO,uExt;uniform float uH,uS,uSnap;
flat out vec4 a,b,c,d,e;
vec4 S(int k){int i=int(aId)*5+k;return texelFetch(tS,ivec2(i%2560,i/2560),0);}
void main(){a=S(0);b=S(1);c=S(2);d=S(3);e=S(4);vec3 n=c.xyz,t=b.xyz,B=cross(n,t);bool blow=a.w<1.5;float hl=b.w,hw=c.w,re=d.z,dn=blow?d.x+.55*max(d.y,.014)+4.*uH:4.*uH+2.5*d.x+(e.y>.5?0.:.12*hl);
 float L=1.15*hl+re;if(a.w>20.5){vec3 lo=vec3(c.w,0.,e.x),hi=vec3(d.w,0.,e.y);if(a.w>22.5){lo=a.xyz-b.w*1.5;hi=a.xyz+b.w*1.5;}else if(a.w>21.5){vec3 z=a.xyz+t*hl;lo=min(a.xyz,z)-hw*4.2;hi=max(a.xyz,z)+hw*4.2;}vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4((mix(lo.xz,hi.xz,q)-uO.xz)/uExt.xz*2.-1.,0.,1.);return;}
 vec3 lat=blow?min(vec3(L),abs(t)*L+abs(B)*(1.15*hw+re))+uS*uSnap*1.35:abs(t)*hl*1.35+abs(B)*hw*2.3;vec3 up=max(n*re,-n*dn),dw=min(n*re,-n*dn);vec3 lo=a.xyz-lat+dw-uH,hi=a.xyz+lat+up+uH;
 vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec2 p=mix(lo.xz,hi.xz,q);gl_Position=vec4((p-uO.xz)/uExt.xz*2.-1.,0.,1.);}`;
export const CUT_F=NOISE+`
flat in vec4 a,b,c,d,e;uniform vec3 uO,uExt,uLo,uHi;uniform float uH,uS,uSnap;uniform sampler3D tD;uniform float uY;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;
float Dg(vec3 p){return textureLod(tD,((p-uO)/uExt).xzy,0.).r;}
// the visitor's rougher tools. 21, a saw: a the eye, b and d the two ends of the line, c across the blade, b.w half its width. 22, a drill: a its mouth, b the way in and how deep, c.w its radius. 23, a break: a its middle, b.w its size
float wreck(vec3 P){vec3 x=P-a.xyz;int T=int(a.w+.5);if(T==21){float k=dot(x,c.xyz)+b.w*.10*vn(P*vec3(40.),71);return min(b.w-abs(k),min(dot(x,b.xyz),dot(x,d.xyz)));}
 if(T==22){float u=dot(x,b.xyz),r=length(x-b.xyz*u);float ch=c.w*(.10+1.15*max(0.,vn(P*(1.25/c.w),75)+.5*vn(P*(3./c.w),76)+.30))*exp(-max(u,0.)/(c.w*.55));return min(c.w*(1.+.05*vn(vec3(u*160.,0.,0.),73))+ch-r,min(b.w-u-r*.55+ch*.4,u+c.w*4.));} // the mouth breaks away in flakes
 if(T==24){float L=b.w,u=dot(x,b.xyz),v=dot(x,cross(c.xyz,b.xyz)),f=u/L;if(f<-.05||f>1.)return -1.;v+=L*(.11*vn(vec3(f*4.,e.x,0.),83)+.035*vn(vec3(f*15.,e.x,3.),84))*smoothstep(0.,.25,f);f=1.-max(f,0.);return min(c.w*(.35+.65*f)-abs(v),min(L*f,min(d.x*f*f+dot(x,c.xyz),.06*L+.02-dot(x,c.xyz))));} // a crack: b which way and how long, c out of the stone, c.w half its width, d.x how deep
 float R=b.w,w=1e3;if(dot(x,x)>R*R*2.2)return -1.;int sd=int(e.x+.5);for(int i=0;i<14;i++){float z=1.-(2.*float(i)+1.)/14.,q=2.39996*float(i)+.9*hsh(ivec3(i,sd,1),5);vec3 g=normalize(vec3(sqrt(1.-z*z)*vec2(cos(q),sin(q)),z)+.35*vec3(hsh(ivec3(i,sd,3),5),hsh(ivec3(i,sd,4),5),hsh(ivec3(i,sd,5),5)));w=min(w,R*(.80+.26*hsh(ivec3(i,sd,2),6))-dot(x,g));}
 return w+R*.045*fb(P/R*3.7,3,51)+.0011*vn(P*95.,17);}
float cut(vec3 P){if(a.w>20.5)return wreck(P);vec3 x=P-a.xyz,t=b.xyz,n=c.xyz,B=cross(n,t);float hl=b.w,hw=c.w,re=d.z,cl=d.w,un=dot(x,n),u=dot(x,t),v=dot(x,B);int sd=int(e.x+.5);if(un>re)return -1.;
 if(a.w<1.5){float dp=d.x,pc=d.y>0.?d.y:.014;if(un<-(dp+.55*pc+3.5*uH)||re-un<-3.5*uH)return -1.;
  // roughing: a shallow dish, and in its floor the short parallel strokes of the point, each starting light and ending deep where the chip came away. blow() in carve_web.py must stay the same
  float r=sqrt(u*u/(hl*hl)+v*v/(hw*hw))*(1.+.15*vn(P*(1.7/hw),61)+.07*vn(P*(5./hw),62)),o=max(0.,r-.92),f=-dp+.15*hw*min(r*r,1.6)+hw*2.6*o*o+hw*.5*o,st=smoothstep(1.3,3.,hw/pc);
  if(st>0.){float x1=dot(P,t)/(pc*3.6),y1=dot(P,B)/pc+.34*vn(P*(.6/pc),63);float ro=floor(y1);x1+=.5*hsh(ivec3(int(ro),sd%7,2),64)*7.;float se=floor(x1),fx=x1-se,fy=abs(y1-ro-.5)*2.,k=.5+.5*hsh(ivec3(int(ro),int(se),3),65);f-=st*pc*(.10+.34*k)*(1.-fy*fy)*smoothstep(0.,.55,fx)*smoothstep(1.,.86,fx)*step(.26,k);}
  float w=min((un-f)*.86,re-un);if(w<-3.5*uH)return -1.;
  {vec3 q=max(uLo-P,P-uHi);float bd=max(q.x,max(q.y,P.z-uHi.z));w+=uS*uSnap*smoothstep(-.030,.0,bd/uS)*(.65+.7*vn(P*vec3(9.,9.,14.)/uS,77));} // stone breaks off short at a sawn face: no thin teeth along the rim
  w=min(w,Dg(P)-cl);if(w<-3.5*uH)return -1.;return w+.0012*vn(P*95.,17)+.0010*vn(P*230.,19);}
 v/=hw;if(abs(v)>2.3||abs(u)>1.35*hl)return -1.;float am=d.x,pi_=d.y,D=Dg(P);bool pl=e.y>.5;if(un<-(4.*uH+2.5*am+(pl?0.:.12*hl)))return -1.;
 float base=pl?un:D-cl;if(base<-3.5*uH)return -1.;float q=max(0.,abs(v)-1.05)*hw*1.1;float s=abs(u)-(hl-.010);if(s>0.)q+=s*s*12.+max(0.,s-.010)*.9;
 if(am>0.&&pi_<0.)q+=am*(.5-.5*cos(3.14159265*pi_*v))+.18*am*vn(P*90.,31);
 else if(am>0.){float f=u/pi_+.10*vn(vec3(v*1.7+float(sd),u/pi_*.6,float(sd)*1.3),21)+.10*v*hsh(ivec3(sd,3,3),8)+float(sd)*.37,fi=floor(f);f-=fi;q+=am*(1.+.55*hsh(ivec3(int(fi),sd,3),5))*f*f*.95+.16*am*vn(P/pi_*2.2,31);}
 float w=base-q;if(pl)w=min(w,D-cl+.4*am*vn(P/max(pi_,.004),33));return min(w,re-un);}
void main(){vec3 P=vec3(uO.x+gl_FragCoord.x*uH,0.,uO.z+gl_FragCoord.y*uH);vec4 r;for(int i=0;i<4;i++){P.y=uO.y+(uY+float(i)+.5)*uH;r[i]=cut(P);}if(max(max(r.x,r.y),max(r.z,r.w))<-.9)discard;o0=vec4(r.x);o1=vec4(r.y);o2=vec4(r.z);o3=vec4(r.w);}`;
export const INIT_F=NOISE+BLOCK+`
uniform vec3 uO;uniform float uH,uY;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;
float f(float k){return block(vec3(uO.x+gl_FragCoord.x*uH,uO.y+(uY+k+.5)*uH,uO.z+gl_FragCoord.y*uH)).x;}
void main(){o0=vec4(f(0.));o1=vec4(f(1.));o2=vec4(f(2.));o3=vec4(f(3.));}`;
export const FALL_F=`
uniform float uHf;uniform usampler3D tF;uniform sampler3D tD;uniform vec3 uGd;uniform float uY,uH;uniform uint uEv;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;
float g(ivec3 p){uint v=texelFetch(tF,clamp(p,ivec3(0),textureSize(tF,0)-1),0).r;return v>0u&&v<=uEv?1.:0.;}
float f(float k){vec3 p=vec3(gl_FragCoord.x,gl_FragCoord.y,uY+k+.5)*uHf-.5;ivec3 i=ivec3(floor(p));vec3 w=p-floor(p);float r=0.;for(int c=0;c<8;c++){ivec3 o=ivec3(c&1,(c>>1)&1,c>>2);vec3 m=mix(1.-w,w,vec3(o));r+=m.x*m.y*m.z*g(i+o);}return min((r-.12)*6.*uH,textureLod(tD,vec3(gl_FragCoord.xy,uY+k+.5)/uGd,0.).r-.3*uH);}
void main(){o0=vec4(f(0.));o1=vec4(f(1.));o2=vec4(f(2.));o3=vec4(f(3.));}`;

// what has come loose. OCC_F: the stone, coarsely, four layers to a pixel, for the page to look through. MASK_F: takes away what the mask covers, or everything else
export const OCC_F=`uniform float uQ;uniform sampler3D tPhi;uniform ivec4 uC;uniform vec3 uGd;uniform float uH;out vec4 o;
void main(){ivec2 f=ivec2(gl_FragCoord.xy);int k=(f.x/uC.x+f.y/uC.y*uC.w)*4;vec2 c=vec2(f.x%uC.x,f.y%uC.y)+.5;vec4 r;for(int i=0;i<4;i++)r[i]=k+i<uC.z?clamp(.5+textureLod(tPhi,vec3(c,float(k+i)+.5)*uQ/uGd,0.).r/(8.*uH),0.,1.):1.;o=r;}`;
export const MASK_F=`uniform sampler3D tM;uniform vec3 uGd;uniform float uY,uH,uK,uMid;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;
vec4 f(float k){return vec4((textureLod(tM,vec3(gl_FragCoord.xy,uY+k+.5)/uGd,0.).r-uMid)*uK*16.*uH);}void main(){o0=f(0.);o1=f(1.);o2=f(2.);o3=f(3.);}`;

// ---- surfaces: written once per pixel as normal + colour, lit afterwards
const GOUT=`layout(location=0) out vec4 gN;layout(location=1) out vec4 gC;`; // gN: normal, roughness   gC: colour, kind (1 marble, .5 other)
export const MARBLE=`
uniform vec3 uBase,uVein;uniform float uAmt,uT;
vec3 marble(vec3 p){vec3 q=vec3(p.x*.927+p.z*.375,p.y*.9,p.z*.927-p.x*.375)*vec3(1.55,1.35,.72)*2.35/uS,w=q+.42*vec3(fb(q*1.1,4,40),fb(q*1.1+9.,4,41),fb(q*1.1+17.,4,42))*.5;float v=pow(clamp(1.-abs(fb(w*1.25,5,50)*.5)*7.,0.,1.),2.4),c=smoothstep(-.15,.35,fb(q*.8,3,70)*.5);float v2=pow(clamp(1.-abs(fb(w*2.9+5.,4,55)*.5)*9.,0.,1.),3.);float f=clamp((v*(.3+.8*c)*1.15+v2*(.05+.3*c)*smoothstep(.34,.62,uAmt)+c*.16)*uAmt,0.,1.);return mix(uBase,uVein,f);}
float gX;vec3 crystal(vec3 n,vec3 p,float s,float amp,float px){gX=0.;float k=1.-smoothstep(.35,1.1,px/s);if(k<=0.)return n;vec3 q=p/s;ivec3 i=ivec3(floor(q-.5)),w=i;float b=9.;for(int c=0;c<8;c++){ivec3 o=i+ivec3(c&1,(c>>1)&1,c>>2);vec3 e=q-vec3(o)-.5-.42*vec3(hsh(o,91),hsh(o,92),hsh(o,93));float d=dot(e,e);if(d<b){b=d;w=o;}}vec3 r=vec3(hsh(w,94),hsh(w,95),hsh(w,96));gX=k*step(.86,hsh(w,97));r-=n*dot(r,n);return normalize(n+amp*k*r);}
vec3 grain(vec3 n,vec3 p,float amp,float fr,int k){float e=.35,a=vn(p*fr,k);vec3 g=vec3(vn((p+vec3(e/fr,0,0))*fr,k)-a,vn((p+vec3(0,e/fr,0))*fr,k)-a,vn((p+vec3(0,0,e/fr))*fr,k)-a)/e*fr;g-=n*dot(g,n);return normalize(n-amp*g);}
`;
// the finished figure seen through the stone, in red: outline, and straight shading that swells in the shadow. Only where stone still covers it
// See inside: the finished surface in red hatching. The lines are cut by planes fixed in the statue, so they turn with it; HATCHING thins every second one before they crowd
export const INNER_F=NOISE+HATCHING+`uniform sampler2D tZ;uniform mat4 uIVP;uniform vec3 uEye,uKey;uniform vec2 uPx;uniform float uSd,uS;in vec3 vP,vN;in vec2 vT;out vec4 o;
vec3 ray(vec2 f){vec4 q=uIVP*vec4(f*uPx*2.-1.,1.,1.);return normalize(q.xyz/q.w-uEye);}
void main(){vec3 v=normalize(uEye-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;vec4 s=uIVP*vec4(gl_FragCoord.xy*uPx*2.-1.,texelFetch(tZ,ivec2(gl_FragCoord.xy),0).r*2.-1.,1.);
 float dist=distance(uEye,vP),deep=(dist-distance(uEye,s.xyz/s.w))/uS,q=dot(n,v),t=1.-clamp(dot(n,normalize(uKey))*.62+.42,0.,1.)*mix(.72,1.,q);
 vec3 d=ray(gl_FragCoord.xy),dx=ray(gl_FragCoord.xy+vec2(1.,0.))-d,dy=ray(gl_FragCoord.xy+vec2(0.,1.))-d;{float c=min(dot(d,n),-.16);dx=(dx-d*dot(dx,n)/c)*dist/uS;dy=(dy-d*dot(dy,n)/c)*dist/uS;}
 vec3 p=vP/uS,b1=vec3(.349,.249,.903),b2=vec3(-.611,.560,.560);float g=smoothstep(.93,.72,abs(dot(n,b1))),w=.72+.5*vn(p*31.,41),a=0.;
 {float dc=max(length(vec2(dot(dx,b1),dot(dy,b1))),1e-7);a=hatch(dot(p,b1),dc,.64*g*w*smoothstep(.16,.92,t),2.7*uSd,1.);}
 {float dc=max(length(vec2(dot(dx,b2),dot(dy,b2))),1e-7);a=max(a,hatch(dot(p,b2),dc,max(.50*smoothstep(.62,1.,t),.60*(1.-g)*smoothstep(.16,.92,t))*w,2.7*uSd,1.));}
 float e=1.-smoothstep(.20,.20+max(fwidth(q)*1.5,.03),q),k=smoothstep(.16,.42,length(fwidth(n)));a=max(a*.80,max(e,k*.55));
 a*=smoothstep(.002,.026,deep);o=vec4(vec3(.5)*a,a);}`; // deep: how much stone is still in front. The last centimetres let the red go
export const MARCH_F=NOISE+BLOCK+GRID+MARBLE+`
in vec2 vU;uniform mat4 uIVP,uVP;uniform vec3 uEye;uniform vec2 uJit;uniform float uPix,uSeam,uFar;uniform float uCh;uniform sampler3D tWas;uniform mat4 uNm;uniform sampler2D tDraw;`+GOUT+`
// where nobody has cut yet, the stone reaches up to the finished surface, so a cut leaves no gap under it
uniform vec4 uCp[3];float clipAt(vec3 q,vec3 k){float v=-1e3;for(int i=0;i<3;i++)if(k[i]!=0.){float d=dot(q,uCp[i].xyz)-uCp[i].w;if(abs(d)<uS*.035)d+=uS*(.0085*vn(q*(20./uS),81)+.0035*vn(q*(75./uS),82)+.0012*vn(q*(300./uS),83));v=max(v,-k[i]*d);}return v;}uniform vec3 uKs;float F(vec3 q){float v=textureLod(tPhi,q,0.).r;if(uCh>0.&&v<textureLod(tWas,q,0.).r+uCh)v=min(v,textureLod(tD,q,0.).r+uH*.9);if(uKs!=vec3(0.))v=max(v,clipAt(uO+q.xzy*uExt,uKs));return v;}
void main(){vec2 s=vU*2.-1.+uJit;vec4 q=uIVP*vec4(s,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye),iv=1./d,a=(uLo-.004-uEye)*iv,b=(uHi+.004-uEye)*iv,mn=min(a,b),mx=max(a,b);float t0=max(max(mn.x,mn.y),max(mn.z,0.02)),t1=min(mx.x,min(mx.y,mx.z));if(t0>=t1)discard;
 float t=t0,f=0.,pt=t0;bool hit=false;if(t0<=.0201)for(int i=0;i<90;i++){f=F(uvw(uEye+d*t));if(f>=0.)break;t+=max(-f,uH*.6);pt=t0=t;if(t>t1)discard;}for(int i=0;i<200;i++){f=F(uvw(uEye+d*t));if(f<0.){if(uFar<9.&&textureLod(tD,uvw(uEye+d*t),0.).r>uFar){t+=uH*1.5;pt=t;if(t>t1)break;continue;}hit=true;break;}pt=t;t+=max(f*.92,uH*.33);if(t>t1)break;}if(!hit)discard;
 if(t>t0+1e-5){float lo=pt,hi=t;for(int i=0;i<7;i++){float m=.5*(lo+hi);if(F(uvw(uEye+d*m))<0.)hi=m;else lo=m;}t=hi;}
 vec3 p=uEye+d*t;vec4 cp=uVP*vec4(p+(uCh>0.&&textureLod(tPhi,uvw(p),0.).r<textureLod(tWas,uvw(p),0.).r+uCh?d*uH*1.6:vec3(0.)),1.);gl_FragDepth=cp.z/cp.w*.5+.5;float e=uH*.8;vec3 n=normalize(vec3(F(uvw(p+vec3(e,0,0)))-F(uvw(p-vec3(e,0,0))),F(uvw(p+vec3(0,e,0)))-F(uvw(p-vec3(0,e,0))),F(uvw(p+vec3(0,0,e)))-F(uvw(p-vec3(0,0,e))))+1e-7);
 float px=t*uPix;vec2 bk=block(p);vec3 m=marble(p),c;float r=.78;
 if(bk.x>-.0016+.0010*vn(p*140.,64)){vec3 z=p/uS;float g=fb(z*5.,5,21)*.5,g2=fb(z*vec3(9.,9.,2.),4,25)*.5;c=mix(vec3(.585,.535,.445),vec3(.69,.655,.58),smoothstep(-.3,.3,g));c=mix(c,vec3(.50,.42,.31),.50*smoothstep(.05,.42,g2));
  if(bk.y>.5){c=mix(c*.72,vec3(.23,.19,.14),smoothstep(-.12,.35,fb(z*13.,4,31)*.5)*.8);c=mix(c,vec3(.72,.69,.62),smoothstep(.12,.3,fb(z*30.+3.,4,33)*.5)*.6);}
  else{float sw=p.z+.012*vn(p*3.1,90)+.004*vn(p*11.,91),kk=vn(vec3(p.xy*1.7,sw*150.),92)*.6+vn(vec3(p.xy*4.,sw*420.),93)*.4;c*=1.+.075*kk*(1.-smoothstep(.0012,.006,px));
   vec2 w=abs(n.y)>.75?vec2((p.x-uLo.x)/(uHi.x-uLo.x),1.-p.z/uHi.z):vec2((p.y-uLo.y)/(uHi.y-uLo.y),1.-p.z/uHi.z);float ch=0.;{vec2 tx=vec2(textureSize(tDraw,0));float e=clamp(px*tx.x/(uHi.x-uLo.x)*.16,.035,.30),v=0.;vec2 q=w*tx-.5,f=fract(q);f=f*f*(3.-2.*f);vec2 s=(floor(q)+f+.5)/tx;if(abs(n.y)>.75&&p.y<0.)v=textureLod(tDraw,s,0.).r;else if(abs(n.x)>.75)v=textureLod(tDraw,s,0.).g;ch=smoothstep(.20-e,.20+e,v)*(.30+.5*smoothstep(.1,.5,v));}c*=1.-.88*clamp(ch*2.2,0.,1.)*(.62+.38*smoothstep(-.4,.3,vn(p*700.,15)));}
  if(px<.0016)n=grain(n,p,.00012,150.,13);r=.62;}
 else{float k=fb(p*26.,3,20)*.5;c=mix(m,vec3(.88,.872,.85),.42*clamp(.52+.5*k,0.,1.));n=crystal(n,p,.0046,.13,px);n=crystal(n,p,.0017,.25,px);r=mix(r,.34,gX);c*=1.+.05*gX;c=mix(c,vec3(.85,.842,.82),smoothstep(.55,.95,n.z)*.22);r=mix(r,.56,smoothstep(.55,.88,uT));c*=mix(.86,1.,smoothstep(.5,.9,uT));}
 if(uSeam>0.)c*=1.-.30*smoothstep(-.004,-.0005,bk.x)*smoothstep(.0022+px*1.5,.0002,abs(p.z-uSeam+.0012*vn(p*14.,61)))-.10*smoothstep(.0022+px*1.5,.0002,abs(p.z-uSeam+.0012*vn(p*14.,61)));
 gN=vec4(mat3(uNm)*n,r);gC=vec4(c,1.);}`;
export const MESH_V=`
layout(location=0) in vec3 aP;layout(location=1) in vec2 aN;layout(location=2) in vec2 aV;uniform vec3 uO,uExt;uniform mat4 uVP;uniform vec2 uJit;out vec3 vP,vN;out vec2 vT;
vec3 od(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);return normalize(v);}
void main(){vP=uO+aP*uExt;vN=od(aN);vT=aV;gl_Position=uVP*vec4(vP,1.);gl_Position.xy-=uJit*gl_Position.w;}`;
export const MESH_F=NOISE+GRID+`uniform float uS;`+MARBLE+`
in vec3 vP,vN;in vec2 vT;uniform vec3 uEye;uniform float uPix,uSeam,uCh;uniform mat4 uNm;uniform sampler3D tWas;uniform vec3 uKs;uniform vec4 uCp[3];float clipAt(vec3 q,vec3 k){float v=-1e3;for(int i=0;i<3;i++)if(k[i]!=0.){float d=dot(q,uCp[i].xyz)-uCp[i].w;if(abs(d)<uS*.035)d+=uS*(.0085*vn(q*(20./uS),81)+.0035*vn(q*(75./uS),82)+.0012*vn(q*(300./uS),83));v=max(v,-k[i]*d);}return v;}`+GOUT+`
// a long flat triangle whose corners borrow their slope from the next side is shaded by its own plane
vec3 plain(vec3 n){vec3 a=dFdx(vP),b=dFdy(vP),f=cross(a,b);float l=length(f);if(l<1e-14)return n;f/=l;if(dot(f,n)<0.)f=-f;float k=(length(dFdx(vN))+length(dFdy(vN)))/max(length(a)+length(b),1e-7),e=sqrt(max(0.,2.-2.*dot(n,f)))/max(k,1e-3);return normalize(mix(n,f,smoothstep(uH*1.5,uH*3.,e)));}
void main(){vec3 flat_=plain(normalize(vN));if(uKs!=vec3(0.)&&clipAt(vP,uKs)>0.)discard;if(uCh>0.){vec3 q=uvw(vP);if(!gl_FrontFacing||textureLod(tPhi,q,0.).r>textureLod(tWas,q,0.).r+uCh)discard;}vec3 p=vP,n=flat_;if(dot(n,uEye-p)<0.&&!gl_FrontFacing)n=-n;float ra=smoothstep(0.,.02,uT-vT.x),po=smoothstep(0.,.05,uT-vT.y),px=length(uEye-p)*uPix;vec3 c=mix(marble(p),vec3(.86,.855,.845),(1.-ra)*.55+ra*(1.-po)*.30);
 if(ra<1.&&px<.004){vec3 d=normalize(vec3(.25+.5*vn(p*4.3,3),.1,-1.));float f=fract(dot(p,d)*210.+2.2*vn(p*26.,5)+1.1*vn(p*70.,6));vec3 g=d*(f<.86?1.:-5.)*(1.-ra)*.17*(.6+.5*vn(p*45.,8))*(1.-px/.004);g-=n*dot(g,n);n=normalize(n-g);}
 if(px<.0010){n=grain(n,p*vec3(1.,1.,.25),.00011*ra*(1.-po)*(1.-px/.001),900.,11);n=grain(n,p,(.00020*(1.-ra)+.00007*(1.-po)+.000012)*(1.-px/.001),700.,12);}
 if(uSeam>0.)c*=1.-.3*smoothstep(.0016+px,.0002,abs(p.z-uSeam+.0006*vn(p*22.,61)));
 gN=vec4(mat3(uNm)*n,mix(mix(.58,.44,ra),.27,po));gC=vec4(c,1.);}`;
export const DECK_V=`
layout(location=0) in vec3 aP;uniform mat4 uVP;uniform vec2 uJit;uniform float uZ,uR,uGt;uniform vec3 uLo,uHi;uniform sampler2DArray tG;uniform vec2 uGk;out vec3 vP;out float vH;out vec3 vN;
float gh(vec2 p){vec2 q=p/4.1+.5;q=q.yx;float k=uGt*(uGk.x-1.),a=floor(k);float h=mix(texture(tG,vec3(q,a)).r,texture(tG,vec3(q,min(a+1.,uGk.x-1.))).r,k-a);vec2 e=max(uLo.xy-p,p-uHi.xy);float d=length(max(e,0.))+min(max(e.x,e.y),0.);return h*h*.12*mix(1.,smoothstep(-.02,.42,d)*.8,smoothstep(.12,.42,uGt))+.0022*smoothstep(.2,.45,uGt)*smoothstep(.10,-.10,d);}
void main(){vec2 p=aP.xy*uR;float h=aP.z<.5?gh(p):0.;float e=.02;vN=aP.z<.5?normalize(vec3(gh(p-vec2(e,0))-gh(p+vec2(e,0)),gh(p-vec2(0,e))-gh(p+vec2(0,e)),2.*e)):vec3(normalize(aP.xy),0.);vH=aP.z<.5?h:-1.;vP=vec3(p,uZ+(aP.z<.5?h:-(aP.z-.5)*2.*.11));gl_Position=uVP*vec4(vP,1.);gl_Position.xy-=uJit*gl_Position.w;}`;
export const DECK_F=NOISE+`
in vec3 vP,vN;in float vH;uniform vec3 uEye,uTb;uniform int uOn;uniform float uPix,uT,uS;uniform sampler2D tW;`+GOUT+`
void main(){if(vH<0.)discard;vec2 e2=abs(vP.xy)-uTb.xy;float ed=max(e2.x,e2.y);if(uOn==2&&ed>0.)discard; // uOn 0: bare floor, 1: floor round a table, 2: the table top
 vec3 p=vP,n=normalize(vN);float px=length(uEye-p)*uPix;float g=vn(p*260.,24)+.6*vn(p*620.,25);g*=clamp(1.-px/.004,0.,1.);
 float cov=smoothstep(.0002,.0030,vH+.0016*g*smoothstep(0.,.0006,vH)),far=length(p.xy);float film=smoothstep(0.,.3,uT)*(.30+.16*fb(p*9.,4,26))*smoothstep(1.25*uS,.2*uS,far);
 vec3 d=mix(vec3(.72,.685,.62),vec3(.50,.465,.405),smoothstep(-.2,.6,vn(p*380.,27)));if(px<.003&&vH>0.){float e=.0011;vec3 k=vec3(vn((p+vec3(e,0,0))*260.,24)-vn((p-vec3(e,0,0))*260.,24),vn((p+vec3(0,e,0))*260.,24)-vn((p-vec3(0,e,0))*260.,24),0.);n=normalize(n-k*cov*.8*(1.-px/.003));}
 if(uOn==2){vec3 b=pow(texture(tW,p.yx/vec2(1.7,.9)).rgb,vec3(2.2))*.62;float pl=fract(p.y/.145+.5);b*=.35+.65*smoothstep(0.,.02,min(pl,1.-pl));gN=vec4(n,mix(.75,.92,cov));gC=vec4(mix(mix(b,vec3(.63,.595,.535),film),d,cov),.5);return;}
 cov=max(cov,film*.75)*smoothstep(1.97,1.6,far);if(uOn==1)cov*=smoothstep(-.10,.10,ed);gN=vec4(n,cov);gC=vec4(mix(vec3(.63,.595,.535),d,.6),.25);}`;
export const CHIP_V=`
layout(location=0) in vec3 aP;layout(location=1) in vec4 aA;layout(location=2) in vec4 aB;layout(location=3) in float aC;uniform mat4 uVP;uniform vec2 uJit;uniform vec3 uTb;uniform float uT,uZ,uDrop,uAir;out vec3 vP;flat out float vR;
void main(){float born=aA.x,dead=aA.y;float s=fract(aC*97.),on=step(born,uT)*(1.-step(dead,uT)*step(dead,.9995))*mix(1.,1.-smoothstep(.89+.07*s,.93+.07*s,uT),step(.9995,dead));vec3 c=vec3(aA.zw*4.4-2.2,aB.x*.5+uZ);if(uTb.z>0.&&(abs(c.x)>uTb.x||abs(c.y)>uTb.y))c.z-=uTb.z;float r=aB.y*.1;vec3 n=normalize(vec3(aB.zw*2.-1.,1.));float a=aC*6.2831853;vec3 x=vec3(cos(a),sin(a),0.);x=normalize(x-n*dot(x,n));vec3 y=cross(n,x);
 float f=clamp(((uT-born)*60.+uAir)/uDrop,0.,1.);c.z+=(1.-f*f)*.35*(.4+.6*s)*step(f,.999);vec3 q=aP*vec3(1.,.6+.35*s,.28+.3*fract(s*7.));float w=(1.-f)*9.;q=mix(q,vec3(q.x*cos(w)-q.z*sin(w),q.y,q.x*sin(w)+q.z*cos(w)),step(f,.999));
 vP=c+(x*q.x+y*q.y+n*q.z)*r*on;vR=s;gl_Position=uVP*vec4(vP,1.);gl_Position.xy-=uJit*gl_Position.w;}`;
export const CHIP_F=NOISE+`in vec3 vP;flat in float vR;uniform vec3 uEye,uBase;`+GOUT+`
void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(n,uEye-vP)<0.)n=-n;gN=vec4(n,.85);gC=vec4(mix(uBase,vec3(.875,.865,.84),.5)*(.66+.24*vR),.52);}`;
export const BEAM_V=`layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;uniform mat4 uVP;uniform vec2 uJit;out vec3 vP,vN;void main(){vP=aP;vN=aN;gl_Position=uVP*vec4(aP,1.);gl_Position.xy-=uJit*gl_Position.w;}`;
export const BEAM_F=NOISE+`in vec3 vP,vN;uniform sampler2D tW;uniform float uT;`+GOUT+`void main(){vec3 n=normalize(vN);vec2 u=abs(n.x)>.7?vP.yz:abs(n.z)>.7?vP.xy:vP.xz;vec3 c=pow(texture(tW,vec2(u.y*.6+.03,u.x/1.5)).rgb,vec3(2.2))*vec3(.8,.7,.58);c=mix(c,vec3(.72,.70,.66),.62*smoothstep(-.35,.45,fb(vP*vec3(7.,34.,7.),4,71)+.5*vn(vP*420.,72))*smoothstep(.5,1.,n.z)*smoothstep(0.,.2,uT)*mix(1.,.2,smoothstep(.86,1.,uT)));gN=vec4(n,.75);gC=vec4(c,.5);}`;

// ---- things that move: shards in the air, the chisel and hammer, dust
export const SHARD_V=`layout(location=0) in vec3 aP;layout(location=1) in vec4 aC;layout(location=2) in vec4 aR;uniform mat4 uVP;uniform vec2 uJit;out vec3 vP;flat out float vR;void main(){vec3 q=aP*vec3(1.,.72,.34)*aC.w,k=aR.xyz;float c=cos(aR.w),s=sin(aR.w);q=q*c+cross(k,q)*s+k*dot(k,q)*(1.-c);vP=aC.xyz+q;vR=fract(aR.w*.13+aR.x);gl_Position=uVP*vec4(vP,1.);gl_Position.xy-=uJit*gl_Position.w;}`;
export const TOOL_V=`layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in float aM;uniform mat4 uVP,uM;uniform vec2 uJit;out vec3 vP,vN,vQ;out float vM;void main(){vP=(uM*vec4(aP,1.)).xyz;vQ=aP;vN=mat3(uM)*aN;vM=aM;gl_Position=uVP*vec4(vP,1.);gl_Position.xy-=uJit*gl_Position.w;}`;
export const TOOL_F=NOISE+`in vec3 vP,vN,vQ;in float vM;uniform sampler2D tW;`+GOUT+`void main(){vec3 n=normalize(vN);if(vM>3.5){float r=length(vQ.yz),e=smoothstep(.0915,.0925,r),w=fb(vec3(r*900.,atan(vQ.z,vQ.y)*3.,1.),3,48);gN=vec4(n,mix(.27+.07*w,.75,e));gC=vec4(mix(vec3(.36,.355,.345)*(1.+.12*w),vec3(.17,.16,.145),e),.62);return;}if(vM>2.5){float w=smoothstep(.25,.8,fb(vQ*55.,4,47));gN=vec4(n,.42+.3*w);gC=vec4(mix(vec3(.030,.062,.060),vec3(.33,.32,.30),w*.55),.56);return;}if(vM>1.5){gN=vec4(n,.62);gC=vec4(mix(vec3(.46,.060,.040),vec3(.58,.40,.30),smoothstep(.1,.9,fb(vQ*70.,3,46))*.30),.56);return;}if(vM>.5){float g=fb(vec3(vQ.x*260.,vQ.y*9.,vQ.z*260.),4,41),k=smoothstep(.1,.9,fract(g*1.6+vQ.x*60.));vec3 c=mix(vec3(.40,.235,.115),vec3(.235,.125,.055),k*.75);c=mix(c,vec3(.13,.075,.04),smoothstep(.10,.24,vQ.y)*.45);c=mix(c,vec3(.62,.60,.56),smoothstep(.2,.8,fb(vQ*60.,3,44))*.35);gN=vec4(n,.50);gC=vec4(c,.56);return;}float w=fb(vQ*90.,4,5);gN=vec4(n,.36+.14*w);gN.w=mix(.30,.46,smoothstep(-.3,.5,w));gC=vec4(mix(vec3(.23,.225,.22),vec3(.15,.10,.07),smoothstep(.0,.6,w)*.7),.62);gC.rgb=mix(gC.rgb,vec3(.55,.54,.51),smoothstep(.35,.9,fb(vQ*140.,3,8))*.5);}`;
export const PUFF_V=`layout(location=0) in vec4 aC;layout(location=1) in vec2 aA;uniform mat4 uVP;uniform vec3 uRt,uUp;out vec2 vC;out vec3 vP;flat out vec2 vA;flat out float vS;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vC=c;vA=aA;vS=aC.w;vP=aC.xyz+(uRt*c.x+uUp*c.y)*aC.w;gl_Position=uVP*vec4(vP,1.);}`;
export const PUFF_F=NOISE+`in vec2 vC;in vec3 vP;flat in vec2 vA;flat in float vS;uniform sampler2D tZ;uniform vec2 uPx;uniform mat4 uIVP;uniform vec3 uEye,uCol;out vec4 o;void main(){float r=dot(vC,vC);if(r>1.)discard;vec2 u=gl_FragCoord.xy*uPx;vec4 q=uIVP*vec4(u*2.-1.,textureLod(tZ,u,0.).r*2.-1.,1.);float g=length(q.xyz/q.w-uEye)-length(vP-uEye);float cs=cos(vA.y*40.),sn=sin(vA.y*40.);vec3 q3=vec3(mat2(cs,sn,-sn,cs)*vC*1.25+vA.y*31.,vA.y*17.+vS*.8);float d0=fb(q3,3,12),d1=fb(q3+vec3(mat2(cs,sn,-sn,cs)*vec2(-.22,.30),0.),3,12),a=vA.x*(1.-r)*(1.-r)*clamp(.58+.62*d0,0.,1.)*smoothstep(-.25*vS,.7*vS,g);
 // lit from the upper left, and grey where it is thick: dust has to show in front of white marble too
 float l=clamp(.56+.30*dot(vC,vec2(-.55,.83))+.55*(d0-d1),0.,1.);o=vec4(uCol*mix(.50,1.06,l)*a,a);}`;

// ---- light
// what blocks the light: worked out on every other pixel, then fitted back to the full picture by depth
export const VIS_F=NOISE+GRID+`
in vec2 vU;uniform sampler2D tN,tC,tZ,tEnv,tRoom,tBand;uniform vec3 uRm,uBd,uTb,uPl;uniform vec2 uTurn,uBl;uniform vec4 uBm,uTl[4];uniform float uS;
bool gT=false,gF=false;float bone(vec3 p,vec3 a,vec3 b){vec3 q=p-a,k=b-a;return length(q-k*clamp(dot(q,k)/dot(k,k),0.,1.));}uniform mat4 uIVP;uniform vec3 uEye,uLo,uHi,uSH[9],uLd[4],uLc[4];uniform vec2 uJit;uniform float uLs[4],uZ,uR,uFrame,uExpo,uBg,uGt;uniform int uQ;layout(location=0) out vec4 oV;layout(location=1) out vec4 oA;layout(location=2) out vec4 oX;uniform ivec2 uOff;
float sb(vec3 p,vec3 h){vec3 q=abs(p)-h;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
uniform float uHand,uCh;uniform int uNc;uniform mat4 uCi[5];uniform vec4 uCs[5];uniform vec3 uSg[5];uniform sampler3D tFal,tWas;uniform vec4 uCp[3];float clipAt(vec3 q,vec3 k){float v=-1e3;for(int i=0;i<3;i++)if(k[i]!=0.){float d=dot(q,uCp[i].xyz)-uCp[i].w;if(abs(d)<uS*.035)d+=uS*(.0085*vn(q*(20./uS),81)+.0035*vn(q*(75./uS),82)+.0012*vn(q*(300./uS),83));v=max(v,-k[i]*d);}return v;}float field(vec3 p){vec3 c=clamp(p,uO+uH,uO+uExt-uH);float e=length(p-c),D=textureLod(tD,uvw(c),0.).r,v=textureLod(tPhi,uvw(c),0.).r;if(uHand<.5){if(gF)v=max(v,D-uS*(.012+.6*(1.-smoothstep(.22,.40,uGt))));v=min(v,D);}else if(uCh>0.&&v<textureLod(tWas,uvw(c),0.).r+uCh)v=min(v,D);v=e>1e-6?max(v,0.)+e*.98:v;for(int i=0;i<uNc;i++){float far=length(p-uCs[i].xyz)-uCs[i].w;if(far>.02){v=min(v,far);continue;}vec3 q=(uCi[i]*vec4(p,1.)).xyz,c2=clamp(q,uO+uH,uO+uExt-uH);float g=length(q-c2),w=textureLod(tFal,uvw(c2),0.).r;if(uCh>0.&&w<textureLod(tWas,uvw(c2),0.).r+uCh)w=min(w,textureLod(tD,uvw(c2),0.).r);w=max(w,clipAt(c2,uSg[i]));v=min(v,g>1e-6?max(w,0.)+g*.98:w);}v=min(v,sb(vec3(p.x-uBm.w,abs(p.y-uBm.x)-uBm.y,p.z+.0425),vec3(uBm.z,.047,.0425)));
 if(uTl[0].x<90.&&!gT){vec3 h=uTl[2].xyz,e=normalize(uTl[1].xyz-uTl[0].xyz)*uTl[2].w*1.2;v=min(v,bone(p,uTl[0].xyz,uTl[1].xyz)-uTl[0].w);v=min(v,bone(p,h-e,h+e)-uTl[2].w*.9);v=min(v,bone(p,h,uTl[3].xyz)-uTl[3].w);}
 if(uTb.z>0.){v=min(v,sb(p-vec3(0.,0.,uZ-.035),vec3(uTb.xy,.035)));v=min(v,sb(vec3(abs(p.xy)-uTb.xy+.09,p.z-uZ+uTb.z*.5),vec3(.05,.05,uTb.z*.5)));}return v;}
// the photographed room: its floor is a real floor, its walls stand at uRm.z metres. uRm: floor height, camera height, radius
vec3 dec(vec3 x){x=pow(x,vec3(2.2));return x/max(1.004-x,.004);}
vec3 spun(vec3 d){return vec3(d.x*uTurn.x+d.y*uTurn.y,d.y*uTurn.x-d.x*uTurn.y,d.z);}
vec3 look1(vec3 d){d=normalize(d);vec2 q=vec2(fract(.5-atan(d.y,d.x)/6.2831853),acos(clamp(d.z,-1.,1.))/3.14159265);vec3 a=textureLod(tRoom,q,0.).rgb;float v=(q.y-uBd.x)/(uBd.y-uBd.x),m=smoothstep(0.,.03,v)*smoothstep(1.,.97,v)*uBd.z;if(m>0.)a=mix(a,textureLod(tBand,vec2(q.x,v),0.).rgb,m);return dec(a);}
// p is a point on the room's floor or walls. uPl: plain backdrop (its brightness, how bright dust is on it, on). uBl: blur, distance in focus
vec3 look(vec3 v){if(uPl.z>.5){vec3 p=v+vec3(0.,0.,uRm.x+uRm.y);float r=length(p.xy)/uS,f=step(p.z,uRm.x+.001)*exp(-r*r*.35);return vec3(1.,.985,.96)*uPl.x*mix(1.,uPl.x<.2?2.2:1.06,f)/(uBg*uExpo);}
 v=spun(v);if(uBl.x<=0.)return look1(v);vec3 p=v,d=normalize(v);float far=length(vec3(v.x*uTurn.x-v.y*uTurn.y,v.x*uTurn.y+v.y*uTurn.x,v.z)+vec3(0.,0.,uRm.x+uRm.y)-uEye),r=uBl.x*clamp(1.-uBl.y/far,0.,1.)*far/length(v);if(r<.0012)return look1(v);
 vec3 a=normalize(abs(d.z)<.95?cross(d,vec3(0.,0.,1.)):vec3(1.,0.,0.)),b=cross(d,a),s=vec3(0.);float w=0.,j=uFrame>.5?6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803):0.,l=clamp(log2(r*.42/.00153)-(uFrame>.5?1.6:0.),0.,5.);for(int i=0;i<24;i++){float k=sqrt((float(i)+(uFrame>.5?fract(uFrame*.7548+j):.5))/24.),t=float(i)*2.39996+j;vec3 e=normalize(d+(a*cos(t)+b*sin(t))*k*r);vec3 c=min(dec(textureLod(tRoom,vec2(fract(.5-atan(e.y,e.x)/6.2831853),acos(clamp(e.z,-1.,1.))/3.14159265),l).rgb),vec3(14.));float h=.82+.34*k*k;s+=c*h;w+=h;}return s/w;}
bool room(vec3 d,out vec3 p){if(d.z>-1e-4)return false;p=uEye+d*((uRm.x-uEye.z)/d.z);return true;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float shadow(vec3 p,vec3 l,float k,float j){float t=.006+.012*j,r=1.;for(int i=0;i<uQ;i++){float h=field(p+l*t);r=min(r,.5+.5*h/(k*t));if(r<0.)break;t+=clamp(h,.006,.14);if(t>max(2.6,uS*1.35))break;}r=max(r,0.);return r*r*(3.-2.*r);}
vec2 enc(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);return n.z<0.?(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.):n.xy;}
void main(){ivec2 f=min(ivec2(gl_FragCoord.xy)*2+uOff,textureSize(tZ,0)-1);vec2 s=(vec2(f)+.5)/vec2(textureSize(tZ,0))*2.-1.+uJit;float z=texelFetch(tZ,f,0).r;vec4 q=uIVP*vec4(s,z*2.-1.,1.);vec3 p=q.xyz/q.w;q=uIVP*vec4(s,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye);
 oV=vec4(1.);oA=vec4(1.,0.,0.,900.);oX=vec4(0.);vec3 n;bool st=false,fl=false;
 if(z>=1.){fl=room(d,p);if(!fl)return;n=vec3(0.,0.,1.);}else{vec4 G=texelFetch(tN,f,0),C=texelFetch(tC,f,0);n=normalize(G.xyz);st=C.a>.75;fl=C.a<.35;gT=C.a>.54&&C.a<.7;}
 gF=fl;oA.w=length(p-uEye);if(fl&&length(p.xy)>uS*2.+1.)return;
 float j=fract(ign(gl_FragCoord.xy)+uFrame*.61803);vec3 P=p+n*(st?.004:.006);
 // how much of the room each point can see: near creases, then the wider form
 float ao=0.,w=0.,e=.007*(.7+.6*j);for(int i=0;i<6;i++){float a=exp2(-float(i)*.42);ao+=a*clamp(field(P+n*e)/e,0.,1.);w+=a;e*=2.05;}ao/=w;ao=mix(ao,ao*ao,.35);
 vec3 t=normalize(abs(n.z)<.9?cross(n,vec3(0,0,1)):cross(n,vec3(1,0,0))),b=cross(n,t);float wide=0.;for(int i=0;i<4;i++){float a=(float(i)+j)*1.5707963;vec3 v=normalize(n*.75+t*cos(a)+b*sin(a));float m=.10+.10*j;wide+=clamp(field(P+v*m)/(m*.8),0.,1.)*.5+clamp(field(P+v*.34)/.26,0.,1.)*.5;}ao*=mix(.35,1.,wide*.25);if(fl){float k=1.;for(int i=0;i<4;i++){float h=uS*(.10+.16*float(i)+.10*j);k*=mix(1.,clamp(field(p+vec3(0.,0.,h))/h,0.,1.),.42);}ao*=k;}
 vec3 nl=n;if(st){float h=uH*3.2;nl=normalize(n*.35+normalize(vec3(field(p+vec3(h,0,0))-field(p-vec3(h,0,0)),field(p+vec3(0,h,0))-field(p-vec3(0,h,0)),field(p+vec3(0,0,h))-field(p-vec3(0,0,h)))+1e-6));}
 vec4 vs=vec4(0.);for(int i=0;i<4;i++){float a=max(dot(n,uLd[i]),dot(nl,uLd[i]));vs[i]=a<-.25?0.:shadow(P,uLd[i],uLs[i],j);}if(st){float th=0.;for(int i=0;i<3;i++){float h=uS*(.007+.012*float(i))*(.8+.4*j);th+=clamp(-field(p-n*h*.4+d*h)/h,0.,1.)*.5+clamp(-field(p-nl*h)/h,0.,1.)*.5;}oX.x=exp(-th*1.15);}
 oV=vs;oA.x=ao;oA.yz=enc(nl);}`;
export const LIGHT_F=NOISE+GRID+`
in vec2 vU;uniform sampler2D tN,tC,tZ,tEnv,tRoom,tBand;uniform vec3 uRm,uBd,uTb,uPl;uniform vec2 uTurn,uBl;uniform vec4 uBm,uTl[4],uGr,uKf;uniform vec3 uRl,uRc;uniform float uS;
bool gT=false,gF=false;float bone(vec3 p,vec3 a,vec3 b){vec3 q=p-a,k=b-a;return length(q-k*clamp(dot(q,k)/dot(k,k),0.,1.));}uniform mat4 uIVP;uniform vec3 uEye,uLo,uHi,uSH[9],uLd[4],uLc[4];uniform vec2 uJit;uniform float uLs[4],uZ,uR,uFrame,uExpo,uBg,uGt;uniform int uQ,uNs;out vec4 o;uniform sampler2D tV,tA,tX;uniform float uFa,uSk;uniform ivec2 uOff;
vec3 od(vec2 e){vec3 k=vec3(e,1.-abs(e.x)-abs(e.y));if(k.z<0.)k.xy=(1.-abs(k.yx))*vec2(k.x>=0.?1.:-1.,k.y>=0.?1.:-1.);return normalize(k);}
vec3 sh(vec3 n){return max(vec3(0.),uSH[0]+uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x+uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*n.x*n.z+uSH[8]*(n.x*n.x-n.y*n.y));}
// the photographed room: its floor is a real floor, its walls stand at uRm.z metres. uRm: floor height, camera height, radius
vec3 dec(vec3 x){x=pow(x,vec3(2.2));return x/max(1.004-x,.004);}
vec3 spun(vec3 d){return vec3(d.x*uTurn.x+d.y*uTurn.y,d.y*uTurn.x-d.x*uTurn.y,d.z);}
vec3 look1(vec3 d){d=normalize(d);vec2 q=vec2(fract(.5-atan(d.y,d.x)/6.2831853),acos(clamp(d.z,-1.,1.))/3.14159265);vec3 a=textureLod(tRoom,q,0.).rgb;float v=(q.y-uBd.x)/(uBd.y-uBd.x),m=smoothstep(0.,.03,v)*smoothstep(1.,.97,v)*uBd.z;if(m>0.)a=mix(a,textureLod(tBand,vec2(q.x,v),0.).rgb,m);return dec(a);}
// p is a point on the room's floor or walls. uPl: plain backdrop (its brightness, how bright dust is on it, on). uBl: blur, distance in focus
uniform sampler2D tRo;uniform float uSp;vec4 gV=vec4(0.);float gL=1.,gA=0.,gW=1.;vec3 soft(vec3 e,float l){float k=length(e)-1.;return dec(textureLod(tRoom,vec2(fract(.5-atan(e.y,e.x)/6.2831853),acos(clamp(e.z/(k+1.),-1.,1.))/3.14159265),max(l,k)).rgb);}
vec3 look(vec3 v){if(uPl.z>.5){vec3 p=v+vec3(0.,0.,uRm.x+uRm.y);float r=length(p.xy)/uS,f=step(p.z,uRm.x+.001)*exp(-r*r*.35);return vec3(1.,.985,.96)*uPl.x*mix(1.,uPl.x<.2?2.2:1.06,f)/(uBg*uExpo);}
 // a room with real distances: blurred on the screen, so a near thing blurs over what is behind it. uSp: the angle of one pixel
 if(gV.w>0.){vec3 v0=spun(gV.xyz);float rs=uBl.x*clamp(1.-uBl.y/gW,0.,1.),px=rs/uSp;if(px<.8)return length(v0)>1.05?soft(v0,0.):look1(v0);float l0=gL,j=uFrame>.5?6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803):0.,l=clamp(log2(rs*gW/l0*.42/.00153)-(uFrame>.5&&uNs>12?1.6:uNs>12?0.:-.5),0.,5.),w=0.;vec3 s=vec3(0.);ivec2 m=textureSize(tRo,0)-1;
  for(int i=0;i<uNs;i++){float k=sqrt((float(i)+(uFrame>.5?fract(uFrame*.7548+j):.5))/float(uNs)),t=float(i)*2.39996+j;vec4 b=texelFetch(tRo,clamp(ivec2(gl_FragCoord.xy+vec2(cos(t),sin(t))*k*px),ivec2(0),m),0);if(b.w<=0.)b=gV;vec3 c=min(soft(spun(b.xyz),l),vec3(14.));float h=.82+.34*k*k;s+=c*h;w+=h;}return s/w;}
 v=spun(v);if(uBl.x<=0.)return look1(v);vec3 p=v,d=normalize(v);float far=length(vec3(v.x*uTurn.x-v.y*uTurn.y,v.x*uTurn.y+v.y*uTurn.x,v.z)+vec3(0.,0.,uRm.x+uRm.y)-uEye),r=uBl.x*clamp(1.-uBl.y/far,0.,1.)*far/length(v);if(r<.0012)return look1(v);
 vec3 a=normalize(abs(d.z)<.95?cross(d,vec3(0.,0.,1.)):vec3(1.,0.,0.)),b=cross(d,a),s=vec3(0.);float w=0.,j=uFrame>.5?6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803):0.,l=clamp(log2(r*.42/.00153)-(uFrame>.5&&uNs>12?1.6:uNs>12?0.:-.5),0.,5.);for(int i=0;i<uNs;i++){float k=sqrt((float(i)+(uFrame>.5?fract(uFrame*.7548+j):.5))/float(uNs)),t=float(i)*2.39996+j;vec3 e=normalize(d+(a*cos(t)+b*sin(t))*k*r);vec3 c=min(dec(textureLod(tRoom,vec2(fract(.5-atan(e.y,e.x)/6.2831853),acos(clamp(e.z,-1.,1.))/3.14159265),l).rgb),vec3(14.));float h=.82+.34*k*k;s+=c*h;w+=h;}return s/w;}
// gA, gW, gL: the room darkens and blurs as a whole, by a round wall, so no thing stands out by how near it is
vec3 back(vec3 c,float a){if(uPl.z>.5)return c;if(gV.w>0.)a=gA;float k=smoothstep(uGr.z,uGr.w,a),g=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(g),c,mix(1.,uGr.x,k));c*=1./(1.+max(0.,g-.55)*mix(.55,1.1,k));return c*mix(1.,uGr.y,k)*mix(vec3(1.),vec3(1.02,1.,.965),k);}
// tRo: the room as seen from here (room.js): where in the photograph this pixel's picture is, its length 1 and how soft it has to be, and how far away the spot is
bool round_(vec3 d,out vec3 p){float a=max(dot(d.xy,d.xy),1e-5),b=dot(uEye.xy,d.xy),c=dot(uEye.xy,uEye.xy)-uRm.z*uRm.z,w=(sqrt(max(b*b-a*c,0.))-b)/a;if(d.z<-1e-4){float t=(uRm.x-uEye.z)/d.z;if(t<w||w<=0.){p=uEye+d*t;return true;}}p=uEye+d*w;return false;}
bool room(vec3 d,out vec3 p){if(uPl.z<.5){vec4 b=texelFetch(tRo,ivec2(gl_FragCoord.xy),0);if(b.w>0.){round_(d,p);gA=length(p.xy)+max(0.,p.z-uRm.x-uS);gW=length(p-uEye);gL=length(p-vec3(0.,0.,uRm.x+uRm.y));p=uEye+d*b.w;gV=b;if(p.z<uRm.x+.035*uRm.y&&d.z<-1e-4){p=uEye+d*((uRm.x-uEye.z)/d.z);return true;}return false;}}return round_(d,p);}
vec3 pano(sampler2D t,vec3 d,float l){vec2 q=vec2(fract(.5-atan(d.y,d.x)/6.2831853),acos(clamp(d.z,-1.,1.))/3.14159265);vec3 x=pow(textureLod(t,q,l).rgb,vec3(2.2));return x/max(1.004-x,.004);}
vec3 film(vec3 r){float g=dot(r,vec3(.2126,.7152,.0722));r=mix(r,vec3(g),clamp((g-.8)*.22,0.,.45));vec3 v=r*.80;return pow(clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14),0.,1.),vec3(1./2.2));}
void main(){vec2 s=vU*2.-1.+uJit;float z=textureLod(tZ,vU,0.).r;vec4 q=uIVP*vec4(s,z*2.-1.,1.);vec3 p=q.xyz/q.w;q=uIVP*vec4(s,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye);
 vec4 G,C;vec3 n,c;float ro,cov=0.;bool st=false,fl=false;vec3 cc=vec3(0.,0.,uRm.x+uRm.y);
 if(z>=1.){fl=room(d,p);if(!fl){o=vec4(film(back(look(p-cc),length(p.xy)+max(0.,p.z-uRm.x-uS))*uBg*uExpo),1.);return;}n=vec3(0.,0.,1.);c=vec3(.6);ro=.9;C=vec4(0.);}
 else{G=textureLod(tN,vU,0.);C=textureLod(tC,vU,0.);n=normalize(G.xyz);c=C.rgb;ro=G.w;st=C.a>.75;fl=C.a<.35;gT=C.a>.54&&C.a<.7;if(fl){cov=ro;ro=.9;}}
 float away=length(p.xy),near=1.;if(fl){near=1.-smoothstep(uS*1.3+.5,uS*2.+1.,away);if(near<=0.){o=vec4(film(back(look(p-cc),away)*uBg*uExpo),1.);return;}}
 // fit the half-size answer to this pixel
 float dist=length(p-uEye),wt=0.,thin=0.;vec3 nq=vec3(0.);vec4 sv=vec4(0.),av=vec4(0.);vec2 hp=(gl_FragCoord.xy-.5-vec2(uOff))*.5,hb=floor(hp),hf=hp-hb;ivec2 hs=textureSize(tA,0)-1;for(int i=0;i<4;i++){ivec2 k=ivec2(i&1,i>>1);ivec2 c2=clamp(ivec2(hb)+k,ivec2(0),hs);vec4 A=texelFetch(tA,c2,0);vec2 bw=mix(1.-hf,hf,vec2(k));float w=(bw.x*bw.y+.002)*exp(-min(abs(A.w-dist)/(dist*.004+.002),30.))+1e-6;sv+=w*texelFetch(tV,c2,0);thin+=w*texelFetch(tX,c2,0).x;av+=w*A;nq+=w*od(A.yz);wt+=w;}sv/=wt;av/=wt;thin/=wt;float ao=av.x;vec3 nl=n;if(st)nl=normalize(nq+n*1e-4);
 vec3 L=vec3(0.),L0=vec3(0.),sp=vec3(0.);float F0=C.a>.58&&C.a<.7?.5:st?.05:.04;for(int i=0;i<4;i++){vec3 l=uLd[i];float a=dot(n,l),m=dot(nl,l);if(st)L+=uLc[i]*uSk*thin*vec3(1.,.74,.52)*(.16+.75*pow(clamp(dot(d,l)*.5+.5,0.,1.),2.))*(.4+.6*ao);if(max(a,m)<-.25)continue;L0+=uLc[i]*max(a,0.);float v=sv[i];
  // marble: red light travels furthest under the skin, so edges and shadow lines glow a little
  vec3 k=st?max(vec3(0.),mix(vec3(a),vec3(m),vec3(.62,.46,.34))+vec3(.10,.065,.045))/vec3(1.10,1.065,1.045):vec3(max(a,0.));vec3 vv=st?mix(vec3(v),pow(vec3(v),vec3(.62,.78,.90)),.8):vec3(v);L+=uLc[i]*k*vv;
  vec3 h=normalize(l-d);float al=max(ro*ro,.05),nh=max(dot(n,h),0.),nv=max(dot(n,-d),.02),na=max(a,0.),D=al*al/(3.14159*pow(nh*nh*(al*al-1.)+1.,2.)),k1=(ro+1.)*(ro+1.)*.125,V=.25/((nv*(1.-k1)+k1)*(na*(1.-k1)+k1));float cw=st?smoothstep(.42,.27,ro)*.26*uKf.w:0.,D2=.0036/(3.14159*pow(nh*nh*(.0036-1.)+1.,2.));
  sp+=uLc[i]*(st?mix(.55,1.,min(uKf.w,1.)):1.)*na*v*(F0+(1.-F0)*pow(1.-max(dot(-d,h),0.),5.))*(min(D*V,6.)+cw*min(D2,9.)*.25);}
 vec3 bo=pow(vec3(ao),st?uKf.z-c*.42:vec3(1.));vec3 am0=sh(st?normalize(mix(n,nl,.4)):n),amb=am0*bo;if(st){amb+=am0*uSk*thin*vec3(.9,.66,.46)*.5;L*=uKf.x;amb*=uKf.y;float q=1.-max(dot(n,-d),0.);L+=uRc*max(vec3(0.),mix(vec3(dot(n,uRl)),vec3(dot(nl,uRl)),vec3(.6,.4,.3))+vec3(.08,.05,.03))*(.25+.75*q*q)*ao*ao;}
 // light bounced up off the pale bench
 amb+=vec3(.55,.53,.49)*uSH[0]*.42*max(0.,-n.z*.5+.35)*exp(-max(0.,p.z-uZ)*1.1)*bo;
 vec3 r=spun(reflect(d,n));float fr=F0+(1.-F0)*pow(1.-max(dot(n,-d),0.),5.)*(1.-ro*.7);vec3 env=pano(tEnv,r,1.+ro*5.)*fr*ao*ao*smoothstep(.9,.3,ro)*(st?uKf.w:.8);
 vec3 x=c*(L+amb)+sp+env;if(fl){vec3 sd=mix(vec3(1.),(L+am0*bo)/(L0+am0),near);if(cov>0.){vec3 Lf=sh(vec3(0.,0.,1.));for(int i=0;i<4;i++)Lf+=uLc[i]*max(uLd[i].z,0.);vec3 k=(L+amb)/Lf;x=(uPl.z>.5?c/.6*uPl.y/uExpo:c/uFa*pano(tEnv,normalize(spun(p-cc)),3.5)*uBg)*mix(vec3(dot(k,vec3(.33))),k,.3);}x=mix(x,vec3(dot(x,vec3(.33))),.45);x=mix(back(look(p-cc),away)*uBg*sd,x,cov);}o=vec4(film(x*uExpo),1.);}`;
export const POST_F=SHEET+`in vec2 vU;uniform sampler2D tA,tB,tG,tI;uniform float uIn;uniform float uMix,uSd,uGs,uSh;uniform vec2 uPx,uRev,uOR;uniform vec4 uOv,uBx,uCrop;uniform int uM;out vec4 o;
// a glow round the brightest stone, read smoothly from small copies of the picture
vec3 soft(float k){vec2 s=vec2(textureSize(tG,int(k))),p=(uCrop.xy+vU*uCrop.zw)*s-.5,f=fract(p),b=floor(p);vec2 w0=f*f*f/6.,a=1.-f,w3=a*a*a/6.,w1=2./3.-.5*a*a*(2.-a),w2=2./3.-.5*f*f*(2.-f);vec2 g0=w3+w2,g1=w1+w0,h0=(b-.5+w2/g0+.0)/s,h1=(b+1.5+w0/g1)/s;return g0.y*(g0.x*textureLod(tG,h0,k).rgb+g1.x*textureLod(tG,vec2(h1.x,h0.y),k).rgb)+g1.y*(g0.x*textureLod(tG,vec2(h0.x,h1.y),k).rgb+g1.x*textureLod(tG,h1,k).rgb);}
float rn(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float l(vec3 c){return dot(c,vec3(.299,.587,.114));}
void c0(){vec3 c=textureLod(tA,vU,0.).rgb;float g=dot(c,vec3(.299,.587,.114));o=vec4(c*smoothstep(.84,1.,g),1.);}
void main(){if(uM==3){c0();return;}if(uM==0){o=mix(textureLod(tB,vU,0.),textureLod(tA,vU,0.),uMix);return;}vec3 c=textureLod(tA,vU,0.).rgb;if(uM==1){ // soften stair-steps while things move
 vec3 a=textureLod(tA,vU+uPx*vec2(-1,-1),0.).rgb,b=textureLod(tA,vU+uPx*vec2(1,-1),0.).rgb,e=textureLod(tA,vU+uPx*vec2(-1,1),0.).rgb,f=textureLod(tA,vU+uPx*vec2(1,1),0.).rgb;float A=l(a),B=l(b),E=l(e),F=l(f),M=l(c),mn=min(M,min(min(A,B),min(E,F))),mx=max(M,max(max(A,B),max(E,F)));vec2 d=vec2(-((A+B)-(E+F)),(A+E)-(B+F));float r=max((A+B+E+F)*.03125,.0078125);d=clamp(d/(min(abs(d.x),abs(d.y))+r),-8.,8.)*uPx;vec3 p=.5*(textureLod(tA,vU+d*(1./3.-.5),0.).rgb+textureLod(tA,vU+d*(2./3.-.5),0.).rgb),q=p*.5+.25*(textureLod(tA,vU-d*.5,0.).rgb+textureLod(tA,vU+d*.5,0.).rgb);float Q=l(q);c=Q<mn||Q>mx?p:q;}
 if(uSh>0.){vec3 p=textureLod(tA,vU+vec2(uPx.x,0.),0.).rgb,q=textureLod(tA,vU-vec2(uPx.x,0.),0.).rgb,r=textureLod(tA,vU+vec2(0.,uPx.y),0.).rgb,s=textureLod(tA,vU-vec2(0.,uPx.y),0.).rgb,lo=min(c,min(min(p,q),min(r,s))),hi=max(c,max(max(p,q),max(r,s)));c=clamp(c+(c-.25*(p+q+r+s))*uSh,lo-.02,hi+.02);}
 if(uM!=4){vec3 b=soft(1.)*.30+soft(2.)*.30+soft(3.)*.24+soft(4.)*.16;c=1.-(1.-c)*(1.-b*vec3(.30,.275,.24));}
 {float g=l(c);c=mix(c,c*c*(3.-2.*c),.26);c=mix(c*vec3(1.012,.998,.975),c*vec3(1.,1.,1.004),smoothstep(.05,.6,g));}
 if(uIn>0.){vec4 q=textureLod(tI,vU,0.);c=mix(c,vec3(.50,.125,.065)*(.55+.6*l(c)),q.a*uIn*.92);}
 vec2 w=(uCrop.xy+vU*uCrop.zw-.5)*vec2(1.,.82);c*=1.-.62*dot(w,w);{float g=l(c);c+=(rn(floor(gl_FragCoord.xy/max(1.,uSd))+17.+uGs*7.3)+rn(floor(gl_FragCoord.xy/max(1.,uSd))+91.+uGs*3.7)-1.)*.012*(1.-.6*g);}
 if(uRev.x>-5.){ // from bare paper, to a brown wash, to colour. the wash runs ahead with a darker wet edge
  vec2 fc=gl_FragCoord.xy*uOv.z+uOv.xy,p=vec2(fc.x,uOR.y-fc.y)/uOv.w;vec4 k=sheet(fc,uOR,uOv.w);float d=front(p,uBx,uOR/uOv.w),a=smoothstep(0.,.11,uRev.x-d),e=a*(1.-smoothstep(.05,.24,uRev.x-d)),g=l(c);
  vec3 wash=k.rgb*mix(vec3(.27,.205,.15),vec3(1.),smoothstep(-.05,.80,g))*(1.-.16*e)*(1.-.05*(k.a-.5));vec3 x=mix(k.rgb,wash,a);c=mix(x,c,uRev.y<-5.?0.:smoothstep(.0,.17,uRev.y-d));}
 o=vec4(c,1.);}`;
