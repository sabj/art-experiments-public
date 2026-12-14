// Geography-anchored 32/64/128/256 terrain. Patch boundaries share every
// vertex, including fine/coarse intersections, so relief cannot open cracks.
const ROOT = 32;
const FINE_FOCUS = 115;
const EPS = 1e-7;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const round = x => Math.round(x * 1e7) / 1e7;

export function detailAt(place, x, y, cap = 256) {
  const grid = place.grid;
  const col = clamp(Math.floor((x / ROOT) * grid), 0, grid - 1);
  const row = clamp(Math.floor((y / ROOT) * grid), 0, grid - 1);
  const at = row * grid + col;
  const plate = place.plate[at] / 255;
  const drawn = place.drawn[at] / 255;
  const focus = place.focus[at] / 255;
  const wet = place.wet[at] > 127;
  let score = Math.max(plate, Math.min(1, focus * 2));
  if (wet) score *= .58;
  // Preserve shore shape on either side of the water mask, even where open
  // water is coarse. This uses existing fields and adds no wire data.
  const reach = Math.max(1, Math.round(grid / 128));
  const coast = [[-reach,0],[reach,0],[0,-reach],[0,reach]].some(([dx,dy]) =>
    (place.wet[clamp(row+dy,0,grid-1)*grid+clamp(col+dx,0,grid-1)] > 127) !== wet);
  if (coast) score = Math.max(score, drawn > .25 ? .60 : 0);
  return Math.min(cap, score >= .90 ? 256 : score >= .55 ? 128 : score >= .20 ? 64 : 32);
}

function patchesFor(place, cap) {
  // Preserve even a single explicitly focused texel. Representative plate
  // coverage can choose coarser context, but cannot erase a small focal place.
  const protectedField = new Uint8Array(ROOT*ROOT);
  for(let row=0;row<place.grid;row++) for(let col=0;col<place.grid;col++) {
    if(place.focus[row*place.grid+col] < FINE_FOCUS) continue;
    const x0=Math.floor(col*ROOT/place.grid),x1=Math.ceil((col+1)*ROOT/place.grid);
    const y0=Math.floor(row*ROOT/place.grid),y1=Math.ceil((row+1)*ROOT/place.grid);
    for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) protectedField[y*ROOT+x]=1;
  }
  let leaves = [];
  const split = (x,y,size) => {
    const resolution = 256 / size;
    const demands=[];
    for(const dy of [.06,.5,.94]) for(const dx of [.06,.5,.94])
      demands.push(detailAt(place,x+size*dx,y+size*dy,cap));
    let demand=demands.sort((a,b)=>a-b)[4];
    for(let row=y;row<y+size;row++) for(let col=x;col<x+size;col++)
      if(protectedField[row*ROOT+col]) demand=cap;
    if (resolution < demand && size > 1) {
      const half = size/2;
      for (let j=0;j<2;j++) for(let i=0;i<2;i++) split(x+i*half,y+j*half,half);
    } else leaves.push({x,y,size,resolution});
  };
  split(0,0,ROOT);
  // Balance neighbouring patches to at most one octave. This also creates a
  // spatial shoulder between the smallest focal cells and coarse context.
  for (;;) {
    const owners = Array(ROOT*ROOT);
    for (const p of leaves) for(let y=p.y;y<p.y+p.size;y++)
      for(let x=p.x;x<p.x+p.size;x++) owners[y*ROOT+x]=p;
    const divide = new Set();
    for(let y=0;y<ROOT;y++) for(let x=0;x<ROOT;x++) {
      const p=owners[y*ROOT+x];
      for (const q of [x+1<ROOT?owners[y*ROOT+x+1]:p,y+1<ROOT?owners[(y+1)*ROOT+x]:p]) {
        if(p.size>q.size*2) divide.add(p);
        if(q.size>p.size*2) divide.add(q);
      }
    }
    if(!divide.size) return leaves;
    leaves=leaves.flatMap(p=>!divide.has(p)?[p]:[0,1,2,3].map(i=>({
      x:p.x+(i%2)*p.size/2,y:p.y+Math.floor(i/2)*p.size/2,
      size:p.size/2,resolution:p.resolution*2,
    })));
  }
}

function clip(poly, axis, bound, sign) {
  const result=[];
  for(let i=0;i<poly.length;i++) {
    const a=poly[i],b=poly[(i+1)%poly.length];
    const da=(a[axis]-bound)*sign,db=(b[axis]-bound)*sign;
    if(da>=-EPS) result.push(a);
    if((da>EPS&&db<-EPS)||(da<-EPS&&db>EPS)) {
      const t=(bound-a[axis])/(b[axis]-a[axis]);
      const point=[round(a[0]+(b[0]-a[0])*t),round(a[1]+(b[1]-a[1])*t)];
      point[axis]=bound;result.push(point);
    }
  }
  return result;
}
const border = (a,b,p) => {
  if(Math.abs(a[0]-b[0])<EPS && (Math.abs(a[0]-p.x)<EPS||Math.abs(a[0]-p.x-p.size)<EPS)) return [0,a[0],1];
  if(Math.abs(a[1]-b[1])<EPS && (Math.abs(a[1]-p.y)<EPS||Math.abs(a[1]-p.y-p.size)<EPS)) return [1,a[1],0];
  return null;
};

