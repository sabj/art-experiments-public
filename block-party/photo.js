// The still picture: light traced properly instead of the live picture's shortcuts. Every frame adds one more sample to each pixel.
// It looks through a real lens, light bounces between the folds and off the floor, and sinks a few millimetres into the marble before it comes back out.
import {VIS_F} from './glsl.js';
const HEAD=VIS_F.slice(0,VIS_F.indexOf('void main()')).replace(/layout\(location=0\) out vec4 oV;layout\(location=1\) out vec4 oA;layout\(location=2\) out vec4 oX;/,'out vec4 o;');
const PATH=HEAD+`uniform vec2 uRes;uniform vec4 uGr,uKf;uniform vec3 uRl,uRc;uniform float uFa,uSk,uAge,uPix,uWd;
vec3 sh(vec3 n){return max(vec3(0.),uSH[0]+uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x+uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*n.x*n.z+uSH[8]*(n.x*n.x-n.y*n.y));}
vec3 back(vec3 c,float a){if(uPl.z>.5)return c;float k=smoothstep(uGr.z,uGr.w,a),g=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(g),c,mix(1.,uGr.x,k));c*=1./(1.+max(0.,g-.55)*mix(.55,1.1,k));return c*mix(1.,uGr.y,k)*mix(vec3(1.),vec3(1.02,1.,.965),k);}
// numbers that fill space evenly from one sample to the next, so the grain goes sooner. Owen-scrambled Sobol pairs (Burley 2020)
uint sd,ix;int dm;uint rev(uint x){x=(x<<16u)|(x>>16u);x=((x&0x00ff00ffu)<<8u)|((x>>8u)&0x00ff00ffu);x=((x&0x0f0f0f0fu)<<4u)|((x>>4u)&0x0f0f0f0fu);x=((x&0x33333333u)<<2u)|((x>>2u)&0x33333333u);return((x&0x55555555u)<<1u)|((x>>1u)&0x55555555u);}
uint mixu(uint x){x^=x>>16u;x*=0x7feb352du;x^=x>>15u;x*=0x846ca68bu;return x^(x>>16u);}
uint own(uint x,uint k){x=rev(x);x+=k;x^=x*0x6c50b47cu;x^=x*0xb82f1e52u;x^=x*0xc7afe638u;x^=x*0x8d22f6e6u;return rev(x);}
// all drawn at once: the same sum written out twenty times takes the graphics chip seconds to prepare
const int MANY=30;float dice[MANY];void draw(){for(int d=0;d<MANY;d+=2){uint k=mixu(sd+uint(d)*0x9e3779b9u),i=own(ix,k),y=0u,v=0x80000000u;for(uint j=i;j!=0u;j>>=1u){if((j&1u)!=0u)y^=v;v^=v>>1u;}dice[d]=float(own(rev(i),mixu(k+3u))>>8u)/16777216.;dice[d+1]=float(own(y,mixu(k+7u))>>8u)/16777216.;}}
float rnd(){return dice[min(dm++,MANY-1)];}
vec3 pano(vec3 d,float l){vec3 x=pow(textureLod(tEnv,vec2(fract(.5-atan(d.y,d.x)/6.2831853),acos(clamp(d.z,-1.,1.))/3.14159265),l).rgb,vec3(2.2));return x/max(1.004-x,.004);}
// the room's own light from one direction: the live picture's soft light, unfolded
vec3 amb(vec3 n){return .135*max(vec3(0.),uSH[0]+1.5*(uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x)+3.*(uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*n.x*n.z+uSH[8]*(n.x*n.x-n.y*n.y)));}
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
// one of the windows, or the soft light behind the stone, the bright ones oftener: a point on it, chosen at random
vec3 lamp(vec3 p,vec3 n,out vec3 l){float w;int i=which(5,w);l=i<4?about(uLd[i],uLs[i]):about(uRl,.5);float q=dot(n,l);return q<=0.?vec3(0.):wn[i]*q*w*open1(p,l,uS*2.2);}
// the windows as the polish reflects them
vec3 panes(vec3 r){vec3 e=vec3(0.);for(int i=0;i<5;i++){float s=i<4?uLs[i]:.5;e+=wn[i]*smoothstep(1.25,.75,acos(clamp(dot(r,i<4?uLd[i]:uRl),-1.,1.))/(s*1.3))/(s*s*1.5);}return e;}
// which way the surface faces, and how far off it is
vec4 grad4(vec3 p){float e=uH*1.1;vec3 g=vec3(0.);for(int i=0;i<4;i++){vec3 k=vec3(((i+3)>>1)&1,(i>>1)&1,i&1)*2.-1.;g+=k*field(p+k*e*.5774);}return vec4(normalize(g+1e-7),field(p));}vec3 grad(vec3 p){float e=uH*1.1;vec3 g=vec3(0.);for(int i=0;i<4;i++){vec3 k=vec3(((i+3)>>1)&1,(i>>1)&1,i&1)*2.-1.;g+=k*field(p+k*e*.5774);}return normalize(g+1e-7);}
// what a surface that a ray has reached sends back
vec3 seen(vec3 p,vec3 d,float t){vec3 q=p+d*t,n,a;if(q.z<uRm.x+.004){n=vec3(0.,0.,1.);a=uPl.z>.5?vec3(uPl.x*.5):vec3(.30,.28,.25);}else{n=grad(q);if(dot(n,d)>0.)n=-n;vec3 c=clamp(q,uO+uH,uO+uExt-uH);a=min(textureLod(tPhi,uvw(c),0.).r,textureLod(tD,uvw(c),0.).r)+length(q-c)<uH*2.?vec3(.82,.79,.74):vec3(.26,.17,.10);}q+=n*uH;vec3 l,e=lamp(q,n,l);vec3 h=hemi(n);e+=amb(h)*uKf.y*open1(q,h,uS*1.2);return a*e;}
// light arriving at a point: a lamp, and one direction of the room or whatever stands in the way
// close to, marble has crystals under a millimetre across, small pits, and faint grey veins. Each fades out before it is finer than a pixel
vec3 bump(vec3 n,vec3 p,float amp,float fr,int k){float e=.35,a=vn(p*fr,k);vec3 g=vec3(vn((p+vec3(e/fr,0,0))*fr,k)-a,vn((p+vec3(0,e/fr,0))*fr,k)-a,vn((p+vec3(0,0,e/fr))*fr,k)-a)/e*fr;g-=n*dot(g,n);return normalize(n-amp*g);}
void close(vec3 p,inout vec3 n,inout vec3 c,inout float ro){float px=length(p-uEye)*uPix,a=1.-smoothstep(.0002,.0007,px),b=1.-smoothstep(.0005,.0018,px),d=1.-smoothstep(.001,.005,px),w=fb(p*6.+.5*vn(p*17.,41),4,33);
 c*=1.-vec3(.13,.11,.085)*(1.-smoothstep(0.,.085,abs(w)))*smoothstep(-.15,.55,vn(p*2.7,35));c*=1.+.022*fb(p*38.,3,36);if(d<=0.)return;c*=1.+.05*a*vn(p*1500.,31)+.045*b*vn(p*560.,32);
 float h=smoothstep(.62,.80,vn(p*210.,37))*d;c*=1.-vec3(.20,.24,.30)*h;n=bump(n,p,.00004*d,130.,38);n=bump(n,p,.000022*b,480.,39);if(h>0.)n=bump(n,p,-.0009*h,210.,37);ro=clamp(ro+.05*d*fb(p*70.,2,40)+.25*h,.12,1.);}
float nook;vec3 light(vec3 p,vec3 n){vec3 l,e=vec3(0.);for(int i=0;i<2;i++)e+=lamp(p,n,l)*.5;vec3 d=hemi(n);float t=go(p,d,uS*2.4);nook=t<0.?0.:exp(-t/(uS*.055));e+=t<0.?amb(d)*uKf.y:min(seen(p,d,t),vec3(6.));return e;}
void main(){vec2 s=gl_FragCoord.xy/uRes*2.-1.+uJit;ivec2 f=ivec2(gl_FragCoord.xy);sd=mixu(uint(f.x)+uint(f.y)*65536u);ix=uint(uFrame);dm=0;draw();blinds();float z=texelFetch(tZ,f,0).r;vec4 q=uIVP*vec4(s,z*2.-1.,1.);vec3 p=q.xyz/q.w;q=uIVP*vec4(s,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye),cc=vec3(0.,0.,uRm.x+uRm.y);
 vec4 G,C;vec3 n,c;float ro,cov=0.;bool st=false,fl=false;
 if(z>=1.){fl=room(d,p);if(!fl){o=vec4(back(look(p-cc),length(p.xy)+max(0.,p.z-uRm.x-uS))*uBg,1.);return;}n=vec3(0.,0.,1.);c=vec3(.6);ro=.9;}else{G=texelFetch(tN,f,0);C=texelFetch(tC,f,0);n=normalize(G.xyz);c=C.rgb;ro=G.w;st=C.a>.75;fl=C.a<.35;gT=C.a>.54&&C.a<.7;if(fl){cov=ro;ro=.9;}}
 float away=length(p.xy);gF=fl;
 if(fl){float near=1.-smoothstep(uS*1.3+.5,uS*2.+1.,away);vec3 bg=back(look(p-cc),away)*uBg;if(near<=0.){o=vec4(bg,1.);return;}
  // the floor is a photograph with its own light in it: only what the stone takes away, or throws onto it, is worked out
  vec3 P=p+vec3(0.,0.,.004),A=sh(n)*uKf.y*.6,L0=A,l,L=vec3(0.);for(int i=0;i<4;i++)L0+=wn[i]*(.25+max(uLd[i].z,0.))*1.6;float w;int i=which(4,w);l=about(uLd[i],uLs[i]);L+=wn[i]*(.25+max(uLd[i].z,0.))*1.6*w*open1(P,l,uS*3.);
  vec3 h=hemi(n);float t=go(P,h,uS*2.4);L+=t<0.?A:min(seen(P,h,t)*.5,A);vec3 k=pow(mix(vec3(1.),L/L0,near),vec3(1.7)),x=bg*mix(vec3(1.),k,.92);
  if(cov>0.){vec3 y=(uPl.z>.5?c/.6*uPl.y/uExpo:c/uFa*pow(textureLod(tEnv,vec2(fract(.5-atan(spun(p-cc).y,spun(p-cc).x)/6.2831853),acos(clamp(normalize(p-cc).z,-1.,1.))/3.14159265),3.5).rgb,vec3(2.2))*1.3*uBg)*mix(vec3(dot(k,vec3(.33))),k,.3);x=mix(x,y,cov);}o=vec4(min(x,vec3(40.)),1.);return;}
 if(st)close(p,n,c,ro);vec3 P=p+n*(st?uH*.55:.006),x;float nv=max(dot(n,-d),.02);
 if(st){ // marble. Measured spread of light in it, red furthest (Jensen 2001). The spot where light leaves is not the spot where it came in
  vec3 w=vec3(1.),dm=vec3(.80,.50,.35)*.001*(1.+uSk*1.6);float u=rnd();vec3 dk=u<.334?dm.xxx:u<.667?dm.yyy:dm.zzz;float r=-log(1.-rnd()*.995)*dk.x*(rnd()<.25?1.:3.),a=6.2831853*rnd();vec3 t,b;base(n,t,b);vec3 q=P+(t*cos(a)+b*sin(a))*r,m=n;
  if(r>uH*.25){vec4 g;for(int i=0;i<3;i++){g=grad4(q);q-=g.xyz*(g.w-uH*.55);}if(distance(q,P)<r*2.2+uH*2.){m=normalize(mix(n,g.xyz,smoothstep(uH*.5,uH*2.5,r)));}else q=P;}
  vec3 R=(exp(-r/dm)+exp(-r/(3.*dm)))/dm;w=R/max(dot(R,vec3(.3333)),1e-6);x=light(q,m)*w;
  // light that comes right through where the stone is thin
  float W;int i=which(4,W);vec3 l=uLd[i],y=p-n*uH*.7;float th=0.;for(int k=0;k<14;k++){float h=-field(y+l*th);if(h<0.)break;th+=max(h,uH*.7);}if(th<.09)x+=smoothstep(.12,-.30,dot(n,l))*wn[i]*W*exp(-th/(vec3(.0185,.0122,.0086)*(.6+uSk*2.)))*.18*open1(y+l*(th+uH*2.),l,uS*2.);
  // two thousand years of dust and wax stay in the folds
  x*=c*mix(vec3(1.),vec3(.52,.42,.30),nook*uAge);
 }else x=light(P,n)*c*uWd;
 // the shine
 {float al=max(ro*ro,.03),u=rnd(),a=6.2831853*rnd(),ct=sqrt((1.-u)/(1.+(al*al-1.)*u)),si=sqrt(max(0.,1.-ct*ct));vec3 t,b;base(n,t,b);vec3 h=normalize(t*cos(a)*si+b*sin(a)*si+n*ct),r=reflect(d,h);float nl=dot(n,r);if(nl>0.){float vh=max(dot(-d,h),.001),F=.045+.955*pow(1.-vh,5.),k=al*.5,g=nl/(nl*(1.-k)+k)*nv/(nv*(1.-k)+k),W=F*g*vh/max(nv*ct,1e-3);float tt=go(P,r,uS*1.6);vec3 e=tt<0.?min(pano(spun(r),ro*2.5)*1.1,vec3(3.))+panes(r):vec3(.5)*sh(-r)*uKf.y;x+=e*W*(st?uKf.w:.8);}}
 o=vec4(min(x,vec3(12.)),1.);if(any(isnan(o))||any(isinf(o)))o=vec4(0.,0.,0.,1.);}`.replace(/void main\(\)\{/,'void shot(){')+'void main(){shot();float g=min(dot(o.rgb,Y),20.);o.a=g*g;}';
// without pieces on the floor the distance is quicker to work out, and the shader quicker to prepare
const cutOut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);return i<0||j<0?s:s.slice(0,i)+s.slice(j+b.length)};
const NOTOOL=cutOut(PATH,' if(uTl[0].x<90.','-uTl[3].w);}'),SLIM=cutOut(NOTOOL,'for(int i=0;i<uNc;i++){float far','g*.98:w);}');
const FILM=`in vec2 vU;uniform sampler2D tA;uniform float uExpo;out vec4 o;vec3 film(vec3 r){float g=dot(r,vec3(.2126,.7152,.0722));r=mix(r,vec3(g),clamp((g-.8)*.22,0.,.45));vec3 v=r*.80;return pow(clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14),0.,1.),vec3(1./2.2));}void main(){vec3 c=textureLod(tA,vU,0.).rgb*uExpo;c*=pow(max(dot(c,vec3(.2126,.7152,.0722)),1e-4)/.32,dot(c,vec3(.2126,.7152,.0722))>.32?.15:.26);o=vec4(film(c),1.);}`;
// smooths only where grain is measured, never across an edge or a fold
const CALM=`in vec2 vU;uniform sampler2D tA,tN,tZ;uniform float uNn;uniform int uSt;out vec4 o;const vec3 Y=vec3(.2126,.7152,.0722);
float grain(ivec2 f){vec4 c=texelFetch(tA,f,0);if(uSt>1)return c.a;float g=dot(c.rgb,Y);return max(c.a-g*g,0.)/uNn;}
void main(){ivec2 f=ivec2(gl_FragCoord.xy),m=textureSize(tA,0)-1;vec4 c=texelFetch(tA,f,0);vec3 n=texelFetch(tN,f,0).xyz;float z=texelFetch(tZ,f,0).r,g=0.,k=0.,e1=0.,e2=0.;bool rim=false;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){float w=exp(-float(x*x+y*y)*.7);ivec2 q=clamp(f+ivec2(x,y),ivec2(0),m);g+=grain(q)*w;k+=w;rim=rim||abs(texelFetch(tZ,q,0).r-z)>(1.-z)*.03;if(uNn<12.&&uSt==1){float b=dot(texelFetch(tA,q,0).rgb,Y);e1+=b*w;e2+=b*b*w;}}g/=k;if(uNn<12.&&uSt==1)g=max(g,(e2/k-e1*e1/k/k)*(1.-uNn/14.));float s=sqrt(g)*1.7+1e-5,Lc=dot(c.rgb,Y);if(z>=1.||s<Lc*.0012||rim&&uNn>9.){o=vec4(c.rgb,uSt>1?c.a:g);return;}
 vec3 a=vec3(0.);float w=0.,v=0.;for(int y=-2;y<3;y++)for(int x=-2;x<3;x++){ivec2 q=clamp(f+ivec2(x,y)*uSt,ivec2(0),m);vec4 d=texelFetch(tA,q,0);float e=exp(-float(x*x+y*y)*.32-abs(dot(d.rgb,Y)-Lc)/s*.5-abs(texelFetch(tZ,q,0).r-z)/((1.-z)*.02*float(uSt)+1e-6))*pow(max(dot(texelFetch(tN,q,0).xyz,n),0.),48.);if(x==0&&y==0)e=1.;a+=d.rgb*e;w+=e;v+=e*e*(uSt>1?d.a:g);}o=vec4(a/w,v/(w*w));}`;
