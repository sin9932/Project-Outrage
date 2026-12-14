/* Simulation owns travel and suppression. Movement playback changes the
 * pose cadence without changing map speed, cooldowns or action timestamps. */
(function(g){
 const C=Object.freeze({down:.24,hold:3.5,up:.42,runRate:1.10,movementPlayback:1.20,crawlSpeed:.38,proneDamage:.70,corpseLife:4.5});
 const hz=30, attackLead=3/hz, ticks=seconds=>Math.max(0,Math.floor(seconds*hz+1e-6));
 // Separate the two held poses from the one-shot follow-through.
 const sniper=Object.freeze({flash:7,cycle:15,end:39});
 const supports=u=>(u?.kind==='engineer'||u?.kind==='infantry'||u?.kind==='sniper')&&!u.inTransport;
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 function poseAt(u,t){
  if(!supports(u)||u.proneUntil==null)return {state:'ready',blend:0};
  if(t<u.proneUntil){const blend=smooth((t-u.proneAt)/C.down);return {state:blend<1?'down':'prone',blend};}
  const blend=1-smooth((t-u.proneUntil)/C.up);
  return {state:blend>0?'up':'ready',blend};
 }
 function hit(u,t){
  if(!supports(u))return;
  const p=poseAt(u,t);
  if(p.state==='ready')u.duckAt=t;
  u.proneAt=p.blend>.98?t-C.down:t-p.blend*C.down;u.proneUntil=t+C.hold;
 }
 function speed(u,t){
  if(cycling(u,t))return 0;
  const p=poseAt(u,t);
  if(p.state==='down'||p.state==='up')return .12;
  if(p.blend>0)return C.crawlSpeed;
  return u?.kind==='infantry'&&supports(u)?C.runRate:1;
 }
 function damage(u,t){return u?.kind!=='sniper'&&poseAt(u,t).blend>.8?C.proneDamage:1;}
 function cycling(u,t){
  if(u?.kind!=='sniper'||u.inTransport||!u.firePose)return false;
  const f=ticks(t-u.firePose.at);
  return f>=sniper.cycle&&f<sniper.end;
 }

 // A repeated attack order is a new action. Repeated shots on the same order
 // hold pose two through the cooldown.
 function shot(u,t){
  if(u.kind==='sniper'){
   u.firePose={at:t,dir:u.fireDir,low:poseAt(u,t).blend>.5,effectAt:t+sniper.flash/hz,until:t+sniper.end/hz};
   u.stride=null;
   return;
  }
  const old=u.firePose;
  const continuing=old&&old.order===u.order&&old.target===u.target&&t<=old.until;
  const at=continuing?old.at:t;
  u.firePose={order:u.order,target:u.target,dir:u.fireDir,at,effectAt:at+attackLead,finish:t+(u.fireHoldT||0),
    until:t+Math.max(u.fireHoldT||0,u.shootCd||0)+1/hz};
 }
 function travel(u,t){
  const moving=(u.vx||0)**2+(u.vy||0)**2>.25;
  // The idle subslot correction after a kill is not a new movement order.
  if(!moving||u.order?.type==='idle'){u.stride=null;return;}
  if(!u.stride||u.stride.order!==u.order)u.stride={order:u.order,at:t};
  if(u.kind==='infantry'&&!u._justShot)u.firePose=null;
 }
 function spriteAt(u,t){
  const dir=u.faceDir??u.dir??6;
  const at=(name,start,direction=dir,rate=1)=>({name,dir:direction,tick:ticks((t-start)*rate)});
  // Playback is separate from movement balance. Use the same contact time,
  // prone hold and six-frame cadence on all three rigs, even after a repeat hit.
  function locomotion(low){
   const start=low?(u.duckAt??u.proneAt)+C.down+6/hz:0;
   if(!u.stride||u.stride.order!==u.order||(low&&t+1e-7<start))
    return at(low?'Prone':'Idle',0);
   const name=low?'Crawl':u.kind==='sniper'?'Stalk':'Run';
   const rate=C.movementPlayback*(!low&&u.kind==='infantry'?C.runRate:1);
   return at(name,Math.max(u.stride.at,start),dir,rate);
  }
  if(u._engineerDeath!=null)return at('Fall',u._engineerDeath,7);
  const pose=poseAt(u,t);
  if(u.kind==='sniper'||u.kind==='engineer'){
   const shot=u.kind==='sniper'&&u.firePose;
   if(shot&&ticks(t-shot.at)<sniper.end){
    if(cycling(u,t))return at(shot.low?'ProneCycle':'Cycle',shot.at+sniper.cycle/hz,shot.dir);
    if(!u.stride)return at(shot.low?'ProneAttack':'Attack',shot.at,shot.dir);
   }
   if(pose.state==='down'||pose.state==='up')
    return {name:'Lower',dir,tick:Math.min(2,Math.floor(pose.blend*3))};
   return locomotion(pose.state==='prone');
  }
  // Fit the short flinch and descent inside the existing suppression window.
  if(pose.state==='down'){
   const age=ticks(t-(u.duckAt??u.proneAt));
   if(age<2)return at('Duck',u.duckAt??u.proneAt);
   if(age<5)return at('Crouch',t);
   return at('Down',u.proneAt+C.down-2/hz);
  }
  if(pose.state==='up'&&ticks(t-u.proneUntil)<2)return at('Up',u.proneUntil);
  const low=pose.state==='prone', shot=u.firePose;
  // A lethal hit can clear the target on the next tick, before pose two.
  if(shot&&t<shot.until){
   const finishing=u.order?.type==='idle'&&u.target==null&&shot.target!=null&&t<shot.finish;
   if(finishing||(shot.order===u.order&&shot.target===u.target))
    return at(low?'ProneAttack':'Attack',shot.at,shot.dir??dir);
  }
  return locomotion(low);
 }
 g.OUInfantryMotion={C,supports,poseAt,hit,speed,damage,cycling,shot,travel,spriteAt,hz};
})(globalThis);
