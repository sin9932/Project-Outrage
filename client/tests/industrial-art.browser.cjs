const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
 p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text());});
 p.on('response',r=>{if(r.status()===404)console.log('MISSING_RESOURCE',r.url());});
 await p.goto(process.env.OUTRAGE_URL||'http://127.0.0.1:8776/index.html?debug=1');
 await p.waitForFunction(()=>window.OUTankTest&&window.OUTank3D&&(OUTank3D.mcvReady||OUTank3D.assetError),null,{timeout:120000});
 assert(await p.evaluate(()=>OUTank3D.mcvReady),await p.evaluate(()=>OUTank3D.assetError));
 await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
 await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of g.units)if(u.team===0)u.alive=false;for(const b of g.buildings)if(b.team===0)b.alive=false;
  for(let y=8;y<60;y++)for(let x=8;x<60;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
  window.artBuildings=['hq','factory','repair','turret','power','refinery','barracks','radar'].map((k,i)=>{const b=g.addBuilding(0,k,16+(i%4)*9,16+Math.floor(i/4)*10);b._placedAt=-100;return b;});
  window.artUnits=['tank','harvester','mcv','ifv','infantry','engineer','sniper'].map((k,i)=>g.addUnit(0,k,(12+i*2.5)*g.TILE,30*g.TILE,{skipMvp:true}));
  for(const u of artUnits){u.order={type:'idle'};u.path=null;}
  g.state.colors.player='#b83046';g.state.selection.clear();
 });
 const prefix=process.argv[2];
 for(let i=0;i<8;i++){
  await p.evaluate(i=>{const b=artBuildings[i];g.cam.zoom=1.6;g.centerCameraOn(b.x,b.y);},i);await p.waitForTimeout(150);
  await p.screenshot({path:prefix+'-'+['hq','factory','repair','turret','power','refinery','barracks','radar'][i]+'.png'});
 }
 await p.evaluate(()=>{g.cam.zoom=1.3;g.centerCameraOn(19*g.TILE,30*g.TILE);});await p.waitForTimeout(150);await p.screenshot({path:prefix+'-vehicles.png'});
 for(const kind of ['ifv','engineer']){
  await p.evaluate(kind=>{const u=artUnits.find(u=>u.kind===kind);g.cam.zoom=2.4;g.centerCameraOn(u.x,u.y);},kind);
  await p.waitForTimeout(150);await p.screenshot({path:prefix+'-'+kind+'.png'});
 }
 await p.evaluate(()=>{g.cam.zoom=1.3;g.centerCameraOn(19*g.TILE,30*g.TILE);});await p.waitForTimeout(100);
 const shaders=await p.evaluate(()=>({status:OUTank3D.status,error:OUTank3D.assetError,draws:OUTank3D.draws,calls:OUTank3D.gpuDrawCalls,detail:OUTank3D.detail}));
 assert.equal(shaders.status,'ready');assert(!shaders.error);assert(shaders.draws>=3);
 // Confirm moving IFV uses its visible vehicle frame and does not mutate pose in rendering.
 const ifv=await p.evaluate(()=>{const u=artUnits.find(u=>u.kind==='ifv'),before=JSON.stringify([u.x,u.y,u.bodyYaw,u.turretYaw]);const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const drawn=OUTank3D.draw(canvas.getContext('2d'),u,{x:256,y:256},1,'#b83046',g.state.t);
  const pixels=canvas.getContext('2d').getImageData(0,0,512,512).data;let count=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])count++;
  return {drawn,pixels:count,unchanged:before===JSON.stringify([u.x,u.y,u.bodyYaw,u.turretYaw])};});
 assert(ifv.drawn&&ifv.pixels>500&&ifv.unchanged,JSON.stringify(ifv));
 const motion=await p.evaluate(async()=>{
  const u=artUnits.find(u=>u.kind==='engineer'),start={x:u.x,y:u.y},target={x:u.x+g.TILE,y:u.y};
  u.order={type:'move',...target};g.sim.setPathTo(u,target.x,target.y);
  await new Promise(resolve=>setTimeout(resolve,700));
  return {distance:Math.hypot(u.x-start.x,u.y-start.y),alive:u.alive};
 });
 assert(motion.alive&&motion.distance>5,JSON.stringify(motion));
 // Rendering at army scale must retain vertex AO and compile the crowd shader.
 await p.evaluate(()=>{for(let i=0;i<55;i++)g.addUnit(0,i%2?'ifv':'tank',(17+(i%8)*.8)*g.TILE,(28+Math.floor(i/8)*.8)*g.TILE,{skipMvp:true});g.cam.zoom=.75;g.centerCameraOn(20*g.TILE,30*g.TILE);});
 await p.waitForTimeout(800);
 const crowd=await p.evaluate(async()=>{const ts=[];await new Promise(resolve=>{let last=performance.now();function tick(t){ts.push(t-last);last=t;if(ts.length===45)resolve();else requestAnimationFrame(tick);}requestAnimationFrame(tick);});ts.shift();ts.sort((a,b)=>a-b);return {detail:OUTank3D.detail,draws:OUTank3D.draws,calls:OUTank3D.gpuDrawCalls,medianMs:ts[Math.floor(ts.length/2)],p95Ms:ts[Math.floor(ts.length*.95)]};});
 assert.equal(crowd.detail,'crowd');assert(crowd.draws>=48);
 const relevant=errors.filter(e=>!e.includes('favicon'));assert.equal(relevant.length,0,relevant.join('\n'));
 fs.writeFileSync(prefix+'.json',JSON.stringify({shaders,ifv,motion,crowd,errors:relevant},null,2));console.log('INDUSTRIAL_ART_PASS',JSON.stringify({shaders,ifv,crowd}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
