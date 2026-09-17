const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto('http://127.0.0.1:8776/index.html?debug=1&test=19');await p.waitForFunction(()=>globalThis.OUTank3D?.mcvReady,null,{timeout:120000});
await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
const result=await p.evaluate(async()=>{
 const a=OUTank3D,g=OUTankTest,out={};g.ai.tick=()=>{};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const original=a.beginFrame;let elapsed=0;a.beginFrame=function(...args){const t=performance.now();const r=original.apply(this,args);elapsed+=performance.now()-t;return r;};
 async function sample(name,n=180){
  const ts=[];let last=performance.now(),wall=last,start=g.state.t;elapsed=0;
  for(let i=0;i<n;i++)await new Promise(resolve=>requestAnimationFrame(t=>{ts.push(t-last);last=t;resolve();}));
  ts.sort((a,b)=>a-b);out[name]={median:ts[Math.floor(n*.5)],p95:ts[Math.floor(n*.95)],render:elapsed/n,draws:a.gpuDrawCalls,shadow:a.shadowDrawCalls,pages:a.pages,sprites:a.spriteEntities,cache:{...a.sprites},clockRatio:(g.state.t-start)/((performance.now()-wall)/1000)/(g.state.speedMul||1)};
 }
 await wait(4000);await sample('normal');
 g.cam.zoom=.65;g.centerCameraOn(20*g.TILE,18*g.TILE);
 for(const [i,k] of ['hq','factory','power','barracks','refinery','repair','radar'].entries()){const v=g.addBuilding(0,k,8+i%3*7,8+Math.floor(i/3)*7);v._placedAt=-100;}
 for(let i=0;i<12;i++)g.addUnit(0,'engineer',(12+i%6)*g.TILE,(24+Math.floor(i/6))*g.TILE);
 await wait(8000);await sample('base');await wait(4000);await sample('baseWarm');
 for(let i=0;i<68;i++)g.addUnit(0,'engineer',(9+i%15)*g.TILE,(23+Math.floor(i/15)*.5)*g.TILE);
 await wait(6000);await sample('crowd');
 let force=true;const busy=()=>{if(!force)return;const t=performance.now();while(performance.now()-t<50){}requestAnimationFrame(busy);};requestAnimationFrame(busy);
 await sample('forcedLowFPS',45);force=false;
 a.beginFrame=original;return out;
});
result.errors=errors;await p.screenshot({path:'docs/sprites-v19-runtime.png'});fs.writeFileSync('docs/perf-v19.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));if(errors.length)throw Error('page errors');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
