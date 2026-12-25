// The light, kept on the stone. Shadows and creases are worked out for points on its surface and stored in a small volume round it, so turning the view costs next to nothing.
// quick(): the ordinary light, a few slices a frame while the stone is being cut. Phones use it. trace(): photorealistic light, many rays from every point, once.
import {VIS_F,LIGHT_F} from './glsl.js';
const cutOut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0)throw Error('lit: '+a);return s.slice(0,i)+s.slice(j+b.length)};
const HEAD=VIS_F.slice(0,VIS_F.indexOf('void main()')).replace(/layout\(location=0\) out vec4 oV;layout\(location=1\) out vec4 oA;layout\(location=2\) out vec4 oX;/,'');
// where a piece fell, the stone's distance is one flat number, and a finished figure is its own surface and nothing else
const DONE=HEAD.replace('v=textureLod(tPhi,uvw(c),0.).r;if(uHand<.5){','v=textureLod(tPhi,uvw(c),0.).r;if(uHand<.5&&uGt>.9995)v=D;else if(uHand<.5){');if(DONE===HEAD)throw Error('lit: done');
const NOTOOL=cutOut(DONE,' if(uTl[0].x<90.','-uTl[3].w);}').replace('if(abs(d)<uS*.035)d+=uS*(.0085*vn(q*(20./uS),81)+.0035*vn(q*(75./uS),82)+.0012*vn(q*(300./uS),83));',''),SLIM=cutOut(NOTOOL,'for(int i=0;i<uNc;i++){float far','g*.98:w);}');
const SH=`vec3 sh(vec3 n){return max(vec3(0.),uSH[0]+uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x+uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*n.x*n.z+uSH[8]*(n.x*n.x-n.y*n.y));}`;
const GRAD=`// which way the surface faces, and how far off it is
vec4 grad4(vec3 p){vec3 g=vec3(0.);for(int j=1;j<4;j+=2){float e=uH*1.1*float(j);for(int i=0;i<4;i++){vec3 k=vec3(((i+3)>>1)&1,(i>>1)&1,i&1)*2.-1.;g+=k*field(p+k*e*.5774);}if(dot(g,g)>uH*uH*.2)break;}return vec4(normalize(g+1e-7),field(p));}vec3 grad(vec3 p){vec3 g=vec3(0.);for(int j=1;j<4;j+=2){float e=uH*1.1*float(j);for(int i=0;i<4;i++){vec3 k=vec3(((i+3)>>1)&1,(i>>1)&1,i&1)*2.-1.;g+=k*field(p+k*e*.5774);}if(dot(g,g)>uH*uH*.2)break;}return normalize(g+1e-7);}
`;
// a point of the volume: where it is, and the nearest bit of surface. uGd: cells across, up, deep
const OUT=`layout(location=0) out vec4 a0;layout(location=1) out vec4 a1;layout(location=2) out vec4 b0;layout(location=3) out vec4 b1;`;
const SPOT=`uniform float uForm;uniform vec3 uGd;uniform float uY;bool spot(float k,out vec3 q,out vec3 n,out float f){vec3 p=uO+vec3(gl_FragCoord.x/uGd.x,(uY+k+.5)/uGd.z,gl_FragCoord.y/uGd.y)*uExt;float c=uExt.x/uGd.x;f=field(p)/c;if(f>3.2||f<-1.6)return false;vec4 g=grad4(p);q=p-g.xyz*(g.w-c*.1);g=grad4(q);q-=g.xyz*(g.w-c*.1);n=g.xyz;return true;}`;
const FLOOR=`uniform float uFr,uZf,uFs;vec3 flat_(){vec2 u=(gl_FragCoord.xy/uFs*2.-1.)*uFr;return vec3(u,uZf);}`;
const QUICKLY=`uniform float uForm;float soft(vec3 p,vec3 n,bool fl){float ao=0.,w=0.,e=.0085;for(int i=0;i<5;i++){float a=exp2(-float(i)*.42);ao+=a*clamp(field(p+n*e)/e,0.,1.);w+=a;e*=2.3;}ao/=w;ao=mix(ao,ao*ao,.35);vec3 t=normalize(abs(n.z)<.9?cross(n,vec3(0,0,1)):cross(n,vec3(1,0,0))),b=cross(n,t);float wide=0.;for(int i=0;i<4;i++){float a=(float(i)+.5)*1.5707963;vec3 v=normalize(n*.75+t*cos(a)+b*sin(a));wide+=clamp(field(p+v*.15)/.12,0.,1.)*.5+clamp(field(p+v*.34)/.26,0.,1.)*.5;}ao*=mix(.35,1.,wide*.25);
 if(fl){float k=1.;for(int i=0;i<4;i++){float h=uS*(.15+.16*float(i));k*=mix(1.,clamp(field(p+vec3(0.,0.,h))/h,0.,1.),.42);}ao*=k;}return ao;}
vec4 four(vec3 p,vec3 n){vec4 v;for(int i=0;i<4;i++)v[i]=dot(n,uLd[i])<-.35?0.:shadow(p,uLd[i],uLs[i],.5);return v;}`;
const QUICK=F=>F+OUT+GRAD+SH+SPOT+QUICKLY.replace('uniform float uForm;','')+`void one(float k,out vec4 a,out vec4 b){vec3 q,n;float f;if(!spot(k,q,n,f)){a=vec4(f<0.?.6:1.);b=vec4((uForm>.5?sh(vec3(0.,0.,1.)):vec3(1.))*(f<0.?.5:1.),1.);return;}q+=n*.004;a=four(q,n);b=vec4((uForm>.5?sh(n):vec3(1.))*soft(q,n,false),1.);}
void main(){one(0.,a0,b0);one(1.,a1,b1);}`;
const QUICKF=F=>F+`layout(location=0) out vec4 a0;layout(location=1) out vec4 b0;`+GRAD+SH+FLOOR+QUICKLY+`void main(){vec3 p=flat_()+vec3(0.,0.,.006),n=vec3(0.,0.,1.);gF=true;a0=four(p,n);b0=vec4((uForm>.5?sh(n):vec3(1.))*soft(p,n,true),1.);}`;
// ---------- traced
const RAYS=`uniform vec4 uKf;uniform vec3 uRl,uRc;uniform float uSk;
// numbers that fill space evenly from one sample to the next, so the grain goes sooner. Owen-scrambled Sobol pairs (Burley 2020)
uint sd,ix;int dm;uint rev(uint x){x=(x<<16u)|(x>>16u);x=((x&0x00ff00ffu)<<8u)|((x>>8u)&0x00ff00ffu);x=((x&0x0f0f0f0fu)<<4u)|((x>>4u)&0x0f0f0f0fu);x=((x&0x33333333u)<<2u)|((x>>2u)&0x33333333u);return((x&0x55555555u)<<1u)|((x>>1u)&0x55555555u);}
uint mixu(uint x){x^=x>>16u;x*=0x7feb352du;x^=x>>15u;x*=0x846ca68bu;return x^(x>>16u);}
uint own(uint x,uint k){x=rev(x);x+=k;x^=x*0x6c50b47cu;x^=x*0xb82f1e52u;x^=x*0xc7afe638u;x^=x*0x8d22f6e6u;return rev(x);}
// all drawn at once: the same sum written out twenty times takes the graphics chip seconds to prepare
const int MANY=30;float dice[MANY];void draw(){for(int d=0;d<MANY;d+=2){uint k=mixu(sd+uint(d)*0x9e3779b9u),i=own(ix,k),y=0u,v=0x80000000u;for(uint j=i;j!=0u;j>>=1u){if((j&1u)!=0u)y^=v;v^=v>>1u;}dice[d]=float(own(rev(i),mixu(k+3u))>>8u)/16777216.;dice[d+1]=float(own(y,mixu(k+7u))>>8u)/16777216.;}}
float rnd(){return dice[min(dm++,MANY-1)];}
// the room's own light from one direction: the soft light, unfolded
const float ROOM=.135;vec3 amb(vec3 n){return ROOM*max(vec3(0.),uSH[0]+1.5*(uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x)+3.*(uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*n.x*n.z+uSH[8]*(n.x*n.x-n.y*n.y)));}
void base(vec3 n,out vec3 t,out vec3 b){t=normalize(abs(n.z)<.9?cross(n,vec3(0.,0.,1.)):cross(n,vec3(1.,0.,0.)));b=cross(n,t);}
vec3 hemi(vec3 n){float a=6.2831853*rnd(),r=sqrt(rnd());vec3 t,b;base(n,t,b);return normalize(t*cos(a)*r+b*sin(a)*r+n*sqrt(max(0.,1.-r*r)));}
// how far to the next thing, or -1. The floor is a plane
float go(vec3 p,vec3 d,float far){float fl=d.z<-1e-4?(uRm.x-p.z)/d.z:1e9,t=uH*1.2;for(int i=0;i<56;i++){float h=field(p+d*t);if(h<uH*.12)return t<fl?t:fl;t+=max(h*.95,uH*.35);if(t>min(far,fl))break;}return fl<far?fl:-1.;}
float open1(vec3 p,vec3 d,float far){float t=uH*1.2;for(int i=0;i<48;i++){float h=field(p+d*t);if(h<uH*.10)return 0.;t+=max(h*.95,uH*.35);if(t>far)break;}return 1.;}
// a photographer would draw the other blinds: the strongest window counts for more, and the white balance is set
const vec3 Y=vec3(.2126,.7152,.0722);vec3 wn[5];float pk[5];
void blinds(){float m=1e-4,s=0.;for(int k=0;k<4;k++)m=max(m,dot(uLc[k],Y));for(int k=0;k<4;k++){float g=dot(uLc[k],Y);wn[k]=mix(uLc[k],g*vec3(1.05,.99,.90),.75)*pow(g/m,.85)*uKf.x*.90;}wn[4]=uRc*.42;for(int k=0;k<5;k++){pk[k]=dot(wn[k],Y)+.02*m;s+=pk[k];}for(int k=0;k<5;k++)pk[k]/=s;}
int which(int n,out float w){float u=rnd(),s=0.;for(int k=0;k<n;k++)s+=pk[k];u*=s;for(int k=0;k<n;k++){u-=pk[k];if(u<=0.||k==n-1){w=s/pk[k];return k;}}return 0;}
vec3 about(vec3 l,float s){vec3 t,b;base(l,t,b);float a=6.2831853*rnd(),r=s*.95*sqrt(-log(1.-rnd()*.93));return normalize(l+(t*cos(a)+b*sin(a))*r);}
// which way the surface faces, and how far off it is
vec4 grad4(vec3 p){vec3 g=vec3(0.);for(int j=1;j<4;j+=2){float e=uH*1.1*float(j);for(int i=0;i<4;i++){vec3 k=vec3(((i+3)>>1)&1,(i>>1)&1,i&1)*2.-1.;g+=k*field(p+k*e*.5774);}if(dot(g,g)>uH*uH*.2)break;}return vec4(normalize(g+1e-7),field(p));}vec3 grad(vec3 p){vec3 g=vec3(0.);for(int j=1;j<4;j+=2){float e=uH*1.1*float(j);for(int i=0;i<4;i++){vec3 k=vec3(((i+3)>>1)&1,(i>>1)&1,i&1)*2.-1.;g+=k*field(p+k*e*.5774);}if(dot(g,g)>uH*uH*.2)break;}return normalize(g+1e-7);}
vec3 lamp(vec3 p,vec3 n){float w;int i=which(4,w);vec3 l=about(uLd[i],uLs[i]);float q=dot(n,l);return q<=0.?vec3(0.):wn[i]*q*w*open1(p,l,uS*2.2);}
// what a surface that a ray has reached sends back
vec3 seen(vec3 p,vec3 d,float t){vec3 q=p+d*t,n,a;if(q.z<uRm.x+.004){n=vec3(0.,0.,1.);a=uPl.z>.5?vec3(uPl.x*.5):vec3(.30,.28,.25);}else{n=grad(q);if(dot(n,d)>0.)n=-n;vec3 c=clamp(q,uO+uH,uO+uExt-uH);a=min(textureLod(tPhi,uvw(c),0.).r,textureLod(tD,uvw(c),0.).r)+length(q-c)<uH*2.?vec3(.82,.79,.74):vec3(.26,.17,.10);}q+=n*uH;vec3 e=lamp(q,n),h=hemi(n);e+=amb(h)*uKf.y*open1(q,h,uS*1.2);return a*e;}
void start(uint s){sd=mixu(s);ix=uint(uFrame);dm=0;draw();blinds();}
vec4 rays(vec3 p,vec3 n){vec4 v;for(int i=0;i<4;i++){vec3 l=about(uLd[i],uLs[i]);v[i]=dot(n,uLd[i])<-.4?0.:open1(p,l,uS*2.4);}return v;}`;
// the light that comes round corners is stored as a multiple of the open room's
const TRACE=F=>F+OUT+SH+RAYS+SPOT+`void one(float k,out vec4 a,out vec4 b){vec3 q,n;float f;if(!spot(k,q,n,f)){a=vec4(f<0.?.6:1.);b=vec4(sh(vec3(0.,0.,1.))*(f<0.?.5:1.),0.);return;}start(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*1024u+uint(uY+k)*1048576u);vec3 P=q+n*max(uH*.5,.003);a=rays(P,n);vec3 d=hemi(n);float t=go(P,d,uS*2.4);vec3 e=t<0.?amb(d)*uKf.y:min(seen(P,d,t),vec3(3.));
 // and what comes right through where the stone is thin
 float W;int i=which(4,W);vec3 l=uLd[i],y=q-n*uH*.7;float th=0.;if(dot(n,l)<.12)for(int j=0;j<14;j++){float h=-field(y+l*th);if(h<0.)break;th+=max(h,uH*.7);if(th>.09)break;}else th=1.;if(th<.09)e+=smoothstep(.12,-.30,dot(n,l))*wn[i]*W*exp(-th/(vec3(.0185,.0122,.0086)*(.6+uSk*2.)))*.18*open1(y+l*(th+uH*2.),l,uS*2.);
 b=vec4(e/(ROOM*uKf.y),1.);}
void main(){one(0.,a0,b0);one(1.,a1,b1);}`;
const TRACEF=F=>F+`layout(location=0) out vec4 a0;layout(location=1) out vec4 b0;`+SH+FLOOR+RAYS+`void main(){start(uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*1024u);gF=true;vec3 n=vec3(0.,0.,1.),p=flat_()+vec3(0.,0.,.004),d=hemi(n),A=sh(n);a0=rays(p,n);float t=go(p,d,uS*2.4);b0=vec4(t<0.?A:min(seen(p,d,t)*.5/(ROOM*uKf.y),A),1.);}`;
// stored with the grain taken out: each point is averaged with neighbours on the surface that hold nearly the same light
const COPY=`uniform sampler2D tA,tB,tC,tD_;uniform vec2 uXZ;const vec3 Y=vec3(.2126,.7152,.0722);`+OUT+`
void calm(sampler2D sa,sampler2D sb,sampler2D ta,sampler2D tb,ivec2 f,out vec4 a,out vec4 b){vec4 a0_=texelFetch(sa,f,0),b0_=texelFetch(sb,f,0);a=a0_;b=b0_;if(b0_.a<.5)return;float g0=dot(b0_.rgb,Y),wa=1.,wb=1.;ivec2 m=ivec2(uXZ)-1;for(int l=0;l<2;l++)for(int y=-2;y<3;y++)for(int x=-2;x<3;x++){if(l==0&&x==0&&y==0)continue;ivec2 q=clamp(f+ivec2(x,y),ivec2(0),m);vec4 p=l==0?texelFetch(sa,q,0):texelFetch(ta,q,0),r=l==0?texelFetch(sb,q,0):texelFetch(tb,q,0);if(r.a<.5)continue;float d=exp(-float(x*x+y*y+l)*.30);vec4 e=p-a0_;float u=d*exp(-dot(e,e)*22.),h=(dot(r.rgb,Y)-g0)/(g0*.45+.05),v=d*exp(-h*h);a+=p*u;wa+=u;b+=r*v;wb+=v;}a/=wa;b/=wb;}
void main(){ivec2 f=ivec2(gl_FragCoord.xy);calm(tA,tC,tB,tD_,f,a0,b0);calm(tB,tD_,tA,tC,f,a1,b1);}`,COPYF=`uniform sampler2D tA,tB;layout(location=0) out vec4 a0;layout(location=1) out vec4 b0;void main(){ivec2 f=ivec2(gl_FragCoord.xy);a0=texelFetch(tA,f,0);b0=texelFetch(tB,f,0);}`;
// ---------- reading it back
const LOOKUP=`uniform float uForm;uniform sampler3D tLA,tLB;uniform sampler2D tFA,tFB;uniform float uCl,uFr,uZf;const vec3 Yl=vec3(.2126,.7152,.0722);
void kept(vec3 p,vec3 n,bool fl,out vec4 a,out vec3 b){vec3 all_=uForm>.5?sh(n):vec3(1.);vec3 u=uvw(p+n*uCl*.8);bool in_=!fl&&all(greaterThan(u,vec3(0.)))&&all(lessThan(u,vec3(1.)));vec4 ia=vec4(1.);vec3 ib=vec3(1.);float in1=0.;if(in_){ia=textureLod(tLA,u,0.);ib=textureLod(tLB,u,0.).rgb;vec3 m=min(u,1.-u);in1=p.z>.012?1.:smoothstep(0.,.12,min(m.x,m.z)); // the beams run out past the volume: no hard edge there
  if(in1>=1.){a=ia;b=ib;return;}}
 vec2 f=p.xy/uFr*.5+.5;a=textureLod(tFA,f,0.);b=textureLod(tFB,f,0.).rgb;if(fl){if(p.z<uZf-.05){vec2 d=max(abs(p.xy)-uTb.xy,0.);float k=mix(.4,1.,smoothstep(0.,.7,length(d)));a=vec4(mix(k,1.,.4));b=all_*k;}}
 else if(abs(p.z-uZf)>.03||n.z<.5){float h=clamp((p.z-uZf)/(uS*.6),0.,1.);a=mix(a,vec4(1.),.35+.65*h);b=max(b,all_*mix(.55,1.,h));}a=mix(a,ia,in1);b=mix(b,ib,in1);}
`;
// the ordinary light, reading the stored shadows
export const LIT_F=(()=>{let s=cutOut(LIGHT_F,'float dist=length(p-uEye),wt=0.','if(st)nl=normalize(nq+n*1e-4);');const at='// fit the half-size answer to this pixel\n ';if(!s.includes(at))throw Error('lit');s=s.replace(at,'vec4 sv;vec3 kb;kept(p,n,fl,sv,kb);float ao=clamp(kb.r,0.,1.),thin=0.;vec3 nl=n;');return s.replace('void main(){',LOOKUP+'void main(){')})();
// the photorealistic one
export const REAL_F=(()=>{const h=LIGHT_F.slice(0,LIGHT_F.indexOf('void main(){'));return h+LOOKUP+`uniform float uAge,uPix,uWd,uGn;const float ROOM=.135;
// a photographer would draw the other blinds: the strongest window counts for more, and the white balance is set
const vec3 Y=vec3(.2126,.7152,.0722);vec3 wn[5];float pk[5];
void blinds(){float m=1e-4,s=0.;for(int k=0;k<4;k++)m=max(m,dot(uLc[k],Y));for(int k=0;k<4;k++){float g=dot(uLc[k],Y);wn[k]=mix(uLc[k],g*vec3(1.05,.99,.90),.75)*pow(g/m,.85)*uKf.x*.90;}wn[4]=uRc*.42;for(int k=0;k<5;k++){pk[k]=dot(wn[k],Y)+.02*m;s+=pk[k];}for(int k=0;k<5;k++)pk[k]/=s;}
// close to, marble has crystals under a millimetre across, small pits, and faint grey veins. Each fades out before it is finer than a pixel
vec3 bump(vec3 n,vec3 p,float amp,float fr,int k){float e=.35,a=vn(p*fr,k);vec3 g=vec3(vn((p+vec3(e/fr,0,0))*fr,k)-a,vn((p+vec3(0,e/fr,0))*fr,k)-a,vn((p+vec3(0,0,e/fr))*fr,k)-a)/e*fr;g-=n*dot(g,n);return normalize(n-amp*g);}
void close(vec3 p,inout vec3 n,inout vec3 c,inout float ro){float px=length(p-uEye)*uPix,a=1.-smoothstep(.0002,.0007,px),b=1.-smoothstep(.0005,.0018,px),d=1.-smoothstep(.001,.005,px),w=fb(p*6.+.5*vn(p*17.,41),4,33);
 c*=1.-vec3(.13,.11,.085)*(1.-smoothstep(0.,.085,abs(w)))*smoothstep(-.15,.55,vn(p*2.7,35));c*=1.+.022*fb(p*38.,3,36);if(d<=0.)return;c*=1.+.05*a*vn(p*1500.,31)+.045*b*vn(p*560.,32);
 float h=smoothstep(.62,.80,vn(p*210.,37))*d;c*=1.-vec3(.07,.09,.12)*h;n=bump(n,p,.00004*d,130.,38);n=bump(n,p,.000022*b,480.,39);if(h>0.)n=bump(n,p,-.0009*h,210.,37);ro=clamp(ro+.05*d*fb(p*70.,2,40)+.25*h,.12,1.);}

vec3 shot(vec3 c){c*=uExpo;c*=pow(max(dot(c,Yl),1e-4)/.32,dot(c,Yl)>.32?.15:.26);return film(c);}
void main(){vec2 s=vU*2.-1.+uJit;ivec2 f=ivec2(gl_FragCoord.xy);float z=texelFetch(tZ,f,0).r;vec4 q=uIVP*vec4(s,z*2.-1.,1.);vec3 p=q.xyz/q.w;q=uIVP*vec4(s,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye),cc=vec3(0.,0.,uRm.x+uRm.y);
 vec4 G,C=vec4(0.);vec3 n=vec3(0.,0.,1.),c=vec3(.6);float ro=.9,cov=0.;bool st=false,fl=false;if(z>=1.){fl=room(d,p);if(!fl){o=vec4(shot(back(look(p-cc),length(p.xy)+max(0.,p.z-uRm.x-uS))*uBg),0.);return;}}else{G=texelFetch(tN,f,0);C=texelFetch(tC,f,0);n=normalize(G.xyz);c=C.rgb;ro=G.w;st=C.a>.75;fl=C.a<.35;if(fl){cov=ro;ro=.9;}}
 float away=length(p.xy);blinds();vec4 v;vec3 b;
 if(fl){float near=1.-smoothstep(uS*1.3+.5,uS*2.+1.,away);vec3 bg=back(look(p-cc),away)*uBg;if(near<=0.){o=vec4(shot(bg),0.);return;}kept(p,n,true,v,b);
  // the floor is a photograph with its own light in it: only what the stone takes away is worked out
  vec3 A=sh(n)*uKf.y*.6,L0=A,L=b*uKf.y*.6;for(int i=0;i<4;i++){vec3 k=wn[i]*(.25+max(uLd[i].z,0.))*1.6;L0+=k;L+=k*v[i];}vec3 k=pow(mix(vec3(1.),L/L0,near),vec3(1.7)),x=bg*mix(vec3(1.),k,.92);
  if(cov>0.){vec3 y=(uPl.z>.5?c/.6*uPl.y/uExpo:c/uFa*pano(tEnv,normalize(spun(p-cc)),3.5)*1.3*uBg)*mix(vec3(dot(k,vec3(.33))),k,.3);x=mix(x,y,cov);}o=vec4(shot(min(x,vec3(40.))),0.);return;}
 if(st)close(p,n,c,ro);kept(p,n,false,v,b);vec3 A=sh(n);float ao=clamp(dot(b,Yl)/max(dot(A,Yl),1e-3),0.,1.),nv=max(dot(n,-d),.02);vec3 x=b*ROOM*uKf.y;
 // red light travels furthest inside marble, so the edge of a shadow is warm
 for(int i=0;i<4;i++){float a=dot(n,uLd[i]);vec3 w=st?vec3(.075,.045,.03):vec3(0.);vec3 k=max(vec3(0.),vec3(a)+w)/(1.+w),vv=st?pow(vec3(v[i]),vec3(.72,.86,.95)):vec3(v[i]);x+=wn[i]*k*vv;}
 float rl=max(0.,dot(n,uRl));x+=wn[4]*rl*ao*ao;x*=c*(st?mix(vec3(1.),vec3(.52,.42,.30),uAge*smoothstep(.62,.10,ao)):vec3(uWd));
 // the shine
 vec3 r=reflect(d,n);float al=max(ro*ro,.03),F=.045+.955*pow(1.-nv,5.)*(1.-ro*.7),g=1./(1.+al*2.5);vec3 e=min(pano(tEnv,spun(r),3.2+ro*4.),vec3(2.5))*mix(ao*ao,1.,.15);for(int i=0;i<4;i++){float s=uLs[i]+al*2.+.10,k=acos(clamp(dot(r,uLd[i]),-1.,1.))/s;e+=wn[i]*v[i]*exp(-k*k*1.1)/(s*s);}x+=e*F*g*(st?uKf.w:.8);
 o=vec4(shot(min(x,vec3(12.))),st?clamp(dot(x,Yl)*.25,0.,1.):0.);}`})();
