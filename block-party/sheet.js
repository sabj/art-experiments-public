// Shared by the drawings and the finished picture, so one can turn into the other without a seam.
// sheet(): a piece of laid paper. front(): how late each spot turns from drawing to marble; the block first, then outwards with a ragged wet edge.
export const SHEET=`float ph(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float pn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+1.),f.x),f.y);}
vec4 sheet(vec2 fc,vec2 R,float S){vec2 p=fc/S,c=fc/R-.5;float m=pn(p*.004+3.)*.6+pn(p*.013)*.4,laid=sin((p.y+2.*pn(p*.012))*2.05)*.5+.5,chain=0.,t=.5*ph(floor(p*1.7))+.5*pn(p*1.2);vec3 k=vec3(.845,.792,.700)*(1.+.030*(m-.5)-.006*laid-.008*chain+.022*(t-.5));k*=1.-.34*dot(c,c)*(.55+.9*dot(c,c));return vec4(k,t);}
float front(vec2 p,vec4 b,vec2 R){vec2 q=abs(p-b.xy)-b.zw;float M=max(R.x,R.y),o=length(max(q,vec2(0.)))/M,i=min(max(q.x/max(b.z,1.),q.y/max(b.w,1.)),0.);return o+.16*i+.13*(pn(p*.0085)*.55+pn(p*.026+5.)*.30+pn(p*.09+2.)*.15-.5);}
`;
