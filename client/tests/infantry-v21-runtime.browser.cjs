const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto('http://127.0.0.1:8776/index.html?debug=1&v21=1');await p.waitForFunction(()=>globalThis.OUTankTest&&globalThis.OUTank3D,null,{timeout:120000});await p.locator('#fogOff').check();const start=Date.now();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running,null,{timeout:120000});const loadMs=Date.now()-start;
await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const b of g.buildings){b.alive=false;g.footprint.setBuildingOcc(b,0);}for(const u of g.units)u.alive=false;for(let y=8;y<32;y++)for(let x=8;x<32;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}g.addBuilding(1,'hq',36,36);g.addBuilding(0,'hq',3,3);window.u=g.addUnit(0,'infantry',18*g.TILE,20*g.TILE);window.e=g.addUnit(0,'engineer',20*g.TILE,20*g.TILE);window.s=g.addUnit(0,'sniper',22*g.TILE,20*g.TILE);g.cam.zoom=1.5;g.centerCameraOn(e.x,e.y);});
await p.waitForTimeout(500);await p.screenshot({path:'docs/infantry-v21-lineup.png'});
const point=await p.evaluate(()=>{let a=g.worldToScreen(u.x,u.y);return {x:a.x,y:a.y-20*g.cam.zoom};});await p.mouse.click(point.x,point.y);assert(await p.evaluate(()=>g.state.selection.has(u.id)),'Infantry selection failed');
await p.evaluate(()=>{for(const a of [u,e]){a.order={type:'move',x:a.x+600,y:a.y-600};a.path=null;a.flowGoal=null;}window.orig={x:u.x,y:u.y};});
const runs=await p.evaluate(()=>new Promise(resolve=>{let frames=[],last=performance.now(),n=0;function tick(t){frames.push({dt:t-last,u:OUTank3D.spriteFrame(u.id),e:OUTank3D.spriteFrame(e.id),x:e.x,y:e.y});last=t;if(++n>=150)resolve(frames);else requestAnimationFrame(tick);}requestAnimationFrame(tick);}));
assert(runs.some(f=>f.u?.sequence.includes('-run-')),'Infantry run not active');assert(runs.some(f=>f.e?.sequence.includes('-run-')),'Engineer run not active');
await p.screenshot({path:'docs/infantry-v21-moving.png'});
await p.evaluate(()=>{g.applyDamage(u,1,null,1);u.order={type:'move',x:u.x+200,y:u.y-200};u.path=null;u.flowGoal=null;});
await p.waitForTimeout(500);const crawl=await p.evaluate(()=>({posture:OUInfantryMotion.poseAt(u,g.state.t),sprite:OUTank3D.spriteFrame(u.id)}));assert(crawl.posture.blend>.99);assert(crawl.sprite?.sequence.includes('-crawl-'),'Infantry crawl missing');
await p.screenshot({path:'docs/infantry-v21-crawl.png'});
// Actual combat drives fireDir/fireHoldT and the muzzle placement.
await p.evaluate(()=>{for(const a of [u,e]){a.order={type:'idle'};a.path=null;a.flowGoal=null;}window.enemy=g.addUnit(1,'tank',u.x+180,u.y-80);enemy.hp=enemy.hpMax=99999;enemy.dmg=0;enemy.range=0;enemy.order={type:'idle'};u.order={type:'attack',targetId:enemy.id};g.centerCameraOn(u.x,u.y);});
let shots=[];for(let i=0;i<20;i++){shots.push(await p.evaluate(()=>({hold:u.fireHoldT,sprite:OUTank3D.spriteFrame(u.id),hp:enemy.hp,posture:OUInfantryMotion.poseAt(u,g.state.t)})));await p.waitForTimeout(80);}
await p.screenshot({path:'docs/infantry-v21-fire.png'});assert(shots.some(f=>f.hold>0),'Combat did not fire');assert(shots.some(f=>f.sprite?.sequence.includes('Fire')||f.sprite?.sequence.includes('-fire-')),'Fire clip not active');
await p.evaluate(()=>{enemy.alive=false;g.applyDamage(u,1,null,1);g.applyDamage(e,1,null,1);});
await p.waitForTimeout(400);
const beforeDeath=await p.evaluate(()=>[OUInfantryMotion.poseAt(u,g.state.t),OUInfantryMotion.poseAt(e,g.state.t)]);
assert(beforeDeath.every(x=>x.blend>.99),'Prone-death fixture not prone');
await p.evaluate(()=>{window.dead=[u.id,e.id].map(id=>'corpse-'+id);g.applyDamage(u,999999,null,1);g.applyDamage(e,999999,null,1);});
const deaths=[];for(let i=0;i<12;i++){deaths.push(await p.evaluate(()=>dead.map(id=>OUTank3D.spriteFrame(id))));await p.waitForTimeout(150);}
assert(deaths.flat().filter(Boolean).every(x=>!x.sequence.includes('proneDie')&&!x.sequence.includes('rollDie')),'Forbidden death clip');
for(let i=0;i<2;i++)assert(deaths.some(row=>row[i]?.sequence.includes('-die-')),'Normal death missing '+i);
await p.screenshot({path:'docs/infantry-v21-death.png'});
const crowd=await p.evaluate(()=>{for(const a of g.units)a.alive=false;for(let j=0;j<6;j++)for(let i=0;i<8;i++){let a=g.addUnit(0,i%2?'engineer':'infantry',(15+i*.5)*g.TILE,(15+j*.5)*g.TILE);a.order={type:'move',x:a.x+300,y:a.y-300};}g.cam.zoom=.8;g.centerCameraOn(18*g.TILE,17*g.TILE);return new Promise(resolve=>{let dt=[],last=performance.now(),gpu=[];function tick(t){dt.push(t-last);gpu.push(OUTank3D.gpuDrawCalls);last=t;if(dt.length>=180){dt.shift();dt.sort((a,b)=>a-b);resolve({p95:dt[Math.floor(dt.length*.95)],max:Math.max(...dt),gpuMax:Math.max(...gpu),sprites:OUTank3D.spriteEntities,cache:OUTank3D.sprites});}else requestAnimationFrame(tick);}requestAnimationFrame(tick);});});
fs.writeFileSync('docs/infantry-v21-runtime.json',JSON.stringify({loadMs,runs,crawl,shots,beforeDeath,deaths,crowd,errors},null,2));assert.equal(errors.length,0);assert.equal(crowd.gpuMax,0,'Offline infantry caused live GPU fallback');console.log('INFANTRY_V21_PASS',JSON.stringify({loadMs,crowd,errors}));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});