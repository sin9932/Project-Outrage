const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});const report={errors:[],responses:[],checks:[]};fs.mkdirSync('docs',{recursive:true});try{
 const p=await browser.newPage({viewport:{width:1600,height:1000}});p.on('pageerror',e=>report.errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)report.responses.push({url:r.url(),status:r.status()});});
 await p.goto('http://127.0.0.1:8784/index.html?debug=1&runtime=engineer10');await p.waitForFunction(()=>globalThis.OUTank3D?.mcvReady,null,{timeout:120000});
 await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running,null,{timeout:120000});
 await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const b of g.buildings){b.alive=false;g.footprint.setBuildingOcc(b,0);}for(const u of g.units)u.alive=false;
 for(let y=8;y<30;y++)for(let x=8;x<30;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
 g.addBuilding(1,'hq',32,32);g.addBuilding(0,'hq',3,3);window.e=g.addUnit(0,'engineer',15*g.TILE,17*g.TILE);g.cam.zoom=1.8;g.centerCameraOn(e.x,e.y);window.origin={x:e.x,y:e.y};});
 await p.waitForFunction(()=>OUTank3D.spriteFrame(e.id)?.sequence?.startsWith('engineer-v10-'),null,{timeout:30000});
 report.initial=await p.evaluate(()=>({sprite:OUTank3D.spriteFrame(e.id),status:OUTank3D.status}));
 const start=await p.evaluate(()=>{const q=g.worldToScreen(e.x,e.y);return{x:q.x,y:q.y-22*g.cam.zoom};});await p.mouse.click(start.x,start.y);
 report.selected=await p.evaluate(()=>g.state.selection.has(e.id));assert(report.selected,'Engineer cannot be selected');
 const dest=await p.evaluate(()=>g.worldToScreen(origin.x+180,origin.y));await p.mouse.click(dest.x,dest.y,{button:'left'});
 await p.waitForFunction(()=>Math.hypot(e.x-origin.x,e.y-origin.y)>20,null,{timeout:10000});
 report.run=[];for(let i=0;i<7;i++){report.run.push(await p.evaluate(()=>({x:e.x,y:e.y,sprite:OUTank3D.spriteFrame(e.id),order:e.order.type})));await p.waitForTimeout(55);}
 assert(report.run.some(f=>f.sprite?.sequence?.includes('-run-')),'Walking does not use new sprites');assert(new Set(report.run.map(f=>f.sprite?.index)).size>=3,'Walking does not animate');
 await p.screenshot({path:'docs/engineer-v10-game.png'});
 await p.evaluate(()=>{e.order={type:'idle'};e.path=null;e.flowGoal=null;g.applyDamage(e,1,null,1);});
 report.down=[];for(let i=0;i<5;i++){report.down.push(await p.evaluate(()=>({sprite:OUTank3D.spriteFrame(e.id),state:OUInfantryMotion.poseAt(e,g.state.t)})));await p.waitForTimeout(60);}
 assert(report.down.some(f=>f.sprite?.sequence?.includes('-down-')),'Missing standing-to-prone animation');
 await p.waitForFunction(()=>OUTank3D.spriteFrame(e.id)?.sequence?.includes('-prone-'),null,{timeout:2000});
 await p.screenshot({path:'docs/engineer-v10-prone-game.png'});
 const crawlDest=await p.evaluate(()=>g.worldToScreen(e.x+160,e.y+70));await p.mouse.click(crawlDest.x,crawlDest.y);await p.waitForTimeout(300);
 report.crawl=await p.evaluate(()=>({sprite:OUTank3D.spriteFrame(e.id),state:OUInfantryMotion.poseAt(e,g.state.t)}));assert(report.crawl.sprite.sequence.includes('-crawl-'));
 report.recovery=[];const until=Date.now()+7000;while(Date.now()<until){const f=await p.evaluate(()=>({sprite:OUTank3D.spriteFrame(e.id),state:OUInfantryMotion.poseAt(e,g.state.t)}));report.recovery.push(f);if(f.state.state==='ready')break;await p.waitForTimeout(80);}
 assert(report.recovery.some(f=>f.sprite?.sequence?.includes('-up-')),'Missing get-up animation');assert.equal(report.recovery.at(-1).state.state,'ready');
 await p.evaluate(()=>{e.order={type:'idle'};e.path=null;e.flowGoal=null;});await p.waitForTimeout(700);
 await p.evaluate(()=>{window.deathAt=g.state.t;window.deadId='corpse-'+e.id;g.applyDamage(e,99999,null,1);});
 report.death=[];for(let i=0;i<13;i++){report.death.push(await p.evaluate(()=>({age:g.state.t-deathAt,sprite:OUTank3D.spriteFrame(deadId),alive:e.alive})));await p.waitForTimeout(90);}
 assert(report.death.some(f=>f.sprite?.sequence==='engineer-v10-death-common'));assert(new Set(report.death.map(f=>f.sprite?.index)).size>=5);assert.equal(report.death.at(-1).sprite?.index,14);assert.equal(report.death.at(-1).alive,false);
 await p.screenshot({path:'docs/engineer-v10-death-game.png'});
 // Independent eight-direction fixture, same zoom and common ground plane.
 await p.evaluate(()=>{window.lineup=[];for(let i=0;i<8;i++){const u=g.addUnit(i%2,'engineer',(14+(i%4)*1.25)*g.TILE,(16+Math.floor(i/4)*1.5)*g.TILE);u.faceDir=i;u.dir=i;lineup.push(u);}g.cam.zoom=3;g.centerCameraOn(16*g.TILE,17*g.TILE);});await p.waitForTimeout(500);
 report.directions=await p.evaluate(()=>lineup.map(u=>({dir:u.faceDir,sprite:OUTank3D.spriteFrame(u.id)})));
 assert.equal(new Set(report.directions.map(f=>f.sprite?.sequence)).size,8,'Eight directions not distinct');
 await p.screenshot({path:'docs/engineer-v10-eight-directions-game.png'});
 assert.equal(report.errors.length,0);assert.equal(report.responses.length,0);report.checks.push('selection','commanded movement','8-direction rendering','animated run','hit-to-prone','crawl','get-up','common death','held corpse','no page errors or failed requests');
 console.log('ENGINEER_V10_RUNTIME_PASS',JSON.stringify({checks:report.checks,initial:report.initial}));
 }finally{fs.writeFileSync('docs/engineer-v10-runtime.json',JSON.stringify(report,null,2));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
