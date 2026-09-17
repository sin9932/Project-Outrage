/* Shared IFV dimensions. Simulation computes sockets; rendering reads poses. */
(function(g){
 'use strict';
 const C={scale:20,modelScale:1.22,renderSpan:14,wheelRadius:.46,
  turretHeight:1.76,turretForward:.18,gunHeight:.30,gunForward:1.46,
  missileHeight:.40,missileForward:.72,missileSide:.59,repairHeight:.40,repairForward:1.34};
 C.muzzle=(u,time,port=0)=>{
  const {bodyYaw,turretYaw}=g.OUTankMotion.readPose(u),mode=u.passKind;
  const gun=mode==='infantry'||mode==='sniper',repair=mode==='engineer';
  const forward=gun?C.gunForward*(mode==='sniper'?1.6:1)-g.OUTankMotion.recoil(u,time):repair?C.repairForward:C.missileForward;
  const side=gun||repair?0:(port%2?1:-1)*C.missileSide;
  const height=C.turretHeight+(gun?C.gunHeight:repair?C.repairHeight:C.missileHeight),s=C.scale*C.modelScale;
  return {x:u.x+s*(C.turretForward*Math.cos(bodyYaw)+forward*Math.cos(turretYaw)+side*Math.sin(turretYaw)),
   y:u.y+s*(C.turretForward*Math.sin(bodyYaw)+forward*Math.sin(turretYaw)-side*Math.cos(turretYaw)),z:height*s};
 };
 g.OUIFV=Object.freeze(C);
})(globalThis);
