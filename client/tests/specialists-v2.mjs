// Node 24. Run with the same scripts and commands as a match.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import g from './game-fixture.cjs';
import {specialistSequences,infantryPick,infantryHit} from '../js/infantry_atlas.js';
const motion=globalThis.OUInfantryMotion;
const root='asset/prerendered/specialists-v2/';
const data=JSON.parse(fs.readFileSync(root+'manifest.json'));
const atlas=specialistSequences(data);
const pick=(u,t=g.state.t)=>infantryPick(u,t,atlas);
const at=(u,t,name,i,d=u.faceDir)=>{
 const {key,index}=pick(u,t);
 assert.equal(key,u.kind+'-v2-'+name+'-'+d);
 assert.equal(index,i,key+' at '+t);
};
assert.equal(data.frames.length,692);
assert.throws(()=>specialistSequences({...data,hz:60}));
const sizes=new Map();
for(const frame of data.frames)for(const r of [frame.color,frame.shadow]){
 if(!sizes.has(r.page)){
  const b=fs.readFileSync(root+r.page);
  assert.equal(b.toString('ascii',12,16),'VP8X');
  sizes.set(r.page,[1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)]);
 }
 const [w,h]=sizes.get(r.page);
 assert(r.x>0&&r.y>0&&r.x+r.w<w&&r.y+r.h<h);
}
for(const seq of Object.values(atlas)){
 for(const {color} of seq.frames){
  const slot={...color,res:seq.res,size:seq.span*20/Math.SQRT2};
  const k=slot.size/slot.res,origin={x:36,y:46};
  const point=(x,y)=>({x:origin.x+(color.ox-slot.res/2+x)*k,y:origin.y+(color.oy-slot.res/2+y)*k});
  const mid=Math.floor(color.h/8);
  assert(infantryHit(slot,point((color.bands[2*mid]+color.bands[2*mid+1])/2,4*mid+1),origin));
  assert(!infantryHit(slot,point(-1,4*mid+1),origin));
 }
 if(seq.effect){
  const [x,y,h]=seq.effect,r=seq.frames[1].color;
  assert(x>=r.ox-seq.res/2&&x<r.ox-seq.res/2+r.w);
  assert(y-h>=r.oy-seq.res/2&&y-h<r.oy-seq.res/2+r.h);
 }
}
for(const kind of ['engineer','sniper'])for(let d=0;d<8;d++){
 const u={kind,faceDir:d,fireDir:d,order:{type:'move'},vx:120};
 at(u,0,'Idle',0);
 motion.travel(u,1);
 const tech=kind==='engineer';
 for(let i=0;i<30;i++)at(u,1+i*(tech?2:3)/36,tech?'Run':'Stalk',i%(tech?9:14));
 motion.hit(u,5);
 at(u,5,'Lower',0);at(u,5.3,'Prone',0);
 for(let i=0;i<12;i++)at(u,5.44+i/36,'Crawl',i%6);
 u.vx=0;motion.travel(u,5.9);at(u,5.9,'Prone',0);
 if(!tech)for(const [t,low]of [[6,'Prone'],[10,'']]){
  motion.shot(u,t);
  const name=low+'Attack';
  for(let i=0;i<15;i++)at(u,t+i/30,name,i<3?0:1);
  assert(!motion.cycling(u,t+14/30));
  for(let i=0;i<24;i++){
   at(u,t+(15+i)/30,low+'Cycle',i>>1);
   assert.equal(motion.speed(u,t+(15+i)/30),0);
  }
  assert(!motion.cycling(u,t+39/30));
  assert.equal(pick(u,t+39/30).key,kind+'-v2-'+(low||'Idle')+'-'+d);
 }
 u._engineerDeath=14;
 for(let i=0;i<35;i++)at(u,14+i/30,'Fall',Math.min(29,i),7);
}
console.log('692 frame pairs, page bounds, picking, movement, both two-pose attacks, recovery and distinct SE falls passed');
// Synchronously suppress moving units. A second hit must not restart the cycle.
const group=['infantry','engineer','sniper'].map(kind=>({kind,faceDir:0,order:{type:'move'},vx:110}));
for(const a of group){motion.travel(a,1);motion.hit(a,2);}
for(let frame=0;frame<150;frame++){
 const t=2+frame/60;
 if(frame===46)for(const a of group)motion.hit(a,t);
 const poses=group.map(a=>motion.spriteAt(a,t));
 if(frame>=27){
  assert(poses.every(p=>p.name==='Crawl'&&p.tick===poses[0].tick));
  assert.equal(poses[0].tick,Math.floor((t-2.44)*36+1e-6));
 }
}
const T=g.TILE,dt=1/60;
g.state.t=10;
function step(n=1){while(n--){g.state.t+=dt;g.sim.tickSim(dt);}}
g.addBuilding(0,'hq',3,3);g.addBuilding(1,'hq',30,28);
const u=g.addUnit(0,'sniper',12.5*T,12.5*T);
g.state.selection.add(u.id);
step();g.commands.issueForceFirePos(u.x+160,u.y);step();
at(u,g.state.t,'Attack',0);
step(6);at(u,g.state.t,'Attack',1);
step(24);at(u,g.state.t,'Cycle',0);
const {x,y}=u;
g.commands.issueMoveAll(x+5*T,y);step(12);
g.commands.issueMoveAll(x-5*T,y);step(35);
assert.equal(u.x,x);assert.equal(u.y,y);
step(3);assert(u.x<x);assert.match(pick(u).key,/Stalk/);
g.applyDamage(u,1);step(30);assert.match(pick(u).key,/Crawl/);
const deaths=[];
globalThis.OUTank3D={status:'disabled',hasSpecialist:k=>k==='sniper'||k==='engineer',
 onInfantryDeath:(unit,t)=>deaths.push({...unit,_engineerDeath:t})};
const tech=g.addUnit(0,'engineer',14.5*T,14.5*T);
g.state.selection.clear();g.state.selection.add(tech.id);
g.commands.issueMoveAll(tech.x,tech.y+5*T);step(8);
assert.match(pick(tech).key,/Run/);
for(const a of [u,tech]){
 g.applyDamage(a,1000);
 assert(!a.alive);at(deaths.at(-1),g.state.t+.5,'Fall',15,7);
}
assert.equal(deaths.length,2);
console.log('Live commands, hold with two destination changes, recovery, crawl and death routing passed');
