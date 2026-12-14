const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});const report={errors:[],runs:[]};try{
for(const limit of [48,256]){
const p=await b.newPage({viewport:{width:2560,height:1440}});p.on('pageerror',e=>report.errors.push(String(e)));
await p.route('**/prerender_page_cache.js*',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('client/js/prerender_page_cache.js','utf8').replace('streamLimit=256*1024*1024','streamLimit='+limit+'*1024*1024')}));
await p.goto('http://127.0.0.1:8784/index.html?debug=1');await p.waitForFunction(()=>OUTank3D?.mcvReady,null,{timeout:120000});await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running,null,{timeout:120000});
const rows=await p.evaluate(()=>new Promise(resolve=>{const g=OUTankTest;g.ai.tick=()=>{};const bs=['hq','power','barracks','refinery','repair','radar','factory'].map((k,i)=>g.addBuilding(0,k,12+i%3*6,12+Math.floor(i/3)*6));g.cam.zoom=.65;g.centerCameraOn(21*g.TILE,20*g.TILE);const rows=[];let last=performance.now();function sample(){const now=performance.now();rows.push({age:g.state.t-bs[0]._placedAt,dt:now-last,frames:bs.map(b=>OUTank3D.spriteFrame(b.id)),evicted:OUTank3D.sprites.evicted,held:OUTank3D.sprites.held,bytes:OUTank3D.sprites.bytes});last=now;if(rows.at(-1).age>6)return resolve(rows);requestAnimationFrame(sample);}sample();}));
const backwards=rows.flatMap((r,i,a)=>i?r.frames.flatMap((f,j)=>{const prev=a[i-1].frames[j];return f&&prev&&f.sequence===prev.sequence&&f.index<prev.index&&/build/i.test(f.sequence)?[{age:r.age,j,from:prev.index,to:f.index}]:[]}):[]);
const missing=rows.slice(2).filter(r=>r.frames.some(f=>!f));const sorted=rows.slice(2).map(r=>r.dt).sort((a,b)=>a-b);
report.runs.push({limit,backwards,missing:missing.length,frames:rows.length,maxFrameMs:Math.max(...sorted),p95:sorted[Math.floor(sorted.length*.95)],meanFrameMs:sorted.reduce((s,x)=>s+x,0)/sorted.length,last:rows.at(-1)});
fs.writeFileSync('docs/construction-repair-'+limit+'-frames.json',JSON.stringify(rows));assert.equal(backwards.length,0);assert.equal(missing.length,0);await p.close();}
assert.equal(report.errors.length,0);console.log(JSON.stringify(report));
}finally{fs.writeFileSync('docs/construction-repair-report.json',JSON.stringify(report,null,2));await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
