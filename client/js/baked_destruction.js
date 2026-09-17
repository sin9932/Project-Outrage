import * as T from 'three';
import {GLTFLoader} from '../vendor/three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from '../vendor/three/addons/utils/BufferGeometryUtils.js';
import {applyFractureOcclusion} from './architectural_occlusion.js?v=11';
import {applyIndustrialFinish,prepareIndustrialGeometry} from './industrial_finish.js?v=11';

export const DESTRUCTION_KINDS=['hq','factory','barracks','refinery','radar','repair','power','turret'];
const library=new Map(),installed=new WeakSet();
const CAPACITY=32,RETAIN_SECONDS=17,FADE_SECONDS=3;
const mix=(a,b,t)=>a+(b-a)*t;

// Physics is computed offline by Bullet. Every visible fragment and its shadow
// replay the same measured positions/quaternions here, with no CPU physics or
// individual fragment draw calls in the game loop.
export function installBakedCollapseShader(material,kind,{normals=true}={}){
 if(installed.has(material))return;installed.add(material);
 const clip=library.get(kind);if(!clip)throw Error('Missing baked collapse '+kind);
 const prior=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=(shader,renderer)=>{
  prior.call(material,shader,renderer);
  Object.assign(shader.uniforms,{collapseMotion:{value:clip.texture},collapseTextureSize:{value:new T.Vector2(clip.meta.pieceCount*2,clip.meta.frames)}});
  shader.vertexShader=shader.vertexShader.replace('#include <common>',String.raw`#include <common>
attribute float fractureIndex;
attribute float collapseFrame;
uniform sampler2D collapseMotion;
uniform vec2 collapseTextureSize;
vec3 collapseRotate(vec3 v,vec4 q){return v+2.0*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void readCollapse(out vec3 p,out vec4 q){
 p=vec3(0.0);q=vec4(0.0,0.0,0.0,1.0);
 if(fractureIndex<0.0)return;
 float frame=clamp(collapseFrame,0.0,collapseTextureSize.y-1.0);
 float a=floor(frame),b=min(a+1.0,collapseTextureSize.y-1.0),f=fract(frame);
 float x=fractureIndex*2.0+.5;
 vec3 pa=texture2D(collapseMotion,vec2(x,a+.5)/collapseTextureSize).xyz;
 vec3 pb=texture2D(collapseMotion,vec2(x,b+.5)/collapseTextureSize).xyz;
 vec4 qa=texture2D(collapseMotion,vec2(x+1.0,a+.5)/collapseTextureSize);
 vec4 qb=texture2D(collapseMotion,vec2(x+1.0,b+.5)/collapseTextureSize);
 if(dot(qa,qb)<0.0)qb=-qb;
 p=mix(pa,pb,f);q=normalize(mix(qa,qb,f));
}`);
  shader.vertexShader=shader.vertexShader.replace('void main() {','void main() {\nvec3 collapseTranslation;vec4 collapseRotation;readCollapse(collapseTranslation,collapseRotation);');
  if(normals)shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=collapseRotate(objectNormal,collapseRotation);');
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=collapseRotate(transformed,collapseRotation)+collapseTranslation;');
 };
 material.customProgramCacheKey=()=>key+'|baked-collapse-v11-'+kind+'-'+normals;
 material.needsUpdate=true;
}
export function collapseFrame(u,time){const c=library.get(u.sourceKind);return c?Math.max(0,Math.min(c.meta.frames-1,(time-u._collapseAt)*c.meta.fps)):0;}
export function collapseSettled(u,time){const c=library.get(u.sourceKind);return !!c&&time-u._collapseAt>=c.meta.duration;}
export function collapseOpacity(u,time){const c=library.get(u.sourceKind);return c?Math.max(0,Math.min(1,(c.meta.duration+RETAIN_SECONDS+FADE_SECONDS-(time-u._collapseAt))/FADE_SECONDS)):0;}

