const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await browser.newPage({viewport:{width:1600,height:1000}});await p.goto('http://127.0.0.1:8776/index.html?debug=1&clock=17');await p.waitForFunction(()=>OUTank3D.mcvReady,null,{timeout:120000});await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
const report=await p.evaluate(async()=>{
const g=OUTankTest,a=OUTank3D;g.ai.tick=()=>{};g.cam.zoom=.55;g.centerCameraOn(20*g.TILE,18*g.TILE);
let busy=true;const throttle=()=>{if(!busy)return;const t=performance.now();while(performance.now()-t<50){}requestAnimationFrame(throttle);};requestAnimationFrame(throttle);
const starts=performance.now(),start=g.state.t,kinds=['power','barracks','refinery','repair','radar','factory'];
const bs=kinds.map((k,i)=>g.addBuilding(0,k,8+i%3*8,8+Math.floor(i/3)*9));
const progress=b=>b.kind==='factory'?OUFactory.progress(b,g.state.t):a.buildingPose(b,g.state.t).progress;
const result=bs.map(b=>({kind:b.kind,frames:[],wallFinished:null,simFinished:null}));let elapsed=0;
while(elapsed<10000&&result.some(r=>r.wallFinished==null)){
 await new Promise(r=>setTimeout(r,80));elapsed=performance.now()-starts;
 for(let i=0;i<bs.length;i++){
  const pr=progress(bs[i]);result[i].frames.push({progress:pr,sprite:a.spriteFrame(bs[i].id)});
  if(pr>=1&&result[i].wallFinished==null){result[i].wallFinished=elapsed/1000;result[i].simFinished=g.state.t-start;}
 }
}
busy=false;return {speed:g.state.speedMul||1,result};
});
fs.writeFileSync('docs/sprites-v17-construction-clock.json',JSON.stringify(report,null,2));
for(const r of report.result){assert(r.wallFinished!=null,r.kind+' never finished');assert(Math.abs(r.wallFinished-r.simFinished/report.speed)<.3,r.kind+' time drift');assert(r.frames.some(f=>f.progress>0&&f.progress<1),r.kind+' skipped construction');}
console.log('CONSTRUCTION_CLOCK_PASS',JSON.stringify(report.result.map(({kind,wallFinished,simFinished,frames})=>({kind,wallFinished,simFinished,spriteFrames:frames.filter(f=>f.sprite).length}))));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
