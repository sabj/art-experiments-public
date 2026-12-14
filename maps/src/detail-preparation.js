// Share in-flight preparation across comparison panes. Release CPU meshes after
// upload; restored contexts prepare them again, away from the animation thread.
const prepared=new Map(), pending=new Map();
let worker, nextId=0;
const stopIdleWorker=()=>{
  if(!pending.size && worker) {worker.terminate();worker=null;}
};
export function prepareSpatialDetail(place) {
  if(place.level<1) return Promise.resolve(null);
  if(prepared.has(place.name)) return prepared.get(place.name);
  const task=new Promise(resolve=>{
    const id=++nextId;
    const timeout=setTimeout(()=>{pending.delete(id);stopIdleWorker();resolve(null);},10000);
    pending.set(id,mesh=>{clearTimeout(timeout);resolve(mesh);});
    try {
      if(!worker) {
        worker=new Worker(new URL('./detail-mesh-worker.js',import.meta.url),{type:'module'});
        worker.onmessage=({data})=>{
          pending.get(data.id)?.(data.mesh||null);pending.delete(data.id);
          stopIdleWorker();
        };
        worker.onerror=()=>{for(const done of pending.values()) done(null);pending.clear();stopIdleWorker();};
      }
      const {name,grid,span,plate,focus,drawn,wet}=place;
      worker.postMessage({id,place:{name,grid,span,plate,focus,drawn,wet}});
    } catch {pending.get(id)?.(null);pending.delete(id);stopIdleWorker();}
  });
  prepared.set(place.name,task);
  task.then(mesh=>{if(!mesh && prepared.get(place.name)===task) prepared.delete(place.name);});
  return task;
}

export const releaseSpatialDetail = name => prepared.delete(name);
