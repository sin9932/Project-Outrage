// Exercise production via the same commands and simulation steps as the sidebar.
'use strict';
const assert = require('node:assert/strict');
const g = require('./game-fixture.cjs');
const {state, economy, COST, TEAM} = g;
const {player, enemy, buildLane:{main, def}} = state;
const yard = g.addBuilding(TEAM.PLAYER, 'hq', 2, 3);
g.addBuilding(TEAM.PLAYER, 'power', 7, 3);
const barracks = g.addBuilding(TEAM.PLAYER, 'barracks', 11, 3);
const factory = g.addBuilding(TEAM.PLAYER, 'factory', 16, 3);
g.addBuilding(TEAM.ENEMY, 'hq', 31, 32);
state.t = 20;
const order = (kind, type='queueUnit', laneKey='main') => economy.enqueueEcon({type, kind, laneKey});
const build = kind => order(kind, 'setBuild');
function step(dt) {
  state.t += dt;
  g.tickEconomyPre(dt);
  economy.tickEconomyPost(dt);
  assert(Number.isInteger(player.money) && player.money >= 0);
}
function run(seconds, hz=120, speed=1) {
  const parts = Math.ceil(60/hz);
  for (let i=0; i<Math.round(seconds*hz)*parts; ++i) step(speed/hz/parts);
}
const start = 10000;
const cost = COST.power + COST.turret + COST.infantry + COST.ifv;
for (const [hz,low,fast,speed] of [
  [30,false,false,1], [60,false,false,1], [120,false,false,1],
  [144,false,false,1], [120,true,false,1], [144,false,false,4], [120,true,true,1]
]){
  player.powerUse = low ? 200 : 0;
  player.powerProd = 100;
  player.money = start;
  state.debug.fastProd = fast;
  yard.hp = yard.hpMax-35;
  yard.repairOn = true;
  build('power'); build('turret'); order('infantry'); order('ifv');
  run(.25,hz,speed);
  assert(player.money < start && player.money > start-cost,'gradual drain');
  assert.equal(start-player.money, main.queue.paid + def.queue.paid +
    barracks.buildQ[0].paid + factory.buildQ[0].paid + Math.round(yard.hp-yard.hpMax+35+yard.repairCredit));
  run(fast ? 3 : low ? 20 : 11,hz,speed);
  assert.equal(main.ready,'power');
  assert.equal(def.ready,'turret');
  assert.equal(economy.prodTotal.infantry,0);
  assert.equal(economy.prodTotal.ifv,0);
  assert.equal(g.units.length,2);
  assert.equal(yard.hp,yard.hpMax);
  assert.equal(player.money,start-cost-35,JSON.stringify({hz,low,fast,speed}));
  // Clear the exit for the next trial. Cancel the two ready buildings.
  g.units.length=0;
  order('power','laneRClick');order('turret','laneRClick','def');
  step(1/120);
  assert.equal(player.money,start-COST.infantry-COST.ifv-35);
}

// A speed override cannot bypass insufficient funds or manual holds.
for (const fast of [false,true]){
  state.debug.fastProd=fast;
  player.powerUse=0;
  player.money=300;
  build('power');
  run(fast ? 1 : 5);
  const q=main.queue;
  assert.equal(q.paid,300);
  assert(Math.abs(q.t/q.tNeed-.5)<1e-8);
  assert(q.autoPaused && q.paused);
  assert.equal(player.money,0);
  const held=q.t;
  run(.5);
  assert.equal(q.t,held);
  player.money+=300;
  run(fast ? .5 : 5);
  assert.equal(main.ready,'power');
  assert.equal(player.money,0);
  order('power','laneRClick');step(1/120);
  assert.equal(player.money,600);

  player.money=99;
  order('infantry');run(2);
  const soldier=barracks.buildQ[0];
  assert(soldier.paused && soldier.autoPaused);
  assert.equal(soldier.paid,99);
  assert.equal(player.money,0);
  assert.equal(g.units.length,0);
  player.money+=1;
  run(.1);
  assert.equal(player.money,0);
  assert.equal(g.units.length,1);
  g.units.length=0;

  player.money=start;
  build('power');order('engineer');
  run(.25);
  order('power','laneRClick');order('engineer','unitRClick');
  step(1/120);
  const paid=main.queue.paid+barracks.buildQ[0].paid;
  assert(paid>0 && paid<COST.power+COST.engineer);
  run(2);
  assert.equal(player.money,start-paid);
  assert(main.queue.paused && barracks.buildQ[0].paused);
  order('power','laneRClick');order('engineer','unitRClick');
  step(1/120);
  assert.equal(player.money,start);
  assert.equal(main.queue,null);
  assert.equal(barracks.buildQ.length,0);
}

// Concurrent orders cannot spend the same credit. An occupied exit cannot bill twice.
player.money=1;
build('power');order('ifv');
run(2);
assert.equal(main.queue.paid + factory.buildQ[0].paid,1);
assert(main.queue.autoPaused && factory.buildQ[0].autoPaused);
const exit=OUFactory.exit(factory,g.TILE);
const blocker=g.addUnit(TEAM.PLAYER,'tank',exit.x,exit.y);
player.money=COST.power+COST.ifv-1;
run(3);
assert.equal(main.ready,'power');
assert(factory.buildQ[0].spawnReady);
assert.equal(factory.buildQ[0].paid,COST.ifv);
assert.equal(player.money,0);
player.money=7;
run(1);
blocker.alive=false;
run(3);
assert.equal(factory.buildQ.length,0);
assert.equal(player.money,7);

yard.hp=yard.hpMax-3;
yard.repairOn=true;
player.money=1;
run(.5);
assert.equal(player.money,0);
assert.equal(yard.hp,yard.hpMax-2);
player.money=2;
yard.repairOn=true;
run(.5);
assert.equal(yard.hp,yard.hpMax);
assert.equal(player.money,0);

// The player's one-second option does not speed up or fund enemy construction.
const ai=g.ai.getState();
enemy.money=COST.power;
state._enemyMoneyT=100;
ai.build.queue={kind:'power',t:0,tNeed:economy.getBaseBuildTime('power'),cost:COST.power,paid:0};
run(1);
assert(ai.build.queue && ai.build.queue.paid>0);
assert.equal(ai.build.queue.paid+enemy.money,COST.power);
run(9);
assert.equal(ai.build.ready,'power');
assert.equal(enemy.money,0);
assert.equal(player.money,0);
console.log('Credit drain, repairs, holds, refunds, fast production, shared funds, dispatch and enemy economy passed');
