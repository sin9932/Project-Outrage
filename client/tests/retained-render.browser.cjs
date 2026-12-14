const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'}),report={errors:[]};try{
const p=await browser.newPage({viewport:{width:1600,height:900}});p.on('pageerror',e=>report.errors.push(String(e)));await p.goto('http://127.0.0.1:8784/index.html?debug=1');await p.waitForFunction(()=>window.OUTank3D?.mcvReady,null,{timeout:120000});await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};g.setFog(false);window.originalDraw=OURender.draw;OURender.draw=e=>{window.env=e;return originalDraw(e);};});await p.waitForTimeout(500);
report.terrain=await p.evaluate(()=>{
 const out={},draw=()=>{originalDraw(env);return {...OURender.terrainCache};};
 const a=draw(),b=draw();out.reuse=b.hits>a.hits;
 g.cam.zoom=.8;const c=draw();out.zoom=c.rebuilds+c.bypasses>b.rebuilds+b.bypasses;
 g.centerCameraOn(20*g.TILE,20*g.TILE);const d=draw();out.pan=d.rebuilds+d.bypasses>c.rebuilds+c.bypasses;
 const index=20*g.MAP_W+20,ore=g.ore[index];g.ore[index]=100000;const e=draw();g.ore[index]=0;const f=draw();out.resources=e.rebuilds>d.rebuilds&&f.rebuilds>e.rebuilds;g.ore[index]=ore;
 // Same real render environment and simulation time, with and without caching.
 draw();const ctx=env.ctx,W=env.canvas.width,H=env.canvas.height,cached=ctx.getImageData(0,0,W,H).data;
 const Class=window.OUTerrainFrameCache;window.OUTerrainFrameCache=null;originalDraw(env);window.OUTerrainFrameCache=Class;const direct=ctx.getImageData(0,0,W,H).data;
 let sum=0,big=0;for(let i=0;i<direct.length;i+=4){let delta=0;for(let k=0;k<3;k++){const d=Math.abs(cached[i+k]-direct[i+k]);sum+=d;delta=Math.max(delta,d);}if(delta>8)big++;}
 out.pixelMean=sum/(W*H*3);out.changedOver8=big/(W*H);return out;
});assert(report.terrain.reuse&&report.terrain.zoom&&report.terrain.pan&&report.terrain.resources);assert(report.terrain.pixelMean<1&&report.terrain.changedOver8<.015,JSON.stringify(report.terrain));
const before=await p.evaluate(()=>({...OURender.terrainCache}));await p.setViewportSize({width:1400,height:860});await p.waitForTimeout(300);report.resize=await p.evaluate(before=>OURender.terrainCache.rebuilds+OURender.terrainCache.bypasses>before.rebuilds+before.bypasses,before);assert(report.resize);
// Selection, independent turret poses, construction, trees and interface overlays.
await p.evaluate(()=>{g.cam.zoom=1.1;const u=g.addUnit(0,'tank',22*g.TILE,24*g.TILE);u.bodyYaw=.5;u.turretYaw=2;g.state.selection.clear();g.state.selection.add(u.id);window.selected=u;g.centerCameraOn(u.x,u.y);});await p.waitForTimeout(250);const q=await p.evaluate(()=>{const p=g.worldToScreen(selected.x,selected.y),c=document.querySelector('#c'),r=c.getBoundingClientRect();return{x:r.left+p.x*r.width/c.width,y:r.top+(p.y-10)*r.height/c.height};});await p.mouse.click(q.x,q.y);report.picked=await p.evaluate(()=>g.state.selection.has(selected.id));assert(report.picked);await p.screenshot({path:'docs/retained-render-selection.png'});
report.overlay=await p.evaluate(()=>OUUnitOverlayCache.stats());assert(report.overlay.hits>0&&report.overlay.bytes<=8*1024*1024);assert.equal(report.errors.length,0);console.log('RETAINED_RENDER_PASS',JSON.stringify(report));
}finally{fs.writeFileSync('docs/retained-render-regression.json',JSON.stringify(report,null,2));await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
