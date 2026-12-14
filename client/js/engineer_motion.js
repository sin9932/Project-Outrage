import * as T from 'three';
// Motion-only rig contract: metres in hull space, +Y up, +Z forward, radians.
// Reference is choreography only: RA2 Engineer 252-frame GIF, 100 ms/key.
// No reference pixels are loaded or sampled by the runtime.
export const MOTION=Object.freeze({runSeconds:.32,crawlSeconds:.6,idleSeconds:1.5,deathSeconds:1.5,downSeconds:.24,upSeconds:.42});
const rad=d=>d*Math.PI/180,clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>Array.isArray(a)?a.map((x,i)=>mix(x,b[i],t)):a+(b-a)*t;
export function sample(keys,f,loop=false){const v=loop?((f%1)+1)%1*keys.length:clamp(f)*(keys.length-1),i=Math.floor(v);return mix(keys[i],keys[loop?(i+1)%keys.length:Math.min(i+1,keys.length-1)],v-i);}
export function engineerClip(u,time,state){
 const {prev,posture,move,phase}=state;
 if(u._engineerDeath!=null)return {name:'die',f:(time-u._engineerDeath)/MOTION.deathSeconds,loop:false};
 if(posture.state==='down')return {name:'down',f:(time-u.proneAt)/MOTION.downSeconds,loop:false};
 if(posture.state==='up')return {name:'up',f:(time-u.proneUntil)/MOTION.upSeconds,loop:false};
 if(posture.blend>.5)return {name:move?'crawl':'prone',f:phase/(Math.PI*2),loop:!!move};
 if(move)return {name:'run',f:phase/(Math.PI*2),loop:true};
 const idle=time-prev.idleSince,local=(idle-7)%10;
 if(idle>=7&&local<MOTION.idleSeconds)return {name:Math.floor((idle-7)/10)%2?'idle2':'idle1',f:local/MOTION.idleSeconds,loop:false};
 return {name:'ready',f:time/2,loop:true};
}
// Two-bone IK in hull coordinates. Pole is a bend direction, not a knee position.
// Feet and elbows can stay grounded without moving simulation coordinates.
const down=new T.Vector3(0,-1,0);
function aim(hull,bone,target){hull.updateMatrixWorld(true);const p=bone.parent.worldToLocal(hull.localToWorld(target.clone())).sub(bone.position).normalize();bone.quaternion.setFromUnitVectors(down,p);}
function ik(hull,root,hinge,end,target,pole,a,b){
 hull.updateMatrixWorld(true);const start=hull.worldToLocal(root.getWorldPosition(new T.Vector3())),v=target.clone().sub(start),d=Math.max(.001,Math.min(a+b-.001,v.length())),axis=v.normalize();
 const bend=pole.clone().addScaledVector(axis,-pole.dot(axis)).normalize(),along=(a*a+d*d-b*b)/(2*d),height=Math.sqrt(Math.max(0,a*a-along*along));
 const base=start.clone().addScaledVector(axis,along);
 // Select the nearest bend on the IK circle that keeps clothing above ground.
 if(base.y+bend.y*height<.09&&height>1e-6){
  const up=new T.Vector3(0,1,0).addScaledVector(axis,-axis.y).normalize();
  const lateral=bend.clone().addScaledVector(up,-bend.dot(up));
  if(lateral.lengthSq()<1e-8)lateral.crossVectors(axis,up);lateral.normalize();
  const c=Math.max(-1,Math.min(1,(.09-base.y)/Math.max(1e-6,height*up.y)));
  bend.copy(up).multiplyScalar(c).addScaledVector(lateral,Math.sqrt(1-c*c));
 }
 const mid=base.addScaledVector(bend,height),tip=start.clone().addScaledVector(axis,d);
 aim(hull,root,mid);aim(hull,hinge,tip);return tip;
}
export function leg(asset,i,xyz,pole=[0,0,1]){const r=asset.rig;ik(asset.hull,r.legs[i],r.knees[i],r.feet[i],new T.Vector3(...xyz),new T.Vector3(...pole),.61,.57);}
export function arm(asset,i,xyz,pole){const r=asset.rig;return ik(asset.hull,r.arms[i],r.elbows[i],r.hands[i],new T.Vector3(...xyz),new T.Vector3(...pole),...(r.armLengths||[.37,.333]));}
export function levelFoot(asset,i){asset.model.updateMatrixWorld(true);const q=asset.hull.getWorldQuaternion(new T.Quaternion());asset.rig.feet[i].quaternion.copy(asset.rig.feet[i].parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));}
function worldCase(asset,pos,angles){const r=asset.rig;asset.model.updateMatrixWorld(true);const matrix=asset.hull.matrixWorld.clone().multiply(new T.Matrix4().compose(new T.Vector3(...pos),new T.Quaternion().setFromEuler(new T.Euler(...angles)),new T.Vector3(1,1,1)));r.bag.parent.matrixWorld.clone().invert().multiply(matrix).decompose(r.bag.position,r.bag.quaternion,r.bag.scale);}
// E-facing run reference 44..49. Each row: pelvis Y, lean, left/right ankle YZ,
// left/right shoulder flexion, left/right elbow flexion. Contact/passing/flight.
const RUN=[
 [1.18,22,[.105,.52],[.45,-.42],-48,35,-90,-18],
 [1.11,23,[.105,.10],[.68,-.30],-20,40,-98,-15],
 [1.19,21,[.16,-.35],[.43,.20],25,8,-88,-18],
 [1.30,20,[.35,-.47],[.17,.51],42,-36,-72,-22],
 [1.18,22,[.45,-.42],[.105,.52],45,-46,-65,-26],
 [1.11,23,[.68,-.30],[.105,.10],18,-40,-65,-28],
 [1.19,21,[.43,.20],[.16,-.35],-27,-8,-77,-24],
 [1.30,20,[.17,.51],[.35,-.47],-46,29,-87,-20]
];
// Periodic Catmull-Rom removes the linear key velocity corners and wrap seam.
function sampleRun(f){
 const v=((f%1)+1)%1*RUN.length,i=Math.floor(v),t=v-i;
 const blend=(a,b,c,d)=>Array.isArray(b)?b.map((_,j)=>blend(a[j],b[j],c[j],d[j])):.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
 const k=blend(RUN[(i+7)%8],RUN[i],RUN[(i+1)%8],RUN[(i+2)%8]);k[2][0]=Math.max(.105,k[2][0]);k[3][0]=Math.max(.105,k[3][0]);return k;
}
// Crawl reference 122..127: low pelvis, alternating lateral knee recovery,
// reach -> plant -> pull -> chest recoil. Pelvis never rises onto all fours.
// row: pelvis Y, torso global pitch, left/right foot XZ, left/right wrist YZ.
const CRAWL=[
 [.22,84,[-.42,-.56],[.17,-1.07],[.11,1.27],[.12,1.07]],
 [.20,87,[-.22,-1.05],[.38,-.65],[.11,1.43],[.12,1.24]],
 [.22,80,[-.17,-1.08],[.47,-.52],[.11,1.16],[.12,1.40]],
 [.26,63,[-.19,-1.00],[.36,-.70],[.10,.86],[.12,1.31]],
 [.23,74,[-.37,-.69],[.22,-1.04],[.11,1.05],[.12,1.11]],
 [.20,87,[-.46,-.51],[.17,-1.08],[.11,1.32],[.12,1.04]]
];
// Death reference 134..148, one keyed pose per source frame. Frame 139 is
// the loss of balance; 140..144 carry the fall, 145..148 hold the corpse.
// Y,Z,pelvis pitch,torso pitch,head pitch, left/right hip,knee,arm,elbow.
const DIE=[
 [1.27,0,0,0,0,0,0,4,4,-12,-50,-20,-15],
 [1.27,0,-3,-3,-4,-2,2,6,7,-37,-60,-65,-18],
 [1.29,-.02,-6,-4,-5,-3,3,7,8,-57,-72,-85,-18],
 [1.28,-.03,-8,-6,-6,-3,2,9,10,-75,-88,-90,-20],
 [1.24,-.06,-12,-8,-8,-8,-5,18,20,-90,-92,-87,-25],
 [.91,-.16,-37,-7,-9,-38,-29,72,60,-110,-126,-75,-23],
 [.59,-.34,-61,-8,-6,-44,-22,105,85,-106,-160,-65,-12],
 [.43,-.49,-68,-10,-4,-39,-15,98,72,-85,-168,-54,-10],
 [.34,-.60,-76,-7,2,-31,-9,78,48,-66,-145,-39,-14],
 [.26,-.72,-82,-4,5,-23,-5,56,28,-43,-112,-28,-18],
 [.19,-.80,-88,0,7,-17,-3,36,16,-23,-71,-21,-20],
 [.19,-.84,-89,1,5,-16,-3,32,13,4,-20,-17,-23],
 [.20,-.85,-88,0,4,-16,-3,32,13,8,-8,-17,-23],
 [.19,-.85,-89,0,4,-16,-3,32,13,8,-8,-17,-23],
 [.19,-.85,-89,0,4,-16,-3,32,13,8,-8,-17,-23]
];
// Detached case travels behind the corpse on the ground plane, not hovering.
const CASE=[[.68,2.00,.25],[.49,2.22,-.1],[.30,2.45,-.38],[.11,2.31,-.74],[-.08,2.04,-1.10],[-.27,1.72,-1.48],[-.46,1.18,-1.85],[-.65,.38,-2.16],[-.85,.09,-2.28],[-.85,.09,-2.28],[-.85,.09,-2.28]];
function crawl(asset,f,moving=true){
 const r=asset.rig,k=sample(CRAWL,moving?f:0,true);r.pelvis.position.set(0,k[0],-.10);r.pelvis.rotation.set(Math.PI/2,0,moving?.045*Math.sin(f*Math.PI*2):0);r.torso.rotation.x=rad(k[1]-90);r.head.rotation.x=rad(-38);
 for(let i=0;i<2;i++){const s=i?1:-1,foot=k[2+i],hand=k[4+i];leg(asset,i,[foot[0],.105,foot[1]],[s,.05,.1]);r.feet[i].rotation.set(rad(85),0,0);arm(asset,i,[s*.36,hand[0],hand[1]],[s,-1,-.2]);}
 // Briefcase stays in the right palm; its bottom skims the ground.
 const grip=r.hands[1].getWorldPosition(new T.Vector3());asset.hull.worldToLocal(grip);worldCase(asset,[grip.x,.09,grip.z+.1],[0,0,Math.PI/2]);
}

