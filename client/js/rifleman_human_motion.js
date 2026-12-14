import * as T from 'three';
export const HUMAN_GRIPS=Object.freeze([[-.065,-.235,-.20],[.015,-.055,.10]]);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion(),clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);},TAU=Math.PI*2;
const delta=(x=0,y=0,z=0)=>Q().setFromEuler(new T.Euler(x,y,z,'YXZ'));
const position=(a,o)=>a.hull.worldToLocal(o.getWorldPosition(V()));
function worldQ(a,o,q){a.model.updateMatrixWorld(true);o.quaternion.copy(o.parent.getWorldQuaternion(Q()).invert().multiply(a.hull.getWorldQuaternion(Q())).multiply(q));}
function worldP(a,o,p){a.model.updateMatrixWorld(true);o.position.copy(o.parent.worldToLocal(a.hull.localToWorld(p.clone())));}
function boneDelta(a,key,q){worldQ(a,a.rig.bones.get(key),q.clone().multiply(a.rest.get(key).worldQ));}
function frame(y,z){y=y.clone().normalize();z=z.clone().addScaledVector(y,-y.dot(z)).normalize();const x=y.clone().cross(z).normalize();z=x.clone().cross(y).normalize();return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));}
function aim(a,b,target,z,restPlane){const bind=a.bind.get(b),rotation=frame(target.clone().sub(position(a,b)),z).multiply(frame(bind.direction,restPlane).invert()).multiply(bind.worldQ);worldQ(a,b,rotation);}
function ik(a,root,hinge,tip,target,pole,lengths,floor=.105){
 a.model.updateMatrixWorld(true);const start=position(a,root),axis=target.clone().sub(start),raw=axis.length(),d=Math.min(lengths[0]+lengths[1]-.0005,Math.max(.001,raw));axis.normalize();
 const along=(lengths[0]**2+d*d-lengths[1]**2)/(2*d),height=Math.sqrt(Math.max(0,lengths[0]**2-along*along)),bend=pole.clone().addScaledVector(axis,-pole.dot(axis)).normalize();
 const base=start.clone().addScaledVector(axis,along);if(base.y+bend.y*height<floor&&height>1e-6){const up=V(0,1,0).addScaledVector(axis,-axis.y).normalize(),lateral=bend.clone().addScaledVector(up,-bend.dot(up)).normalize();const c=Math.max(-1,Math.min(1,(floor-base.y)/Math.max(1e-6,height*up.y)));bend.copy(up).multiplyScalar(c).addScaledVector(lateral,Math.sqrt(1-c*c));}
 const mid=base.addScaledVector(bend,height),end=start.clone().addScaledVector(axis,d),normal=axis.clone().cross(bend).normalize();
 const restPlane=a.limbPlanes.get(root);aim(a,root,mid,normal,restPlane);aim(a,hinge,end,normal,restPlane);a.model.updateMatrixWorld(true);return raw-d;
}
function leg(a,i,p,prone=0){const r=a.rig;ik(a,r.legs[i],r.knees[i],r.feet[i],p,V((i?1:-1)*prone,.15-.9*prone,1-prone),r.legLengths[i],.145);}
function handOrientation(a,q,i){return q.clone().multiply(i?frame(V(0,0,1),V(0,-1,0)):frame(V(0,1,.45),V(-1,0,0))).multiply(a.handCorrection[i]);}
function fingers(a,i,grip){const side=i?'L':'R';for(let d=1;d<=5;d++)for(let s=1;s<=3;s++){const key='Finger'+d+'_'+s+'.'+side,o=a.rig.bones.get(key),rest=a.rest.get(key);o.quaternion.copy(rest.quaternion);const angle=d===1?[.55,.80,.45][s-1]:(d===2&&i===0?[.30,.65,.50][s-1]:[.65,1.05,.65][s-1]);o.quaternion.multiply(delta(-angle*grip));}}
function grips(a,prone=false){const r=a.rig,gunQ=a.hull.getWorldQuaternion(Q()).invert().multiply(r.weapon.getWorldQuaternion(Q()));for(let i=0;i<2;i++){const p=a.hull.worldToLocal(r.weapon.localToWorld(V(...HUMAN_GRIPS[i])));ik(a,r.arms[i],r.elbows[i],r.hands[i],p,prone?V(i?.30:-.35,-1,-.15):V(i?.35:-.45,-1,-.15),r.armLengths[i]);worldQ(a,r.hands[i],handOrientation(a,gunQ,i));fingers(a,i,1);}}
function gun(a,p,q){worldP(a,a.rig.weapon,p);worldQ(a,a.rig.weapon,q);a.rig.weapon.scale.setScalar(a.contract.gunScale);a.model.updateMatrixWorld(true);}
function shoulderGun(a,f,prone){
 const r=a.rig,marker=a.shoulderSocket.clone(),pulse=Math.exp(-((f*3%1+1)%1)*13)*.008;
 const p=a.hull.worldToLocal(r.torso.localToWorld(marker));p.z-=pulse;if(prone){p.y+=.13;p.z+=.025;}const q=delta(-pulse*.25,0,0),offset=V(0,-.032,-.54).multiplyScalar(a.contract.gunScale).applyQuaternion(q);gun(a,p.sub(offset),q);
}
export function initializeHumanRig(a){
 a.model.updateMatrixWorld(true);a.rest=new Map();for(const[k,o]of a.rig.bones)a.rest.set(k,{position:o.position.clone(),quaternion:o.quaternion.clone(),worldQ:a.hull.getWorldQuaternion(Q()).invert().multiply(o.getWorldQuaternion(Q()))});
 const c=a.contract.bones,dist=(a,b)=>V(...a).distanceTo(V(...b));a.rig.armLengths=['R','L'].map(s=>[dist(c['UpperArm.'+s].head,c['Forearm.'+s].head),dist(c['Forearm.'+s].head,c['Hand.'+s].head)]);a.rig.legLengths=['R','L'].map(s=>[dist(c['Thigh.'+s].head,c['Calf.'+s].head),dist(c['Calf.'+s].head,c['Foot.'+s].head)]);
 a.bind=new Map();for(const[k,o]of a.rig.bones)a.bind.set(o,{direction:V(...c[k].tail).sub(V(...c[k].head)).normalize(),worldQ:a.rest.get(k).worldQ});a.limbPlanes=new Map();for(const keys of [['arms','elbows','hands'],['legs','knees','feet']])for(let i=0;i<2;i++){const start=position(a,a.rig[keys[0]][i]),mid=position(a,a.rig[keys[1]][i]),end=position(a,a.rig[keys[2]][i]);a.limbPlanes.set(a.rig[keys[0]][i],end.sub(start).cross(mid.sub(start)).normalize());}
 a.handCorrection=['R','L'].map((side,i)=>{const w=V(...c['Hand.'+side].head),long=V(...c['Finger3_1.'+side].head).sub(w),u=V(...c['Finger2_1.'+side].head).sub(w),v=V(...c['Finger5_1.'+side].head).sub(w),dorsal=u.cross(v).normalize().multiplyScalar(i?1:-1);return frame(long,dorsal).invert().multiply(a.rest.get('Hand.'+side).worldQ);});
 a.shoulderSocket=a.rig.torso.worldToLocal(a.hull.localToWorld(V(-.175,2.19,.245)));
}

