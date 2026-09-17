import * as T from 'three';
// Health colors use <20% red. This is render-only; never write entity state.
export const BUILDING_KINDS=['hq','factory','barracks','refinery','radar','repair','power','turret'];
export const isRedDamage=u=>BUILDING_KINDS.includes(u.kind)&&u.hp>0&&u.hpMax>0&&u.hp/u.hpMax<.20;
const rigs=new WeakMap();
const profiles={
 hq:[['BoomExtension','z',.42,.12],['VaultPetal_0_0','z',.30,.055]],
 factory:[['RoofL','x',.25,.055],['RoofR','x',-.16,.045],['RoofFrame','z',.075,.025]],
 radar:[['Main parabolic reflector','z',.62,.16],['Auxiliary satellite dish','x',.35,.07]],
 barracks:[['Sloped armored barracks','z',.035,.012],['Raised side hatch panel','z',.42,.1]],
 refinery:[['Barrel vaulted process hall','z',.06,.018],['Tapered smelter stack','z',.16,.025]],
 repair:[['Bridge upper flange','z',.14,.04],['Bridge trussed web','z',.12,.035],['Service power cabinet','z',.13,.04]],
 power:[['Stack assembly 0','z',0,0],['Stack assembly 1','z',0,0],['Stack assembly 2','z',0,0],['Central upper heat exchanger','z',.18,.05],['Turbine assembly','z',.08,.025]],
 turret:[['AmmoRack','z',.30,.07]]
};
function fractureStackGeometry(source,matrix,bounds,cut){
 const pos=source.attributes.position,ix=source.index?Array.from(source.index.array):Array.from({length:pos.count},(_,i)=>i);
 const attrs=Object.entries(source.attributes),out=Object.fromEntries(attrs.map(([k])=>[k,[]])),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
 const read=i=>Object.fromEntries(attrs.map(([k,a])=>[k,Array.from({length:a.itemSize},(_,j)=>a.array[i*a.itemSize+j])]));
 const field=v=>{const p=new T.Vector3(...v.position).applyMatrix4(matrix);return p.y-center.y-size.y*(cut+.043*Math.sin(Math.atan2(p.z-center.z,p.x-center.x)*9)+.019*Math.sin(p.x*13));};
 const mix=(a,b,t)=>Object.fromEntries(attrs.map(([k])=>[k,a[k].map((v,j)=>v+(b[k][j]-v)*t)]));
 for(let i=0;i<ix.length;i+=3){
  const tri=[read(ix[i]),read(ix[i+1]),read(ix[i+2])],poly=[];
  for(let j=0;j<3;j++){const a=tri[j],b=tri[(j+1)%3],fa=field(a),fb=field(b);if(fa<=0)poly.push(a);if((fa<=0)!==(fb<=0))poly.push(mix(a,b,fa/(fa-fb)));}
  for(let j=1;j<poly.length-1;j++)for(const v of [poly[0],poly[j],poly[j+1]])for(const [k] of attrs)out[k].push(...v[k]);
 }
 const g=new T.BufferGeometry();for(const [k,a] of attrs)g.setAttribute(k,new T.Float32BufferAttribute(out[k],a.itemSize));g.userData={...source.userData};g.computeBoundingSphere();return g;
}
function fractureGeometry(geometry,matrix,bounds,stack=false){
 const g=geometry.clone(),pos=g.attributes.position,indices=g.index?Array.from(g.index.array):Array.from({length:pos.count},(_,i)=>i);
 const size=bounds.getSize(new T.Vector3()),c=bounds.getCenter(new T.Vector3()),v=new T.Vector3(),keep=[];
 for(let i=0;i<indices.length;i+=3){
  v.set(0,0,0);
  for(let j=0;j<3;j++)v.add(new T.Vector3().fromBufferAttribute(pos,indices[i+j]).applyMatrix4(matrix));
  v.multiplyScalar(1/3);
  // Torn upper-right sector: an open hole, with an irregular fractured edge.
  const x=(v.x-c.x)/Math.max(size.x,.1),y=(v.y-c.y)/Math.max(size.y,.1),z=(v.z-c.z)/Math.max(size.z,.1);
  if(stack){if(y>.13+.055*Math.sin(Math.atan2(z,x)*9)+.025*Math.sin(x*45))continue;}
  else if(x>.02+.07*Math.sin(y*33+z*19)&&y>-.22&&z>-.46)continue;
  keep.push(indices[i],indices[i+1],indices[i+2]);
 }
 g.setIndex(keep);g.computeBoundingSphere();return g;
}
export function prepareBuildingDamage(kind,model,extraParts){
 if(!BUILDING_KINDS.includes(kind))return;
 model.updateMatrixWorld(true);
 const entries=[],chosen=new Set(),specs=[...(profiles[kind]||[])];
 if(kind==='repair')specs.push(['Gantry crossbeam','z',.13,.035]);
 // Select recognizable service panels for buildings without a named primary rig.
 if(kind==='power'||kind==='repair'){
  const candidates=[];model.traverse(o=>{if(o.isMesh&&/panel|casing|hood|canopy|roof|crossbeam/i.test(o.name))candidates.push(o);});
  for(const o of candidates.slice(0,3))specs.push([o.name,'z',.2,.05]);
 }
 for(const [name,axis,angle,amplitude] of specs){
  const original=model.getObjectByName(name);if(!original||chosen.has(original))continue;chosen.add(original);
  const damaged=original.clone(true);damaged.name='Damaged '+name;
  const bounds=new T.Box3(),inv=original.matrixWorld.clone().invert();
  original.traverse(o=>{if(o.isMesh){o.geometry.computeBoundingBox();bounds.union(o.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)));}});
  if(bounds.isEmpty())continue;
  original.parent.add(damaged);damaged.updateMatrixWorld(true);
  const dinv=damaged.matrixWorld.clone().invert();
  let removed=0;
  damaged.traverse(o=>{if(!o.isMesh)return;const before=o.geometry.index?.count||o.geometry.attributes.position.count;
   const stack=/^Stack assembly/.test(name),cut=[-.10,.32,.06][Number(name.slice(-1))]??.13;
   if(stack&&o.material.userData.powerCore!=null){o.position.y-=bounds.getSize(new T.Vector3()).y*(.5-cut);return;}
   o.geometry=stack?fractureStackGeometry(o.geometry,dinv.clone().multiply(o.matrixWorld),bounds,cut):fractureGeometry(o.geometry,dinv.clone().multiply(o.matrixWorld),bounds);removed+=Math.max(0,before-(o.geometry.index?.count||o.geometry.attributes.position.count));
   o.material=o.material.clone();o.material.color?.multiplyScalar(.48);o.material.roughness=Math.max(.8,o.material.roughness||0);o.material.side=T.DoubleSide;
  });
  damaged.visible=false;
  // Keep variants separate through rigid/crowd batching, including a mesh root.
  extraParts.push(original,damaged);
  entries.push({original,damaged,axis,angle,amplitude,removed});
 }
 rigs.set(model,{entries,restore:[]});
}
export function resetBuildingDamage(model){
 const rig=rigs.get(model);if(!rig)return;
 for(const undo of rig.restore)undo();rig.restore=[];
 for(const e of rig.entries){e.original.visible=true;e.damaged.visible=false;}
}
export function applyBuildingDamage(model,u,time){
 const rig=rigs.get(model);if(!rig||!isRedDamage(u))return;
 const phase=time+((u.id||0)%17)*.31;
 for(let i=0;i<rig.entries.length;i++){
  const e=rig.entries[i],o=e.original,d=e.damaged;
  d.position.copy(o.position);d.quaternion.copy(o.quaternion);d.scale.copy(o.scale);
  d.rotation[e.axis]+=e.angle+Math.sin(phase*(1.5+i*.31)+i)*e.amplitude+Math.sin(phase*3.7+i)*e.amplitude*.16;
  o.visible=false;d.visible=true;
 }
 const turn=(name,axis,value)=>{const n=model.getObjectByName(name);if(!n)return;const old=n.rotation[axis];rig.restore.push(()=>n.rotation[axis]=old);n.rotation[axis]=value;};
 if(u.kind==='radar')turn('Radar azimuth bearing','y',.3+Math.sin(phase*.8)*.065);
 if(u.kind==='hq')turn('BoomHinge','z',.035+Math.sin(phase*1.7)*.025);
 model.updateMatrixWorld(true);
}
export function damagedLightPower(u,time){
 if(!isRedDamage(u))return 1;
 const phase=time+((u.id||0)%13)*.37;
 const pulse=Math.sin(phase*21)+Math.sin(phase*37.1)*.6+Math.sin(phase*4.2)*.8;
 return pulse>.7?.85:pulse>.25?.22:.012;
}
export function damageDiagnostics(model){
 return (rigs.get(model)?.entries||[]).map(e=>({part:e.original.name,visible:e.damaged.visible,removedIndices:e.removed,rotation:e.damaged.rotation.toArray().slice(0,3)}));
}