export function applyEngineerClip(asset,clip){
 const r=asset.rig,{name,f}=clip;
 for(const n of [r.pelvis,r.torso,r.head,...r.legs,...r.knees,...r.feet,...r.arms,...r.elbows,...r.hands,r.bag])n.rotation.set(0,0,0);
 r.torso.scale.set(1,1,1);r.pelvis.position.set(0,1.27,0);r.bag.position.set(.025,-.185,0);r.bag.scale.set(1,1,1);
 r.arms[0].rotation.z=-.07;r.arms[1].rotation.z=.10;r.elbows[0].rotation.x=-.12;r.elbows[1].rotation.x=-.08;
 if(name==='run'){
  const k=sampleRun(f);r.pelvis.position.y=k[0];r.torso.rotation.x=rad(k[1]);r.head.rotation.x=rad(-8);
  for(let i=0;i<2;i++){leg(asset,i,[(i?1:-1)*.155,...k[2+i]]);r.feet[i].rotation.x=-r.legs[i].rotation.x-r.knees[i].rotation.x;r.arms[i].rotation.x=rad(k[4+i]);r.elbows[i].rotation.x=rad(k[6+i]);}
  r.bag.rotation.x=-(r.torso.rotation.x+r.arms[1].rotation.x+r.elbows[1].rotation.x)*.65;
 }else if(name==='crawl'||name==='prone'){crawl(asset,f,name==='crawl');}
 else if(name==='down'||name==='up'){
  const t=name==='down'?clamp(f):1-clamp(f),k=sample([[1.27,0,0,0],[.88,-.02,24,12],[.46,-.08,65,7],[.22,-.10,90,-6]],t);
  r.pelvis.position.set(0,k[0],k[1]);r.pelvis.rotation.x=rad(k[2]);r.torso.rotation.x=rad(k[3]);r.head.rotation.x=rad(-38)*t;
  for(let i=0;i<2;i++){
   const side=i?1:-1,foot=sample([[side*.155,.105,0],[side*.20,.105,-.20],[side*.30,.105,-.52],i?[.17,.105,-1.07]:[-.42,.105,-.56]],t);
   leg(asset,i,foot,[side*t,.05,1-t]);levelFoot(asset,i);
   const hand=sample([[side*.36,1.27,.02],[side*.40,.62,.44],[side*.36,.12,.81],[side*.36,.11,i?1.07:1.27]],t);arm(asset,i,hand,[side,-1,-.2]);
  }
  asset.model.updateMatrixWorld(true);const grip=asset.hull.worldToLocal(r.hands[1].getWorldPosition(new T.Vector3()));
  worldCase(asset,[grip.x,Math.max(.09,grip.y-.185),grip.z+.1*t],[0,0,Math.PI/2*t]);
 }else if(name==='die'){
  const k=sample(DIE,f);r.pelvis.position.set(0,k[0],k[1]);r.pelvis.rotation.x=rad(k[2]);r.torso.rotation.x=rad(k[3]);r.head.rotation.x=rad(k[4]);
  for(let i=0;i<2;i++){r.legs[i].rotation.set(rad(k[5+i]),0,(i?1:-1)*.16*clamp(f*2));r.knees[i].rotation.x=rad(k[7+i]);r.arms[i].rotation.set(rad(k[9+i]),0,(i?1:-1)*((i?.72:.2)+.2*clamp(f*2)));r.elbows[i].rotation.x=rad(k[11+i]);r.feet[i].rotation.x=-.18;}
  for(let i=0;i<2;i++){const t=clamp((f*14-5)/6),side=i?1:-1;leg(asset,i,[side*(.155+.17*t),.105,(i?.30:.05)*t],[side*.18,1,.5]);levelFoot(asset,i);}
  if(f*14>9){const t=clamp((f*14-9)/3);for(let i=0;i<2;i++){asset.model.updateMatrixWorld(true);const start=asset.hull.worldToLocal(r.hands[i].getWorldPosition(new T.Vector3())),goal=new T.Vector3((i?1:-1)*.72,.12,-1.30);arm(asset,i,start.lerp(goal,t).toArray(),[(i?1:-1),1,.1]);}}
  const key=clamp(f)*14;if(key>=4){const flight=(key-4)/10;worldCase(asset,sample(CASE,flight),[0,rad(200)*Math.min(1,flight*1.25),Math.PI/2*Math.min(1,flight*2)+Math.sin(Math.PI*Math.min(1,flight*1.25))*1.4]);}
 }else if(name==='idle1'){
  // Reference 56..70: dip, lift free hand, signal overhead, lower and dip.
  const k=sample([[0,0,0],[.18,-25,-45],[.25,-35,-65],[.12,-80,-65],[0,-150,-25],[0,-170,-10],[0,-174,-8],[0,-173,-12],[0,-171,-10],[0,-174,-8],[0,-171,-12],[0,-166,-14],[.10,-105,-45],[.23,-40,-55],[0,0,0]],f);
  r.pelvis.position.y-=k[0];r.torso.rotation.x=k[0]*.8;r.arms[0].rotation.set(rad(k[1]),0,-.15);r.elbows[0].rotation.x=rad(k[2]);for(let i=0;i<2;i++)leg(asset,i,[(i?1:-1)*.155,.10,0]);
 }else if(name==='idle2'){
  // Reference 71..85: bring case to chest, inspect it with the free hand, lower.
  const lift=sample([0,.25,.55,.85,1,1,1,.98,1,.98,1,.98,.8,.45,0],f);
  r.head.rotation.x=rad(25)*lift;
  asset.model.updateMatrixWorld(true);const rest=r.bag.getWorldPosition(new T.Vector3());asset.hull.worldToLocal(rest);
  const pos=rest.lerp(new T.Vector3(.06,1.67,.55),lift);
  for(let i=0;i<2;i++){asset.model.updateMatrixWorld(true);const start=asset.hull.worldToLocal(r.hands[i].getWorldPosition(new T.Vector3())),goal=new T.Vector3(i?.09:-.20,i?1.84:1.62,i?.55:.61);arm(asset,i,start.lerp(goal,lift).toArray(),[(i?1:-1),-.3,-1]);}
  worldCase(asset,pos.toArray(),[0,Math.PI/2*lift,0]);
 }
 asset.model.userData.sequence=name;asset.model.userData.phase=f*Math.PI*2;asset.model.updateMatrixWorld(true);
}
