import * as THREE from 'three';
import { HDRLoader } from '../asset/material/industrial-v11/HDRLoader.js';

// CC0 photographic maps are shared across the complete architecture and vehicle
// catalog. Object-metre projection works on UV-less meshes and rigid fragments.
const base=new URL('../asset/material/industrial-v11/',import.meta.url);
const surfaces=new Map(),preparedGeometry=new WeakMap();
let initialized=null,environmentTarget=null,environmentRestore=null;
export const industrialMaterialStats={ready:false,sets:0,maps:0,prepared:0,hardEdges:0};
export async function initializeIndustrialMaterials(renderer,scene){
 if(!initialized)initialized=(async()=>{
  const loader=new THREE.TextureLoader(),anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  await Promise.all(['metal','concrete','rubber'].map(async kind=>{
   const textures=await Promise.all(['diff','arm','nor_gl'].map(async channel=>{
    const tex=await loader.loadAsync(new URL(kind+'-'+channel+'.webp',base).href);
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=anisotropy;
    tex.colorSpace=channel==='diff'?THREE.SRGBColorSpace:THREE.NoColorSpace;
    tex.name='Industrial scan | '+kind+' '+channel;return tex;
   }));
   surfaces.set(kind,{color:textures[0],arm:textures[1],normal:textures[2]});
  }));
  const target=await buildEnvironmentTarget(renderer);environmentTarget=target;
  industrialMaterialStats.ready=true;industrialMaterialStats.sets=3;industrialMaterialStats.maps=9;
  return target;
 })();
 return installEnvironment(scene,await(environmentRestore||initialized));
}

async function buildEnvironmentTarget(renderer){
 const hdr=await new HDRLoader().loadAsync(new URL('overcast-industrial-1k.hdr',base).href);
 hdr.mapping=THREE.EquirectangularReflectionMapping;
 const pmrem=new THREE.PMREMGenerator(renderer);
 try{pmrem.compileEquirectangularShader();return pmrem.fromEquirectangular(hdr);}
 finally{hdr.dispose();pmrem.dispose();}
}
function installEnvironment(scene,target){
 scene.environment=target.texture;scene.environmentIntensity=.75;
 if(scene.environmentRotation)scene.environmentRotation.set(0,1.1,0);
 return target.texture;
}
// Render targets contain GPU-only PMREM data. Recreate that data after a lost
// context while preserving CPU-backed photographic textures for THREE to upload.
export async function restoreIndustrialEnvironment(renderer,scene){
 if(!initialized)return initializeIndustrialMaterials(renderer,scene);
 await initialized;
 if(!environmentRestore){
  industrialMaterialStats.ready=false;
  environmentRestore=(async()=>{
   const target=await buildEnvironmentTarget(renderer),old=environmentTarget;
   environmentTarget=target;initialized=Promise.resolve(target);
   old?.dispose();industrialMaterialStats.ready=true;
   industrialMaterialStats.environmentRestores=(industrialMaterialStats.environmentRestores||0)+1;
   return target;
  })().finally(()=>{environmentRestore=null;});
 }
 return installEnvironment(scene,await environmentRestore);
}

export function surfaceMaps(kind){return surfaces.get(kind)||surfaces.get('metal');}

// Stamp a canonical complete-building frame before rigid meshes are merged.
// Each occurrence receives its own geometry because one box/cylinder source may
// be shared by many transformed parents. Custom coordinates survive later
// applyMatrix4/merge operations unchanged, and match baked _REST_POSITION.
export function stampIndustrialCoordinates(model){
 model.updateMatrixWorld(true);
 const p=new THREE.Vector3(),n=new THREE.Vector3(),normalMatrix=new THREE.Matrix3();
 let stamped=0;
 model.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes.position)return;
  const g=o.geometry.clone(),position=g.attributes.position;
  if(!g.attributes.normal)g.computeVertexNormals();
  const sourceNormal=g.attributes.normal,coords=new Float32Array(position.count*3),basis=new Float32Array(position.count*3);
  normalMatrix.getNormalMatrix(o.matrixWorld);
  for(let i=0;i<position.count;i++){
   p.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld).toArray(coords,i*3);
   n.fromBufferAttribute(sourceNormal,i).applyMatrix3(normalMatrix).normalize().toArray(basis,i*3);
  }
  g.setAttribute('industrialCoord',new THREE.BufferAttribute(coords,3));
  g.setAttribute('industrialBasisNormal',new THREE.BufferAttribute(basis,3));
  g.userData.industrialCanonical=true;o.geometry=g;stamped++;
 });
 return stamped;
}


