// Longbow. World x/y are ground coordinates and z is height. The model
// uses +Z forward, +Y up. All timing is in simulation seconds.
(function(g){
 'use strict';
 const C={scale:20,modelScale:1.13,renderSpan:20,wheelRadius:.56,
  pivot:-2.58,bed:1.58,offset:.73,center:3.02,length:6.04,
  stowed:.14,raised:1.37,raiseTime:1.26,hold:.38,lowerTime:.86,
  minRange:330,splash:174,smokeLife:1.65,spacing:1/32};
 const unit={r:32,hp:185,speed:212,range:1430,vision:650,dmg:235,rof:5.6,hitscan:false,cls:'veh'};
 const ease=x=>x*x*(3-2*x);
 const pose=u=>C.stowed+(C.raised-C.stowed)*ease(u.rack||0);
 function origin(u){
  const a=pose(u),s=C.scale*C.modelScale,dir=g.OUTankMotion.readPose(u).bodyYaw;
  const forward=(C.pivot+C.center*Math.cos(a)-C.offset*Math.sin(a))*s;
  return {x:u.x+forward*Math.cos(dir),y:u.y+forward*Math.sin(dir),
   z:(C.bed+C.center*Math.sin(a)+C.offset*Math.cos(a))*s,dir,a};
 }
 // Cubic motion with a continuous tangent even for shots across the camera.
 // p0 is the exact centre of the carried model at release. p3 is a snapshot.
 function sample(b,t){
  const q=1-t;
  const v=(a,c,d,e)=>q*q*q*a+3*q*q*t*c+3*q*t*t*d+t*t*t*e;
  const dv=(a,c,d,e)=>3*(q*q*(c-a)+2*q*t*(d-c)+t*t*(e-d));
  const [a,c,d,e]=b.curve;
  const dx=dv(a.x,c.x,d.x,e.x),dy=dv(a.y,c.y,d.y,e.y),dz=dv(a.z,c.z,d.z,e.z);
  const len=Math.hypot(dx,dy,dz)||1;
  return {x:v(a.x,c.x,d.x,e.x),y:v(a.y,c.y,d.y,e.y),z:v(a.z,c.z,d.z,e.z),
   nx:dx/len,ny:dy/len,nz:dz/len};
 }
 function flight(u,x,y){
  const p=origin(u),dist=Math.hypot(x-p.x,y-p.y);
  const arc=280+.36*dist,f=arc*Math.cos(p.a);
  const b={id:'flight-'+u.id+'-'+u.launchCount,ownerId:u.id,team:u.team,dmg:u.dmg,
   kind:'rocketFlight',alive:true,age:0,dur:1.52+dist/1060,trail:[],sampleIndex:0,
   curve:[p,{x:p.x+f*Math.cos(p.dir),y:p.y+f*Math.sin(p.dir),z:p.z+arc*Math.sin(p.a)},
    {x:x+.16*(p.x-x),y:y+.16*(p.y-y),z:arc*.91},{x,y,z:0}]};
  return Object.assign(b,sample(b,0));
 }
 function tail(p){
  const f=C.length*.5*C.scale*C.modelScale;
  return {x:p.x-p.nx*f,y:p.y-p.ny*f,z:p.z-p.nz*f};
 }
 function advance(b,dt){
  b.age=Math.min(b.age+dt,b.dur);
  Object.assign(b,sample(b,b.age/b.dur));
  while(b.sampleIndex*C.spacing<=b.age){
   const when=b.sampleIndex++*C.spacing;
   b.trail.push({...tail(sample(b,when/b.dur)),when});
  }
  while(b.trail.length && b.trail[0].when<b.age-C.smokeLife)b.trail.shift();
  return b.age>=b.dur;
 }
 function lower(u,dt){
  u.rack=Math.max(0,(u.rack||0)-dt/C.lowerTime);
  u.winding=null;
  if(u.shootCd<=.46)u.emptyRack=false;
 }
 // An order change cancels the release latch. No old target can fire later.
 function prepare(u,x,y,id,dt,dir8){
  if(u.shootCd>0){lower(u,dt);return null;}
  u.emptyRack=false;
  if(!g.OUTankMotion.hull(u,x-u.x,y-u.y,dt,dir8)){lower(u,dt);return null;}
  if(!u.winding||u.winding.id!==id||(!id&&(u.winding.x!==x||u.winding.y!==y))){
   u.winding={id,x,y,hold:0};
   g.OUFieldAudio?.at('deploy',u);
  }
  if(u.rack<1||!u.rack){u.rack=Math.min(1,(u.rack||0)+dt/C.raiseTime);return null;}
  u.winding.hold+=dt;
  if(u.winding.hold+1e-8<C.hold)return null;
  u.launchCount=(u.launchCount||0)+1;
  const b=flight(u,x,y);
  u.winding=null;u.emptyRack=true;
  return b;
 }
 g.OURocket=Object.freeze({...C,unit,pose,origin,sample,tail,advance,lower,prepare});
})(globalThis);
