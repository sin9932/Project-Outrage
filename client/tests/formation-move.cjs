'use strict';
const assert=require('node:assert/strict');
const g=require('./game-fixture.cjs'),T=g.TILE;
g.setFog(false);
g.state.t=20;
const dt=1/60;
const step=()=>{g.state.t+=dt;g.sim.tickSim(dt);};
function reset(){
  g.state.selection.clear();
  g.units.length=0;
  g.terrain.fill(0);
  g.sim.clearOcc(0);
}
function spawn(kind,x,y){
  const u=g.addUnit(0,kind,(x+.5)*T,(y+.5)*T);
  u.bodyYaw=u.turretYaw=Math.PI;
  g.state.selection.add(u.id);
  return u;
}
// Reversing a command in open ground must move the hull along its own arc.
const lead=spawn('tank',9,19);
g.sim.clearOcc(0);
g.commands.issueMoveAll(28.5*T,19.5*T);
let rolling=0;
for(let i=0;i<90;i++){
  const {x,y,bodyYaw}=lead;
  step();
  if(lead.travelPhase!=='arc' || bodyYaw===lead.bodyYaw)continue;
  const dx=lead.x-x,dy=lead.y-y;
  assert(dx*Math.cos(lead.bodyYaw)+dy*Math.sin(lead.bodyYaw)>0,'stopped on open turn');
  assert(Math.abs(dx*Math.sin(lead.bodyYaw)-dy*Math.cos(lead.bodyYaw))<1e-5,'lateral slip');
  rolling++;
}
assert(rolling>3);
g.commands.issueMoveAll(7.5*T,19.5*T);
for(let i=0;i<480 && lead.order.type!=='idle';i++)step();
assert.equal(Math.floor(lead.x/T),7);

function march(type,count,gate,command='issueMoveAll'){
  reset();
  const cols=Math.ceil(Math.sqrt(count)),half=Math.floor(cols/2),gy=gate?19:29;
  if(gate) for(let y=0;y<g.MAP_H;y++) if(y!==19) g.terrain[y*g.MAP_W+19]=1;
  const group=Array.from({length:count},(_,i)=>spawn(
    type==='mixed'?(i%2?'infantry':'tank'):type,9+Math.floor(i/cols)-half,19+i%cols-half));
  g.sim.clearOcc(0);
  g.commands[command](28.5*T,(gy+.5)*T);
  const goals=new Set(),slots=new Uint8Array(g.terrain.length);
  function occupy(x,y,unit){
    const tile=y*g.MAP_W+x;
    assert.equal(g.terrain[tile],0,'crossed wall');
    slots[tile]+=unit.kind==='tank'?4:1;
    assert(slots[tile]<=4,'exceeded cell capacity at '+x+','+y);
  }
  for(const u of group){
    const o=u.order;
    assert.equal(o.type,command==='issueAttackMove'?'attackmove':'move');
    occupy(o.tx,o.ty,u);
    goals.add([o.tx,o.ty,o.subSlot].join());
  }
  assert.equal(goals.size,count);
  const limit=60*(count>40?70:40);
  for(let j=1;j<=limit;j++){
    step();
    slots.fill(0);
    for(const u of group)occupy(Math.floor(u.x/T),Math.floor(u.y/T),u);
    if(group.every(u=>u.order.type===(command==='issueAttackMove'?'guard':'idle'))){
      for(const u of group)assert(Math.hypot(u.x/T-28.5,u.y/T-gy-.5)<cols*.8+1,'stopped short');
      console.log(type,count,gate?'gap':'open',command,(j*dt).toFixed(2),'s');
      return;
    }
  }
  assert.fail(type+' '+command+' failed to clear the route');
}
march('tank',24,true);
march('infantry',36,true);
march('mixed',32,false);
march('tank',64,true);
march('tank',9,false,'issueForceMoveAll');
march('infantry',12,false,'issueAttackMove');

// Opposing friendly orders should take turns at the same narrow crossing.
// Use a three-cell passage so each approach sees a different entrance.
function crossing(kind){
  reset();
  for(let y=0;y<g.MAP_H;y++)if(y!==19){
    for(let x=19;x<=21;x++)g.terrain[y*g.MAP_W+x]=1;
  }
  const groups=[8,32].map(start=>Array.from({length:16},(_,i)=>{
    const u=spawn(kind,start+i%4,17+Math.floor(i/4));
    u.bodyYaw=start===8?0:Math.PI;
    return u;
  }));
  g.sim.clearOcc(0);
  for(const [i,group] of groups.entries()){
    g.state.selection.clear();
    for(const u of group)g.state.selection.add(u.id);
    g.commands.issueMoveAll((i===0?34.5:6.5)*T,19.5*T);
  }
  const done=()=>groups.every(group=>group.every(u=>u.order.type==='idle'));
  for(let j=0;j<3600 && !done();j++){
    step();
    for(const u of g.units)assert.equal(g.terrain[Math.floor(u.y/T)*g.MAP_W+Math.floor(u.x/T)],0);
  }
  assert(done() && groups[0].every(u=>u.x>29*T) && groups[1].every(u=>u.x<12*T),kind+' crossing blocked');
  console.log(kind,'two opposite groups of 16 crossed');
}
crossing('tank');
crossing('infantry');