function body(a,low,f,crawl=false){
 const r=a.rig,phase=f*TAU;worldP(a,r.pelvis,V(0,low?.435+(crawl?.022*Math.sin(phase*2):0):1.32,low?-.12:0));boneDelta(a,'Pelvis',delta(low?Math.PI/2:0,0,0));
 boneDelta(a,'Spine',delta(low?1.40:.04,low?-.22:0,0));boneDelta(a,'Chest',delta(low?1.16:.07,low?-.36:0,0));
 for(let i=0;i<3;i++)boneDelta(a,['Neck','NeckMid','NeckTop'][i],delta(low?[.90,.58,.28][i]:0,low?-.15:0,0));boneDelta(a,'Head',delta(low?.05:-.04,0,0));
 for(let i=0;i<2;i++){const side=i?1:-1;leg(a,i,low?V(side*(i?.37:.29),.145,i?-1.16:-1.29):V(side*.185,.108,i?.055:-.065),low?1:0);boneDelta(a,'Foot.'+(i?'L':'R'),delta(low?Math.PI-.12:0,side*(low?.18:.025),0));}
}
function relaxedHand(a,i,amount=.12){a.model.updateMatrixWorld(true);const q=a.hull.getWorldQuaternion(Q()).invert().multiply(a.rig.elbows[i].getWorldQuaternion(Q()));q.multiply(a.rest.get('Forearm.'+(i?'L':'R')).worldQ.clone().invert()).multiply(a.rest.get('Hand.'+(i?'L':'R')).worldQ);worldQ(a,a.rig.hands[i],q);fingers(a,i,amount);}
function crawl(a,f){
 const r=a.rig,p=f*TAU;body(a,true,f,true);const sidePhase=Math.sin(p),leftLift=Math.max(0,Math.cos(p));boneDelta(a,'Chest',delta(1.19,-.28,.035*Math.sin(p)));
 for(let i=0;i<2;i++){const side=i?1:-1,s=Math.sin(p+i*Math.PI);leg(a,i,V(side*(.29+.16*Math.max(0,s)),.145,-1.10+.23*s),1);boneDelta(a,'Foot.'+(i?'L':'R'),delta(Math.PI-.15,side*.22,0));}
 // The carrying wrist is animated first. Its rigid grip transform drives the rifle.
 const carry=V(-.55,.295+.025*Math.sin(p),.91+.14*sidePhase);ik(a,r.arms[0],r.elbows[0],r.hands[0],carry,V(-.35,-1,-.15),r.armLengths[0]);const gunQ=delta(.045+.05*Math.sin(p),-.075+.07*Math.cos(p),-.09);worldQ(a,r.hands[0],handOrientation(a,gunQ,0));fingers(a,0,1);
 const actual=position(a,r.hands[0]),offset=V(...HUMAN_GRIPS[0]).multiplyScalar(a.contract.gunScale).applyQuaternion(gunQ);gun(a,actual.sub(offset),gunQ);
 const reach=V(.28,.125+.11*leftLift,1.0+.24*Math.sin(p+.7));ik(a,r.arms[1],r.elbows[1],r.hands[1],reach,V(.4,-1,-.2),r.armLengths[1]);worldQ(a,r.hands[1],frame(V(0,0,1),V(0,1,0)).multiply(a.handCorrection[1]));fingers(a,1,.15+.2*leftLift);
}
function death(a,t){
 const r=a.rig,q=smooth((t-.05)/.65),angle=-Math.PI/2*q,y=1.32*(1-q)+.265*q,z=-.48*q;
 worldP(a,r.pelvis,V(0,y,z));boneDelta(a,'Pelvis',delta(angle));boneDelta(a,'Spine',delta(angle-.04*Math.sin(q*Math.PI)));boneDelta(a,'Chest',delta(angle));
 for(const n of ['Neck','NeckMid','NeckTop','Head'])boneDelta(a,n,delta(angle));
 for(let i=0;i<2;i++){const side=i?1:-1;leg(a,i,V(side*(.185+.17*q),.108+.037*q+.045*Math.sin(Math.PI*q),(i?.055:-.065)*(1-q)+(.68+i*.09)*q),q*.6);boneDelta(a,'Foot.'+(i?'L':'R'),delta(-1.40*q,side*.12*q));}
 if(t<.15){gun(a,V(-.04,1.67+.13*t/.15,.53),delta(.22,.92,0));grips(a);return;}
 const spread=smooth((t-.15)/.48);for(let i=0;i<2;i++){const side=i?1:-1;const shoulder=position(a,r.arms[i]),hand=shoulder.clone().add(V(side*(.18+.51*spread),-.27*(1-spread)-.10*spread,.25*(1-spread)));hand.y=Math.max(.14,hand.y);ik(a,r.arms[i],r.elbows[i],r.hands[i],hand,V(side,.5,-.2),r.armLengths[i]);relaxedHand(a,i,.12);}
 // Released rifle follows an outward ballistic arc and settles outside the body.
 const elapsed=(t-.15)*1.5,release=V(-.04,1.80,.53),vx=-1.8,vy=.75,g=7.5,ground=.063,hit=(vy+Math.sqrt(vy*vy+2*g*(release.y-ground)))/g,air=Math.min(elapsed,hit);
 const p=release.clone().add(V(vx*air,vy*air-.5*g*air*air,-.35*air));const settle=Math.max(0,elapsed-hit);p.x-=.1*(1-Math.exp(-settle*9));p.y=elapsed<hit?p.y:ground+.055*Math.exp(-settle*12)*Math.abs(Math.sin(settle*19));
 const land=smooth((elapsed-hit+.15)/.15),fly=delta(.22-elapsed*2.1,.92-elapsed*.5,elapsed*2),flat=delta(0,-.48,Math.PI/2);gun(a,p,fly.slerp(flat,land));
}
export function applyHumanClip(a,{name,f}){
 const r=a.rig,t=clamp(f),phase=f*TAU;for(const[k,o]of r.bones){const b=a.rest.get(k);o.position.copy(b.position);o.quaternion.copy(b.quaternion);}
 if(name==='crawl')crawl(a,f);
 else if(name==='die'){body(a,false,0);death(a,t);}
 else{
  const low=['prone','proneFire'].includes(name),transition=name==='down'||name==='up';body(a,low,f);
  if(name==='run'){const bob=.035*Math.cos(phase*2);worldP(a,r.pelvis,V(0,1.26+bob,0));boneDelta(a,'Spine',delta(.14));boneDelta(a,'Chest',delta(.20,0,.022*Math.sin(phase)));boneDelta(a,'Head',delta(.02));for(let i=0;i<2;i++){const side=i?1:-1,p=phase+i*Math.PI;leg(a,i,V(side*.15,.108+.30*Math.max(0,Math.cos(p)),.44*Math.sin(p)),0);boneDelta(a,'Foot.'+(i?'L':'R'),delta(-.25*Math.max(0,Math.cos(p))));}gun(a,V(-.035,1.66+bob*.6,.53),delta(.10,.92,0));grips(a);}
  else if(name==='fire'){boneDelta(a,'Spine',delta(.07,-.12));boneDelta(a,'Chest',delta(.16,-.32));for(const n of ['Neck','NeckMid','NeckTop'])boneDelta(a,n,delta(.55,0,.38));boneDelta(a,'Head',delta(.25,0,.08));leg(a,0,V(-.20,.108,-.18));leg(a,1,V(.20,.108,.22));for(const side of ['R','L'])boneDelta(a,'Foot.'+side,delta());shoulderGun(a,f,false);grips(a);}
  else if(low){shoulderGun(a,name==='proneFire'?f:.5,true);grips(a,true);}
  else{gun(a,V(-.04,1.67,.53),delta(.22,.92,0));grips(a);}
  if(transition){const q=smooth(name==='down'?t:1-t);const standing=new Map([...r.bones].map(([k,o])=>[k,{p:o.position.clone(),q:o.quaternion.clone()}])),wp=r.weapon.position.clone(),wq=r.weapon.quaternion.clone();body(a,true,.5);shoulderGun(a,.5,true);grips(a,true);for(const[k,o]of r.bones){const b=standing.get(k);o.position.lerpVectors(b.p,o.position,q);o.quaternion.slerpQuaternions(b.q,o.quaternion.clone(),q);}r.weapon.position.lerpVectors(wp,r.weapon.position,q);r.weapon.quaternion.slerpQuaternions(wq,r.weapon.quaternion.clone(),q);for(let i=0;i<2;i++){const side=i?1:-1,spread=.185*(1-q)+(i?.37:.29)*q,z=(i?.055:-.065)*(1-q)+(i?-1.16:-1.29)*q;leg(a,i,V(side*spread,.108*(1-q)+.145*q+.085*Math.sin(Math.PI*q),z),q);boneDelta(a,'Foot.'+(i?'L':'R'),delta(-(Math.PI+.12)*q,side*.18*q,0));}grips(a,q>.5);const support=Math.sin(Math.PI*q)**1.5,handTarget=a.hull.worldToLocal(r.weapon.localToWorld(V(...HUMAN_GRIPS[1]))).lerp(V(.38,.11,.74),support);ik(a,r.arms[1],r.elbows[1],r.hands[1],handTarget,V(.4,-1,-.1),r.armLengths[1]);const gq=a.hull.getWorldQuaternion(Q()).invert().multiply(r.weapon.getWorldQuaternion(Q())),hq=handOrientation(a,gq,1),palm=frame(V(0,0,1),V(0,1,0)).multiply(a.handCorrection[1]);worldQ(a,r.hands[1],hq.slerp(palm,support));fingers(a,1,1-.9*support);}
  if(name==='idle1'||name==='idle2'){boneDelta(a,'Head',delta(-.04,.18*Math.sin(phase),0));}
 }
 a.model.userData.sequence=name;a.model.userData.phase=phase;a.model.updateMatrixWorld(true);
}
