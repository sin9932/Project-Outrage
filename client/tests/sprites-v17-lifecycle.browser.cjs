const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('http://127.0.0.1:8776/index.html?debug=1&lifecycle=17');await p.waitForFunction(()=>OUTank3D.mcvReady,null,{timeout:120000});
 await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);await p.keyboard.press('Escape');
 const report=await p.evaluate(()=>{
 const g=OUTankTest,a=OUTank3D;g.ai.tick=()=>{};
 const yard=g.addBuilding(0,'hq',20,20);yard._placedAt=-100;yard.hp=yard.hpMax;const t=g.state.t+50;
 const repeats=Array.from({length:5},()=>a.cranePose(yard,t));const work=[];
 for(let i=0;i<=32;i++){const progress=i/32;yard._hqWork={started:t-progress*OUHQWork.seconds};work.push({progress,pose:a.cranePose(yard,t),bounds:a.craneBounds(yard,t)});}delete yard._hqWork;
 const deaths=[];for(const kind of ['hq','factory','radar','power','barracks','refinery','repair','turret']){
 const b=g.addBuilding(0,kind,35,35);b._placedAt=-100;b.hp=b.hpMax*.1;const n=FX.explosions?.length;
 g.destroyBuilding(b);deaths.push({kind,alive:b.alive,occupied:g.buildOcc[b.ty*g.MAP_W+b.tx],ghosts:a.buildingGhosts(t).length+a.factoryGhosts(t).length+a.sentryGhosts(t).length,explosions:FX.explosions?.length,previous:n});}
 const c=document.createElement('canvas');c.width=c.height=800;const ctx=c.getContext('2d',{willReadFrequently:true});FX.drawExplosions(ctx,()=>({x:400,y:500}),{zoom:1});const pixels=ctx.getImageData(0,0,800,800).data;let covered=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>200)covered++;
 g.centerCameraOn(yard.x,yard.y);g.cam.zoom=.7;window.yard=yard;window.g=g;
 return {repeats,work,deaths,covered};
 });await p.keyboard.press('Escape');await p.waitForTimeout(300);
 const pt=await p.evaluate(()=>{const q=g.worldToScreen(yard.x,yard.y);return {x:q.x,y:q.y-15*g.cam.zoom};});await p.mouse.click(pt.x,pt.y);
 report.selected=await p.evaluate(()=>g.state.selection.has(yard.id));report.errors=errors;
 report.selling=await p.evaluate(()=>{
 window.sales=['radar','repair'].flatMap((kind,i)=>[1,.1].map((hp,j)=>{const b=g.addBuilding(0,kind,14+i*10,6+j*8);b._placedAt=-100;b.hp=b.hpMax*hp;return b;}));
 return sales.map(b=>{const money=g.state.player.money;g.sellBuilding(b);const refund=g.state.player.money-money;g.sellBuilding(b);
 const start=b._industrialSellT0,end=b._industrialSellFinalizeAt;
 return {kind:b.kind,red:b.hp/b.hpMax<.2,alive:b.alive,occupied:g.buildOcc[b.ty*g.MAP_W+b.tx],refund,doubleRefund:g.state.player.money-money!==refund,operational:OUTech.operational(b),poses:[start,(start+end)/2,end].map(t=>OUTank3D.buildingPose(b,t))};});
 });
 await p.waitForFunction(()=>sales.every(b=>!b.alive),null,{timeout:6000});
 report.saleFinished=await p.evaluate(()=>sales.every(b=>!g.buildOcc[b.ty*g.MAP_W+b.tx]));
 fs.writeFileSync('docs/sprites-v17-lifecycle.json',JSON.stringify(report,null,2));
 assert(report.selling.every(b=>b.alive&&b.occupied&&!b.doubleRefund&&!b.operational&&b.refund>0&&b.poses[0].progress===1&&b.poses[1].progress>.4&&b.poses[1].progress<.6&&b.poses[2].progress===0),'Sale skips animation or refunds twice');
 assert(report.saleFinished,'Sold footprints were not released');
 for(const frame of report.work.filter(x=>x.progress>=.28125&&x.progress<=.59375)){
 const a=frame.pose.WorkGripper.world,b=frame.pose.WorkContainer.world;
 assert(Math.hypot(a[0]-b[0],a[2]-b[2])<.001&&Math.abs(a[1]-b[1]-1.2573)<.001,'Crane cargo detached');
 }
 await p.screenshot({path:'docs/sprites-v17-game.png'});fs.writeFileSync('docs/sprites-v17-lifecycle.json',JSON.stringify(report,null,2));
 assert(report.work.every(f=>f.bounds.gap>.05),'Crane intersects hall roof');
 assert.deepEqual(report.repeats[0],report.repeats[4],'Crane pose accumulates');assert(report.covered>20000,'Death frame is not covered');
 assert(report.deaths.every(b=>!b.alive&&!b.occupied&&!b.ghosts),'Death retains building/ghost/occupancy');assert(report.selected,'Normal game mouse selection failed');assert.equal(errors.length,0);
 console.log('DAMAGE_LIFECYCLE_PASS',JSON.stringify({covered:report.covered,selected:report.selected,saleFinished:report.saleFinished,selling:report.selling}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
