const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto('http://127.0.0.1:8776/index.html?debug=1');await p.waitForFunction(()=>window.OUTank3D?.mcvReady,null,{timeout:120000});
await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
const burst=await p.evaluate(async()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of g.units)u.alive=false;g.cam.zoom=.85;
for(let y=15;y<30;y++)for(let x=15;x<35;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
g.centerCameraOn(24*g.TILE,22*g.TILE);const victims=[g.addBuilding(1,'power',18,20),g.addBuilding(1,'factory',24,20)];for(const v of victims)g.destroyBuilding(v);
await new Promise(requestAnimationFrame);return FX.explosions.map(e=>({ttl:e.ttl,count:e.parts.length,streaks:e.parts.filter(p=>p.kind==='streak').length}));});
assert(burst.length>=2);assert(burst.every(e=>e.streaks===0&&e.ttl<=.45&&e.count<=20));
await p.screenshot({path:'docs/explosion-redesign.png'});await p.waitForTimeout(750);
const left=await p.evaluate(()=>FX.explosions.length);assert.equal(left,0);assert.equal(errors.length,0,errors.join('\n'));
fs.writeFileSync('docs/explosion-redesign.json',JSON.stringify({burst,remainingAfter750ms:left,errors},null,2));console.log('EXPLOSION_REDESIGN_PASS');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
