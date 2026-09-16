const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto(process.env.OUTRAGE_URL||'http://127.0.0.1:8776/index.html?debug=1');await p.waitForFunction(()=>window.OUTank3D?.mcvReady,null,{timeout:120000});
await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
const burst=await p.evaluate(async()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of [...g.units,...g.buildings])u.alive=false;g.cam.zoom=.85;
for(let y=10;y<50;y++)for(let x=10;x<50;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
g.addBuilding(0,'power',45,45);g.addBuilding(1,'power',48,48);
g.centerCameraOn(24*g.TILE,22*g.TILE);const victims=[g.addBuilding(1,'power',18,20),g.addBuilding(1,'factory',24,20)];for(const v of victims)g.destroyBuilding(v);
await new Promise(requestAnimationFrame);return FX.explosions.map(e=>({ttl:e.ttl,count:e.parts.length,streaks:e.parts.filter(p=>p.kind==='streak').length}));});
assert(burst.length===2);assert(burst.every(e=>e.streaks===0&&e.ttl>=1&&e.ttl<=1.3&&e.count<=20));
await p.waitForFunction(()=>FX.explosions.some(e=>e.t>=.12));await p.screenshot({path:'docs/explosion-v9-fire.png'});
await p.waitForFunction(()=>FX.explosions.some(e=>e.t>=.70));const tail=await p.evaluate(()=>FX.explosions.map(e=>({age:e.t,parts:e.parts.length})));
assert(tail.every(e=>e.parts>0),'Flames vanished before the tail');await p.screenshot({path:'docs/explosion-v9-smoke.png'});
await p.waitForFunction(()=>FX.explosions.length===0,null,{timeout:2500});assert.equal(errors.length,0,errors.join('\n'));
fs.writeFileSync('docs/explosion-v9.json',JSON.stringify({burst,tail,remaining:0,errors},null,2));console.log('EXPLOSION_SUSTAIN_PASS',JSON.stringify({burst,tail}));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
