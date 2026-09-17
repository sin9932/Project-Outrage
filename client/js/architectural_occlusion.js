import * as THREE from 'three';

// Offline hemisphere visibility, keyed by authoring position and surface normal.
// This is static crevice shading only. Moving cast shadows remain a separate pass.
const KINDS = ['hq','factory','barracks','refinery','radar','repair','power','turret'];
const cache = new Map(), pending = new Map(), applied = new Map(), failures = new Map();
const vector = new THREE.Vector3(), normal = new THREE.Vector3();
const lookupKey = (p,n,ps,ns) => [Math.round(p.x*ps),Math.round(p.y*ps),Math.round(p.z*ps),
  Math.round(n.x*ns),Math.round(n.y*ns),Math.round(n.z*ns)].join(',');
const positionKey = (p,ps) => [Math.round(p.x*ps),Math.round(p.y*ps),Math.round(p.z*ps)].join(',');

async function load(kind) {
  if(cache.has(kind))return cache.get(kind);
  if(pending.has(kind))return pending.get(kind);
  const promise = (async()=>{
    const response=await fetch(new URL('../asset/material/ao/'+kind+'.ao.bin',import.meta.url));
    if(!response.ok)throw Error('Architectural AO '+kind+': HTTP '+response.status);
    const buffer=await response.arrayBuffer(), view=new DataView(buffer);
    if(buffer.byteLength<16||view.getUint32(0,false)!==0x414f3031)throw Error('Invalid AO01 header: '+kind);
    const count=view.getUint32(4,true), ps=view.getFloat32(8,true), ns=view.getFloat32(12,true);
    if(buffer.byteLength!==16+count*20)throw Error('Truncated AO01 records: '+kind);
    const exact=new Map(), positions=new Map();
    for(let i=0,offset=16;i<count;i++,offset+=20){
      const p=[view.getInt32(offset,true),view.getInt32(offset+4,true),view.getInt32(offset+8,true)];
      const n=[view.getInt16(offset+12,true),view.getInt16(offset+14,true),view.getInt16(offset+16,true)];
      const value=view.getUint8(offset+18)/255, pk=p.join(',');
      exact.set(p.concat(n).join(','),value);
      const average=positions.get(pk);
      if(average){average[0]+=value;average[1]++;}else positions.set(pk,[value,1]);
    }
    const entry={exact,positions,ps,ns,bytes:buffer.byteLength,records:count};
    cache.set(kind,entry);failures.delete(kind);return entry;
  })().catch(error=>{failures.set(kind,error.message);throw error;});
  pending.set(kind,promise);return promise;
}

export async function initializeArchitecturalOcclusion(kinds=KINDS){
  await Promise.allSettled(kinds.map(load));
  return architecturalOcclusionDiagnostics();
}

export function applyArchitecturalOcclusion(kind,model){
  if(kind==='mcv'||!KINDS.includes(kind))return null;
  const data=cache.get(kind);
  if(!data)return {kind,ready:false,error:failures.get(kind)||'AO not loaded'};
  model.updateMatrixWorld(true);
  // The source exporter records the sentry's canonical game-facing yaw.
  const correction=new THREE.Matrix4();
  if(kind==='turret'){
    const canonical=model.clone(false);
    canonical.rotation.y=Math.PI/2;canonical.updateMatrixWorld(true);
    correction.copy(canonical.matrixWorld).multiply(model.matrixWorld.clone().invert());
  }
  const world=new THREE.Matrix4(), normalMatrix=new THREE.Matrix3();
  let vertices=0,matched=0,normalFallback=0,excluded=0,minimum=1,sum=0;
  model.traverseVisible(mesh=>{
    if(!mesh.isMesh||!mesh.geometry?.attributes.position)return;
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    const skip=materials.every(m=>!m||m.userData.noShadow||(m.transparent&&m.opacity<.5));
    const geometry=mesh.geometry.clone(), p=geometry.attributes.position, n=geometry.attributes.normal;
    const ao=new Float32Array(p.count);ao.fill(1);
    if(!skip){
      world.multiplyMatrices(correction,mesh.matrixWorld);normalMatrix.getNormalMatrix(world);
      for(let i=0;i<p.count;i++){
        vector.fromBufferAttribute(p,i).applyMatrix4(world);
        if(vector.y<-.002){excluded++;continue;}
        if(n)normal.fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();else normal.set(0,1,0);
        vertices++;
        let value=data.exact.get(lookupKey(vector,normal,data.ps,data.ns));
        if(value===undefined){
          const average=data.positions.get(positionKey(vector,data.ps));
          if(average){value=average[0]/average[1];normalFallback++;}
        }
        if(value!==undefined){ao[i]=value;matched++;minimum=Math.min(minimum,value);sum+=value;}
      }
    }
    geometry.setAttribute('industrialAO',new THREE.BufferAttribute(ao,1));
    mesh.geometry=geometry;
  });
  const stats={kind,ready:true,vertices,matched,coverage:vertices?matched/vertices:1,
    normalFallback,belowGroundExcluded:excluded,minimum,mean:matched?sum/matched:1};
  applied.set(kind,stats);
  return stats;
}

export function architecturalOcclusionDiagnostics(){
  return {readyKinds:[...cache.keys()],failedKinds:Object.fromEntries(failures),
    bytes:[...cache.values()].reduce((sum,item)=>sum+item.bytes,0),
    applications:[...applied.values()].map(item=>({...item}))};
}

// Fracture geometry stores original intact positions separately from its
// centered body coordinates. Interior cut vertices have no authoring match and
// intentionally stay at full visibility; no false cavity is painted on fresh cuts.
export function applyFractureOcclusion(kind,geometry){
  const data=cache.get(kind), rest=geometry.attributes._rest_position, n=geometry.attributes.normal;
  const count=geometry.attributes.position?.count||0, ao=new Float32Array(count);ao.fill(1);
  let matched=0;
  if(data&&rest){
    for(let i=0;i<count;i++){
      vector.fromBufferAttribute(rest,i);
      if(n)normal.fromBufferAttribute(n,i).normalize();else normal.set(0,1,0);
      let value=data.exact.get(lookupKey(vector,normal,data.ps,data.ns));
      if(value===undefined){
        const average=data.positions.get(positionKey(vector,data.ps));
        if(average)value=average[0]/average[1];
      }
      if(value!==undefined){ao[i]=value;matched++;}
    }
  }
  geometry.setAttribute('industrialAO',new THREE.BufferAttribute(ao,1));
  return {kind,vertices:count,matched,coverage:count?matched/count:1};
}
