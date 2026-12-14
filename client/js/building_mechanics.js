import * as T from 'three';
import {isBuildingDamaged,damagedLightPower} from './building_damage.js?v=13-hud1';
const rigs=new WeakMap();
// Extract authored fan blades before rigid batching. All contracts are Y-up metres.
function splitRotor(parent,center,radius,extraParts){
 parent.updateWorldMatrix(true,true);
 const pivot=new T.Group();pivot.name='Vent rotor';pivot.position.copy(center);pivot.userData.rotorAxis='y';parent.add(pivot);pivot.updateWorldMatrix(true,false);
 const inv=parent.matrixWorld.clone().invert(),pinv=pivot.matrixWorld.clone().invert(),v=new T.Vector3(),pieces=[];
 parent.traverse(o=>{if(o.isMesh&&!Array.isArray(o.material)&&o.parent!==pivot)pieces.push(o);});
 for(const o of pieces){
  const geometry=o.geometry,pos=geometry.attributes.position,ix=geometry.index?Array.from(geometry.index.array):Array.from({length:pos.count},(_,i)=>i),inside=[],outside=[],matrix=inv.clone().multiply(o.matrixWorld);
  for(let i=0;i<ix.length;i+=3){v.set(0,0,0);for(let j=0;j<3;j++)v.add(new T.Vector3().fromBufferAttribute(pos,ix[i+j]).applyMatrix4(matrix));v.multiplyScalar(1/3);
   const hit=Math.hypot(v.x-center.x,v.z-center.z)<radius&&Math.abs(v.y-center.y)<.047;
   (hit?inside:outside).push(ix[i],ix[i+1],ix[i+2]);
  }
  if(!inside.length)continue;
  const keep=geometry.clone();keep.setIndex(outside);keep.clearGroups();o.geometry=keep;
  const moving=geometry.clone();moving.setIndex(inside);moving.clearGroups();moving.applyMatrix4(pinv.clone().multiply(o.matrixWorld));
  const m=new T.Mesh(moving,o.material);m.name='Rotating extracted fan blades';pivot.add(m);
 }
 if(!pivot.children.length){pivot.removeFromParent();return null;}
 extraParts.push(pivot);return pivot;
}
export function prepareBuildingMechanics(kind,model,extraParts){
 const rotors=[];
 model.traverse(o=>{if(o.userData.rotorAxis){rotors.push(o);extraParts.push(o);}});
 if(kind==='factory'){
  const p=model.getObjectByName('Equipment');
  if(p)for(const x of [-4.7,4.8]){const r=splitRotor(p,new T.Vector3(x,3,7.12),.65,extraParts);if(r)rotors.push(r);}
 }
 if(kind==='hq'||kind==='mcv')for(let i=0;i<2;i++){
  const p=model.getObjectByName('UtilityPlant_'+i);
  if(p){const r=splitRotor(p,new T.Vector3(0,2.71,0),.88,extraParts);if(r)rotors.push(r);}
 }
 const record=rotors.map((node,i)=>({node,base:node.rotation.y,speed:3.4+i*.29}));
 rigs.set(model,record);
}
export function poseBuildingMechanics(model,u,time,power=1){
 const damaged=isBuildingDamaged(u),running=power>.2&&u.alive&&!u._industrialSelling;
 for(const [i,r] of (rigs.get(model)||[]).entries()){
  r.node.rotation.y=r.base+(!running?0:damaged?(i%2===0?.10*Math.sin(time*9+i):time*.53+.1*Math.sin(time*7)):time*r.speed);
  r.node.rotation.x=running&&damaged?.022*Math.sin(time*11+i):0;
 }
}
export const hasMovingMechanics=model=>(rigs.get(model)?.length||0)>0;
export const mechanicsDiagnostics=model=>(rigs.get(model)||[]).map(r=>({name:r.node.name,angle:r.node.rotation.y,meshes:r.node.children.filter(n=>n.isMesh).length}));
export function generationLightPower(u,time,index=0){
 const t=time+index*.61+(u.id||0)*.017;
 return isBuildingDamaged(u)?damagedLightPower(u,t)*(.65+.35*Math.sin(t*11)**2):.62+.22*Math.sin(t*3.8)+.13*Math.sin(t*7.6+index);
}
