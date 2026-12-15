'use strict';
const assert=require('node:assert/strict');
const g=require('./game-fixture.cjs');
const {state:s,economy:e,TILE:T,combatFx:fx}=g;
g.terrain.fill(0);g.setFog(false);g.visible[0].fill(1);s.t=20;
const tick=(n)=>{for(let i=0;i<n;i++){s.t+=1/60;g.sim.tickSim(1/60);}};
function select(u){s.selection.clear();s.selection.add(u.id);}
const fly=()=>fx.bullets.find(b=>b.kind==='rocketFlight');
g.addBuilding(0,'hq',2,2);g.addBuilding(0,'power',8,2);
g.addBuilding(0,'factory',13,3);
assert.equal(e.kindToProducer('launcher'),'factory');
assert.equal(g.COST.launcher,1400);
assert(!OUTech.canUnit(g.buildings,0,'launcher',s.t));
g.addBuilding(0,'radar',10,4);s.t+=2;
s.player.money=5000;s.debug.fastProd=true;
e.enqueueEcon({type:'queueUnit',kind:'launcher'});
for(let i=0;i<300;i++){s.t+=1/60;g.tickEconomyPre(1/60);e.tickEconomyPost(1/60);}
assert.equal(s.player.money,3600);assert.equal(g.units[0]?.kind,'launcher');
const u=g.addUnit(0,'launcher',9*T,17*T),b=g.addBuilding(1,'power',18,16);
u.bodyYaw=0;select(u);g.sim.clearOcc(0);g.commands.issueAttack(b.id);
tick(45);assert(u.rack>0&&u.rack<1&&!fly());tick(37);assert.equal(u.rack,1);assert(!fly());
g.commands.issueMoveAll(8*T,18*T);tick(75);
assert(!fly()&&!u.rack&&!u.winding);
g.commands.issueAttack(b.id);for(let j=0;j<160&&!fly();j++)tick(1);
const m=fly();assert(m&&u.emptyRack);assert.equal(b.hp,b.hpMax);
for(let i=0;i<=100;i++){
 const p=OURocket.sample(m,i/100);
 assert(Math.abs(Math.hypot(p.nx,p.ny,p.nz)-1)<1e-6);
 assert(p.z>=0);
}
assert(m.nz>.95);tick(60);assert(m.trail.length>29&&m.trail.every(s=>s.z>0));
const point=m.trail[12],before=JSON.stringify(point);tick(12);assert.equal(JSON.stringify(point),before);
const v=g.addUnit(1,'harvester',b.x+138,b.y);
const outer=g.addUnit(1,'harvester',b.x+400,b.y);
g.applyDamage(u,9999);assert(!u.alive);
for(let j=0;j<200&&fly();j++)tick(1);
assert.equal(b.hp,b.hpMax-g.UNIT.launcher.dmg);
assert(v.hp<v.hpMax);assert.equal(outer.hp,outer.hpMax);
assert(fx.missileTrailFades.some(x=>x.rocket));tick(104);
assert(!fx.missileTrailFades.some(x=>x.rocket));
const truck=g.addUnit(0,'launcher',4*T,30*T),near=g.addBuilding(1,'wall',5,30);
select(truck);g.commands.issueAttack(near.id);tick(130);assert(!fly()&&!truck.winding);
const foot=g.addUnit(1,'infantry',30*T,30*T);
g.applyDamage(truck,10,foot.id,1);assert.equal(truck.hp,truck.hpMax-18);
g.commands.issueForceFirePos(12*T,30*T);tick(140);assert(fly());
console.log('Launcher production, cost, lift, cancel, continuous flight, smoke, splash, minimum range and force-fire passed');
