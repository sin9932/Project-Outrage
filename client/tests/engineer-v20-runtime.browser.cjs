const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('http://127.0.0.1:8776/index.html?debug=1&runtime=20');await p.waitForFunction(()=>globalThis.OUTank3D?.mcvReady,null,{timeout:120000});
 await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
 await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const b of g.buildings){b.alive=false;g.footprint.setBuildingOcc(b,0);}for(const u of g.units)u.alive=false;
 for(let y=8;y<30;y++)for(let x=8;x<30;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
 g.addBuilding(1,'hq',32,32);g.addBuilding(0,'hq',3,3);window.e=g.addUnit(0,'engineer',15*g.TILE,17*g.TILE);g.cam.zoom=1.2;g.centerCameraOn(e.x,e.y);window.origin={x:e.x,y:e.y};});
 const start=await p.evaluate(()=>{const q=g.worldToScreen(e.x,e.y);return{x:q.x,y:q.y-22*g.cam.zoom};});await p.mouse.click(start.x,start.y);
 const selected=await p.evaluate(()=>g.state.selection.has(e.id));assert(selected,'Human engineer cannot be selected');
 const dest=await p.evaluate(()=>g.worldToScreen(origin.x+220,origin.y));await p.mouse.click(dest.x,dest.y,{button:'left'});
 await p.waitForFunction(()=>Math.hypot(e.x-origin.x,e.y-origin.y)>20,null,{timeout:10000});
 const frames=[];for(let i=0;i<5;i++){frames.push(await p.evaluate(()=>({x:e.x,y:e.y,pose:OUTank3D.engineerPose(e,g.state.t),order:e.order})));await p.waitForTimeout(90);}
 await p.screenshot({path:'docs/engineer-v20-game.png'});

 const suppression=await p.evaluate(()=>{const t=g.state.t;g.applyDamage(e,1,null,1);return {t,until:e.proneUntil,order:e.order.type};});
 await p.waitForTimeout(450);
 const proneMove=await p.evaluate(()=>({pose:OUTank3D.engineerPose(e,g.state.t),state:OUInfantryMotion.poseAt(e,g.state.t),x:e.x,y:e.y}));
 const crawlDest=await p.evaluate(()=>g.worldToScreen(e.x+220,e.y+100));await p.mouse.click(crawlDest.x,crawlDest.y);
 await p.waitForTimeout(400);
 const crawling=await p.evaluate(()=>({pose:OUTank3D.engineerPose(e,g.state.t),x:e.x,y:e.y}));
 await p.waitForFunction(()=>OUInfantryMotion.poseAt(e,g.state.t).state==='ready',null,{timeout:10000});
 const recovered=await p.evaluate(()=>OUInfantryMotion.poseAt(e,g.state.t));
 await p.evaluate(()=>{e.order={type:'idle'};e.path=null;e.flowGoal=null;});
 await p.waitForTimeout(400);
 const death=await p.evaluate(()=>{window.deathAt=g.state.t;window.deadId='corpse-'+e.id;g.applyDamage(e,99999,null,1);return {alive:e.alive,selected:g.state.selection.has(e.id)};});
 const deathFrames=[];
 for(let i=0;i<9;i++){deathFrames.push(await p.evaluate(()=>({age:g.state.t-deathAt,sprite:OUTank3D.spriteFrame(deadId),ghosts:OUTank3D.engineerGhosts(g.state.t).length})));await p.waitForTimeout(170);}
 await p.screenshot({path:'docs/engineer-v20-death-game.png'});
 assert.equal(death.alive,false);assert(deathFrames.some(f=>f.sprite?.sequence.includes('-die-')),'Death was not prerendered');
 assert(new Set(deathFrames.filter(f=>f.sprite).map(f=>f.sprite.index)).size>=3,'Death frames did not advance');

 fs.writeFileSync('docs/engineer-v20-runtime.json',JSON.stringify({selected,frames,suppression,proneMove,crawling,recovered,death,deathFrames,errors},null,2));
 assert.equal(errors.length,0);assert(frames.some((f,i)=>i&&f.pose.knees[0]!==frames[i-1].pose.knees[0]));
 assert(proneMove.state.blend>.99);assert.equal(crawling.pose.sequence,'crawl');assert.equal(recovered.state,'ready');
 console.log('ENGINEER_V19_RUNTIME_PASS',JSON.stringify({selected,prone:proneMove.state,crawl:crawling.pose.sequence,recovered}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
