// Browsers accelerate a limited number of canvases (Firefox: about 200); the rest
// run in memory and stall on every WebGL copy. Count them in a real tank battle.
const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright'),assert=require('assert/strict');
const BUDGET=150;
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.OUTRAGE_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'});const errors=[];
try{const p=await b.newPage({viewport:{width:1600,height:900}});p.on('pageerror',e=>errors.push(String(e)));
 await p.addInitScript(()=>{const live=[],get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,options){if(type==='2d'&&!this.counted){this.counted=true;if(!options?.willReadFrequently)live.push(new WeakRef(this));}return get.call(this,type,options);};
  window.acceleratedCanvases=()=>live.map(r=>r.deref()).filter(c=>c&&c.width*c.height>=128*128).length;});
 await p.goto('http://127.0.0.1:8784/index.html?debug=1');await p.waitForFunction(()=>window.OUTank3D?.mcvReady&&window.OUTankTest,null,{timeout:120000});
 await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running,null,{timeout:120000});
 await p.evaluate(()=>{const g=window.g=OUTankTest,T=g.TILE;g.ai.tick=()=>{};g.setFog(false);g.ore.fill(0);
  for(let y=5;y<37;y++)for(let x=5;x<37;x++){g.terrain[y*g.MAP_W+x]=0;g.treeHp[y*g.MAP_W+x]=0;}
  g.addBuilding(1,'hq',36,1);for(const [k,x,y]of [['power',6,6],['refinery',12,5],['radar',20,5],['factory',26,5],['barracks',33,8]])g.addBuilding(0,k,x,y);
  for(let i=0;i<40;i++)for(const team of [0,1]){const u=g.addUnit(team,i%4?'tank':'infantry',(8.5+i%20)*T,((team?28:12)+(i/20|0)+.5)*T);u.hp=u.hpMax=1e6;u.order={type:'attackmove',x:u.x,y:(team?14:26)*T,manual:true};g.sim.setPathTo(u,u.x,u.order.y);}
  g.cam.zoom=.8;g.centerCameraOn(18*T,18*T);});
 await p.waitForTimeout(15000);
 const report=await p.evaluate(()=>({accelerated:acceleratedCanvases(),tracks:OUGroundMarks.stats().tracks,vehicles:OUTank3D.vehicleCache}));
 assert(report.tracks>500&&report.vehicles.entries>200,'Battle did not exercise the caches '+JSON.stringify(report));
 assert(report.accelerated<=BUDGET,'Too many accelerated canvases '+JSON.stringify(report));assert.equal(errors.length,0,errors[0]);
 console.log('CANVAS_BUDGET_PASS',JSON.stringify(report));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
