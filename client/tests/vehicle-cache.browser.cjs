
const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});const errors=[];try{const p=await b.newPage();p.on('pageerror',e=>errors.push(String(e)));await p.goto('http://127.0.0.1:8784/index.html?debug=1');await p.waitForFunction(()=>OUTank3D?.mcvReady,null,{timeout:120000});
const r=await p.evaluate(()=>{const api=OUTank3D,u={id:-879997,kind:'ifv',alive:true,x:0,y:0,hp:200,hpMax:200,bodyYaw:.7,turretYaw:.7,carry:0,carryMax:100,team:0};const out={};
const shot=(color='#88bbff')=>api.exportSprite(u,10,color,192).color;
const before=JSON.stringify(u),a=shot();out.repeat=shot()===a;out.simulationUnchanged=JSON.stringify(u)===before;
out.modes=[null,'infantry','engineer','sniper'].map(mode=>{u.passKind=mode;return shot();});out.modes=new Set(out.modes).size;
u.passKind=null;out.tint=shot('#ff5555')!==a;u.bodyYaw=2;out.hull=shot()!==a;u.bodyYaw=.7;u.turretYaw=2;out.turret=shot()!==a;
u.kind='harvester';u.turretYaw=.7;const empty=shot(),cargoMiss=api.vehicleCache.misses;u.carry=100;const full=shot();out.cargo=api.vehicleCache.misses>cargoMiss;out.cargoVisibleDifference=full!==empty;u.harvesterDock={phase:'unload',started:9.5};out.tailgate=shot()!==full;
u.kind='tank';delete u.harvesterDock;const normal=shot();u.lastShotAt=9.94;out.recoil=shot()!==normal;u.lastShotAt=-100;const damageMiss=api.vehicleCache.misses;u.hp=10;out.damageVisibleDifference=shot()!==normal;out.damage=api.vehicleCache.misses>damageMiss;out.cache=api.vehicleCache;return out;});
console.log(JSON.stringify(r));assert(r.repeat&&r.simulationUnchanged&&r.modes===4&&r.tint&&r.hull&&r.turret&&r.cargo&&r.tailgate&&r.recoil&&r.damage);assert.equal(errors.length,0);fs.writeFileSync('docs/perf-visual-regression.json',JSON.stringify({r,errors},null,2));console.log('VEHICLE_CACHE_PASS',JSON.stringify(r));}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
