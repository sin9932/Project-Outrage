import * as THREE from 'three';
import {installBakedCollapseShader} from './baked_destruction.js?v=11';

// The atlas presents each architecture cell as real geometry. This light adds
// cast shadows on its roofs, walls and foundation; the existing projected mask
// still supplies the shadow on the 2D terrain outside the foundation.
const depthMaterials=new WeakMap();
const directions=new WeakMap();
const layouts=new WeakMap();
const MAP_SIZE=2048;
const NORMAL_BIAS=.018;

export function createArchitectureShadowLight(keySource){
 if(!keySource?.isDirectionalLight)throw Error('Architecture shadows require a directional key light');
 const light=keySource.clone();
 light.name='Architecture shadow key';
 light.castShadow=true;
 light.shadow.mapSize.set(MAP_SIZE,MAP_SIZE);
 light.shadow.bias=-.00008;
 light.shadow.normalBias=NORMAL_BIAS;
 light.shadow.radius=1.25;
 light.shadow.camera.near=.1;
 light.shadow.autoUpdate=false;
 light.target.position.set(0,0,0);
 light.target.updateMatrixWorld(true);
 directions.set(light,keySource.position.clone().sub(keySource.target.position).normalize());
 return light;
}

// Run once per atlas page, immediately before the architecture color pass.
// updateShadow=false while rendering the separate black ground mask; restore
// it with this call before the corresponding architecture color pass.
export function prepareArchitectureShadows(renderer,light,cols,rows,span,enabled){
 const active=!!enabled;
 renderer.shadowMap.enabled=active;
 renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.shadowMap.autoUpdate=false;
 renderer.shadowMap.needsUpdate=active;
 light.castShadow=active;
 light.shadow.needsUpdate=active;
 if(!active)return;
 const layout=cols+':'+rows+':'+span;
 if(layouts.get(light)===layout)return;
 layouts.set(light,layout);
 // Camera-plane cell offsets also have a world Y component. A sphere covers
 // the complete atlas in any light direction, including tall falling pieces.
 const radius=span*(Math.hypot(cols,rows)*.5+.6);
 const camera=light.shadow.camera;
 camera.left=camera.bottom=-radius;
 camera.right=camera.top=radius;
 camera.near=.1;camera.far=radius*4+40;
 light.position.copy(directions.get(light)).multiplyScalar(radius*2+20);
 light.updateMatrixWorld(true);
 camera.updateProjectionMatrix();
}

export function configureArchitectureShadowMesh(mesh,isArchitecture){
 const mat=mesh.material;
 const opaque=!Array.isArray(mat)&&!mat?.userData?.noShadow&&
  !(mat?.transparent&&mat.opacity<.98)&&!/^(Light|Glass|Lens)\b/i.test(mat?.name||'');
 mesh.castShadow=!!isArchitecture&&opaque;
 mesh.receiveShadow=!!isArchitecture&&opaque;
 if(!mesh.castShadow||!mat.userData?.collapseKind)return;
 let depth=depthMaterials.get(mesh);
 if(!depth){
  depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  depth.name='Baked collapse shadow depth '+mat.userData.collapseKind;
  installBakedCollapseShader(depth,mat.userData.collapseKind,{normals:false});
  depthMaterials.set(mesh,depth);
 }
 // BufferGeometry.clone retains fractureIndex, collapseFrame, industrialCoord
 // and industrialEdge. This depth pass reads the same instanced frame as color.
 mesh.customDepthMaterial=depth;
}

export function disposeArchitectureShadowMesh(mesh){
 const depth=depthMaterials.get(mesh);
 if(depth){depth.dispose();depthMaterials.delete(mesh);}
 mesh.customDepthMaterial=undefined;
}
