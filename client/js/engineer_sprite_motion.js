import {UNIT_SPRITE_TIMING as TIMING} from './sprite_timing.js?v=2';
// Render-only v10 sprite contract. Direction indices come from worldVecToDir8.
// Position, facing, damage and suppression remain simulation-owned.
export const ENGINEER_SPRITE=Object.freeze({directions:['E','NE','N','NW','W','SW','S','SE'],runSeconds:TIMING.cycleSeconds,crawlSeconds:TIMING.cycleSeconds,deathSeconds:.85,sourcePivot:[256,350],renderPivot:[256,256],span:6.3});
const clamp=x=>Math.max(0,Math.min(1,x));
const deathDurations=[60,50,40,40,40,40,40,40,50,60,70,80,80,80,80];
function deathIndex(ms){let i=0;while(i<14&&ms>=deathDurations[i])ms-=deathDurations[i++];return i;}
function locomotion(p,action,moving,dt,distance,speed){
 const duration=TIMING.cycleSeconds,phaseKey=action+'Phase';
 if(moving){
  if(p.lastAction!==action){p[phaseKey]=action==='run'?1/6:0;p.exitPhase=null;}
  else p[phaseKey]=(p[phaseKey]+dt/duration)%1;
  return action;
 }
 if(p.lastAction===action){
  if(p.exitPhase==null)p.exitPhase=action==='run'?(p[phaseKey]<.5?.5:1):1;
  p[phaseKey]+=dt/duration;
  if(p[phaseKey]+1e-8<p.exitPhase)return action;
  p[phaseKey]=0;p.exitPhase=null;
 }
 return action==='run'?'idle':'prone';
}
export function engineerSpriteFrame(u,time,cache,postureAPI=globalThis.OUInfantryMotion){
 const dir=ENGINEER_SPRITE.directions[((Math.trunc(u.faceDir??u.dir??6)%8)+8)%8];
 if(u._engineerDeath!=null)return {key:'engineer-v10-death-common',index:deathIndex(Math.max(0,(time-u._engineerDeath)*1000)),loop:false};
 let p=cache.get(u.id);
 if(!p||p.unit!==u||!p.spriteV10||time<p.seen)p={unit:u,spriteV10:true,x:u.x,y:u.y,seen:time,runPhase:1/6,crawlPhase:0,lastAction:'idle',moving:false,exitPhase:null};
 const dt=Math.max(0,time-p.seen),distance=Math.hypot(u.x-p.x,u.y-p.y);
 if(dt>0)p.moving=distance>.005&&distance<Math.max(200,dt*500);
 const posture=postureAPI?.poseAt(u,time)||{state:'ready',blend:0};
 let action,index=0;
 if(posture.state==='down'||posture.state==='up'){
  action=posture.state;const duration=postureAPI.C[action],started=action==='down'?u.proneAt:u.proneUntil;
  index=Math.min(1,Math.floor(clamp((time-started)/duration)*2));p.exitPhase=null;
 }else{
  const crawl=posture.state==='prone'||posture.blend>.5;
  action=locomotion(p,crawl?'crawl':'run',p.moving,dt,distance,Math.max(1,(u.speed||272)*(crawl?(postureAPI?.C.crawlSpeed??.38):1)));
  if(action==='run'||action==='crawl')index=Math.min(5,Math.floor(p[action+'Phase']*6));
 }
 p.lastAction=action;p.x=u.x;p.y=u.y;p.seen=time;cache.set(u.id,p);
 return {key:'engineer-v10-'+action+'-'+dir,index,loop:action==='run'||action==='crawl'};
}
