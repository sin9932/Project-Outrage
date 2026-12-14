const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});const report={errors:[],bad:[],construction:[]};try{
 const p=await browser.newPage({viewport:{width:1600,height:1000}});p.on('pageerror',e=>report.errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)report.bad.push([r.status(),r.url()]);});
 await p.goto('http://127.0.0.1:8784/index.html?debug=1&cacheRegression=1');await p.waitForFunction(()=>globalThis.OUTank3D?.mcvReady,null,{timeout:120000});await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running,null,{timeout:120000});
 await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of g.units)u.alive=false;for(const b of g.buildings){b.alive=false;g.footprint.setBuildingOcc(b,0);}for(let y=10;y<46;y++)for(let x=10;x<46;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
 g.addBuilding(1,'hq',48,48);window.bs=['hq','power','barracks','refinery','factory','radar','repair','turret'].map((kind,i)=>g.addBuilding(0,kind,14+i%4*7,14+Math.floor(i/4)*9));window.us=Array.from({length:8},(_,i)=>{const u=g.addUnit(i%2,'infantry',(18+i*2)*g.TILE,31*g.TILE);u.faceDir=i;u.dir=i;u.range=0;u.dmg=0;return u;});window.es=Array.from({length:8},(_,i)=>{const u=g.addUnit(i%2,'engineer',(18+i*2)*g.TILE,34*g.TILE);u.faceDir=i;u.dir=i;return u;});g.cam.zoom=.55;g.centerCameraOn(26*g.TILE,25*g.TILE);});
 const snapshot=()=>p.evaluate(()=>({t:g.state.t,stats:OUTank3D.sprites,status:OUTank3D.status,gpu:OUTank3D.gpuDrawCalls,bs:bs.map(b=>({kind:b.kind,sprite:OUTank3D.spriteFrame(b.id)})),us:us.map(u=>OUTank3D.spriteFrame(u.id)),es:es.map(u=>OUTank3D.spriteFrame(u.id))}));
 for(let i=0;i<100;i++){await p.waitForTimeout(80);report.construction.push(await snapshot());}
 const final=report.construction.at(-1);assert(final.us.every(Boolean),'Infantry missing');assert.equal(new Set(final.us.map(s=>s.sequence)).size,8);assert(final.es.every(s=>s?.sequence.startsWith('engineer-v10-')),'Engineer missing');
 for(const kind of ['power','barracks','refinery','factory','radar','repair']){const clips=report.construction.flatMap(row=>row.bs.filter(b=>b.kind===kind).map(b=>b.sprite));assert(clips.some(s=>s?.sequence===kind+'-build'),kind+' never built');assert(new Set(clips.filter(s=>s?.sequence===kind+'-build').map(s=>s.index)).size>=2,kind+' build froze');assert.equal(final.bs.find(b=>b.kind===kind).sprite.sequence,kind+'-idle',kind+' never completed');}
 assert(report.construction.some(row=>row.bs[0].sprite?.sequence==='hq-work'&&row.bs[0].sprite.index>3),'HQ work froze');assert(final.stats.bytes<=final.stats.budget,'Cache unbounded');assert(final.stats.streamBytes>0,'No streaming working set');
 await p.screenshot({path:'docs/cache-fixed-buildings-infantry-engineers.png'});
 // Keep buildings in view while all eight facings of both infantry types move.
 await p.evaluate(()=>{for(const [i,u] of [...us,...es].entries()){u.order={type:'move',x:u.x+120,y:u.y-100};u.path=null;u.flowGoal=null;}});
 report.movement=[];for(let i=0;i<15;i++){await p.waitForTimeout(80);report.movement.push(await snapshot());}
 assert(report.movement.some(r=>r.us.some(s=>s?.sequence.includes('-run-'))),'Infantry run unavailable');assert(report.movement.some(r=>r.es.some(s=>s?.sequence.includes('-run-'))),'Engineer run unavailable');
 await p.evaluate(()=>{for(const u of [...us,...es]){u.order={type:'idle'};u.path=null;u.flowGoal=null;}g.applyDamage(us[0],1,null,1);g.applyDamage(es[0],1,null,1);});await p.waitForTimeout(350);
 await p.evaluate(()=>{for(const u of [us[0],es[0]]){u.order={type:'move',x:u.x+120,y:u.y-90};u.path=null;u.flowGoal=null;}});
 report.crawl=[];for(let i=0;i<8;i++){await p.waitForTimeout(100);report.crawl.push(await snapshot());}
 assert(report.crawl.some(r=>r.us[0]?.sequence.includes('-crawl-')),'Infantry crawl unavailable');assert(report.crawl.some(r=>r.es[0]?.sequence.includes('-crawl-')),'Engineer crawl unavailable');
 await p.evaluate(()=>{window.dead=['corpse-'+us[0].id,'corpse-'+es[0].id];g.applyDamage(us[0],999999,null,1);g.applyDamage(es[0],999999,null,1);});report.death=[];
 for(let i=0;i<13;i++){await p.waitForTimeout(100);report.death.push(await p.evaluate(()=>dead.map(id=>OUTank3D.spriteFrame(id))));}
 assert(report.death.some(r=>r[0]?.sequence.includes('-die-')),'Infantry death unavailable');assert(report.death.some(r=>r[1]?.sequence==='engineer-v10-death-common'),'Engineer death unavailable');assert.equal(report.death.at(-1)[1]?.index,14);
 await p.screenshot({path:'docs/cache-fixed-mixed-animation.png'});
 // A settled mixed scene must stop queueing the same absent pages forever.
 await p.waitForTimeout(2500);report.settled=await snapshot();assert(report.settled.stats.pending<20,'Streaming queue never drains');assert.equal(report.errors.length,0);assert.equal(report.bad.length,0);
 console.log('MIXED_SPRITE_CACHE_PASS',JSON.stringify({infantry:final.us,buildings:final.bs,stats:report.settled.stats,errors:report.errors,bad:report.bad}));
 }finally{fs.mkdirSync('docs',{recursive:true});fs.writeFileSync('docs/cache-regression.json',JSON.stringify(report,null,2));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
