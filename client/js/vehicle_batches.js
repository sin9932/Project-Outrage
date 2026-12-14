import * as THREE from 'three';
import {mergeGeometries} from '../vendor/three/addons/utils/BufferGeometryUtils.js';

// Draw-call reduction for rigid vehicles. Shapes, materials and pivots stay as
// authored: equal wheels share one instanced batch, and each moving part casts
// its one-colour ground shadow as a single mesh.
const TOLERANCE=2e-4;
function sameGeometry(a,b){
  const names=Object.keys(a.attributes);
  if(a.index||b.index||names.length!==Object.keys(b.attributes).length)return false;
  return names.every(name=>{
    const p=a.attributes[name],q=b.attributes[name];
    if(!q||p.array.length!==q.array.length||p.itemSize!==q.itemSize)return false;
    for(let i=0;i<p.array.length;i++)if(Math.abs(p.array[i]-q.array[i])>TOLERANCE)return false;
    return true;
  });
}
export function shareWheelMeshes(wheels){
  const shared=[];
  for(const wheel of wheels)wheel.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const match=shared.find(s=>s.material===mesh.material&&sameGeometry(s.geometry,mesh.geometry));
    if(match){mesh.geometry=match.geometry;mesh.userData.batch=match;match.uses++;}
    else{const entry={key:mesh.uuid,geometry:mesh.geometry,material:mesh.material,uses:1};mesh.userData.batch=entry;shared.push(entry);}
  });
}
export function castsShadow(material){
  return !material?.userData?.noShadow&&!(material?.transparent&&material.opacity<.5);
}
export function shadowParts(model,roots){
  model.updateMatrixWorld(true);
  const boundary=new Set(roots),shapes=[],parts=[];
  for(const node of roots){
    const inverse=node.matrixWorld.clone().invert(),pieces=[];
    const visit=o=>{
      if(o!==node&&boundary.has(o))return;
      if(o.isMesh&&castsShadow(o.material)){
        const source=o.geometry.index?o.geometry.toNonIndexed():o.geometry,g=new THREE.BufferGeometry();
        g.setAttribute('position',source.attributes.position.clone());
        pieces.push(g.applyMatrix4(inverse.clone().multiply(o.matrixWorld)));
      }
      for(const child of o.children)visit(child);
    };
    visit(node);
    if(!pieces.length)continue;
    const geometry=mergeGeometries(pieces,false);
    let shape=shapes.find(s=>sameGeometry(s.geometry,geometry));
    if(!shape)shapes.push(shape={uuid:node.uuid+':shadow',geometry,uses:0});
    shape.uses++;parts.push({node,shape});
  }
  return parts;
}
export function partVisible(node,model){
  for(let o=node;o;o=o.parent){if(!o.visible)return false;if(o===model)return true;}
  return false;
}
