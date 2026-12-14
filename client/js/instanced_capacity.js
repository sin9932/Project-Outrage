import * as THREE from 'three';

// Grow instance storage without discarding the material's compiled programs.
// Mapped geometry attributes belong to this batch, never the source model.
export function growInstanceCapacity(batch,requested,attributes){
 if(batch.capacity>=requested)return;
 const mesh=batch.mesh,capacity=Math.max(requested,batch.capacity*2);
 const grow=old=>{
  const next=new THREE.InstancedBufferAttribute(new old.array.constructor(capacity*old.itemSize),old.itemSize,old.normalized,old.meshPerAttribute);
  next.array.set(old.array);next.setUsage(old.usage);next.gpuType=old.gpuType;return next;
 };
 // Dispose events release the old GPU buffers; the mesh and material stay alive.
 mesh.dispose();
 if(Object.keys(attributes).some(key=>batch[key]))mesh.geometry.dispose();
 mesh.instanceMatrix=grow(mesh.instanceMatrix);
 if(mesh.instanceColor)mesh.instanceColor=grow(mesh.instanceColor);
 for(const [key,name]of Object.entries(attributes))if(batch[key]){
  batch[key]=grow(batch[key]);mesh.geometry.setAttribute(name,batch[key]);
 }
 batch.capacity=capacity;
}
