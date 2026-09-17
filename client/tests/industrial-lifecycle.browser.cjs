const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT);
const fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('console',m=>{if(m.type()==='error'&&/THREE|shader|asset|bootstrap/.test(m.text()))errors.push(m.text());});
  await p.goto(process.env.OUTRAGE_URL||'http://127.0.0.1:8776/index.html?debug=1');
  await p.waitForFunction(()=>window.OUTank3D?.mcvReady,null,{timeout:120000});
  await p.locator('#fogOff').check();await p.locator('#startBtn').click();
  await p.waitForFunction(()=>OUTankTest.running);
  const report={errors};
  report.start=await p.evaluate(()=>{
   window.g=OUTankTest;g.ai.tick=()=>{};
   for(const u of [...g.units,...g.buildings])u.alive=false;
   for(let y=8;y<55;y++)for(let x=8;x<55;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}
   g.addBuilding(1,'power',50,50);
   for(let i=0;i<6;i++)g.addBuilding(0,'power',40+i%3*3,42+Math.floor(i/3)*3);
   window.bs=['barracks','refinery','radar','repair'].map((kind,i)=>g.addBuilding(0,kind,16+i%2*8,17+Math.floor(i/2)*8));
   for(const b of bs)b._freeHarvesterPending=false;
   g.hqWork.reset();g.cam.zoom=1;g.centerCameraOn(23*g.TILE,23*g.TILE);
   return bs.map(b=>({kind:b.kind,pose:OUTank3D.buildingPose(b,g.state.t)}));
  });
  assert(report.start.every(s=>s.pose.progress<1),'Placement skipped construction');
  await p.waitForFunction(()=>bs.every(b=>OUTank3D.buildingPose(b,g.state.t).progress===1),null,{timeout:20000});
  report.complete=await p.evaluate(()=>bs.map(b=>({kind:b.kind,pose:OUTank3D.buildingPose(b,g.state.t),occupied:g.buildOcc[b.ty*g.MAP_W+b.tx]===1})));
  assert(report.complete.every(s=>s.pose.body===0&&s.occupied),'Construction changed occupancy or never settled');
  // Mouse selection uses the same scene and selection path as normal play.
  report.selected=[];
  for(const kind of ['barracks','refinery','radar','repair']){
   await p.evaluate(kind=>{g.state.selection.clear();const b=bs.find(b=>b.kind===kind);g.centerCameraOn(b.x,b.y);},kind);
   await p.waitForTimeout(100);
   const pt=await p.evaluate(kind=>{const b=bs.find(b=>b.kind===kind),q=g.worldToScreen(b.x,b.y);return {id:b.id,x:q.x,y:q.y-15*g.cam.zoom};},kind);
   await p.mouse.click(pt.x,pt.y);
   assert(await p.evaluate(id=>g.state.selection.has(id),pt.id),kind+' cannot be selected');
   report.selected.push(kind);
  }
  // Compare actual composited pixels at a fixed pose, including the static cache.
  report.lighting=await p.evaluate(()=>{
   const api=OUTank3D,canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
   const ctx=canvas.getContext('2d',{willReadFrequently:true}),t=g.state.t,results={};
   for(const b of bs){
    const before=JSON.stringify(b),frames=[];
    for(const power of [1,.14,1]){
     ctx.clearRect(0,0,1024,1024);
     api.beginFrame([b],t,{ctx,project:()=>({x:512,y:512}),zoom:1.25,color:()=> '#218bd1',lightPower:()=>power});
     api.draw(ctx,b,{x:512,y:512},1.25,'#218bd1',t);
     frames.push(ctx.getImageData(0,0,1024,1024).data);
    }
    let lit=0,dim=0,changed=0,restored=true,maxDrop=0;
    for(let i=0;i<frames[0].length;i+=4){
     const a=frames[0][i]+frames[0][i+1]+frames[0][i+2],d=frames[1][i]+frames[1][i+1]+frames[1][i+2];
     lit+=a;dim+=d;if(a-d>15)changed++;maxDrop=Math.max(maxDrop,a-d);
     for(let j=0;j<4;j++)if(frames[0][i+j]!==frames[2][i+j])restored=false;
    }
    results[b.kind]={lit,dim,changed,maxDrop,restored,readOnly:JSON.stringify(b)===before};
   }return results;
  });
  for(const [kind,r] of Object.entries(report.lighting)){
   assert(r.changed>30&&r.lit>r.dim,kind+' lighting did not dim');
   assert(r.restored&&r.readOnly,kind+' lighting cache or renderer changed state');
  }
  const money=await p.evaluate(()=>{const m=g.state.player.money;g.sellBuilding(bs[0]);g.sellBuilding(bs[1]);return m;});
  report.selling=await p.evaluate(()=>bs.slice(0,2).map(b=>OUTank3D.buildingPose(b,g.state.t).progress));
  await p.waitForFunction(()=>!bs[0].alive&&!bs[1].alive,null,{timeout:20000});
  report.refund=await p.evaluate(m=>g.state.player.money-m,money);assert(report.refund>0);
  report.death=await p.evaluate(()=>{
   const out=[];
   for(const b of bs.slice(2)){
    g.destroyBuilding(b);const ghost=OUTank3D.buildingGhosts(g.state.t).find(x=>x.id===-b.id);
    out.push({kind:b.kind,alive:b.alive,ghost:!!ghost,fall:ghost&&OUTank3D.buildingPose(ghost,g.state.t+.4).body<0});
   }return out;
  });
  assert(report.death.every(x=>!x.alive&&x.ghost&&x.fall));
  await p.waitForTimeout(1100);assert(await p.evaluate(()=>OUTank3D.buildingGhosts(g.state.t).length===0));
  assert.equal(errors.length,0,errors.join('\n'));
  fs.writeFileSync(process.argv[2]||'docs/industrial-v10-lifecycle.json',JSON.stringify(report,null,2));
  console.log('INDUSTRIAL_LIFECYCLE_PASS',JSON.stringify(report));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
