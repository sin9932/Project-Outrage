/* Shared prerequisite and availability rules for UI, economy and AI. */
(function(g){
 'use strict';
 const buildPrereq={
  power:['hq'],refinery:['hq','power'],barracks:['hq','power'],
  factory:['hq','barracks'],radar:['hq','factory','refinery'],
  turret:['hq','barracks'],wall:['hq','barracks'],repair:['hq','factory']
 };
 const unitPrereq={
  infantry:['barracks'],engineer:['barracks'],sniper:['barracks','radar'],
  tank:['factory'],ifv:['factory'],launcher:['factory','radar'],harvester:['factory'],mcv:['factory','repair']
 };
 // Deployment reserves the yard immediately and enables construction in the same tick.
 // Packing/selling withdraw availability; animation completion is not an extra tech gate.
 const operational=b=>!!(b&&b.alive&&!b.civ&&b._mcvPhase!=='pack'&&!b._mcvSelling&&
  !b._factorySelling&&!b._sentrySelling&&!b._powerSelling&&!b._refinerySelling&&!b._barrackSelling&&!b._industrialSelling);
 const assemblySeconds=kind=>kind==='factory'?g.OUFactory.buildSeconds:kind==='repair'?1.6:kind==='radar'?1.8:0;
 const industrialSellConfig=Object.freeze({selling:'_industrialSelling',t0:'_industrialSellT0',finalizeAt:'_industrialSellFinalizeAt'});
 const industrialProgress=(b,t)=>b._industrialSelling
  ?Math.max(0,b._industrialSellFrom*(1-(t-b._industrialSellT0)/Math.max(.01,b._industrialSellFinalizeAt-b._industrialSellT0)))
  :Math.max(0,Math.min(1,(t-(b._placedAt??0))/Math.max(.01,assemblySeconds(b.kind))));
 const beginIndustrialSell=(b,t)=>{
  const from=industrialProgress(b,t);
  b._industrialSelling=true;b._industrialSellFrom=from;b._industrialSellT0=t;
  b._industrialSellFinalizeAt=t+Math.max(.12,assemblySeconds(b.kind)*from);
 };
 const has=(buildings,team,kind)=>buildings.some(b=>operational(b)&&b.team===team&&b.kind===kind);
 const canUnit=(buildings,team,kind,time=Infinity)=>(unitPrereq[kind]||[]).every(required=>
  buildings.some(b=>operational(b)&&b.team===team&&b.kind===required&&
   ((kind!=='mcv'&&kind!=='launcher')||time-(b._placedAt||0)>=assemblySeconds(required))));
 const producer=kind=>['tank','harvester','ifv','launcher','mcv'].includes(kind)?'factory':'barracks';
 g.OUTech=Object.freeze({buildPrereq,unitPrereq,operational,has,canUnit,producer,assemblySeconds,industrialSellConfig,industrialProgress,beginIndustrialSell});
})(globalThis);