// Triangle edge distance is exact in object metres, not a UV grid pretending to
// be wear. Coplanar triangulation diagonals never generate chips. Runtime work
// happens once per shared final geometry, before instancing; no per-frame scans.
export function prepareIndustrialGeometry(source){
 if(source.hasAttribute('industrialEdge'))return source;
 if(preparedGeometry.has(source))return preparedGeometry.get(source);
 const g=source.index?source.toNonIndexed():source.clone(),p=g.attributes.position;
 if(!p||p.count%3){preparedGeometry.set(source,source);return source;}
 const edges=new Map(),triangles=[],v=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
 const fracture=g.getAttribute('fractureIndex');
 const key=(i)=>(fracture?fracture.getX(i)+':':'')+Math.round(p.getX(i)*10000)+','+Math.round(p.getY(i)*10000)+','+Math.round(p.getZ(i)*10000);
 for(let i=0;i<p.count;i+=3){
  for(let j=0;j<3;j++)v[j].fromBufferAttribute(p,i+j);
  const cross=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])),twiceArea=cross.length();
  const t={i,n:cross.normalize(),alt:[],keys:[]};triangles.push(t);
  for(let j=0;j<3;j++){
   const a=(j+1)%3,b=(j+2)%3,ka=key(i+a),kb=key(i+b),ek=ka<kb?ka+'|'+kb:kb+'|'+ka;
   t.keys.push(ek);t.alt.push(twiceArea/Math.max(1e-7,v[a].distanceTo(v[b])));
   const list=edges.get(ek)||[];list.push(t);edges.set(ek,list);
  }
 }
 const hard=new Set();
 for(const [key,list] of edges)if(list.length===1||list.some(a=>list.some(b=>a.n.dot(b.n)<.86)))hard.add(key);
 const values=new Float32Array(p.count*3);values.fill(1000);
 for(const t of triangles)for(let e=0;e<3;e++)if(hard.has(t.keys[e]))for(let j=0;j<3;j++)values[(t.i+j)*3+e]=j===e?t.alt[e]:0;
 g.setAttribute('industrialEdge',new THREE.BufferAttribute(values,3));
 const rest=g.getAttribute('_rest_position')||g.getAttribute('restPosition')||p;
 if(!g.hasAttribute('industrialCoord'))g.setAttribute('industrialCoord',rest.clone());
 if(!g.hasAttribute('industrialBasisNormal')){if(!g.attributes.normal)g.computeVertexNormals();g.setAttribute('industrialBasisNormal',g.attributes.normal.clone());}
 if(!g.hasAttribute('industrialAO'))g.setAttribute('industrialAO',new THREE.BufferAttribute(new Float32Array(p.count).fill(1),1));
 // Legacy GLBs stored contact AO as grayscale COLOR_0. Transfer only that
 // grayscale signal into the physical AO channel instead of blackening albedo.
 const legacy=g.getAttribute('color');
 if(legacy&&legacy.count===p.count){
  let gray=true,shaded=false;for(let i=0;i<legacy.count;i++){if(Math.abs(legacy.getX(i)-legacy.getY(i))>.002||Math.abs(legacy.getX(i)-legacy.getZ(i))>.002){gray=false;break;}if(legacy.getX(i)<.999)shaded=true;}
  if(gray&&shaded){const ao=g.getAttribute('industrialAO');for(let i=0;i<legacy.count;i++){ao.setX(i,Math.min(ao.getX(i),legacy.getX(i)));legacy.setXYZ(i,1,1,1);}g.userData.transferredVertexAO=true;}
 }
 g.userData.industrialPrepared=true;preparedGeometry.set(source,g);
 industrialMaterialStats.prepared++;industrialMaterialStats.hardEdges+=hard.size;
 return g;
}
