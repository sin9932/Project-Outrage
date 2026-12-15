'use strict';
const assert=require('node:assert/strict');
const g=require('./game-fixture.cjs');
const {state:s,economy:e,buildings:list,TILE:T}=g;
g.setFog(false);g.terrain.fill(0);g.ore.fill(0);g.treeHp.fill(0);
g.addBuilding(0,'hq',2,2);g.addBuilding(1,'hq',32,32);
g.addBuilding(0,'power',8,3);g.addBuilding(0,'barracks',10,4);
s.t=20;s.debug.fastProd=true;s.player.money=1200;
const at=(x,y)=>OUWall.at(list,x,y);
function step(){
 s.t+=1/60;g.tickEconomyPre(1/60);e.tickEconomyPost(1/60);
}
function build(tx,ty){
 e.enqueueEcon({type:'setBuild',kind:'wall'});
 for(let j=0;j<101;j++)step();
 assert.equal(s.buildLane.def.ready,'wall');
 e.enqueueEcon({type:'setBuild',kind:'wall'});step();
 assert(s.build.active&&s.build.kind==='wall');
 s.hover.wx=(tx+.5)*T;s.hover.wy=(ty+.5)*T;
 e.tryPlaceBuild();
}
assert.equal(g.COST.wall,100);
assert.equal(OUTech.buildPrereq.wall.includes('barracks'),true);
build(4,9);build(9,9);
assert.equal(s.player.money,1000);
for(let x=4;x<=9;x++){
 const b=at(x,9);assert(b?.alive&&!b.selectable);
 assert.equal(g.buildOcc[9*g.MAP_W+x],1);
 assert.equal(b.wallLinks,(x>4?4:0)|(x<9?1:0));
 assert.equal(b.hpMax,300);
}
const enemy=g.addBuilding(1,'wall',10,9);assert.equal(enemy.wallLinks,0);
const left=at(4,9),mid=at(6,9);
assert.equal(OUWall.intercept(list,{x:6.5*T,y:8*T},{x:6.5*T,y:11*T},T),mid);
assert.equal(OUWall.strike(mid,150,()=>.5),false);
g.applyDamage(mid,999,null,1);assert.equal(mid.hp,300);
const user=g.addUnit(0,'engineer',3*T,9*T);s.selection.add(user.id);
g.commands.issueEngineerRepair(mid.id);assert.equal(user.order.type,'idle');
for(const stage of [1,2,3]){
 g.applyDamage(mid,300,null,1,false,true);assert.equal(mid.wallStage,stage);
 assert.equal(!!at(6,9),stage!==3);
 assert.equal(g.buildOcc[9*g.MAP_W+6],stage===3?0:1);
}
assert.equal(at(5,9).wallLinks,4);assert.equal(at(7,9).wallLinks,1);
assert(s.wallDust.at(-1).breach);
assert.equal(OUWall.intercept(list,{x:6.5*T,y:8*T},{x:6.5*T,y:11*T},T),null);
assert.equal(left.hp,300);
g.sellBuilding(at(8,9));assert.equal(s.player.money,1000,'free filler cannot be farmed');
g.sellBuilding(left);assert.equal(s.player.money,1050);
build(12,9);assert(!at(11,9),'cannot connect through opposing walls');
g.terrain[11*g.MAP_W+12]=1;build(12,13);
assert(!at(12,10)&&!at(12,12),'do not bridge obstacles');
build(29,26);assert(!at(29,26)&&s.build.active,'no chain expansion outside the base');
console.log('Wall queue, footprint, teams, continuity, cover, damage, breach, sale, radius and obstacles passed');
