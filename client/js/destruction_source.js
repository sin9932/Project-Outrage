import * as T from 'three';
// Debug-only export of the completed authoring geometry, before draw batching.
// Baking consumes this snapshot; gameplay never serializes or mutates its models.
const enabled=new URLSearchParams(location.search).has('bake');
const sources=new Map();
export function captureDestructionSource(kind,model){
 if(!enabled||!kind)return;
 const copy=model.clone(true);
 if(kind==='turret')copy.rotation.y=Math.PI/2;
 copy.updateMatrixWorld(true);sources.set(kind,copy);
}
export function exportDestructionSource(kind){
 const root=sources.get(kind);if(!root)throw Error('No source snapshot for '+kind);
 root.updateMatrixWorld(true);
 const materials=[],ids=new Map(),meshes=[],bounds=new T.Box3(),v=new T.Vector3(),n=new T.Vector3();
 const materialId=m=>{
  if(ids.has(m))return ids.get(m);const id=materials.length;ids.set(m,id);
  materials.push({name:m.name,color:m.color?.toArray()||[.5,.5,.5],metalness:m.metalness??0,roughness:m.roughness??.7,
   emissive:m.emissive?.toArray()||[0,0,0],emissiveIntensity:m.emissiveIntensity??0,opacity:m.opacity??1});
  return id;
 };
 root.traverseVisible(o=>{
  if(!o.isMesh)return;
  const g=o.geometry,p=g.attributes.position,normal=g.attributes.normal,uv=g.attributes.uv,col=g.attributes.color;
  if(!p)return;
  const nm=new T.Matrix3().getNormalMatrix(o.matrixWorld),positions=[],normals=[],uvs=[],colors=[];
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);positions.push(...v.toArray());bounds.expandByPoint(v);
   if(normal){n.fromBufferAttribute(normal,i).applyMatrix3(nm).normalize();normals.push(...n.toArray());}
   if(uv)uvs.push(uv.getX(i),uv.getY(i));
   if(col)colors.push(col.getX(i),col.getY(i),col.getZ(i));
  }
  const all=g.index?Array.from(g.index.array):Array.from({length:p.count},(_,i)=>i);
  const groups=Array.isArray(o.material)?g.groups:[{start:0,count:all.length,materialIndex:0}];
  for(const group of groups){
   const m=Array.isArray(o.material)?o.material[group.materialIndex]:o.material;
   if(!m||m.userData.noShadow||(m.transparent&&m.opacity<.5))continue;
   meshes.push({name:o.name||'mesh',group:o.parent?.name||'root',material:materialId(m),positions,normals,uvs,colors,indices:all.slice(group.start,group.start+group.count)});
  }
 });
 return {version:1,kind,axes:'Y_UP',worldUnitsPerMetre:20,materials,meshes,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()}};
}