function flatGeometry(src,matrix,index){
 let g=src.index?src.toNonIndexed():src.clone();
 // Coordinates exported by the baker are the intact surface coordinates, so
 // albedo, scratches and chipped seams stay attached when the part tumbles.
 const rest=g.getAttribute('_rest_position')||g.getAttribute('rest_position');
 g.applyMatrix4(matrix);
 const n=g.getAttribute('position').count;
 if(!g.getAttribute('normal'))g.computeVertexNormals();
 if(!g.getAttribute('uv'))g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
 if(!g.getAttribute('color')){const c=new Float32Array(n*3);c.fill(1);g.setAttribute('color',new T.BufferAttribute(c,3));}
 if(!rest)g.setAttribute('_rest_position',g.getAttribute('position').clone());
 else if(!g.hasAttribute('_rest_position'))g.setAttribute('_rest_position',rest.clone());
 const f=new Float32Array(n);f.fill(index);g.setAttribute('fractureIndex',new T.BufferAttribute(f,1));
 for(const key of Object.keys(g.attributes))if(!['position','normal','uv','color','_rest_position','fractureIndex'].includes(key))g.deleteAttribute(key);
 return g;
}
async function loadCollapse(kind,sourceModel){
 const sourceMaterials=new Map();
 sourceModel?.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])sourceMaterials.set(m.name,m);});
 const reusedMaterials=new Set(),reusedMappedMaterials=new Set();
 const root=new URL('../asset/destruction/',import.meta.url);
 const response=await fetch(new URL(kind+'.json?v=11',root));if(!response.ok)throw Error(kind+' fracture manifest '+response.status);
 const meta=await response.json();
 if(meta.version!==1||meta.axes!=='Y_UP'||meta.units!=='metres'||!meta.pieceCount||meta.frames<2)throw Error(kind+' fracture contract mismatch');
 const [gltf,buffer]=await Promise.all([
  new GLTFLoader().loadAsync(new URL(meta.geometry,root).href),
  fetch(new URL(meta.motion,root)).then(r=>{if(!r.ok)throw Error(kind+' motion unavailable');return r.arrayBuffer();})
 ]);
 const motion=new Float32Array(buffer),expected=meta.frames*meta.pieceCount*7;
 if(motion.length!==expected||!motion.every(Number.isFinite))throw Error(kind+' invalid rigid-body poses');
 const data=new Float32Array(meta.frames*meta.pieceCount*8);
 for(let i=0,j=0;i<motion.length;i+=7,j+=8){data[j]=motion[i];data[j+1]=motion[i+1];data[j+2]=motion[i+2];data[j+4]=motion[i+3];data[j+5]=motion[i+4];data[j+6]=motion[i+5];data[j+7]=motion[i+6];}
 const texture=new T.DataTexture(data,meta.pieceCount*2,meta.frames,T.RGBAFormat,T.FloatType);
 texture.minFilter=texture.magFilter=T.NearestFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
 const clip={meta,motion,texture,ready:false};library.set(kind,clip);
 const model=new T.Group();model.name='Baked wreck '+kind;
 const groups=new Map();gltf.scene.updateMatrixWorld(true);
 const append=(root,index)=>{
  const inverse=index>=0?root.matrixWorld.clone().invert():new T.Matrix4();
  root.traverse(o=>{
   if(!o.isMesh)return;
   if(Array.isArray(o.material))throw Error('Baked mesh must split material primitives');
   const key=o.material.name;
   if(!groups.has(key)){
    // The intact authoring assets carry per-panel albedo/roughness maps whose
    // base colors are white. Preserve that real material instead of replacing
    // it with the texture-free Blender interchange material at death.
    const live=sourceMaterials.get(key),material=(live||o.material).clone();
    if(live){reusedMaterials.add(key);if(live.map||live.roughnessMap||live.normalMap)reusedMappedMaterials.add(key);}
    material.side=o.material.side;
    groups.set(key,{material,geometries:[]});
   }
   const matrix=inverse.clone().multiply(o.matrixWorld);
   groups.get(key).geometries.push(flatGeometry(o.geometry,matrix,index));
  });
 };
 for(let i=0;i<meta.pieces.length;i++){
  const node=gltf.scene.getObjectByName(meta.pieces[i].name);if(!node)throw Error(kind+' missing '+meta.pieces[i].name);
  append(node,i);
 }
 for(const name of meta.staticNodes||[]){const node=gltf.scene.getObjectByName(name);if(node)append(node,-1);}
 const materials=[];let maxRadius=0;
 for(const {material,geometries} of groups.values()){
  const merged=mergeGeometries(geometries,false);geometries.forEach(g=>g.dispose());
  if(!merged)throw Error(kind+' fractured material merge failed');
  merged.computeBoundingSphere();maxRadius=Math.max(maxRadius,merged.boundingSphere.radius);
  applyFractureOcclusion(kind,merged);
  const geometry=prepareIndustrialGeometry(merged);
  delete material.userData.industrialFinish;applyIndustrialFinish(material);
  material.userData.collapseKind=kind;material.emissive?.set(0);material.emissiveIntensity=0;
  installBakedCollapseShader(material,kind);
  const mesh=new T.Mesh(geometry,material);mesh.name='Fracture batch '+material.name;mesh.frustumCulled=false;model.add(mesh);
  if(/TeamColor/.test(material.name))materials.push(material);
 }
 // Account for horizontal scatter and falling silhouettes in the fixed camera.
 // Per-piece extents keep an unusually wide fragment inside its atlas cell.
 const radii=new Float32Array(meta.pieceCount);
 gltf.scene.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();});
 for(let i=0;i<meta.pieceCount;i++)radii[i]=meta.pieces[i].radius||Math.min(maxRadius,4);
 let screenExtent=8;
 for(let f=0;f<meta.frames;f++)for(let i=0;i<meta.pieceCount;i++){
  const o=(f*meta.pieceCount+i)*7,x=motion[o],y=motion[o+1],z=motion[o+2],r=radii[i];
  screenExtent=Math.max(screenExtent,Math.abs((x-z)*Math.SQRT1_2)+r,Math.abs(-(x+z)*.35355339+y*.8660254)+r);
 }
 clip.model=model;clip.ready=true;clip.materialSources={matched:reusedMaterials.size,mapped:reusedMappedMaterials.size,source:sourceMaterials.size};
 clip.config={scale:20,renderSpan:Math.ceil(screenExtent*2+2),height:0};
 return {kind:'wreck_'+kind,config:clip.config,model,hull:model,turret:null,barrel:null,barrelRest:null,wheels:[],materials,detailMeshes:[],crowdMeshes:[],extraParts:[]};
}

