const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto('http://127.0.0.1:8776/index.html?debug=1&engineer=18');await p.waitForFunction(()=>OUTank3D.mcvReady,null,{timeout:120000});
await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
await p.evaluate(()=>{
 window.g=OUTankTest;g.ai.tick=()=>{};
 for(const b of g.buildings){b.alive=false;g.footprint.setBuildingOcc(b,0);}for(const u of g.units)u.alive=false;
 for(let y=8;y<31;y++)for(let x=8;x<31;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
 g.addBuilding(0,'hq',3,3);g.addBuilding(1,'hq',32,32);
 window.trio=['infantry','engineer','sniper'].map((kind,i)=>g.addUnit(0,kind,20*g.TILE+(i-1)*100,20*g.TILE-(i-1)*100));
 for(const u of trio){u.dir=u.faceDir=6;u.cloaked=false;u.order={type:'idle'};}
 window.e=trio[1];g.cam.zoom=1;g.centerCameraOn(e.x,e.y);
});
await p.waitForTimeout(400);
await p.screenshot({path:'docs/engineer-v18-size-1x.png'});
await p.evaluate(()=>g.cam.zoom=2);await p.waitForTimeout(150);await p.screenshot({path:'docs/engineer-v18-size-2x.png'});
const report=await p.evaluate(()=>({reference:OUTank3D.engineerReference,trio:trio.map(u=>({kind:u.kind,x:u.x,y:u.y,screen:g.worldToScreen(u.x,u.y)})),engineer:OUTank3D.spriteFrame(e.id)}));
await p.evaluate(()=>g.cam.zoom=1.2);
const pt=await p.evaluate(()=>{const q=g.worldToScreen(e.x,e.y);return {x:q.x,y:q.y-24*g.cam.zoom};});await p.mouse.click(pt.x,pt.y);
report.selected=await p.evaluate(()=>g.state.selection.has(e.id));assert(report.selected,'Engineer sprite picking failed');
const target=await p.evaluate(()=>{window.origin={x:e.x,y:e.y};return g.worldToScreen(e.x+200,e.y-200);});await p.mouse.click(target.x,target.y);
await p.waitForFunction(()=>Math.hypot(e.x-origin.x,e.y-origin.y)>20);
report.run=[];for(let i=0;i<8;i++){report.run.push(await p.evaluate(()=>({t:g.state.t,x:e.x,y:e.y,sprite:OUTank3D.spriteFrame(e.id)})));await p.waitForTimeout(80);}
await p.evaluate(()=>g.applyDamage(e,1,null,1));await p.waitForTimeout(280);
const crawlTarget=await p.evaluate(()=>g.worldToScreen(e.x+250,e.y-250));await p.mouse.click(crawlTarget.x,crawlTarget.y);
report.crawl=[];for(let i=0;i<8;i++){report.crawl.push(await p.evaluate(()=>({t:g.state.t,x:e.x,y:e.y,sprite:OUTank3D.spriteFrame(e.id)})));await p.waitForTimeout(90);}
await p.screenshot({path:'docs/engineer-v18-crawl-game.png'});
await p.waitForFunction(()=>OUInfantryMotion.poseAt(e,g.state.t).state==='ready',null,{timeout:10000});
await p.evaluate(()=>{e.order={type:'idle'};e.path=null;e.flowGoal=null;g.applyDamage(e,99999,null,1);window.deadId='corpse-'+e.id;});
report.death=[];for(let i=0;i<16;i++){report.death.push(await p.evaluate(()=>OUTank3D.spriteFrame(deadId)));await p.waitForTimeout(100);}
await p.screenshot({path:'docs/engineer-v18-death-game.png'});
report.errors=errors;fs.writeFileSync('docs/engineer-v18-runtime.json',JSON.stringify(report,null,2));
assert(report.run.some(f=>f.sprite?.sequence.includes('-run-')),'No native run');
assert(report.crawl.some(f=>f.sprite?.sequence.includes('-crawl-')),'No native crawl');
assert(report.death.some(f=>f?.sourceIndex>=134&&f.sourceIndex<=148),'Wrong death source frames');
assert(report.death.at(-1)?.sourceIndex===148,'Death did not reach original endpoint');
assert.equal(errors.length,0);
console.log('ENGINEER_REFERENCE_RUNTIME_PASS',JSON.stringify({selected:report.selected,runFrames:report.run.map(f=>f.sprite?.sourceIndex),crawlFrames:report.crawl.map(f=>f.sprite?.sourceIndex),deathFrames:report.death.map(f=>f?.sourceIndex)}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
