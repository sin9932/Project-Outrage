import * as THREE from 'three';

// Render-only engineer. Foot plane y=0, +Z forward; no weapon or gameplay state.
export const ENGINEER_ART=Object.freeze({scale:20,renderSpan:8});
export function createEngineer(){
 const model=new THREE.Group(),hull=new THREE.Group();model.add(hull);hull.scale.setScalar(1.18);
 const mat=(name,color,roughness=.8)=>{const m=new THREE.MeshStandardMaterial({color,roughness,metalness:.08});m.name=name;return m;};
 const suit=mat('Engineer | grey workwear',0x98a3a7),dark=mat('Engineer | fabric folds',0x38434b);
 const boots=mat('Engineer | rubber boots',0x202428),skin=mat('Engineer | face',0xac8666),helmet=mat('Engineer | hardhat',0xe3b63d,.65);
 const team=mat('TeamColor | toolbox',0xffffff,.64),steel=mat('Engineer | tool metal',0xb2bcc0,.58);
 const box=(p,n,x,y,z,w,h,d,m)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.name=n;o.position.set(x,y,z);p.add(o);return o;};
 const sphere=(p,n,x,y,z,w,h,d,m)=>{const o=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),m);o.name=n;o.position.set(x,y,z);o.scale.set(w,h,d);p.add(o);return o;};
 const joint=(p,n,x,y,z)=>{const o=new THREE.Group();o.name=n;o.position.set(x,y,z);p.add(o);return o;};
 const torso=joint(hull,'EngineerTorso',0,1.46,0);
 sphere(torso,'Jacket',0,.45,0,.40,.52,.24,suit);
 box(torso,'Vest front',0,.42,.23,.58,.64,.045,dark);
 for(const x of [-.21,.21]){
  box(torso,'Reflective strap',x,.47,.262,.045,.64,.025,steel);
  box(torso,'Jacket pocket',x,.19,.27,.18,.18,.06,suit);
 }
 box(torso,'Belt',0,.02,.03,.66,.13,.46,boots);
 sphere(torso,'Neck',0,.98,0,.115,.13,.105,skin);
 sphere(torso,'Head',0,1.18,.025,.22,.27,.205,skin);
 sphere(torso,'Helmet shell',0,1.37,0,.29,.19,.27,helmet);
 box(torso,'Helmet brim',0,1.30,.04,.65,.065,.58,helmet);
 box(torso,'Helmet ridge',0,1.51,-.005,.07,.08,.38,helmet);
 box(torso,'Visor shade',0,1.26,.205,.31,.055,.055,dark);
 const legs=[],arms=[];
 for(const x of [-.19,.19]){
  const leg=joint(hull,'EngineerLeg'+x,x,1.45,0);legs.push(leg);
  sphere(leg,'Trouser thigh',0,-.32,0,.16,.37,.17,suit);
  box(leg,'Knee pad',0,-.66,.13,.25,.25,.1,dark);
  sphere(leg,'Trouser shin',0,-.94,-.02,.135,.30,.14,suit);
  box(leg,'Work boot',0,-1.31,.06,.30,.24,.49,boots);
  box(leg,'Boot toe',0,-1.24,.23,.28,.12,.15,dark);
  const arm=joint(torso,'EngineerArm'+x,Math.sign(x)*.43,.75,0);arms.push(arm);arm.rotation.z=Math.sign(x)*.10;
  sphere(arm,'Sleeve upper',0,-.22,0,.14,.28,.14,suit);
  sphere(arm,'Sleeve forearm',0,-.61,.035,.115,.23,.12,suit);
  box(arm,'Cuff',0,-.79,.035,.23,.095,.23,dark);
  sphere(arm,'Glove',0,-.88,.04,.12,.13,.11,steel);
 }
 const bag=joint(arms[1],'EngineerToolbox',.03,-1.14,.025);
 box(bag,'Toolbox body',.06,-.12,0,.28,.42,.63,team);
 box(bag,'Toolbox lid',.06,.1,0,.31,.07,.66,dark);
 for(const z of [-.21,.21])box(bag,'Toolbox clasp',.212,.04,z,.025,.12,.065,steel);
 box(bag,'Toolbox handle',.06,.19,0,.065,.16,.22,boots);
 box(torso,'Rear pouch',0,.2,-.30,.44,.43,.17,dark);
 return {model,hull,legs,arms,materials:[team]};
}

export function poseEngineer(asset,u,time,cache,motion){
 let prev=cache.get(u.id);
 if(!prev||prev.unit!==u)prev={unit:u,x:u.x,y:u.y,phase:0};
 const distance=Math.hypot(u.x-prev.x,u.y-prev.y),moving=distance>.001&&distance<200;
 if(moving)prev.phase+=distance/12;
 const swing=moving?Math.sin(prev.phase)*.52:0;
 asset.legs[0].rotation.x=swing;asset.legs[1].rotation.x=-swing;
 asset.arms[0].rotation.x=-swing*.7;asset.arms[1].rotation.x=swing*.2;
 asset.model.rotation.y=Math.PI/2-motion.fromDir(u.faceDir??u.dir??6);
 prev.x=u.x;prev.y=u.y;prev.seen=time;cache.set(u.id,prev);asset.model.updateMatrixWorld(true);
}
