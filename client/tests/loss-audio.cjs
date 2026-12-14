'use strict';
const assert = require('node:assert/strict');
const g = require('./game-fixture.cjs');
const {PLAYER, ENEMY}=g.TEAM;
const field=[], alerts=[];
OUFieldAudio.say = key => alerts.push(key);
OUFieldAudio.at = (key,unit) => field.push([key, unit.kind]);
g.setFog(false);
g.addBuilding(PLAYER,'hq',3,3);
g.addBuilding(ENEMY,'hq',30,28);
g.state.t=20;
const spawn=(kind,team=PLAYER)=>g.addUnit(team,kind,12*g.TILE,12*g.TILE);
const infantry=spawn('infantry',ENEMY), sniper=spawn('sniper',ENEMY), carrier=spawn('ifv',ENEMY);
carrier.passKind='sniper';
function expectLoss(unit,source,lost,quietHit){
  alerts.length=field.length=0;
  g.applyDamage(unit,100000,source?.id,source?.team,quietHit);
  assert(!unit.alive,unit.kind);
  assert.equal(alerts.filter(k=>k==='lost').length,lost,unit.kind);
  assert.equal(field.some(([k])=>k==='death'),g.UNIT[unit.kind].cls==='inf');
}
for(const kind of ['infantry','engineer','sniper','tank','ifv','harvester','mcv']){
  expectLoss(spawn(kind),infantry,1);
  expectLoss(spawn(kind),sniper,0);
  expectLoss(spawn(kind),carrier,0);
}
const earlier=spawn('tank');
g.applyDamage(earlier,1,sniper.id,sniper.team);
expectLoss(earlier,infantry,1);
expectLoss(spawn('tank'),carrier,1,false); // A missile that preceded the passenger change.
expectLoss(spawn('infantry',ENEMY),spawn('tank'),0);
expectLoss(spawn('mcv'),null,1);
for (const kind of ['harvester','tank']) {
  alerts.length=field.length=0;
  const u=spawn('engineer'), mover=spawn(kind,ENEMY);
  const tile=x=>Math.floor(x/g.TILE);
  const grid=OUCrushIndex.create({...g,units:[u,mover],tileOfX:tile,tileOfY:tile,dist2:()=>0});
  grid.rebuild();grid.crush(mover);grid.crush(mover);
  assert(!u.alive);
  assert.deepEqual(field,[['crush','engineer']]);
  assert.deepEqual(alerts,[]);
}
console.log('Player losses, quiet finishing hits, passenger changes, no vehicle cries, and crush-only audio passed');

// A repair IFV should only trigger audio when it transfers HP.
for (const u of g.units) u.alive=false;
const vehicle=spawn('tank'), mechanic=spawn('ifv'), specialist=spawn('engineer');
specialist.inTransport=mechanic.id;
specialist.hidden=true;
mechanic.x+=g.TILE;
mechanic.passengerId=specialist.id;
mechanic.passKind='engineer';
const tick=n=>{for(let i=0;i<n;i++){g.state.t+=1/60;g.sim.tickSim(1/60);}};
const pulses=[];
OUFieldAudio.weld=(owner,target)=>pulses.push([owner.id,target.id,owner.order.type]);
tick(3);
assert.equal(pulses.length,0);
vehicle.hp-=100;
tick(45);
assert.deepEqual(pulses,[[mechanic.id,vehicle.id,'idle']]);
assert.equal(vehicle.hp,vehicle.hpMax-76);
vehicle.hp=vehicle.hpMax;
tick(82);
assert.equal(pulses.length,1);
console.log('IFV welding follows HP transfer, with no pulse while idle or topped off');
