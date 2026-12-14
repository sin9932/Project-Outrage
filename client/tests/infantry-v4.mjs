// Node 24. Exercise the real game simulation and the V4 page selector.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import g from './game-fixture.cjs';
import {infantrySequences,infantryPick,infantryHit} from '../js/infantry_atlas.js';
const motion=globalThis.OUInfantryMotion;
const root='asset/prerendered/infantry-v4/';
const data=JSON.parse(fs.readFileSync(root+'manifest.json'));
const atlas=infantrySequences(data);
const pick=(u,t=g.state.t)=>infantryPick(u,t,atlas);
const at=(u,t,name,i,d)=>{
 const {key,index}=pick(u,t);
 assert.equal(key,'infantry-v4-'+name+'-'+d,data.dirs[d]+' at '+t+' got '+key+' expected '+name);
 assert.equal(index,i,key);
};
const sizes=new Map();
for(const frame of data.frames)for(const r of [frame.color,frame.shadow]){
 if(!sizes.has(r.page)){
  const buf=fs.readFileSync(root+r.page);
  assert.equal(buf.toString('ascii',12,16),'VP8X');
  sizes.set(r.page,[1+buf.readUIntLE(24,3),1+buf.readUIntLE(27,3)]);
 }
 const [w,h]=sizes.get(r.page);
 assert(r.x>0&&r.y>0&&r.x+r.w<w&&r.y+r.h<h&&r.w>0&&r.h>0);
}
assert.equal(data.hz,motion.hz);
assert.equal(data.frames.length,326);
const strideTime=1/11; // 100 ms / 1.10, before rounding to the simulation clock
assert.equal(motion.speed({kind:'infantry'},0),1.10);
for(const kind of ['engineer','sniper','tank'])assert.equal(motion.speed({kind},0),1);
for(const dir of [0,4]){
 const run=atlas['infantry-v4-Run-'+dir];
 // Same six-key cadence and a visible load-to-flight change on either foot.
 assert.equal(run.count,6);
 for(const i of [0,3]){
  const [plant,drive,flight]=run.frames.slice(i,i+3).map(f=>f.color);
  assert(plant.oy>drive.oy && drive.oy>flight.oy && plant.oy-flight.oy>=9);
  assert(flight.w>plant.w+10);
 }
}
assert.throws(()=>infantrySequences({...data,dirs:[...data.dirs].reverse()}));
for(const seq of Object.values(atlas)){
 const origin={x:77,y:98};
 for(const {color} of seq.frames){
  const slot={...color,res:seq.res,size:seq.span*20/Math.SQRT2};
  const k=slot.size/slot.res;
  const point=(x,y)=>({x:origin.x+(color.ox-slot.res/2+x)*k,y:origin.y+(color.oy-slot.res/2+y)*k});
  const mid=Math.floor(color.h/8);
  assert(infantryHit(slot,point((color.bands[2*mid]+color.bands[2*mid+1])/2,4*mid+1),origin));
  assert(!infantryHit(slot,point(-1,4*mid+1),origin));
  assert(!infantryHit(slot,point(0,color.h+1),origin));
 }
 if(seq.effect){
  const [x,y,h]=seq.effect,r=seq.frames[1].color;
  assert(x>=r.ox-seq.res/2&&x<r.ox-seq.res/2+r.w);
  assert(y-h>=r.oy-seq.res/2&&y-h<r.oy-seq.res/2+r.h);
 }
}
for(let d=0;d<8;d++){
 const u={kind:'infantry',id:1000+d,faceDir:d,order:{type:'idle'},vx:0,vy:0};
 for(let i=0;i<15;i++)at(u,i/10,'Idle',i,d);
 u.order={type:'move'};u.vx=100;motion.travel(u,3);
 for(let i=0;i<12;i++){
  at(u,3+i*strideTime,'Run',i%6,d);
  at(u,3+(i+1)*strideTime-.0001,'Run',i%6,d);
 }
 u.order={type:'move'};motion.travel(u,4.14);at(u,4.14,'Run',0,d);
 motion.hit(u,5);
 assert.equal(motion.speed(u,5),.12);
 at(u,5,'Duck',0,d);at(u,5+1/30,'Duck',1,d);
 at(u,5.10,'Crouch',0,d);at(u,5.18,'Down',0,d);at(u,5.22,'Down',1,d);
 at(u,5.25,'Prone',0,d);
 for(let i=0;i<12;i++)at(u,5.44+i/30,'Crawl',i%6,d);
 assert.equal(motion.damage(u,6),.70);assert.equal(motion.speed(u,6),.38);
 u.vx=0;motion.travel(u,6);u.fireDir=d;u.shootCd=.55;
 for(const [t,clip,base] of [[6,'ProneAttack','Prone'],[11,'Attack','Idle']]){
  u.order={type:'attack'};
  motion.shot(u,t);
  const first=pick(u,t);
  assert.equal(atlas[first.key].count,2);
  assert.equal(atlas[first.key].frames[0],atlas['infantry-v4-'+base+'-'+d].frames[0]);
  for(let i=0;i<15;i++)at(u,t+i/30,clip,i<3?0:1,d);
  motion.shot(u,t+.55);at(u,t+.55,clip,1,d);
  u.order={type:'attack'};motion.shot(u,t+.72);at(u,t+.72,clip,0,d);
  const snap=JSON.stringify(u);at(u,t+.85,clip,1,d);assert.equal(JSON.stringify(u),snap);
 }
 at(u,8.5,'Up',0,d);at(u,8.54,'Up',1,d);
 assert.equal(motion.speed(u,8.54),.12);
 assert.equal(motion.speed(u,9),1.10);
 u._engineerDeath=13;
 for(let i=0;i<36;i++)at(u,13+i/30,'Fall',Math.min(i,29),7);
}
console.log('8 directions, 326 silhouettes, rest reuse, 6-step movement, 2-step attacks, 30-frame SE fall and page bounds passed');
const T=g.TILE,dt=1/60;
g.state.t=10;
function step(n=1){
 for(let i=0;i<n;i++){g.state.t+=dt;g.sim.tickSim(dt);}
}
g.addBuilding(0,'hq',3,3);g.addBuilding(1,'hq',30,28);
const u=g.addUnit(0,'infantry',12.5*T,12.5*T);
g.state.selection.add(u.id);
step();
const select=name=>assert.equal(motion.spriteAt(u,g.state.t).name,name);
// Isometric east/west are diagonals in world space. Measure the simulation,
// including a fresh move command reversing direction mid-stride.
for(const sign of [1,-1]){
 g.commands.issueMoveAll(u.x+sign*6*T,u.y-sign*6*T);
 const {x,y}=u;
 step();
 at(u,g.state.t,'Run',0,sign===1?0:4);
 assert(Math.abs(Math.hypot(u.x-x,u.y-y)/dt-257.4)<1e-5);
 step(11);
 at(u,g.state.t,'Run',2,sign===1?0:4);
}
g.commands.issueMoveAll(u.x+6*T,u.y);
let seen=new Set();
for(let j=0;j<50;j++){step();if(pick(u).key.includes('Run'))seen.add(pick(u).index);}
assert.equal(seen.size,6,'move order');
g.applyDamage(u,1);
select('Duck');step(6);select('Crouch');step(6);select('Down');
seen.clear();
for(let j=0;j<45;j++){step();if(pick(u).key.includes('Crawl'))seen.add(pick(u).index);}
assert.equal(seen.size,6,'suppressed move');
g.commands.issueForceFirePos(u.x+160,u.y);step();
select('ProneAttack');assert.equal(pick(u).index,0);
step(6);select('ProneAttack');assert.equal(pick(u).index,1);
g.applyDamage(u,1);select('ProneAttack');
const until=u.proneUntil;
while(g.state.t<until+.5)step();
select('Attack');
g.commands.issueMoveAll(u.x+5*T,u.y);step(12);select('Run');
const other=g.addUnit(1,'infantry',u.x+130,u.y+20);
other.shootCd=30;
g.commands.issueAttack(other.id);
for(let j=0;j<60&&other.hp===other.hpMax;j++)step();
assert(other.hp<other.hpMax);select('Attack');assert.equal(pick(u).index,0);
step(6);select('Attack');assert.equal(pick(u).index,1);
// A lethal last hit must still reach pose two before the unit returns to idle.
other.hp=1;
g.commands.issueAttack(other.id);
for(let j=0;j<80&&other.alive;j++)step();
assert(!other.alive);
step(8);select('Attack');assert.equal(pick(u).index,1);
step(40);select('Idle');
const deaths=[];
globalThis.OUTank3D={infantryReady:true,status:'error',onInfantryDeath:(unit,t)=>deaths.push({...unit,_engineerDeath:t})};
g.applyDamage(u,1000);
assert.equal(u.alive,false);assert.equal(deaths.length,1);
at(deaths[0],g.state.t+.5,'Fall',15,7);
assert(!g.state.selection.has(u.id));
console.log('Live move, suppression, repeat hit, recovery, ground order, attack, last hit and death routing passed');
