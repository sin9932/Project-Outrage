// Headless game logic. Load real client scripts in entry-point order.
// Skip audio, DOM rendering and map I/O. No gameplay functions are substituted.
const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
process.chdir(__dirname+'/..');
const empty=()=>{}, node={width:1440,height:900,style:{},addEventListener:empty,getContext:()=>({fillRect:empty,createRadialGradient:()=>({addColorStop:empty})}),getBoundingClientRect:()=>({left:0,top:0,width:1440,height:900})};
globalThis.window=globalThis;
Object.assign(globalThis,{location:{search:'?debug=1'},document:{getElementById:()=>node,addEventListener:empty,createElement:()=>node,querySelector:()=>null,querySelectorAll:()=>[],body:node,documentElement:node},innerWidth:1440,innerHeight:900,Image:class{},Audio:class{addEventListener(){} pause(){} play(){return Promise.resolve()}},addEventListener:empty,requestAnimationFrame:empty});
for(const [,file] of fs.readFileSync('index.html','utf8').matchAll(/src="\.\/js\/([^"?]+\.js)/g)){
 if(['tank_bootstrap.js','ou_ui.js','bgm.js','ou_pregame.js','render.js','map.js','atlas_tp.js','buildings.js','ou_input.js'].includes(file))continue;
 vm.runInThisContext(fs.readFileSync('js/'+file,'utf8'),{filename:file});
}
const g=OUTankTest,dt=1/60,T=g.TILE;
g.state.t=10;
const b=g.addBuilding(0,'repair',12,12),p=g.service.port(b);
g.addBuilding(0,'hq',3,3);g.addBuilding(1,'hq',30,24);
assert.equal(g.COST.repair,800);assert.equal(b.tw,3);assert.equal(b.th,3);
assert.equal(g.buildOcc[b.ty*g.MAP_W+b.tx],1);
assert(!g.sim.canEnterTile({kind:'tank',team:0},13,13),'closed during construction');
g.state.t+=2;
function tick(frames=1){
 for(let n=0;n<frames;n++){
   g.state.t+=dt;g.service.tick(dt);g.sim.tickSim(dt);
 }
}
function waitFor(phase,frames=1100){
 for(let n=0;n<frames;n++){if((b.bay?.phase||'idle')===phase)return;tick();}
 throw Error('Timed out entering '+phase+' '+JSON.stringify(b.bay)+' '+JSON.stringify(g.units.filter(u=>u.alive).map(u=>[u.x,u.y,u.order,u.hp,u._serviceLock])));
}
function spawn(kind='tank',distance=0){
 const u=g.addUnit(0,kind,p.x,p.y+distance*T);u.hp-=150;u.bodyYaw=OUService.heading;
 g.state.selection.clear();g.state.selection.add(u.id);tick();
 assert(g.service.orderSelected(b));assert.equal(b.bay?.uid,u.id);
 return u;
}
let u=spawn('tank',3);waitFor('work');tick(30);
console.log('Working',u.hp,g.state.player.money);
assert.equal(u.hp,265);assert.equal(g.state.player.money,9995);
for(const kind of ['tank','harvester','ifv','mcv']){
 if(kind!=='tank'){u=spawn(kind);waitFor('work');tick(41);}
 assert.equal(u.x,b.x);assert.equal(u.y,b.y);
 assert.equal(OUService.welding(b),true);
 const cash=g.state.player.money;
 assert(g.service.sell(u));assert(!g.service.sell(u));
 assert(!u.alive&&!g.state.selection.has(u.id)&&b.alive);
 assert(!OUService.welding(b));assert.equal(g.state.player.money-cash,g.COST[kind]/2);
 waitFor('idle',55);console.log(kind,'sold',g.state.player.money-cash,'once, idle');
}
u=spawn('tank');waitFor('work');tick(7);u.alive=false;tick();
assert.equal(b.bay.phase,'fold');assert(!OUService.welding(b));waitFor('idle',55);
u=spawn('tank');waitFor('open');tick(14);const f=b.bay.open;assert(g.service.sell(u));assert.equal(b.bay.open,f);tick();assert(b.bay.open<f);waitFor('idle');
console.log('target loss, early fold passed');
u=spawn();waitFor('work');g.state.player.money=0;tick(30);assert.equal(b.bay.phase,'hold');assert.equal(u.hp,250);
g.state.player.money=25;tick(2);assert(OUService.welding(b));
waitFor('idle');assert.equal(u.hp,u.hpMax);assert.equal(g.state.player.money,0);assert(!u._serviceLock);assert.equal(u.x,p.x);assert.equal(u.y,p.y);
assert(!g.service.sell(u));assert(!g.service.request(b,u));u.alive=false;tick();
console.log('empty wallet, resume, full, exit, no outside sale passed');
g.state.player.money=500;
u=spawn();waitFor('work');tick(25);u.order={type:'move',x:p.x+T*3,y:p.y};
waitFor('idle');tick(150);assert(Math.abs(u.x-(p.x+T*3))<18);u.alive=false;tick();
console.log('interrupted order resumed');
// Deck traffic and building placement use different occupancy checks.
for(const kind of ['tank','ifv','mcv','harvester']){
 const through=g.addUnit(0,kind,b.x-3*T,b.y);through.hp-=100;through.bodyYaw=0;
 through.order={type:'move',x:b.x+3*T,y:b.y,manual:true};
 g.sim.setPathTo(through,through.order.x,b.y);const before=g.state.player.money;
 let middle=false;
 for(let n=0;n<570;n++){
   tick();
   if(n===1){
     for(let x=12;x<=14;x++)for(let y=12;y<=14;y++)assert(g.sim.canEnterTile(through,x,y),kind+' seamless deck '+x+','+y);
     assert(!g.sim.canEnterTile({kind:'infantry',team:0},13,13));
     assert(g.footprint.isBlockedFootprint(13,13,1,1,'power'));
   }
   if(Math.abs(through.x-b.x)<.1*T&&Math.abs(through.y-b.y)<.1*T)middle=true;
   assert(!b.bay&&!through._serviceLock);
   if(through.x>b.x+2*T)break;
 }
 assert(middle&&through.x>b.x+2*T,kind+' should cross the centre');
 assert.equal(g.state.player.money,before);
 through.alive=false;tick();
}
console.log('through traffic on all nine tiles, placement reservation, no automatic charges passed');
u=spawn();waitFor('work');u.hp=u.hpMax-0.5;tick();
assert.equal(b.bay.phase,'exit');assert(u.y>b.y&&b.bay.open>.9&&u._serviceLeaving);waitFor('idle');
assert.equal(u.x,p.x);assert.equal(u.y,p.y);u.alive=false;tick();
const block=g.addUnit(0,'tank',p.x,p.y);tick();
u=g.addUnit(0,'tank',b.x-3*T,b.y);u.hp-=42;tick();assert(g.service.request(b,u));
waitFor('open');assert.equal(u.x,b.x);assert.equal(u.y,b.y);assert.equal(u.bodyYaw,Math.PI/2);
waitFor('idle');assert.equal(u.hp,u.hpMax);assert.equal(u.x,b.x+2*T);assert.equal(block.y,p.y);
block.alive=false;u.alive=false;tick();
console.log('reverse, other side, exact centre, immediate exit and occupied front passed');
u=spawn('harvester');waitFor('work');
const oreIndex=18*g.MAP_W+13;g.ore[oreIndex]=240;
waitFor('idle');assert(u.y>=b.y+1.5*T);assert(!u._serviceLock);
tick(3);assert.equal(u.order.type,'harvest');assert.equal(u.order.ty,18);
for(let j=0;j<450&&!u.carry;j++)tick();
assert(u.carry>0&&g.ore[oreIndex]<240);console.log('harvester resumed mining',u.carry);
u.alive=false;g.ore[oreIndex]=0;tick();
u=spawn('ifv');waitFor('work');
const passenger=g.addUnit(0,'engineer',b.x,b.y);
u.passengerId=passenger.id;u.passKind='engineer';Object.assign(passenger,{inTransport:u.id,selectable:false,hidden:true});
assert.equal(g.service.quote(u),300);assert(g.service.sell(u));
assert(passenger.alive&&!passenger.inTransport&&!passenger.hidden&&passenger.selectable);
assert.equal(g.service.quote(u),0);passenger.alive=false;waitFor('idle');
console.log('passenger safely unloaded, expired sale blocked');
g.state.player.money=10000;
const fleet=[];
for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
 const v=g.addUnit(0,'tank',b.x+dx*T,b.y+dy*T);v.hp-=30;v.bodyYaw=0;fleet.push(v);
}
tick();g.state.selection.clear();
for(const v of [...fleet].reverse())g.state.selection.add(v.id);
assert(g.service.orderSelected(b)&&g.service.orderSelected(b));assert.equal(b.bay.uid,fleet[0].id);
assert.deepEqual(b.serviceQueue.map(e=>e.uid),fleet.slice(1).map(q=>q.id));
const next=fleet[3];const lost=fleet[6];const entered=[];
for(let i=0;i<3900;i++){
 tick();
 if(i===7){
   next.order={type:'move',manual:true,x:b.x,y:b.y+7*T};
   g.sim.setPathTo(next,next.order.x,next.order.y);
   lost.alive=false;
 }
 if(b.bay?.phase==='work'&&b.bay.uid!==entered.at(-1)){
    entered.push(b.bay.uid);
    const inBay=fleet.filter(v=>v.alive&&OUService.inside(b,v));
    assert.deepEqual(inBay.map(v=>v.id),[b.bay.uid]);
    assert.equal(inBay[0].x,b.x);assert.equal(inBay[0].y,b.y);
    assert(!g.sim.canEnterTile(next,b.tx,b.ty));
    if(entered.length===1)assert(g.service.sell(inBay[0]));
 }
 if(!b.bay&&!b.serviceQueue.length)break;
}
assert.deepEqual(entered,fleet.filter(v=>v!==next&&v!==lost).map(v=>v.id));
assert.equal(next._serviceDepot,null);
assert.equal(next.hp,370);
assert.equal(g.state.player.money,10000+450-30);
for(const v of fleet){assert(!v.alive||!OUService.inside(b,v));v.alive=false;}
tick();
console.log('nine vehicles, FIFO, no double ticket, new order, loss, sale, one occupant, egress passed');
// One crowd can exhaust all sixteen immediate exits. The next ticket must
// always have an open route. Prior requests keep precedence over new groups.
const many=[];
for(let j=0;j<30;j++){
 const q=g.addUnit(0,'tank',b.x+(4+Math.floor(j/5))*T,b.y+(j%5-2)*T);
 q.hp-=20;q.bodyYaw=0;many.push(q);
}
tick();g.state.selection.clear();
for(const q of many.slice(0,12))g.state.selection.add(q.id);
g.service.orderSelected(b);
const firstBatch=[b.bay.uid,...b.serviceQueue.map(q=>q.uid)];
g.state.selection.clear();for(const q of many.slice(12))g.state.selection.add(q.id);
g.service.orderSelected(b);
const targetList=[b.bay.uid,...b.serviceQueue.map(q=>q.uid)];
assert.deepEqual(targetList.slice(0,12),firstBatch);assert.equal(targetList.length,30);
const served=[];
for(let i=0;i<20000&&b.bay;i++){
 tick();
 if(b.bay?.phase==='work'&&b.bay.uid!==served.at(-1))served.push(b.bay.uid);
}
assert.deepEqual(served,targetList);
for(const q of many){
 assert(q.alive&&q.hp===q.hpMax&&!q._serviceLock&&!OUService.inside(b,q));
 q.alive=false;
}
tick();console.log('30 customers, consecutive groups and exit clearance passed');
const outsider=g.addUnit(0,'tank',b.x,b.y);
const standing=g.addUnit(0,'tank',b.x-T,b.y-T);
u=spawn();waitFor('work');
assert(!OUService.inside(b,outsider)&&!OUService.inside(b,standing));
assert(!outsider._serviceDepot&&!standing._serviceDepot);
console.log('two non-customers vacated the deck');
// Check the actual selection panel and handler with a minimal DOM.
const originalGet=document.getElementById;
let callback=null;
const sellButton={addEventListener(type,fn){if(type==='click')callback=fn;}},info={};
document.getElementById=id=>id==='sellVehicle'?sellButton:id==='selInfo'?info:null;
vm.runInThisContext(fs.readFileSync('js/ou_ui.js','utf8'),{filename:'ou_ui.js'});
const panel=OUUI.create({});let pressed;
panel.bindGameButtons({onSellVehicle:id=>pressed=id});
const redraw=()=>panel.updateSelectionUI({state:g.state,getEntityById:g.getEntityById,saleQuote:g.service.quote,queueInfo:g.service.queueInfo});
redraw();assert.equal(sellButton.hidden,false);assert.match(sellButton.textContent,/450/);
callback({currentTarget:sellButton});assert.equal(pressed,u.id);
g.state.selection.clear();redraw();assert(sellButton.hidden);
assert(g.service.sell(u));waitFor('idle');outsider.alive=standing.alive=false;tick();
document.getElementById=originalGet;
console.log('selected unit button, displayed refund and click id passed');
u=spawn();waitFor('work');
const waiting=g.addUnit(0,'tank',b.x+4*T,b.y);waiting.hp-=100;
assert(g.service.request(b,waiting));tick(10);
assert.equal(b.serviceQueue.length,1);
g.destroyBuilding(b,{debug:true});tick(5);
assert(!u._serviceLock&&u.alive&&!b.alive&&!waiting._serviceDepot&&!b.serviceQueue.length);
assert.equal(waiting.order.type,'idle');
console.log('destroyed depot released vehicle');
