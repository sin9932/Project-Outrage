import * as T from 'three';
import {applyEngineerClip,arm,leg,levelFoot,sample} from './engineer_motion.js?v=21';
export const INFANTRY_MOTION=Object.freeze({run:.24,crawl:.6,die:1.5,down:.24,up:.42,fire:.3});
export const INFANTRY_GAIT=Object.freeze({runSeconds:.24,crawlSeconds:.6});
export const RIFLE_GRIPS=Object.freeze([[-.023,-.045,.18],[.012,-.105,-.105]]);
const clamp=x=>Math.max(0,Math.min(1,x)),rad=x=>x*Math.PI/180;
export const infantryFacing=u=>(u.fireHoldT>0&&u.fireDir!=null?u.fireDir:u.faceDir??u.dir??6);
export function infantryClip(u,time,s){
 if(u._engineerDeath!=null)return {name:'die',f:(time-u._engineerDeath)/1.5};
 if(s.posture.state==='down')return {name:'down',f:(time-u.proneAt)/.24};
 if(s.posture.state==='up')return {name:'up',f:(time-u.proneUntil)/.42};
 if(u.fireHoldT>0)return {name:s.posture.blend>.5?'proneFire':'fire',f:Math.max(0,.40-u.fireHoldT)/.40,loop:false};
 if(s.posture.blend>.5)return {name:s.move?'crawl':'prone',f:s.phase/(Math.PI*2),loop:!!s.move};
 if(s.move)return {name:'run',f:s.phase/(Math.PI*2),loop:true};
 const idle=time-s.prev.idleSince,local=(idle-7)%12;
 if(idle>=7&&local<2)return {name:Math.floor((idle-7)/12)%2?'idle2':'idle1',f:local/2};
 return {name:'ready',f:time/2,loop:true};
}
// Traced six E movement tiles, row-major inf_mov.png: gather, extension,
// trailing heel, opposite extension, opposite trailing heel, passing.
// Coordinates are grounded 3D ankle targets; arm grip is solved independently.
const RUN=[
 [1.12,[.13,.06],[.35,-.27]],
 [1.16,[.13,.49],[.19,-.43]],
 [1.20,[.12,.18],[.58,-.34]],
 [1.16,[.19,-.43],[.13,.49]],
 [1.20,[.58,-.34],[.12,.18]],
 [1.12,[.35,-.27],[.13,.06]]
];
// Conscript GIF 134..148: rifle lifts, knees buckle, gun flies, back hits ground.
// Pelvis Y/Z, global pelvic pitch, torso pitch. Original pixels never enter runtime.
const DEATH=[
 [1.20,0,0,3],[1.22,-.01,-3,0],[1.17,-.02,-8,-5],
 [.95,-.06,-22,-4],[.69,-.13,-40,-5],[.48,-.27,-57,-7],
 [.34,-.43,-69,-6],[.25,-.62,-80,-3],[.20,-.79,-87,0],
 [.23,-.84,-85,-2],[.20,-.86,-88,0],[.20,-.87,-89,0],
 [.20,-.87,-89,0],[.20,-.87,-89,0],[.20,-.87,-89,0]];
const GUN_FLIGHT=[
 [.10,1.48,.36,.14,-.65,0],[.10,1.60,.36,-.2,-.45,0],
 [.08,1.96,.30,-.7,-.2,0],[.06,2.52,.18,-1.35,0,0],
 [.00,2.90,-.10,-1.75,.15,.25],[-.08,2.97,-.32,-2.35,.3,.6],
 [-.18,2.78,-.57,-3.0,.5,1.0],[-.29,2.37,-.80,-3.7,.7,1.4],
 [-.40,1.78,-1.0,-4.4,.9,1.8],[-.51,1.05,-1.18,-5.1,1.1,2.2],
 [-.62,.24,-1.30,-6.0,1.3,2.7],[-.68,.10,-1.34,-6.28,1.4,1.57],
 [-.70,.14,-1.36,-6.23,1.43,1.7],[-.70,.08,-1.36,-6.28,1.43,1.57],
 [-.70,.08,-1.36,-6.28,1.43,1.57]];
