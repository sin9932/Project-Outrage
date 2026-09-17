const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto(process.env.OUTRAGE_URL);await p.waitForFunction(()=>window.OUTank3D?.mcvReady,null,{timeout:120000});
await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of [...g.units,...g.buildings])u.alive=false;
for(let y=8;y<50;y++)for(let x=8;x<50;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
window.us=['tank','mcv','engineer','ifv','harvester'].map((k,i)=>g.addUnit(0,k,(20+i*3)*g.TILE,24*g.TILE,{skipMvp:true}));
for(const u of us){u.bodyYaw=0;u.turretYaw=0;u.order={type:'idle'};}
window.bs=['hq','factory','repair','turret','barracks','refinery','radar'].map((k,i)=>{const b=g.addBuilding(0,k,14+i*7,14);b._placedAt=-100;b._barrackBuildT0=b._refineryBuildT0=-100;return b;});
g.cam.zoom=1;g.centerCameraOn(24*g.TILE,22*g.TILE);g.state.selection.clear();});
await p.waitForTimeout(300);await p.keyboard.press('Escape');
const result=await p.evaluate(()=>{const a=OUTank3D,t=g.state.t;const target=document.createElement('canvas');target.width=target.height=512;a.beginFrame([...us,...bs],t,{ctx:target.getContext('2d'),project:()=>({x:256,y:256}),zoom:1,color:()=> '#b83046'});const metrics=Object.fromEntries([...us,...bs].map(u=>[u.kind,a.artMetrics(u,t)]));
const samples=[0,.25,.5,.75,1].map(v=>a.artMetrics({...bs[0],_mcvPhase:'deploy',_mcvT0:t-v*OUMCV.seconds},t).scale);
const reverse=[0,.25,.5,.75,1].map(v=>a.artMetrics({...bs[0],_mcvPhase:'pack',_mcvT0:t-v*OUMCV.seconds},t).scale);
const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d'),shadows={};
for(const u of [...us,...bs]){ctx.clearRect(0,0,512,512);a.drawGroundShadows(ctx,[u],()=>({x:256,y:256}),t);const d=ctx.getImageData(0,0,512,512).data;let n=0,max=0;for(let i=3;i<d.length;i+=4){if(d[i])n++;max=Math.max(max,d[i]);}shadows[u.kind]={pixels:n,maxAlpha:max};}
return {metrics,samples,reverse,shadows,error:a.assetError};});
assert.equal(result.metrics.mcv.scale,.976);for(const k of ['tank','ifv','harvester'])assert.equal(result.metrics[k].scale,1.22);assert.equal(result.metrics.hq.scale,1.98);
assert(result.samples.every((v,i)=>Math.abs(v-result.reverse[4-i])<1e-6));
for(const [kind,s] of Object.entries(result.shadows)){assert(s.pixels>50,kind+' missing ground shadow');assert(s.maxAlpha<=82,kind+' overlap darkens shadow');}
assert(!result.error);assert.equal(errors.length,0,errors.join('\n'));
await p.evaluate(()=>{for(const e of document.querySelectorAll('#pauseOverlay,#pauseMenu,.pause-overlay'))e.style.display='none';});
await p.keyboard.press('Escape');await p.waitForTimeout(100);await p.screenshot({path:'docs/scale-shadows-final.png'});
fs.writeFileSync('docs/scale-shadows-validation.json',JSON.stringify(result,null,2));console.log('SCALE_SHADOWS_PASS',JSON.stringify(result));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
