import { buildDetailMesh } from './detail-mesh.js';
self.onmessage = ({data:{id,place}}) => {
  try {
    const mesh=buildDetailMesh(place);
    self.postMessage({id,mesh},[mesh.vertices.buffer,mesh.fill.buffer,mesh.lines.buffer]);
  } catch(error) { self.postMessage({id,error:String(error)}); }
};
