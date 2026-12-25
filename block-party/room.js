// The photographed room as a real place. Every spot of the photograph has a distance (data/ROOM/far2.webp, sharper in far.webp; build/rooms), so its walls and furniture stand where they stood, seen from wherever the visitor is.
// Two surfaces are drawn. NEAR: what the camera saw, each thing reaching a little past its own outline and cut there by the distance picture. FAR: the same, but behind the edge of each thing the wall or floor beyond it runs on, with the picture next to it mirrored there, since the camera never saw that spot.
// Distances are in camera heights, x and y as in the photograph (before R.turn), from the camera.
const DIR=`vec3 dir(vec2 q){float a=(.5-q.x)*6.2831853,b=q.y*3.14159265;return vec3(sin(b)*cos(a),sin(b)*sin(a),cos(b));}
vec2 at(vec3 d){return vec2(fract(.5-atan(d.y,d.x)/6.2831853),acos(clamp(d.z/length(d),-1.,1.))/3.14159265);}
`;
// 12 bits of ratio from .5 to 20: eight in red, four in green running back and forth. Out: one over the distance, which blends well
const OPEN_F=`uniform sampler2D tP;out vec4 o;void main(){vec2 c=floor(texelFetch(tP,ivec2(gl_FragCoord.xy),0).rg*vec2(255.,15.)+.5);float l=mod(c.x,2.)>.5?15.-c.y:c.y;o=vec4(1./(.5*pow(40.,(c.x*16.+l)/4095.)),0.,0.,1.);}`;
// a spot on an outline belongs to one side or the other, never to a distance in between
const SNAP=`uniform sampler2D tD;const float JUMP=1.13;float snap(vec2 q){ivec2 s=textureSize(tD,0);vec2 f=q*vec2(s)-.5;ivec2 i=ivec2(floor(f));vec4 g;for(int k=0;k<4;k++){ivec2 c=i+ivec2(k&1,k>>1);c.x=(c.x%s.x+s.x)%s.x;c.y=clamp(c.y,0,s.y-1);g[k]=texelFetch(tD,c,0).r;}f=fract(f);float a=min(min(g.x,g.y),min(g.z,g.w)),b=max(max(g.x,g.y),max(g.z,g.w)),m=mix(mix(g.x,g.y,f.x),mix(g.z,g.w,f.x),f.y);return b>a*JUMP?(m*2.>a+b?b:a):m;}
`;
// the corners of the mesh. x: distance of NEAR; y: of FAR; zw: where FAR takes its picture from, in corners across and down
const CORNER=`uniform vec2 uG;`+DIR+SNAP+`float ground(vec2 q){float z=-cos(q.y*3.14159265);return z>1e-4?1./z:1e9;}
`,NEAR_F=CORNER+`out vec4 o;void main(){vec2 q=floor(gl_FragCoord.xy)/vec2(uG.x,uG.y-1.),s=1.3/vec2(uG.x,uG.y-1.);float d=1./snap(q),m=d;for(int y=-5;y<=5;y++)for(int x=-5;x<=5;x++)m=min(m,1./snap(q+vec2(x,y)/5.*s));if(m*JUMP>d)m=d;o=vec4(m,d,0.,0.);}`,
 // each corner looks for the nearest one that lies well behind it, first far off, then closer (uStep)
 SPREAD_F=CORNER+`uniform sampler2D tC;uniform int uStep;out vec4 o;void main(){ivec2 f=ivec2(gl_FragCoord.xy),g=ivec2(uG);vec2 q=vec2(f)/vec2(uG.x,uG.y-1.);float d=1./snap(q),l=1e9;o=texelFetch(tC,f,0);if(dot(o.zw,o.zw)>0.)l=length(o.zw);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 e=ivec2(x,y)*uStep,k=f+e;if(k.y<0||k.y>=g.y||x==0&&y==0)continue;k.x=(k.x%g.x+g.x)%g.x;vec4 c=texelFetch(tC,k,0);vec2 w=c.zw+vec2(e);if(c.y>d*JUMP&&length(w)<l){l=length(w);o.y=c.y;o.zw=w;}
  if(dot(c.zw,c.zw)>0.){float n=1./snap(vec2(k)/vec2(uG.x,uG.y-1.));if(n>d*JUMP&&length(vec2(e))<l){l=length(vec2(e));o.y=n;o.zw=vec2(e);}}}
 if(l<1e8)o.y=max(d,min(o.y,ground(q)));}`;
