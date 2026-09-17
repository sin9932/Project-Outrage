const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),fs=require('fs');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
if(process.env.OUTRAGE_RESIZE_BASELINE==='1')await p.route('**/js/tank3d.js*',async route=>{const response=await route.fetch();let body=await response.text();body=body.replace('if(renderer.domElement.width<width||renderer.domElement.height<height)renderer.setSize(Math.max(renderer.domElement.width,width),Math.max(renderer.domElement.height,height),false);','if(renderer.domElement.width!==width||renderer.domElement.height!==height)renderer.setSize(width,height,false);');await route.fulfill({response,body});});
await p.goto('http://127.0.0.1:8776/index.html?debug=1');await p.waitForFunction(()=>window.OUTank3D?.mcvReady,null,{timeout:120000});
await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of [...g.units,...g.buildings])u.alive=false;
for(let y=10;y<55;y++)for(let x=10;x<55;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
g.addBuilding(0,'power',45,45);g.addBuilding(1,'power',48,48);window.army=Array.from({length:60},(_,i)=>g.addUnit(0,i%2?'ifv':'tank',(20+i%10)*g.TILE,(20+Math.floor(i/10))*g.TILE,{skipMvp:true}));
for(const [kind,tx,ty] of [['hq',14,13],['barracks',20,14],['refinery',24,13],['radar',29,15],['repair',32,13]]){const b=g.addBuilding(0,kind,tx,ty);b._placedAt=-100;b._barrackBuildT0=b._refineryBuildT0=-100;b._freeHarvesterPending=false;}g.hqWork.reset();
g.cam.zoom=.65;g.centerCameraOn(25*g.TILE,24*g.TILE);window.renderSamples=[];window.atlasSamples=[];window.frameSamples=[];window.lastRenderAt=null;
const draw=OURender.draw,atlas=OUTank3D.beginFrame;OURender.draw=function(...a){const t=performance.now();if(lastRenderAt!=null)frameSamples.push(t-lastRenderAt);lastRenderAt=t;const v=draw.apply(this,a);renderSamples.push(performance.now()-t);return v;};
OUTank3D.beginFrame=function(...a){const t=performance.now(),v=atlas.apply(this,a);atlasSamples.push(performance.now()-t);return v;};});
const cdp=await p.context().newCDPSession(p);await cdp.send('Profiler.enable');await cdp.send('Profiler.start');
const results={};for(const phase of ['idle','move','combat','explosions']){
await p.evaluate(phase=>{renderSamples=[];atlasSamples=[];frameSamples=[];lastRenderAt=null;g.state.selection.clear();for(const u of army)if(u.alive)g.state.selection.add(u.id);
if(phase==='move')g.commands.issueMoveAll(32*g.TILE,28*g.TILE);
if(phase==='combat'){window.target=g.addBuilding(1,'factory',33,27);target._placedAt=-100;target.hp=target.hpMax=100000;g.commands.issueAttack(target.id);g.centerCameraOn(30*g.TILE,27*g.TILE);}
if(phase==='explosions'){for(let i=0;i<3;i++){const b=g.addBuilding(1,'power',28+i*4,32);g.destroyBuilding(b);}}
},phase);await p.waitForTimeout(2200);
results[phase]=await p.evaluate(()=>{const stat=a=>{a.sort((a,b)=>a-b);return {n:a.length,median:a[Math.floor(a.length/2)],p95:a[Math.floor(a.length*.95)],max:a.at(-1)};};return {render:stat(renderSamples),frame:stat(frameSamples),atlas:stat(atlasSamples),draws:OUTank3D.draws,time:g.state.t,targetHP:window.target?.hp,moved:army.filter(u=>Math.hypot(u.vx||0,u.vy||0)>1).length};});}
const {profile}=await cdp.send('Profiler.stop');const counts=new Map();for(const id of profile.samples||[])counts.set(id,(counts.get(id)||0)+1);
results.hotspots=profile.nodes.map(n=>({name:n.callFrame.functionName,url:n.callFrame.url,n:counts.get(n.id)||0})).sort((a,b)=>b.n-a.n).slice(0,20);results.errors=errors;if(errors.length)throw Error(errors.join('\n'));if(results.explosions.time-results.idle.time<5)throw Error('Simulation stopped during playtest');if(!(results.explosions.targetHP<100000))throw Error('Combat never dealt damage');
fs.writeFileSync(process.argv[2],JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