export class BakedDestruction{
 constructor(memory){this.ghosts=[];this.lastRenderedIds=new Set();this.time=0;this.memory=memory;this.errors=[];}
 async load(onAsset,sourceModel){
  await Promise.all(DESTRUCTION_KINDS.map(async kind=>{try{const asset=await loadCollapse(kind,sourceModel?.(kind));onAsset(asset);}catch(e){this.errors.push(String(e));console.error('[baked collapse]',e);}}));
  return this.errors.length===0;
 }
 create(b,time){
  if(!library.get(b.kind)?.ready)return false;
  this.prune(time);
  if(this.ghosts.length>=CAPACITY){const i=this.ghosts.findIndex(u=>collapseSettled(u,time));this.ghosts.splice(i<0?0:i,1);}
  this.ghosts.push({...b,id:-1000000-b.id,sourceId:b.id,sourceKind:b.kind,kind:'wreck_'+b.kind,alive:true,_collapseAt:time,_factoryDispatch:null});
  return true;
 }
 prune(time){
  this.time=time;
  for(let i=this.ghosts.length-1;i>=0;i--)if(time<this.ghosts[i]._collapseAt||collapseOpacity(this.ghosts[i],time)<=0)this.ghosts.splice(i,1);
  return this.ghosts;
 }
 beginFrame(time){this.time=time;this.lastRenderedIds.clear();}
 rendered(u){if(u.sourceId!=null)this.lastRenderedIds.add(u.sourceId);}
 diagnostics(){
  const settled=this.ghosts.filter(u=>collapseSettled(u,this.time)).length;
  const memory=this.memory?.()||{};
  return {readyKinds:[...library].filter(([,c])=>c.ready).map(([k])=>k),activeCount:this.ghosts.length-settled,settledCount:settled,capacity:CAPACITY,memory:{geometries:memory.geometries||0,textures:memory.textures||0},lastRenderedIds:[...this.lastRenderedIds],durations:Object.fromEntries([...library].filter(([,c])=>c.ready).map(([k,c])=>[k,c.meta.duration])),materialSources:Object.fromEntries([...library].filter(([,c])=>c.ready).map(([k,c])=>[k,c.materialSources])),errors:[...this.errors]};
 }
 pose(id,time){
  const u=this.ghosts.find(u=>u.sourceId===id);if(!u)return null;
  const c=library.get(u.sourceKind),frame=collapseFrame(u,time),a=Math.floor(frame),b=Math.min(c.meta.frames-1,a+1),t=frame-a,n=c.meta.pieceCount;
  const pieces=c.meta.pieces.map((piece,i)=>{
   const ai=(a*n+i)*7,bi=(b*n+i)*7,p=[0,1,2].map(j=>mix(c.motion[ai+j],c.motion[bi+j],t));
   const qa=Array.from(c.motion.subarray(ai+3,ai+7)),qb=Array.from(c.motion.subarray(bi+3,bi+7));
   const sign=qa.reduce((s,v,j)=>s+v*qb[j],0)<0?-1:1;
   const q=qa.map((v,j)=>mix(v,qb[j]*sign,t)),length=Math.hypot(...q);
   return {name:piece.name,position:p,quaternion:q.map(v=>v/length)};
  });
  return {age:Math.max(0,time-u._collapseAt),duration:c.meta.duration,settled:collapseSettled(u,time),pieces};
 }
}