// the light meter: how bright the stone is, in 48 by 32 patches
const METER='in vec2 vU;uniform sampler2D tA,tC;out vec4 o;void main(){vec2 m=vec2(textureSize(tA,0)),c=floor(gl_FragCoord.xy)/vec2(48.,32.);vec2 a=vec2(0.);for(int i=0;i<100;i++){ivec2 q=ivec2((c+(vec2(i%10,i/10)+.5)/10./vec2(48.,32.))*m);float s=step(.75,texelFetch(tC,q,0).a);a+=vec2(dot(texelFetch(tA,q,0).rgb,vec3(.2126,.7152,.0722)),1.)*s;}o=vec4(a.x/max(a.y,1.),a.y,0.,1.);}';
const ADD='in vec2 vU;uniform sampler2D tA,tB;uniform float uMix;out vec4 o;void main(){o=mix(textureLod(tB,vU,0.),textureLod(tA,vU,0.),uMix);}';
const halton=(i,b)=>{let f=1,r=0;while(i){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r};
export function camera(o){const {gl,prog,ask,use,tri,tex2,QUAD}=o;let P=null,Q=null,A=null,B=null,C=null,D=null,W=0,H=0,n=0,band=0,bands=4,ms=0,q0=null;
 const make=(w,h,half)=>{const t=tex2(w,h,half?gl.RGBA16F:gl.RGBA32F,gl.RGBA,half?gl.HALF_FLOAT:gl.FLOAT,null,gl.NEAREST),f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.x,0);return{t,f}},free=x=>{if(x){gl.deleteTexture(x.t.x);gl.deleteFramebuffer(x.f)}};
 const s={get n(){return n},get ok(){return!!P},
 reset(){n=0;band=0;q0=null},
 close(){[A,B,C,D].forEach(free);A=B=C=D=null;W=H=0;n=0;band=0;q0=null},
 // the shaders take a few seconds the first time, so they are asked for early
 warm(){Q??={path:ask(QUAD,SLIM),film:ask(QUAD,FILM),add:ask(QUAD,ADD),calm:ask(QUAD,CALM),meter:ask(QUAD,METER)}},
 // one sample for every pixel, in a few strips so no single piece keeps the graphics chip too long. true when the sample is whole
 step(lens,focus){if(!P){s.warm();if(!Object.values(Q).every(q=>q.ok))return false;P=Object.fromEntries(Object.entries(Q).map(([k,q])=>[k,prog(q)]))}const [w,h]=o.size();if(w!==W||h!==H||!A){[A,B,C,D].forEach(free);A=make(w,h);B=make(w,h);C=make(w,h,1);D=make(w,h,1);W=w;H=h;n=band=0;q0=null}
  const T=o.targets();if(!q0){const j=[(halton(n+1,2)-.5)*2/w,(halton(n+1,3)-.5)*2/h],a=2*Math.PI*halton(n+1,5),r=lens*Math.sqrt(halton(n+1,7));q0=o.scene(j,[Math.cos(a)*r,Math.sin(a)*r,focus])}
  gl.disable(gl.DEPTH_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,T.l.f);gl.viewport(0,0,w,h);gl.enable(gl.SCISSOR_TEST);const y0=Math.floor(h*band/bands),y1=Math.floor(h*(band+1)/bands);gl.scissor(0,y0,w,y1-y0);use(q0.uNc?P.full??=prog(QUAD,NOTOOL):P.path,{...q0,uRes:[w,h],uFrame:n+1+(o.seed?.()??0)});tri();gl.disable(gl.SCISSOR_TEST);if(++band<bands)return false;band=0;q0=null;
  const [d,p]=n&1?[B,A]:[A,B];gl.bindFramebuffer(gl.FRAMEBUFFER,d.f);use(P.add,{tA:T.L,tB:p.t,uMix:1/(n+1)});tri();n++;return true},
 // too slow: smaller strips. ms: how long the last frames took
 pace(t){ms+=(t-ms)*.2;if(ms>70&&bands<24){bands=Math.min(24,bands*2);ms=30}else if(ms<14&&bands>1){bands=Math.max(1,bands>>1);ms=22}},
 // how bright the lighter stone is, from the last sample. null: hardly any stone in view
 meter(){const T=o.targets(),g=make(48,32),d=new Float32Array(48*32*4);gl.disable(gl.DEPTH_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,g.f);gl.viewport(0,0,48,32);use(P.meter,{tA:T.L,tC:T.C});tri();gl.readPixels(0,0,48,32,gl.RGBA,gl.FLOAT,d);free(g);const v=[];for(let i=0;i<d.length;i+=4)if(d[i+1]>50)v.push(d[i]);if(v.length<12)return null;v.sort((a,b)=>a-b);return v[Math.floor(v.length*.82)]},
 // developed like the live picture, into the live picture's own buffer
 show(expo){const T=o.targets();gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.viewport(0,0,W,H);let x=n&1?A:B;[[C,1],[D,2],[C,5],...n<24?[[D,9]]:[]].forEach(([y,k])=>{gl.bindFramebuffer(gl.FRAMEBUFFER,y.f);use(P.calm,{tA:x.t,tN:T.N,tZ:T.Z,uNn:n,uSt:k});tri();x=y});gl.bindFramebuffer(gl.FRAMEBUFFER,T.a.f);use(P.film,{tA:x.t,uExpo:expo});tri()}};
 return s}