function grips(a){
 const r=a.rig;
 for(let i=0;i<2;i++){
  a.model.updateMatrixWorld(true);
  const point=a.hull.worldToLocal(r.weapon.localToWorld(new T.Vector3(...RIFLE_GRIPS[i])));
  arm(a,i,point.toArray(),[i?1:-1,-.4,-.7]);
  a.model.updateMatrixWorld(true);
  r.hands[i].quaternion.copy(r.hands[i].parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(r.weapon.getWorldQuaternion(new T.Quaternion()).multiply(new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,0,0)))));
 }
}
export function applyInfantryClip(a,clip){
 const {name,f}=clip,r=a.rig,t=clamp(f),phase=f*Math.PI*2,prone=['crawl','prone','proneFire'].includes(name);
 applyEngineerClip(a,{name:prone?(name==='crawl'?'crawl':'prone'):['down','up','die'].includes(name)?name:'ready',f});
 r.bag.visible=false;r.weapon.scale.set(1,1,1);r.weapon.rotation.set(0,0,0);
 // Relaxed asymmetric guard from inf_idle: bent knees, rifle across chest.
 if(!prone&&!['down','up','die'].includes(name)){r.pelvis.position.y=1.20;r.torso.rotation.x=.045;}
 if(!prone&&!['down','up','die'].includes(name)){leg(a,0,[-.24,.105,.09]);leg(a,1,[.23,.105,-.08]);levelFoot(a,0);levelFoot(a,1);}
 let gy=1.55,gz=.36,gx=.10,pitch=.14,yaw=-.65;
 if(name==='run'){
  const k=sample(RUN,f,true);r.pelvis.position.y=k[0];r.torso.rotation.set(rad(13),.025*Math.sin(phase),0);r.head.rotation.x=rad(-8);
  for(let i=0;i<2;i++){leg(a,i,[(i?1:-1)*.16,...k[i+1]]);levelFoot(a,i);}
  gy=1.58+(k[0]-1.16)*.65;gz=.38;pitch=-.04;yaw=-.14;
 }else if(name==='fire'){
  const kick=Math.exp(-(((f*3%1)+1)%1)*12)*.035;
  r.torso.rotation.x=.10;r.head.rotation.set(.12,.05,0);
  leg(a,0,[-.19,.105,.20]);leg(a,1,[.20,.105,-.18]);levelFoot(a,0);levelFoot(a,1);
  gy=1.94;gz=.33-kick;gx=.16;pitch=-kick*.6;yaw=0;
 }else if(name==='idle1'){
  r.head.rotation.y=Math.sin(phase)*.45;gy+=.014*Math.sin(phase);
 }else if(name==='idle2'){
  const lift=Math.sin(t*Math.PI);gy+=lift*.18;pitch-=lift*.3;r.head.rotation.x=.3*lift;
 }
 if(prone){
  gy=name==='proneFire'?.39:.37;gz=name==='crawl'?.90+.08*Math.sin(phase):.83;gx=.18;yaw=0;pitch=0;
  if(name==='proneFire')gz-=.025*Math.exp(-(((f*3%1)+1)%1)*12);
 }
 if(name==='down'||name==='up'){
  const q=name==='down'?t:1-t;
  r.pelvis.position.y-=.07*(1-q);r.torso.rotation.x+=.045*(1-q);
  for(let i=0;i<2;i++){const side=i?1:-1;const foot=sample([[side*.235,.105,i?-.08:.09],[side*.20,.105,-.20],[side*.30,.105,-.52],i?[.17,.105,-1.07]:[-.42,.105,-.56]],q);leg(a,i,foot,[side*q,.05,1-q]);levelFoot(a,i);}
  gy=1.55*(1-q)+.37*q;gz=.36*(1-q)+.83*q;gx=.1+.08*q;pitch=.14*(1-q);yaw=-.65*(1-q);
 }
 if(name==='die'){
  const k=sample(DEATH,t);r.pelvis.position.set(0,k[0],k[1]);r.pelvis.rotation.x=rad(k[2]);r.torso.rotation.x=rad(k[3]);
  for(let i=0;i<2;i++){const s=i?1:-1;leg(a,i,[s*(.155+.15*t),.105,(i?.30:.05)*t],[s*.2,1,.5]);levelFoot(a,i);}
  const raise=sample([0,.1,.5,1,1,.85,.60,.35,.15,0,0,0,0,0,0],t);
  for(let i=0;i<2;i++){
   const side=i?1:-1;
   const hand=sample([[side*.34,1.47,.42],[side*.34,2.02,.30],[side*.32,2.50,.04],[side*.45,1.55,-.55],[side*.68,.13,-1.25],[side*.70,.12,-1.28]],t);
   arm(a,i,hand,[side,1,-.1]);
  }
  const g=sample(GUN_FLIGHT,t);[gx,gy,gz,pitch,yaw]=g;r.weapon.rotation.z=g[5];

 }
 r.weapon.position.set(gx,gy,gz);r.weapon.rotation.set(pitch,yaw,name==='die'?sample(GUN_FLIGHT,t)[5]:0);
 if((name!=='die'||t<.19))grips(a);
 if(name==='idle1'){const q=Math.sin(t*Math.PI);arm(a,0,[-.36-.24*q,1.38+.69*q,.39+.04*q],[-1,-.2,0]);r.head.rotation.y=-.3*q;}
 if(name==='crawl'){
  // Left elbow plants/pulls while the right hand retains the rifle grip.
  const reach=.5+.5*Math.sin(phase);
  arm(a,0,[-.36,.11,.93+.25*reach],[-1,-1,-.15]);
 }
 a.model.userData.sequence=name;a.model.userData.phase=phase;a.model.updateMatrixWorld(true);
}
