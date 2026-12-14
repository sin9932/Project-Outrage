// Exercise the match queues and compositing pass without browser-specific timing.
const assert=require('node:assert/strict');
const g=require('./game-fixture.cjs');
const lights=globalThis.OUCombatLights;
const calls=[],lines=[],stack=[],noop=()=>{};
let sheets=0;
const ctx={
 globalAlpha:.78,globalCompositeOperation:'source-over',shadowBlur:7,
 beginPath:noop,moveTo(x,y){this.pen=[x,y];},lineTo(x,y){lines.push([...this.pen,x,y]);},fill:noop,ellipse:noop,stroke:noop,
 translate:noop,rotate:noop,transform:noop,fillRect:noop,
 createRadialGradient:()=>({addColorStop:noop}),createLinearGradient:()=>({addColorStop:noop}),
 save(){stack.push([this.globalAlpha,this.globalCompositeOperation,this.shadowBlur]);},
 restore(){[this.globalAlpha,this.globalCompositeOperation,this.shadowBlur]=stack.pop();},
 drawImage(src,sx,sy,sw,sh,x,y,w,h){
  assert.equal(this.globalCompositeOperation,'lighter');
  assert([x,y,w,h].every(Number.isFinite)&&w>0&&h>0);
  assert(this.globalAlpha>0&&this.globalAlpha<=.78);
  calls.push({col:sx/sw,tint:sy/sh,x:x+w/2,y:y+h/2,w,h});
 }
};
const element=document.createElement;
document.createElement=k=>{assert.equal(k,'canvas');sheets++;return {getContext:()=>ctx};};
function paint(effects,opt={}){
 calls.length=lines.length=0;
 const record=JSON.stringify(effects);
 lights.draw(ctx,{bullets:[],traces:[],flashes:[],project:(x,y)=>({x,y}),
  visible:()=>true,inView:()=>true,zoom:1,heightToScreen:.6,player:0,...effects,...opt});
 assert.equal(JSON.stringify(effects),record,'draw mutated a shot');
 assert.equal(stack.length,0);assert.equal(ctx.globalAlpha,.78);
 assert.equal(ctx.globalCompositeOperation,'source-over');assert.equal(ctx.shadowBlur,7);
 return calls.filter(c=>c.col===0&&c.w>1.9*c.h);
}
const trace={kind:'mg',fx:'infantry',x0:10,x1:310,y0:80,y1:80,z0:25,team:0,maxLife:.11,life:.09};
assert.equal(paint({traces:[{...trace,delay:.02}]}).length,0);
const [impactGlow]=paint({traces:[{...trace,z1:40}]});
assert.deepEqual(lines,[[10,65,310,56]],'entity height also lifts the tracer');
assert.equal(impactGlow.y,56,'glow tracks the endpoint');
for(const kind of ['mg','snip']){
 const t={...trace,kind};
 for(const life of [.11,.07,.001]){
  const [pool]=paint({traces:[{...t,life}]});
  assert.deepEqual(lines,[[10,65,310,80]],'the whole beam flashes in place');
  if(life>.01)assert(pool.x===310&&pool.y===80);
 }
 paint({traces:[t]},{visible:()=>false});
 assert(!calls.length&&!lines.length);
 paint({traces:[t]},{inView:()=>false});
 assert(!calls.length&&!lines.length);
 paint({traces:[t]},{visible:x=>x<60||x>260});
 assert.equal(lines.length,2);
 assert(lines[0][2]<60&&lines[1][0]>260,'beam crossed fog');
}
const shell={kind:'shell',x:70,y:150,x0:20,y0:150,x1:120,y1:150,z0:30,h:18,t:.5};
for(const z of [.75,1,2.5]){
 const [pool]=paint({bullets:[shell]},{zoom:z});
 assert.equal(pool.y,150);assert.equal(pool.x,70);assert(pool.w>=100*z&&pool.w<130*z);
 assert(calls.some(c=>c.col===1&&Math.abs(c.y-(150-27*z))<.001));
}
const missiles=[0,1].map(team=>({kind:'missile',x:10+team*30,y:85,z:18,team}));
assert.deepEqual(paint({bullets:missiles}).map(c=>c.tint),[3,4]);
assert.equal(paint({bullets:Array(120).fill(shell)}).length,120);
assert.equal(sheets,1);
const strokes=[];
ctx.stroke=function(){strokes.push(this.strokeStyle);};
const teamColors={player:'#49dd33',enemy:'#a848d0'};
for(const team of [0,1]){
 const ink=team===0?teamColors.player:teamColors.enemy;
 for(const [kind,fx] of [['snip','sniper'],['mg','ifv'],['snip','ifv'],['mg','infantry']]){
  strokes.length=0;
  paint({traces:[{...trace,kind,fx,team}]},{teamColors});
  assert.equal(strokes[0],fx==='infantry'?'#ffd47a':ink);
 }
 const trail=[{x:1,y:4},{x:15,y:6}];
 strokes.length=0;
 paint({missileTrailFades:[{trail,team,life:.24}],bullets:[{...missiles[team],_trail:trail}],
   flashes:[{fx:'impact',team,missile:true,life:.09,maxLife:.10,x:3,y:4,r:44}]},{teamColors});
 assert.deepEqual(strokes,[ink,ink,ink],"trail, residual trail and impact ring");
 assert(calls.every(c=>c.tint===(team?4:3)));
}
assert.equal(sheets,2,'one cached atlas for each color change, shared by both teams');
teamColors.player='#eda';
strokes.length=0;
paint({traces:[{...trace,kind:'snip'}]},{teamColors});
assert.equal(strokes[0],'#eeddaa');
paint({traces:[trace]});
assert.equal(sheets,4);
document.createElement=element;
const T=g.TILE;
g.state.t=5;g.addBuilding(0,'hq',3,3);g.addBuilding(1,'hq',30,28);
function step(n=1){while(n--){g.state.t+=1/60;g.sim.tickSim(1/60);}}
const fx=g.combatFx;
for(const [j,kind]of ['infantry','sniper','tank','ifv'].entries()){
 const u=g.addUnit(0,kind,T*12,T*(12+j*2));
 g.state.selection.clear();g.state.selection.add(u.id);step();
 g.commands.issueForceFirePos(u.x+2*T,u.y-2*T);
 for(let i=0;i<60&&!fx.flashes.length;i++)step();
 assert.equal(fx.flashes[0].fx,kind);
 if(kind==='ifv'){
  assert.equal(fx.bullets.length,2);
  assert.notEqual(fx.flashes[0].x,fx.flashes[1].x);
  assert(fx.bullets.every(b=>b.kind==='missile'));
 }else if(kind==='tank'){
  const b=fx.bullets[0];assert.equal(b.kind,'shell');
  assert.equal(fx.flashes[0].z,b.z0);assert.equal(fx.flashes[0].x,b.x0);
 }else{
  if(kind==='infantry'){
   assert.equal(fx.flashes.length,3);
   assert.equal(fx.flashes.filter(f=>!f.silent).length,1);
  }
  assert.equal(fx.traces[0].fx,kind);
  assert.equal(fx.traces[0].maxLife,kind==='sniper' ? .1 : .055);
  assert.equal(paint(fx).length,0);
  while(fx.traces[0].delay>0)step();
 }
 assert(paint(fx).length>0);
 u.order={type:'idle'};u.target=null;
 let impact=false,fade=false;
 for(let k=0;k<74;k++){
  step();paint(fx);impact||=fx.flashes.some(f=>f.fx==='impact');
  fade||=fx.missileTrailFades.length>0;
 }
 if(kind==='tank'||kind==='ifv')assert(impact);
 if(kind==='ifv')assert(fade);
 assert(Object.values(fx).every(a=>a.length===0));
}
// Transport modes keep the IFV attachment. The passenger never starts a
// dismounted recovery or leaves an extra pair of missiles in the queue.
for(const passKind of ['infantry','sniper']){
 const u=g.addUnit(0,'ifv',T*16.5,T*16.5);
 const passenger=g.addUnit(0,passKind,u.x,u.y);
 passenger.inTransport=true;passenger.hidden=true;
 u.passKind=passKind;u.passengerId=passenger.id;
 g.state.selection.clear();g.state.selection.add(u.id);step();
 g.commands.issueForceFirePos(u.x+2*T,u.y-2*T);
 for(let i=0;i<80&&!fx.traces.length;i++)step();
 assert.equal(fx.bullets.length,0);
 assert.equal(fx.traces[0].kind,passKind==='sniper'?'snip':'mg');
 assert.equal(fx.traces[0].fx,'ifv');
 if(passKind==='infantry'){
  assert.equal(fx.flashes[0].sound,'crew');
  assert.equal(fx.flashes.filter(f=>!f.silent).length,1);
 }
 assert(fx.traces[0].z0>0);
 assert(!passenger.firePose);
 assert(paint(fx).length>0);
 u.order={type:'idle'};u.target=null;
 step(80);
}
assert.equal(sheets,4);
console.log('Live match queues, four light styles, fog, zoom, 120 lights, shot timing, fade and state isolation passed');