export function buildDetailMesh(place, {topology='hex',cap=256}={}) {
  cap=clamp(cap,32,256);
  const patches=patchesFor(place,cap), cells=[], borders=new Map();
  const addBorder=(key,value)=> {
    if(!borders.has(key)) borders.set(key,new Set());
    borders.get(key).add(value);
  };
  const unit=topology==='hex'?Array.from({length:6},(_,i)=>{
    const angle=Math.PI/6+i*Math.PI/3;return [Math.cos(angle),Math.sin(angle)];
  }):[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
  for(const patch of patches) {
    const pitch=ROOT/patch.resolution;
    const radius=topology==='hex'?pitch/Math.sqrt(3):pitch;
    const stepY=topology==='hex'?radius*1.5:pitch;
    for(let row=Math.floor(patch.y/stepY)-1;row<=Math.ceil((patch.y+patch.size)/stepY)+1;row++) {
      const cy=topology==='hex'?row*stepY:(row+.5)*pitch;
      const shift=topology==='hex'?(row&1)*pitch*.5:pitch*.5;
      for(let col=Math.floor((patch.x-shift)/pitch)-1;col<=Math.ceil((patch.x+patch.size-shift)/pitch)+1;col++) {
        const cx=col*pitch+shift;
        let poly=unit.map(([x,y])=>[round(cx+x*radius),round(cy+y*radius)]);
        for(const [axis,bound,sign] of [[0,patch.x,1],[0,patch.x+patch.size,-1],[1,patch.y,1],[1,patch.y+patch.size,-1]]) {
          poly=clip(poly,axis,bound,sign);if(poly.length<3) break;
        }
        poly=poly.filter((a,i)=>Math.hypot(a[0]-poly[(i+1)%poly.length][0],a[1]-poly[(i+1)%poly.length][1])>EPS);
        if(poly.length<3) continue;
        const area=poly.reduce((s,a,i)=>{const b=poly[(i+1)%poly.length];return s+a[0]*b[1]-a[1]*b[0];},0);
        if(Math.abs(area)<EPS*EPS) continue;
        for(let i=0;i<poly.length;i++) {
          const a=poly[i],b=poly[(i+1)%poly.length],edge=border(a,b,patch);
          if(edge) {const [axis,k,other]=edge;addBorder(`${axis}:${k}`,a[other]);addBorder(`${axis}:${k}`,b[other]);}
        }
        cells.push({poly,patch,radius});
      }
    }
  }
  for(const [key,values] of borders) borders.set(key,[...values].sort((a,b)=>a-b));
  const lineEdges=new Set();
  const vertices=[], fill=[], lines=[], counts={32:0,64:0,128:0,256:0};
  const span=place.span||100000, scale=span/ROOT;
  const vertex=(out,point,center,radius)=>out.push(
    (point[0]-center[0])/radius,-(point[1]-center[1])/radius,
    (center[0]-ROOT/2)*scale,(ROOT/2-center[1])*scale,radius*scale);
  for(const {poly,patch,radius} of cells) {
    const stitched=[];
    for(let i=0;i<poly.length;i++) {
      const a=poly[i],b=poly[(i+1)%poly.length],edge=border(a,b,patch);
      stitched.push(a);
      if(edge) {
        const [axis,k,other]=edge,min=Math.min(a[other],b[other]),max=Math.max(a[other],b[other]);
        const values=borders.get(`${axis}:${k}`).filter(v=>v>min+EPS&&v<max-EPS);
        if(a[other]>b[other]) values.reverse();
        for(const v of values) {const point=[];point[axis]=k;point[other]=v;stitched.push(point);}
      }
    }
    const center=poly.reduce((c,p)=>[c[0]+p[0]/poly.length,c[1]+p[1]/poly.length],[0,0]);
    counts[patch.resolution]++;
    const base=vertices.length/5;
    vertex(vertices,center,center,radius);
    for(const point of stitched) vertex(vertices,point,center,radius);
    for(let i=0;i<stitched.length;i++) {
      const a=stitched[i],b=stitched[(i+1)%stitched.length];
      fill.push(base,base+1+i,base+1+(i+1)%stitched.length);
      // A patch cut is not a cartographic line. Suppress that artificial edge;
      // natural polygon edges on either side retain the graded hex language.
      if(!border(a,b,patch)) {
        const key=[a.join(','),b.join(',')].sort().join('|');
        if(!lineEdges.has(key)) {
          lineEdges.add(key);
          lines.push(base+1+i,base+1+(i+1)%stitched.length);
        }
      }
    }
  }
  return {vertices:new Float32Array(vertices),fill:new Uint32Array(fill),lines:new Uint32Array(lines),counts,patches};
}
