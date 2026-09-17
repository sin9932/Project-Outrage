const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('http://127.0.0.1:8776/index.html?debug=1&runtime=13');await p.waitForFunction(()=>OUTank3D.mcvReady,null,{timeout:120000});
 await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
 await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const b of g.buildings){b.alive=false;g.footprint.setBuildingOcc(b,0);}for(const u of g.units)u.alive=false;
 for(let y=8;y<30;y++)for(let x=8;x<30;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
 g.addBuilding(1,'hq',32,32);g.addBuilding(0,'hq',3,3);window.e=g.addUnit(0,'engineer',15*g.TILE,17*g.TILE);g.cam.zoom=1.2;g.centerCameraOn(e.x,e.y);window.origin={x:e.x,y:e.y};});
 const start=await p.evaluate(()=>{const q=g.worldToScreen(e.x,e.y);return{x:q.x,y:q.y};});await p.mouse.click(start.x,start.y);
 const selected=await p.evaluate(()=>g.state.selection.has(e.id));assert(selected,'Human engineer cannot be selected');
 const dest=await p.evaluate(()=>g.worldToScreen(origin.x+220,origin.y));await p.mouse.click(dest.x,dest.y,{button:'left'});
 await p.waitForFunction(()=>Math.hypot(e.x-origin.x,e.y-origin.y)>20,null,{timeout:10000});
 const frames=[];for(let i=0;i<5;i++){frames.push(await p.evaluate(()=>({x:e.x,y:e.y,pose:OUTank3D.engineerPose(e,g.state.t),order:e.order})));await p.waitForTimeout(90);}
 await p.screenshot({path:'docs/visual-v13-game.png'});
 const perf=await p.evaluate(async()=>{
 const kinds=['hq','factory','power','barracks','refinery','repair'];window.sceneBuildings=kinds.map((k,i)=>{const b=g.addBuilding(0,k,10+i%3*6,10+Math.floor(i/3)*7);b._placedAt=-100;b.hp=b.hpMax*(i%2?.1:1);return b;});
 g.cam.zoom=.65;g.centerCameraOn(20*g.TILE,18*g.TILE);const samples=[];let last=performance.now();for(let i=0;i<45;i++)await new Promise(resolve=>requestAnimationFrame(t=>{samples.push(t-last);last=t;resolve();}));samples.sort((a,b)=>a-b);return {median:samples[22],p95:samples[42],draws:OUTank3D.gpuDrawCalls};
 });
 fs.writeFileSync('docs/visual-v13-runtime.json',JSON.stringify({selected,frames,perf,errors},null,2));assert.equal(errors.length,0);assert(frames.some((f,i)=>i&&f.pose.knees[0]!==frames[i-1].pose.knees[0]));
 console.log('VISUAL_V13_RUNTIME_PASS',JSON.stringify({selected,moved:Math.hypot(frames[4].x-frames[0].x,frames[4].y-frames[0].y),perf}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