// the light meter: how bright the stone is, in 48 by 32 patches
const METER='in vec2 vU;uniform sampler2D tA,tC;out vec4 o;void main(){vec2 m=vec2(textureSize(tA,0)),c=floor(gl_FragCoord.xy)/vec2(48.,32.);vec2 a=vec2(0.);for(int i=0;i<100;i++){ivec2 q=ivec2((c+(vec2(i%10,i/10)+.5)/10./vec2(48.,32.))*m);float s=step(.75,texelFetch(tC,q,0).a);a+=vec2(texelFetch(tA,q,0).a,1.)*s;}o=vec4(a.x/max(a.y,1.),a.y,0.,1.);}';

export function light(o){const {gl,prog,ask,use,tri,tex2,tex3,QUAD}=o,NEEDS={quick:QUICK(SLIM),quickf:QUICKF(SLIM),trace:TRACE(SLIM),tracef:TRACEF(SLIM),quick_:QUICK(NOTOOL),quickf_:QUICKF(NOTOOL),trace_:TRACE(NOTOOL),tracef_:TRACEF(NOTOOL),copy:COPY,copyf:COPYF,meter:METER},P={},Q={};const A4=[0,1,2,3].map(i=>gl.COLOR_ATTACHMENT0+i),F2=256;
 let RAYS_N=48,V=null,floor_=null,scr=null,fine=!!gl.getExtension('EXT_color_buffer_float');
 // a shader is asked for early and used once it is ready, so the page never waits for it
 const has=(...k)=>{let ok=true;for(const n of k)if(!P[n]){Q[n]??=ask(QUAD,NEEDS[n]);if(Q[n].ok)P[n]=prog(Q[n]);else ok=false}return ok};
 const hdr=fine?[gl.R11F_G11F_B10F,gl.RGB,gl.HALF_FLOAT]:[gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT],fb=list=>{const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);list.forEach(([t,k],i)=>k===undefined?gl.framebufferTexture2D(gl.FRAMEBUFFER,A4[i],gl.TEXTURE_2D,t.x,0):gl.framebufferTextureLayer(gl.FRAMEBUFFER,A4[i],t.x,0,k));gl.drawBuffers(list.map((_,i)=>A4[i]));return f};
 function open(g){if(V?.g===g)return;s.close();const q=g.f>1?2:1,[x,z,y]=[(g.m.dim[0]>>1)/q,(g.m.dim[2]>>1)/q,g.yd/q],A=tex3(x,z,y,gl.RGBA8,gl.LINEAR),B=tex3(x,z,y,hdr[0],gl.LINEAR),f=[];for(let k=0;k<y;k+=2)f.push(fb([[A,k],[A,k+1],[B,k],[B,k+1]]));RAYS_N=q>1?32:48;V={g,x,z,y,A,B,f,n:f.length,fresh:0,at:0,dirty:new Set};if(!floor_){const a=tex2(F2,F2,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.LINEAR),b=tex2(F2,F2,...hdr,null,gl.LINEAR);floor_={a,b,f:fb([[a],[b]])}}real=null}
 const slab=(p,U,k,f)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.viewport(0,0,V.x,V.z);use(p,{...U,uGd:[V.x,V.z,V.y],uY:k*2});tri()},plane=(p,U,f)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.viewport(0,0,F2,F2);use(p,{...U,uFr:s.reach(),uZf:s.level(),uFs:F2});tri()},plain=()=>{gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.bindVertexArray(null)};
 let real=null;
 const s={get ok(){return !!V&&V.fresh>=V.n},reach:()=>V.g.m.S*2+1.05,level:()=>-.085,
 // what the picture needs to read the stored light
 get reads(){return{uForm:real||V.form?1:0,tLA:V.A,tLB:V.B,tFA:floor_.a,tFB:floor_.b,uCl:V.g.ext[0]/V.x,uFr:s.reach(),uZf:s.level()}},
 warm(real){has('quick','quickf');if(real)has('trace','tracef','copy','copyf','meter')},
 close(){if(V){V.f.forEach(f=>gl.deleteFramebuffer(f));gl.deleteTexture(V.A.x);gl.deleteTexture(V.B.x);V=null}if(scr){scr.t.forEach(t=>gl.deleteTexture(t.x));gl.deleteFramebuffer(scr.f);gl.deleteFramebuffer(scr.two);scr=null}real=null},
 // the stone was cut between these heights of the volume, 0 to 1
 touch(a,b){if(!V)return;for(let k=Math.max(0,Math.floor(a*V.n)-1);k<=Math.min(V.n-1,Math.ceil(b*V.n));k++)V.dirty.add(k)},
 // ordinary light, all of it in this many goes. false: nothing left to do
 quick(g,U,of,going,form){const x=U.uNc?'_':'';if(!has('quick'+x,'quickf'+x))return false;U={...U,uForm:form};open(g);real=null;plain();V.form=form;const was=V.fresh>=V.n,n=Math.ceil(V.n/of);if(!going&&was&&!V.dirty.size&&V.idle>=V.n+2)return false;if(going){V.idle=0;V.fl=1}const todo=[];for(const k of V.dirty){if(todo.length>=n)break;todo.push(k);V.dirty.delete(k)}while(todo.length<n){todo.push(V.at);V.at=(V.at+1)%V.n;V.fresh=Math.min(V.n,V.fresh+1);if(!going)V.idle=(V.idle??0)+1}for(const k of new Set(todo))slab(P['quick'+x],U,k,V.f[k]);V.floor=(V.floor??0)+1;if(V.fl&&(V.idle>=V.n||V.floor%6===1||!V.under)){plane(P['quickf'+x],U,floor_.f);V.under=1;if(V.idle>=V.n)V.fl=0}return true},
 // ---- traced. begin() starts it over, step(n) adds n passes over a slice; how far it is from 0 to 1
 begin(g,from){open(g);const a=[...Array(V.n).keys()];if(from)a.reverse();real={todo:a,k:0,n:0,floor:0,of:V.n*RAYS_N+RAYS_N};V.idle=1e9},
 stop(){if(real&&V){V.fresh=0;V.idle=0;V.under=0;V.fl=1}real=null},
 get of(){return V?.g},get done(){return real?1-(real.todo.length*RAYS_N-real.n+Math.max(0,RAYS_N-real.floor))/real.of:0},get at(){return real},
 // with loose pieces on the floor the shaders that know about them are used: slower to make, so only then
 step(U,n){const x=U.uNc?'_':'';if(!real||!has('trace'+x,'tracef'+x,'copy','copyf'))return false;plain();if(!scr){const t=[...Array(4)].map(()=>tex2(Math.max(V.x,F2),Math.max(V.z,F2),gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,null,gl.NEAREST));scr={t,f:fb(t.map(x=>[x])),two:fb([[t[0]],[t[2]]])}}
  const mix_=i=>{if(!i)return gl.disable(gl.BLEND);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendColor(0,0,0,1/(i+1));gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA)};
  while(n-->0){if(real.floor<RAYS_N){mix_(real.floor);plane(P['tracef'+x],{...U,uFrame:real.floor+1},scr.two);gl.disable(gl.BLEND);if(++real.floor===RAYS_N){gl.bindFramebuffer(gl.FRAMEBUFFER,floor_.f);gl.viewport(0,0,F2,F2);use(P.copyf,{tA:scr.t[0],tB:scr.t[2]});tri()}continue}
   if(!real.todo.length)break;const k=real.todo[0];mix_(real.n);slab(P['trace'+x],{...U,uFrame:real.n+1},k,scr.f);gl.disable(gl.BLEND);if(++real.n===RAYS_N){gl.bindFramebuffer(gl.FRAMEBUFFER,V.f[k]);gl.viewport(0,0,V.x,V.z);use(P.copy,{uXZ:[V.x,V.z],tA:scr.t[0],tB:scr.t[1],tC:scr.t[2],tD_:scr.t[3]});tri();real.n=0;real.todo.shift()}}
  gl.blendFunc(gl.ONE,gl.ZERO);return real.todo.length>0||real.floor<RAYS_N},
 // how bright the lighter stone is in this picture. null: hardly any stone in view
 meter(T){if(!fine)return null;if(!has('meter'))return undefined;const g=tex2(48,32,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,null,gl.NEAREST),f=fb([[g]]),d=new Float32Array(48*32*4);plain();gl.viewport(0,0,48,32);use(P.meter,{tA:T.L,tC:T.C});tri();gl.readPixels(0,0,48,32,gl.RGBA,gl.FLOAT,d);gl.deleteTexture(g.x);gl.deleteFramebuffer(f);const v=[];for(let i=0;i<d.length;i+=4)if(d[i+1]>50)v.push(d[i]);if(v.length<12)return null;v.sort((a,b)=>a-b);return v[Math.floor(v.length*.82)]*4}};
 return s}
