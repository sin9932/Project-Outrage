// Use regular commands and simulation ticks. No rendering between launch and hit.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const g = require('./game-fixture.cjs');
const {state, TILE:T, combatFx:fx, hqWork, mcv} = g;
const recorded=[];
OUFieldAudio.at=(key,src,tile)=>{
  assert(Number.isFinite(src.x) && Number.isFinite(src.y));
  if(tile)assert.equal(tile,T);
  recorded.push(key);
  return true;
};
OUFieldAudio.play=key=>recorded.push(key);
const announcements=[];
OUFieldAudio.say=k=>announcements.push(k);
OUFieldAudio.radio=()=>{};
const count=k=>recorded.filter(x=>x===k).length;
const step=(n=1)=>{while(n--){state.t+=1/60;g.sim.tickSim(1/60);}};
g.setFog(false);
state.t=20;
g.addBuilding(0,'hq',3,3);
g.addBuilding(1,'hq',30,28);
for(const [j,kind] of ['tank','ifv'].entries()){
  const u=g.addUnit(0,kind,T*12,T*(12+j*2));
  state.selection.clear();state.selection.add(u.id);step();
  g.commands.issueForceFirePos(u.x+2*T,u.y-2*T);
  for(let i=0;i<60&&!fx.flashes.length;i++)step();
  assert.equal(fx.flashes[0].fx,kind);
  assert(fx.flashes.every(f=>f.silent),'visuals cannot replay queued launches');
  u.order={type:'idle'};u.target=null;
  step(74);
  assert.equal(count(kind),1);
  assert.equal(count(kind==='tank'?'shellHit':'missileHit'),kind==='tank'?1:2);
  assert.equal(fx.flashes.length,0);
}
hqWork.reset();
const assemblies=[];
OUFieldAudio.assemble=b=>assemblies.push(b);
const stopped=[];
OUFieldAudio.stopAssembly=b=>stopped.push(b);
Object.assign(state.build,{active:true,kind:'repair'});
Object.assign(state.hover,{wx:T*8.5,wy:T*4.5});
announcements.length=0;
g.economy.tryPlaceBuild();
const depot=assemblies[0];
assert.equal(depot.kind,'repair');
assert.equal(assemblies.length,1);
assert.deepEqual(announcements,[]);
Object.assign(state.build,{active:true,kind:'repair'});
g.economy.tryPlaceBuild();
assert.equal(assemblies.length,1,'blocked footprint plays no assembly');
assert.deepEqual(announcements,['cannotBuild']);
Object.assign(state.hover,{wx:T*21.5,wy:T*25.5});
g.economy.tryPlaceBuild();
assert.deepEqual(announcements,['cannotBuild','cannotBuild']);
assert(state.build.active,'invalid site stays selectable');
assert.equal(assemblies.length,1);
state.build.active=false;state.build.kind=null;
const sold=g.addBuilding(0,'repair',15,19);
g.sellBuilding(sold);g.sellBuilding(sold);
assert.equal(count('sale'),1);
state.t+=1.59;hqWork.tick();
assert.equal(count('lock'),0);
state.t+=.02;hqWork.tick();hqWork.tick();
assert.equal(count('lock'),0,'placement already includes the latch');
assert.deepEqual(stopped,[sold]);
assert.equal(hqWork.stats().events,1);
g.applyDamage(depot,depot.hpMax/2-1);
assert.equal(count('collapse'),0);
g.applyDamage(depot,1);
g.applyDamage(depot,1);
assert.equal(count('collapse'),1);
depot.hp=depot.hpMax;
g.applyDamage(depot,depot.hpMax*.6);
assert.equal(count('collapse'),2);
g.applyDamage(depot,depot.hpMax);
assert.equal(count('structure'),1);
const lost=g.addBuilding(0,'repair',17,5);
g.applyDamage(lost,lost.hpMax);
state.t+=2;hqWork.tick();
assert.equal(count('structure'),2);
assert.equal(count('collapse'),2,'lethal damage skips partial collapse');
assert.equal(count('lock'),0,'destroyed before finishing');
assert(stopped.includes(lost));
const m=g.addUnit(0,'mcv',T*22.5,T*24.5);
m.bodyYaw=OUMCV.heading;state.mcvRedeploy=true;
assert(mcv.requestDeploy(m));mcv.tick(1/60);
const yard=g.buildings.find(b=>b._mcvOriginId===m.id);
assert.equal(yard._mcvPhase,'deploy');
state.t+=.81;mcv.tick(1/60);
assert.equal(count('lock'),1);
assert(mcv.requestRepack(yard,m.x+T,m.y));
state.t+=.81;mcv.tick(1/60);
assert.equal(count('deploy'),2);
assert.equal(count('sale'),1,'packing is not salvage');
assert.equal(count('lock'),1);
g.addBuilding(0,'power',24,8);
const sentry=g.addBuilding(0,'turret',19,9);
sentry.forceFire={mode:'pos',x:T*21,y:T*10};
state.t+=4;step(160);
assert(count('turret')>0);
// Submit through the same economy queue used by the sidebar.
const order=kind=>{
  g.economy.enqueueEcon({type:'setBuild',kind});
  g.tickEconomyPre(1/60);
};
state.player.money=5000;
announcements.length=0;
order('power');
order('power');
order('barracks');
assert.deepEqual(announcements,['building','cantOrder','cantOrder']);
const lane=state.buildLane.main;
assert.equal(lane.queue.kind,'power');
assert.equal(lane.fifo.length,0);
lane.queue.paused=true;
order('power');
assert(!lane.queue.paused);
assert.deepEqual(announcements.slice(3),['building'],'resuming acknowledges the existing order');
order('turret');
assert.equal(announcements.at(-1),'building','defense lane is independent');
lane.queue.t=lane.queue.tNeed;
g.tickEconomyPre(1/60);
assert.equal(lane.ready,'power');
announcements.length=0;
order('barracks');
order('power');
assert(state.build.active);
order('barracks');
order('power');
assert(!state.build.active);
assert.deepEqual(announcements,['cantOrder','cantOrder'],'READY and placement block only conflicting orders');
announcements.length=0;
for(const team of [0,1]){
  const blocked=g.addUnit(team,'mcv',4.5*T,4.5*T);
  assert(!mcv.requestDeploy(blocked));
}
assert.deepEqual(announcements,['cannotBuild'],'only the player hears a blocked MCV');
// Unit categories announce the first order and a manual resume, never an extra copy.
announcements.length=0;
const queue=(kind,type='queueUnit')=>g.economy.enqueueEcon({type,kind});
queue('sniper');
g.tickEconomyPre(1/60);
assert.deepEqual(announcements,[],'failed prerequisites do not acknowledge production');
g.addBuilding(0,'barracks',10,24);
g.addBuilding(0,'factory',15,24);
g.addBuilding(0,'radar',8,17);
queue('engineer');queue('infantry');queue('sniper');queue('ifv');queue('tank');
g.tickEconomyPre(1/60);
assert.deepEqual(announcements,['training','building']);
for(let i=1;i<=g.economy.QCAP;i++)queue('engineer');
g.tickEconomyPre(1/60);
assert.equal(announcements.length,2);
assert.equal(g.economy.prodTotal.engineer,g.economy.QCAP);
queue('engineer','unitRClick');queue('ifv','unitRClick');
g.tickEconomyPre(1/60);
assert.deepEqual(announcements.slice(2),['hold','hold']);
queue('engineer');queue('ifv');
g.tickEconomyPre(1/60);
assert.deepEqual(announcements.slice(4),['training','building']);
assert.equal(g.economy.prodTotal.engineer,g.economy.QCAP,'resume works at the cap');
assert.equal(g.economy.prodTotal.ifv,1,'resume does not add a unit');
const dir=__dirname+'/../asset/prerendered/industry-v29/';
const {version,sequences:s,paint}=JSON.parse(fs.readFileSync(dir+'manifest.json'));
assert.equal(version,29);assert.equal(paint,'share');
assert.equal(s['hq-build'].duration,OUMCV.seconds);
assert.equal(s['hq-work'].duration,OUHQWork.seconds);
assert.equal(s['repair-build'].duration,OUTech.assemblySeconds('repair'));
for(const kind of ['hq','repair']){
  for(const state of ['idle','damaged','offline','damagedOffline','build','damagedBuild']){
    const seq=s[kind+'-'+state];
    assert.equal(seq.res,s[kind+'-idle'].res);
    assert.equal(seq.frames.length,seq.count);
    if(state==='damaged'||state==='damagedOffline')assert(seq.burns&&seq.count>1);
  }
}
const atlas=new Map();
for(const seq of Object.values(s))for(const f of seq.frames)for(const part of [f.shadow,f.color]){
  for(const r of part.base?[part.base,...part.patches]:[part]){
    assert.match(r.page,/^\.\.\/industry-v29\/[\w-]+\.webp$/);
    if(!atlas.has(r.page)){
      const bin=fs.readFileSync(dir+r.page);
      const header=bin.toString('ascii',8,16);
      if(header==='WEBPVP8L'){
        const dims=bin.readUInt32LE(21);
        atlas.set(r.page,[1+(dims&16383),1+((dims>>>14)&16383)]);
      }else{
        assert.equal(header,'WEBPVP8X');
        atlas.set(r.page,[bin.readUIntLE(24,3)+1,bin.readUIntLE(27,3)+1]);
      }
    }
    const [width,height]=atlas.get(r.page);
    assert(r.x>=0&&r.y>=0&&r.x+r.w<=width&&r.y+r.h<=height);
    assert(r.ox>=0&&r.oy>=0&&r.ox+r.w<=seq.res&&r.oy+r.h<=seq.res);
  }
}
console.log('Industry V29 assembly, repack, queue, impact, salvage and '+atlas.size+' sprite pages passed');
