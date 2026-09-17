/* Simulation-owned infantry suppression; renderers only read poseAt().
 * Seconds, world speed multipliers. Engineer opts in; sprite infantry can opt in
 * when their prone art is available, without changing the damage/navigation API. */
(function(g){
 const C=Object.freeze({down:.24,hold:3.5,up:.42,crawlSpeed:.38,proneDamage:.70,corpseLife:4.5});
 const supports=u=>(u?.kind==='engineer'||u?.kind==='infantry')&&!u.inTransport;
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 function poseAt(u,t){
  if(!supports(u)||u.proneUntil==null)return {state:'ready',blend:0};
  if(t<u.proneUntil){const blend=smooth((t-u.proneAt)/C.down);return {state:blend<1?'down':'prone',blend};}
  const blend=1-smooth((t-u.proneUntil)/C.up);
  return {state:blend>0?'up':'ready',blend};
 }
 function hit(u,t){
  if(!supports(u))return;
  const p=poseAt(u,t);u.proneAt=p.blend>.98?t-C.down:t-p.blend*C.down;u.proneUntil=t+C.hold;
 }
 function speed(u,t){const p=poseAt(u,t);return p.state==='down'||p.state==='up'?.12:p.blend>0?C.crawlSpeed:1;}
 function damage(u,t){return poseAt(u,t).blend>.8?C.proneDamage:1;}
 g.OUInfantryMotion={C,supports,poseAt,hit,speed,damage};
})(globalThis);
