const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto('http://127.0.0.1:8776/index.html?debug=1');await p.waitForFunction(()=>window.OUTank3D?.mcvReady,null,{timeout:180000});
await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of [...g.units,...g.buildings])u.alive=false;
for(let y=10;y<50;y++)for(let x=10;x<50;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
g.addBuilding(0,'power',45,45);g.addBuilding(1,'power',48,48);const removed=g.addBuilding(0,'power',26,25);removed.alive=false;g.footprint.setBuildingOcc(removed,0);window.v=g.addUnit(0,'ifv',25.5*g.TILE,25.5*g.TILE,{skipMvp:true});g.state.selection.clear();g.state.selection.add(v.id);g.cam.zoom=2.1;g.centerCameraOn(v.x,v.y);window.yaws=[];});
for(const [dx,dy] of [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]){
await p.evaluate(([dx,dy])=>{window.dest={x:(Math.floor(v.x/g.TILE)+dx+.5)*g.TILE,y:(Math.floor(v.y/g.TILE)+dy+.5)*g.TILE};g.commands.issueMoveAll(dest.x,dest.y);},[dx,dy]);
await p.waitForFunction(()=>Math.hypot(v.x-dest.x,v.y-dest.y)<.01,null,{timeout:12000}).catch(async e=>{console.log(await p.evaluate(()=>({dest,x:v.x,y:v.y,order:v.order,path:v.path,pathI:v.pathI,bodyYaw:v.bodyYaw,turretYaw:v.turretYaw,phase:v.travelPhase,stuck:v.stuckTime,waiting:v.waitingForTile,speed:v._vehCurSpeed,vx:v.vx,vy:v.vy,t:g.state.t,running:g.running,turning:v.turningToPath,alive:g.units.filter(u=>u.alive).map(u=>[u.id,u.kind,u.x,u.y]),builds:g.buildings.filter(b=>b.alive).map(b=>[b.kind,b.x,b.y])})));throw e;});
const yaw=await p.evaluate(()=>{g.centerCameraOn(v.x,v.y);yaws.push(v.bodyYaw);return v.bodyYaw;});
assert(Math.abs(Math.atan2(Math.sin(yaw-Math.atan2(dy,dx)),Math.cos(yaw-Math.atan2(dy,dx))))<.05,'Wrong IFV heading');
}
const modes={};for(const kind of ['empty','infantry','sniper','engineer']){
await p.evaluate(kind=>{if(v.passengerId){const old=g.getEntityById(v.passengerId);g.commands.tryUnloadIFV(v);old.alive=false;}
if(kind!=='empty'){const u=g.addUnit(0,kind,v.x+25,v.y,{skipMvp:true});g.state.selection.clear();g.state.selection.add(u.id);g.commands.tryBoardIFV(v);}
g.state.selection.clear();g.centerCameraOn(v.x,v.y);},kind);await p.waitForTimeout(180);
modes[kind]=await p.evaluate(()=>({passKind:v.passKind||null,hidden:v.passengerId?g.getEntityById(v.passengerId).hidden:false,pose:OUTank3D.ifvPose(v,g.state.t)}));
modes[kind].sockets=await p.evaluate(()=>{
 const checks=[],saved=JSON.stringify(v),sample={...v,x:100,y:200};
 for(let i=0;i<8;i++)for(const age of [0,.055,.4])for(const port of (sample.passKind?[0]:[0,1])){
  sample.bodyYaw=i*Math.PI/4;sample.turretYaw=sample.bodyYaw+.57;sample.lastShotAt=g.state.t-age;
  const a=OUIFV.muzzle(sample,g.state.t,port),b=OUTank3D.ifvMuzzleWorld(sample,g.state.t,port);
  checks.push(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
 }return {maxError:Math.max(...checks),readOnly:saved===JSON.stringify(v)};
});
assert(modes[kind].sockets.maxError<.001&&modes[kind].sockets.readOnly,kind+' muzzle differs from model');
if(kind!=='engineer'){
 const target=await p.evaluate(()=>{const e=g.addUnit(1,'tank',v.x+200,v.y+100,{skipMvp:true});e.hp=e.hpMax=10000;e.canAttack=false;e.range=0;g.state.selection=new Set([v.id]);g.commands.issueAttack(e.id);return e.id;});
 await p.waitForFunction(id=>g.getEntityById(id)?.hp<10000,target,{timeout:12000});
 modes[kind].dealtDamage=true;
 await p.evaluate(id=>{g.getEntityById(id).alive=false;v.order={type:'idle'};v.target=null;g.state.selection.clear();},target);
}
await p.screenshot({path:'docs/ifv-'+kind+'-redesign.png'});
}
assert(modes.empty.pose.missile&&!modes.empty.pose.occupied);assert(modes.infantry.hidden&&modes.infantry.pose.occupied&&!modes.infantry.pose.missile);
assert(modes.sniper.pose.occupied&&modes.sniper.pose.barrelScale===1.6);assert(modes.engineer.pose.repair&&!modes.engineer.pose.occupied);
assert.equal(errors.length,0,errors.join('\n'));const result={yaws:await p.evaluate(()=>yaws),modes,errors};fs.writeFileSync('docs/ifv-behavior.json',JSON.stringify(result,null,2));console.log('IFV_BEHAVIOR_PASS',JSON.stringify(result));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