const ROOM_V=DIR+`uniform sampler2D tC;uniform vec2 uG;uniform vec3 uCc;uniform float uM,uFarther;uniform vec2 uTurn,uJit;uniform mat4 uVP;out vec3 vQ;out vec2 vS;void main(){int w=int(uG.x);ivec2 c=ivec2(gl_VertexID>>1,gl_InstanceID+(gl_VertexID&1));vec4 t=texelFetch(tC,ivec2(c.x%w,c.y),0);vec2 q=vec2(c)/vec2(uG.x,uG.y-1.);vQ=dir(q)*(uFarther>.5?t.y:t.x);vS=uFarther>.5?t.zw:vec2(0.);
 vec3 p=vQ*uM;p=vec3(p.x*uTurn.x-p.y*uTurn.y,p.x*uTurn.y+p.y*uTurn.x,p.z)+uCc;gl_Position=uVP*vec4(p,1.);gl_Position.xy+=uJit*gl_Position.w;gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);}`,
// o: which way the camera looked for the picture that belongs here, as long as 1 and how soft it has to be; and how far this is from the eye
 ROOM_F=DIR+SNAP+`in vec3 vQ;in vec2 vS;uniform vec2 uG;uniform vec3 uCc,uEye;uniform vec2 uTurn;uniform float uM,uFarther,uCut;out vec4 o;void main(){float l=length(vQ),k=1.;vec2 q=at(vQ);float r=l*snap(q);vec3 b=vQ/l;if(r<.94)discard;if(r>1.06){if(uFarther<.5)discard;vec2 s=vS/vec2(uG.x,uG.y-1.);b=dir(vec2(q.x+s.x*1.35,clamp(q.y+s.y*1.35,.02,.98)));k=1.+clamp(1.6+log2(1.+length(vS)*.6),0.,6.);}
 vec3 p=vQ*uM;p=vec3(p.x*uTurn.x-p.y*uTurn.y,p.x*uTurn.y+p.y*uTurn.x,p.z)+uCc;float far=length(p-uEye);if(far<uCut&&p.z>uCc.z-uM*.97)discard;o=vec4(vec3(b.x*uTurn.x-b.y*uTurn.y,b.x*uTurn.y+b.y*uTurn.x,b.z)*k,far);}`;
export function rooms({gl,ask,prog,use,tex2,QUAD,tri}){const P={},get=k=>P[k]??=prog(ask(...{open:[QUAD,OPEN_F],near:[QUAD,NEAR_F],spread:[QUAD,SPREAD_F],room:[ROOM_V,ROOM_F]}[k])),none=gl.createVertexArray(),fb=gl.createFramebuffer(),kill=x=>x&&gl.deleteTexture(x.x);
 const into=(x,w,h)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,x.x,0);gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE)};
 // from the distance picture to the mesh, once for each room
 function build(i,lite){const w=i.width,h=i.height,p=tex2(w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.NEAREST);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,i);i.close?.();
  const D=tex2(w,h,gl.R16F,gl.RED,gl.HALF_FLOAT,null,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);into(D,w,h);use(get('open'),{tP:p});tri();kill(p);
  const G=lite?[512,257]:[1280,641],n=()=>tex2(...G,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,null,gl.NEAREST);let a=n(),b=n();into(a,...G);use(get('near'),{tD:D,uG:G});tri();for(const k of lite?[16,8,4,2,1,1]:[32,16,8,4,2,1,1]){into(b,...G);use(get('spread'),{tC:a,tD:D,uG:G,uStep:k});tri();[a,b]=[b,a]}kill(b);return{D,C:a,G}}
 // U: uVP, uJit, uEye. M: metres in one camera height. cc: where the camera stood. cut: what stands nearer to the eye than this is left out, so nothing comes between a visitor and the statue
 function draw(R,U,f,W,H,M,cc,cut){gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.viewport(0,0,W,H);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.clearBufferfv(gl.COLOR,0,[0,0,0,0]);gl.clearBufferfv(gl.DEPTH,0,[1]);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);const V={uVP:U.uVP,uJit:U.uJit,uEye:U.uEye,uTurn:U.uTurn,uM:M,uCc:cc,uCut:cut,tC:R.C,tD:R.D,uG:R.G};for(const k of [0,1]){use(get('room'),{...V,uFarther:k});gl.bindVertexArray(none);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(R.G[0]+1),R.G[1]-1)}gl.disable(gl.CULL_FACE)}
 return{build,draw,close(R){kill(R?.D);kill(R?.C)}}}
