import * as T from 'three';
// Hull-local metres, resolved against world up: imported joints retain their
// authoring axes, so a hard-coded local Y offset can detach the crane sideways.
export const CRANE_CLEARANCE=2.1;
const rigs=new WeakMap(),up=new T.Vector3(0,1,0);
const localUp=parent=>up.clone().transformDirection(parent.matrixWorld.clone().invert());
export function prepareCraneClearance(model){
 const head=model.getObjectByName('CraneHead');if(!head)return;
 const collar=new T.Mesh(new T.CylinderGeometry(.57,.65,1,20),new T.MeshStandardMaterial({color:0x77838d,metalness:.8,roughness:.35}));
 collar.name='Crane clearance telescopic collar';head.parent.add(collar);
 rigs.set(model,{head,collar});
}
export function resetCraneClearance(model){const rig=rigs.get(model);if(rig?.restore){for(const [node,position] of rig.restore)node.position.copy(position);rig.restore=null;}}
export function applyCraneClearance(model,progress){
 const rig=rigs.get(model);if(!rig)return;
 model.updateMatrixWorld(true);
 const lift=CRANE_CLEARANCE*Math.max(0,Math.min(1,(progress-.7)/.3));
 const {head,collar}=rig,axis=localUp(head.parent);
 rig.restore=[[head,head.position.clone()]];
 collar.position.copy(head.position).addScaledVector(axis,lift/2);
 collar.quaternion.setFromUnitVectors(up,axis);collar.scale.y=Math.max(.001,lift);collar.visible=lift>.001;
 head.position.addScaledVector(axis,lift);
 for(let i=1;i<4;i++){const cable=model.getObjectByName('WorkCable_'+i);if(cable){rig.restore.push([cable,cable.position.clone()]);cable.position.addScaledVector(localUp(cable.parent),-lift/3);}}
}
export function craneClearanceBounds(model){
 const boom=new T.Box3(),roof=new T.Box3();
 for(const name of ['BoomHinge','BoomExtension']){
  const n=model.getObjectByName(name);for(const mesh of n?.children||[])if(mesh.isMesh&&mesh.visible)boom.expandByObject(mesh);
 }
 model.traverse(n=>{if(/^VaultPetal_/.test(n.name))for(const mesh of n.children)if(mesh.isMesh&&mesh.visible)roof.expandByObject(mesh);});
 return {boomBottom:boom.min.y,roofTop:roof.max.y,gap:boom.min.y-roof.max.y};
}
