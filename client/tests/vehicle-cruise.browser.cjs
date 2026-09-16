const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto(process.env.OUTRAGE_URL||'http://127.0.0.1:8776/index.html?debug=1');await p.waitForFunction(()=>window.OUTank3D?.mcvReady,null,{timeout:120000});
await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of [...g.units,...g.buildings])u.alive=false;
for(let y=10;y<50;y++)for(let x=10;x<50;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
g.addBuilding(0,'power',45,45);g.addBuilding(1,'power',48,48);g.cam.zoom=1.1;const draw=window.OURender.draw;window.OURender.draw=function(...args){if(window.v?.alive&&Math.hypot(v.vx||0,v.vy||0)>0)samples.push({speed:Math.hypot(v.vx,v.vy),yaw:v.turretYaw,x:v.x,t:g.state.t});return draw.apply(this,args);};});
const result=[];
for(const kind of ['tank','ifv','harvester','mcv']){
await p.evaluate(kind=>{const row=20.5+['tank','ifv','harvester','mcv'].indexOf(kind)*2;window.v=g.addUnit(0,kind,20.5*g.TILE,row*g.TILE,{skipMvp:true});v.bodyYaw=0;v.turretYaw=Math.PI;
g.state.selection=new Set([v.id]);window.dest={x:25.5*g.TILE,y:row*g.TILE};window.samples=[];g.centerCameraOn(v.x+2*g.TILE,v.y);
g.commands.issueMoveAll(dest.x,dest.y);},kind);
await p.waitForFunction(()=>Math.hypot(v.x-dest.x,v.y-dest.y)<.01,null,{timeout:12000}).catch(async e=>{console.log('PAGE_ERRORS',errors);console.log('MOVE_DIAGNOSTIC',await p.evaluate(()=>({included:g.units.includes(v),occ:v._occOldTx,errors:window.testErrors,kind:v.kind,x:v.x,y:v.y,dest,path:v.path,pathI:v.pathI,order:v.order,vx:v.vx,speed:v.speed,time:g.state.t,phase:v.travelPhase,blocked:v.waitingForTile,alive:v.alive,running:g.running,first:samples.slice(0,3),errors:OUTank3D.assetError})));throw e;});
const data=await p.evaluate(()=>({kind:v.kind,expected:v.speed,first:samples[0],samples:samples.slice(0,10),arrival:[v.x,v.y],velocity:[v.vx,v.vy]}));
assert(data.first&&Math.abs(data.first.speed/data.expected-1)<.001,JSON.stringify(data));
if(kind==='tank'||kind==='ifv')assert(Math.abs(data.first.yaw)>.2,'Departure still waited for the turret');
await p.waitForTimeout(300);assert(await p.evaluate(()=>Math.hypot(v.x-dest.x,v.y-dest.y)<.001&&v.vx===0&&v.vy===0),'Arrival drift');
await p.screenshot({path:'docs/movement-v9-'+kind+'.png'});await p.evaluate(()=>v.alive=false);result.push(data);console.log('CRUISE_KIND_PASS',kind);
}
assert.equal(errors.length,0,errors.join('\n'));fs.writeFileSync('docs/movement-v9.json',JSON.stringify({result,errors},null,2));console.log('INSTANT_CRUISE_AND_STOP_PASS',JSON.stringify(result));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
