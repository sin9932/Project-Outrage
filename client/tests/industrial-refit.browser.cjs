const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const p=await browser.newPage({viewport:{width:1800,height:1040}}),errors=[];
p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&/THREE|shader|asset|bootstrap/.test(m.text()))errors.push(m.text());});
await p.goto('http://127.0.0.1:8776/index.html?debug=1');await p.waitForFunction(()=>window.OUTank3D&&(OUTank3D.mcvReady||OUTank3D.assetError),null,{timeout:120000});
assert(await p.evaluate(()=>OUTank3D.mcvReady),await p.evaluate(()=>OUTank3D.assetError));
await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of [...g.units,...g.buildings])u.alive=false;
for(let y=8;y<55;y++)for(let x=8;x<55;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
g.state.colors.player='#2399cc';g.state.selection.clear();g.addBuilding(1,'power',50,50);for(let i=0;i<8;i++)g.addBuilding(0,'power',40+i%4*3,44+Math.floor(i/4)*3);
window.bs=['hq','barracks','refinery','radar','repair','factory'].map((kind,i)=>{const b=g.addBuilding(0,kind,15+i%3*9,14+Math.floor(i/3)*11);b._placedAt=-100;b._barrackBuildT0=b._refineryBuildT0=-100;return b;});g.hqWork.reset();
});
const prefix=process.argv[2]||'docs/industrial-v10',report={buildings:{},errors};
for(const kind of ['hq','barracks','refinery','radar','repair','factory']){
await p.evaluate(kind=>{for(const b of bs)b.hidden=b.kind!==kind;for(const u of g.units)u.hidden=true;const b=bs.find(b=>b.kind===kind);g.cam.zoom=kind==='hq'?1.15:kind==='refinery'||kind==='factory'?1.6:2.05;g.centerCameraOn(b.x,b.y);},kind);
await p.waitForTimeout(180);await p.screenshot({path:prefix+'-'+kind+'.png'});
report.buildings[kind]=await p.evaluate(kind=>{const b=bs.find(b=>b.kind===kind);return {metrics:OUTank3D.artMetrics(b,g.state.t),pose:OUTank3D.buildingPose(b,g.state.t),ready:OUTank3D.industrialReady};},kind);
}
await p.evaluate(()=>{for(const b of bs)b.hidden=true;window.us=['infantry','engineer','tank','ifv','harvester','mcv'].map((k,i)=>{const u=g.addUnit(0,k,(17+i*2.1)*g.TILE,34*g.TILE,{skipMvp:true});u.bodyYaw=0;u.turretYaw=0;return u;});g.cam.zoom=1.35;g.centerCameraOn(22.5*g.TILE,34*g.TILE);});
await p.waitForTimeout(200);await p.screenshot({path:prefix+'-scale.png'});
report.units=await p.evaluate(()=>Object.fromEntries(us.map(u=>[u.kind,OUTank3D.artMetrics(u,g.state.t)])));
assert(report.buildings.barracks.pose.progress===1);assert(report.buildings.refinery.pose.progress===1);
for(const kind of ['tank','ifv','harvester'])assert.equal(report.units[kind].scale,1.22);
assert.equal(report.units.mcv.scale,.976);assert.equal(report.buildings.hq.metrics.scale,1.98);
assert.equal(errors.length,0,errors.join('\n'));fs.writeFileSync(prefix+'.json',JSON.stringify(report,null,2));console.log('INDUSTRIAL_REFIT_PASS',JSON.stringify(report));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
