'use strict';
const assert=require('node:assert/strict');
const g=require('./game-fixture.cjs'),T=g.TILE;
const {state}=g;
g.setFog(false);
state.t=30;
function reset(){
  g.units.length=0;
  g.terrain.fill(0);
  g.ore.fill(0);
  g.sim.clearOcc(0);
  state.aiAlert=null;
  state.t+=10;
}
const spawn=(team,kind,x,y)=>g.addUnit(team,kind,(x+.5)*T,(y+.5)*T);
const step=(ai=true)=>{state.t+=1/30;g.sim.tickSim(1/30);if(ai)g.ai.tick();};
function vehicle(kind,team=1){
  const u=spawn(team,kind,12,15);
  u.bodyYaw=u.turretYaw=Math.PI;
  u.order={type:kind==='harvester'?'harvest':'move',x:7.5*T,y:15.5*T,tx:7,ty:15,manual:true};
  if(kind==='harvester'){
    g.ore[15*g.MAP_W+7]=850;
    u.manualOre={tx:7,ty:15};u.carry=65;
  }
  g.sim.setPathTo(u,u.order.x,u.order.y);
  return u;
}
function hit(v,attacker){g.applyDamage(v,5,attacker.id,attacker.team);}
for(const kind of ['tank','harvester']){
  reset();
  const u=vehicle(kind),original=u.order;
  const attackers=[[15,15],[15,14],[15,16],[16,15]].map(([x,y])=>{
    const a=spawn(0,'infantry',x,y);
    a.order={type:'attack',x:a.x,y:a.y,manual:true,lockTarget:true};
    a.target=u.id;return a;
  });
  hit(u,attackers[0]);
  step();
  assert.equal(u.order.type,'pursue');
  assert.equal(u.order.resume,original);
  for(let i=0;i<240 && u.order.type==='pursue';i++){
    assert.equal(u.order.resume,original,'repeated hits overwrote the job');
    if(kind==='harvester')assert.equal(u.carry,65);
    step();
  }
  assert(u.alive && attackers.every(a=>!a.alive),kind+' did not clear nearby attackers');
  assert.equal(u.order,original);
  for(let i=0;i<240;i++)step();
  assert.equal(Math.floor(u.x/T),7);
  assert.equal(Math.floor(u.y/T),15);
  if(kind==='tank')assert.equal(u.order.type,'idle');
  else assert(u.carry>65 && g.ore[15*g.MAP_W+7]<850,'did not restart mining');
}
for(const [kind,team,enemy,range,hidden] of [
  ['ifv',1,0,3,false],['harvester',0,1,3,false],['tank',1,1,3,false],
  ['harvester',1,0,6,false],['harvester',1,0,3,true]
]){
  reset();
  const u=vehicle(kind,team), a=spawn(enemy,'infantry',12+range,15);
  a.hidden=hidden;hit(u,a);step(false);
  assert.notEqual(u.order.type,'pursue');
}
// Disappearing targets, and targets on the other side of an impassable wall.
for(const wall of [false,true]){
  reset();
  const u=vehicle('harvester'),a=spawn(0,'infantry',15,15),job=u.order;
  if(wall)for(let y=0;y<g.MAP_H;y++)g.terrain[y*g.MAP_W+14]=1;
  hit(u,a);step();
  assert.equal(u.order.type,'pursue');
  if(!wall)a.alive=false;
  for(let i=0;i<75 && u.order.type==='pursue';i++)step();
  assert.equal(u.order,job);
  assert.equal(u.carry,65);
}
reset();
// A weapon retaliation check must not cancel the restored movement order.
const blocked=vehicle('tank'),across=spawn(0,'infantry',15,15);
for(let y=0;y<g.MAP_H;y++)g.terrain[y*g.MAP_W+14]=1;
hit(blocked,across);
for(let i=0;i<150;i++)step();
assert.equal(Math.floor(blocked.x/T),7);
assert.equal(blocked.order.type,'idle');
reset();
const refinery=g.addBuilding(1,'refinery',3,10);
const returning=vehicle('harvester'),shot=spawn(0,'infantry',15,15);
returning.order={type:'return',manual:true};returning.target=refinery.id;
hit(returning,shot);step();
assert.equal(returning.order.type,'pursue');
shot.hidden=true;step();
assert.equal(returning.order.type,'return');
assert.equal(returning.target,refinery.id);
assert.equal(returning.carry,65);
reset();
// At this stage the usual wave is six. Four idle units should go after the
// long rally timeout, while a vehicle responding to a hit keeps its job.
state.t=220;
state.enemy.money=600;
const ai=g.ai.getState();
Object.assign(ai,{nextWave:999,nextThink:0,waveT:190,mode:'rally'});
const hq=g.addBuilding(0,'hq',3,3);
g.addBuilding(0,'barracks',9,3);
g.addBuilding(0,'power',5,9);
const wave=[0,1,2,3].map(i=>spawn(1,'tank',26+i,25));
const foe=spawn(0,'infantry',26,22);
hit(wave[0],foe);step();
assert.equal(ai.mode,'attack');
assert.equal(wave[0].order.type,'pursue');
assert(wave.slice(1).every(u=>u.order.type==='attack' && u.target===hq.id));

// The same ten troops at home and near the CPU base must have different
// consequences. A wave must actually move, not only change its mode flag.
reset();
g.addBuilding(1,'hq',32,31);
g.addBuilding(1,'barracks',27,31);
g.addBuilding(1,'power',30,36);
const garrison=Array.from({length:10},(_,i)=>spawn(0,'infantry',3+i%5,13+Math.floor(i/5)));
const squad=[0,1,2,3].map(i=>spawn(1,'infantry',25+i,28));
Object.assign(ai,{nextThink:0,harassNext:999,nextWave:999,waveT:state.t-30,mode:'rally',underRushUntil:0});
step();
assert.equal(ai.mode,'attack');
for(let j=0;j<75;j++)step();
assert(squad.every(u=>u.x<25*T && u.y<28*T),'attack stalled');
for(let i=0;i<garrison.length;i++){
  garrison[i].x=(29.5+i%5)*T;
  garrison[i].y=(26.5+Math.floor(i/5))*T;
}
ai.nextThink=0;
g.ai.tick();
assert.equal(ai.mode,'defend','failed to notice a real incursion on the current tick');
console.log('CPU pursuit, job restoration, exclusions, timeout, attack wave and local defense passed');
