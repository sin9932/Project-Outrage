const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT);
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const KINDS=['hq','power','barracks','refinery','factory','radar','repair','turret'];
const mode=process.env.OUTRAGE_REALISM_MODE||'all',prefix=process.argv[2]||'docs/realism-v11';
const run=s=>mode==='all'||mode===s;
const report={mode,startedAt:new Date().toISOString(),viewport:{width:1800,height:1040},errors:[],failedRequests:[],gallery:{},collapse:{},performance:{},checks:[]};
const shotFiles=[];
function check(value,label){assert(value,label);report.checks.push(label);}
function writeReport(){fs.mkdirSync(path.dirname(prefix),{recursive:true});fs.writeFileSync(prefix+'-'+mode+'.json',JSON.stringify(report,null,2));}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.OUTRAGE_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const context=await browser.newContext({viewport:report.viewport}),p=await context.newPage();
 p.on('pageerror',e=>report.errors.push(String(e)));
 p.on('console',m=>{if(m.type()==='error'&&/THREE|shader|asset|bootstrap|WebGL|destruct|material/i.test(m.text()))report.errors.push(m.text());});
 p.on('response',r=>{if(r.status()>=400&&/\/(js|asset|vendor)\//.test(r.url()))report.failedRequests.push({status:r.status(),url:r.url()});});
 const cdp=await context.newCDPSession(p);await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
 async function shot(label){const file=prefix+'-'+label+'.png';await p.screenshot({path:file});shotFiles.push({label,file});return file;}
 async function advance(seconds){const end=await p.evaluate(s=>g.state.t+s,seconds);await p.waitForFunction(t=>g.state.t>=t,end,{timeout:120000});}
 async function focus(kind){await p.evaluate(kind=>{for(const b of bs)b.hidden=b.kind!==kind;for(const u of g.units)u.hidden=true;const b=bs.find(b=>b.kind===kind);g.cam.zoom=kind==='hq'?1.45:kind==='turret'?3.8:['refinery','factory'].includes(kind)?1.8:2.2;g.centerCameraOn(b.x,b.y);},kind);await p.waitForTimeout(120);}
 async function buildGallery(){await p.evaluate(kinds=>{for(const b of window.bs||[])b.alive=false;window.bs=kinds.map((kind,i)=>{const b=g.addBuilding(0,kind,[12,22,31][i%3],[13,23,32][Math.floor(i/3)]);b._placedAt=b._barrackBuildT0=b._refineryBuildT0=b._powerBuildT0=-100;b._freeHarvesterPending=false;return b;});g.hqWork.reset();},KINDS);await advance(.2);}
 try{
  const url=new URL(process.env.OUTRAGE_URL||'http://127.0.0.1:8776/index.html');url.searchParams.set('debug','1');
  await p.goto(url.href);await p.waitForFunction(()=>window.OUTank3D&&(OUTank3D.runtimeReady||OUTank3D.mcvReady||OUTank3D.assetError),null,{timeout:180000});
  check(await p.evaluate(()=>OUTank3D.mcvReady&&!OUTank3D.assetError),'Cold start has model assets and no fatal asset error');
  await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
  await p.evaluate(()=>{window.g=OUTankTest;g.ai.tick=()=>{};for(const u of [...g.units,...g.buildings])u.alive=false;for(let y=8;y<g.MAP_H;y++)for(let x=8;x<g.MAP_W;x++){const i=y*g.MAP_W+x;g.terrain[i]=g.treeHp[i]=g.ore[i]=g.buildOcc[i]=0;}g.state.colors.player='#2399cc';g.state.colors.enemy='#cc384b';g.state.selection.clear();g.addBuilding(1,'power',36,36);window.qaPower=[];for(let i=0;i<8;i++)qaPower.push(g.addBuilding(0,'power',3+i%4*3,3+Math.floor(i/4)*3));g.setFog(false);});
  await buildGallery();
  if(run('gallery')){
   for(const kind of KINDS){await focus(kind);await shot(kind);report.gallery[kind]=await p.evaluate(kind=>{const b=bs.find(b=>b.kind===kind);return {metrics:OUTank3D.artMetrics(b,g.state.t),pose:OUTank3D.buildingPose?.(b,g.state.t),ready:OUTank3D.industrialReady};},kind);check(report.gallery[kind].metrics?.size.every(Number.isFinite),kind+' has finite 3D bounds');check(report.gallery[kind].metrics.shadow,kind+' is drawn with a ground shadow');}
   await p.evaluate(()=>{for(const b of bs)b.hidden=true;window.us=['infantry','engineer','tank','ifv','harvester','mcv'].map((kind,i)=>{const u=g.addUnit(0,kind,(17+i*2.1)*g.TILE,34*g.TILE,{skipMvp:true});u.bodyYaw=u.turretYaw=0;return u;});g.cam.zoom=1.35;g.centerCameraOn(22.5*g.TILE,34*g.TILE);});
   await advance(.2);await shot('vehicles');report.gallery.units=await p.evaluate(()=>Object.fromEntries(us.map(u=>[u.kind,OUTank3D.artMetrics(u,g.state.t)])));
   await focus('hq');await shot('hq-blue');await p.evaluate(()=>g.state.colors.player='#c84242');await advance(.15);await shot('hq-red');await p.evaluate(()=>g.state.colors.player='#2399cc');
   await advance(.1);await shot('hq-powered');report.gallery.powered=await p.evaluate(()=>({underPower:g.economy.isUnderPower(0),production:g.state.player.powerProd,use:g.state.player.powerUse}));
   await p.evaluate(()=>{window.switchedPower=g.buildings.filter(b=>b.alive&&b.team===0&&b.kind==='power');for(const b of switchedPower)b.team=1;g.economy.recomputePower();});await advance(.2);await shot('hq-power-loss');report.gallery.powerLoss=await p.evaluate(()=>({underPower:g.economy.isUnderPower(0),production:g.state.player.powerProd,use:g.state.player.powerUse}));check(!report.gallery.powered.underPower&&report.gallery.powerLoss.underPower,'Work lighting is exercised in powered and low-power game states');
   await p.evaluate(()=>{for(const b of switchedPower)b.team=0;g.economy.recomputePower();});
   report.gallery.materials=await p.evaluate(()=>OUTank3D.materialDiagnostics?.()||null);
  }
  if(run('collapse')){
   await p.waitForFunction(()=>OUTank3D.destructionReady,null,{timeout:180000});
   await p.evaluate(()=>{window.qaLegacyGhostDraws=0;const draw=PO.buildings.drawGhosts;PO.buildings.drawGhosts=function(ctx,...args){const original=ctx.drawImage;ctx.drawImage=function(...a){qaLegacyGhostDraws++;return original.apply(this,a);};try{return draw.call(this,ctx,...args);}finally{ctx.drawImage=original;}};});
   report.collapse.initial=await p.evaluate(()=>OUTank3D.destructionDiagnostics());
   check(KINDS.every(k=>report.collapse.initial.readyKinds.includes(k)),'All eight building bakes are ready');
   check(KINDS.every(k=>report.collapse.initial.materialSources[k].matched>0),'Every fractured building reuses its intact source materials');
   check(report.collapse.initial.materialSources.hq.mapped>0,'HQ destruction retains the original mapped metal instead of turning white');
   const partial=await p.evaluate(()=>{for(const b of bs)b.hidden=true;window.partialFactory=g.addBuilding(1,'factory',27,31);g.cam.zoom=1.6;g.centerCameraOn(partialFactory.x,partialFactory.y);return {id:partialFactory.id};});await advance(.25);await shot('partial-factory-before-death');partial.progress=await p.evaluate(()=>OUFactory.progress(partialFactory,g.state.t));check(partial.progress>0&&partial.progress<.995,'Partial-construction fixture dies before full assembly');
   partial.deathTime=await p.evaluate(()=>{g.destroyBuilding(partialFactory,{debug:true});return g.state.t;});await advance(.1);partial.fullBakePose=await p.evaluate(id=>OUTank3D.destructionPose(id,g.state.t),partial.id);check(!partial.fullBakePose,'An unfinished building never materializes a completed-building bake');partial.assemblyStart=await p.evaluate(id=>{const ghost=OUTank3D.factoryGhosts(g.state.t).find(u=>u.id===-id);return ghost?OUTank3D.factoryPose(ghost,g.state.t):null;},partial.id);await shot('partial-factory-death');await p.waitForFunction(t=>g.state.t>=t,partial.deathTime+.6,{timeout:120000});partial.assemblyLater=await p.evaluate(id=>{const ghost=OUTank3D.factoryGhosts(g.state.t).find(u=>u.id===-id);return ghost?OUTank3D.factoryPose(ghost,g.state.t):null;},partial.id);check(partial.assemblyStart&&partial.assemblyLater,'Partial construction keeps an incomplete assembly ghost while fading');const assemblyDrift=Math.max(...Object.entries(partial.assemblyStart).flatMap(([name,pose])=>[...pose.position.map((v,i)=>Math.abs(v-partial.assemblyLater[name].position[i])),...pose.quaternion.map((v,i)=>Math.abs(v-partial.assemblyLater[name].quaternion[i]))]));partial.assemblyDrift=assemblyDrift;check(assemblyDrift<1e-5,'Destroyed incomplete factory stops assembling new parts');report.collapse.partialConstruction=partial;await advance(1);await p.evaluate(()=>qaLegacyGhostDraws=0);
   for(const kind of KINDS){
    await focus(kind);const meta=await p.evaluate(kind=>{const b=bs.find(b=>b.kind===kind),t=g.state.t;g.destroyBuilding(b,{debug:true});return {id:b.id,t,x:b.x,y:b.y};},kind);
    const duration=report.collapse.initial.durations[kind];check(Number.isFinite(duration)&&duration>0,kind+' publishes its baked duration');const samples=[];for(const age of [.08,.5,1.3,3.2,duration+.3,duration+1.1]){
     await p.waitForFunction(t=>g.state.t>=t,meta.t+age,{timeout:120000});
     const sample=await p.evaluate(id=>({time:g.state.t,pose:OUTank3D.destructionPose(id,g.state.t),ghosts:{industrial:OUTank3D.buildingGhosts?.(g.state.t)?.filter(x=>x.id===-id&&x._industrialDeath!=null).length||0,factory:OUTank3D.factoryGhosts?.(g.state.t)?.filter(x=>x.id===-id&&x._factoryDeath!=null).length||0,sentry:OUTank3D.sentryGhosts?.(g.state.t)?.filter(x=>x.id===-id&&x._sentryDeath!=null).length||0}}),meta.id);
     sample.age=sample.time-meta.t;samples.push(sample);if(kind==='hq'||age===1.3||age===duration+.3)await shot(kind+'-collapse-'+String(age).replace('.','p'));
    }
    const legacySpriteDraws=await p.evaluate(()=>qaLegacyGhostDraws);check(legacySpriteDraws===0,kind+' has no duplicate legacy sprite death draw');
    report.collapse[kind]={...meta,samples,legacySpriteDraws};const first=samples[0].pose,last=samples.at(-1).pose;
    check(first?.pieces?.length>4,kind+' destruction contains separate physical fragments');check(last?.settled===true,kind+' reaches retained settled rubble');
    check(samples.every(s=>s.pose?.pieces.every(n=>[...n.position,...n.quaternion].every(Number.isFinite))),kind+' fragment transforms remain finite');
    const changed=first.pieces.filter((n,i)=>Math.hypot(...n.position.map((v,a)=>v-last.pieces[i].position[a]))>.2).length;
    check(changed>Math.min(4,first.pieces.length*.1),kind+' fragments move independently of intact model');
    const drop=Math.max(...first.pieces.map((n,i)=>n.position[1]-last.pieces[i].position[1]));check(drop>.3,kind+' parts fall under gravity');
    const initialHeights=first.pieces.map(n=>n.position[1]).sort((a,b)=>a-b),finalHeights=last.pieces.map(n=>n.position[1]).sort((a,b)=>a-b),upper=first.pieces.map((n,i)=>({n,i})).filter(({n})=>n.position[1]>=initialHeights[Math.floor(initialHeights.length*2/3)]);report.collapse[kind].structure={maxDrop:drop,upperThirdCount:upper.length,upperThirdFallen:upper.filter(({n,i})=>n.position[1]-last.pieces[i].position[1]>.3).length,initialP90Height:initialHeights[Math.floor(initialHeights.length*.9)],finalP90Height:finalHeights[Math.floor(finalHeights.length*.9)]};
    const previous=samples.at(-2).pose;const restMotion=Math.max(...previous.pieces.map((n,i)=>Math.hypot(...n.position.map((v,a)=>v-last.pieces[i].position[a]))));check(restMotion<.025,kind+' settled rubble stops moving');
    check(samples.every(s=>!s.ghosts.industrial&&!s.ghosts.factory&&!s.ghosts.sentry),kind+' has no duplicate legacy 3D death ghost');
   }
   report.collapse.fog=await p.evaluate(()=>{g.setFog(true);g.explored[0].fill(0);g.visible[0].fill(0);for(const u of g.units)u.alive=false;window.fogTarget=g.addBuilding(1,'factory',33,33);fogTarget._placedAt=-100;g.cam.zoom=1.3;g.centerCameraOn(fogTarget.x,fogTarget.y);return {id:fogTarget.id};});
   await advance(.25);await p.evaluate(()=>g.destroyBuilding(fogTarget,{debug:true}));await advance(.5);await shot('hidden-enemy-collapse');
   report.collapse.fog.diagnostics=await p.evaluate(()=>({visible:!!g.visible[0][fogTarget.ty*g.MAP_W+fogTarget.tx],explored:!!g.explored[0][fogTarget.ty*g.MAP_W+fogTarget.tx],renderer:OUTank3D.destructionDiagnostics()}));
   check(!report.collapse.fog.diagnostics.visible&&!report.collapse.fog.diagnostics.explored,'Enemy collapse fixture remains outside player visibility and exploration');
   check(!report.collapse.fog.diagnostics.renderer.lastRenderedIds.includes(report.collapse.fog.id),'Hidden enemy fragments do not reveal terrain through fog');
   await p.evaluate(()=>g.setFog(false));
   const repeatedBefore=await p.evaluate(()=>OUTank3D.destructionDiagnostics());report.collapse.repeated={before:repeatedBefore};
   for(let wave=0;wave<2;wave++){
    await p.evaluate(({kinds,wave})=>{for(let i=0;i<20;i++){const b=g.addBuilding(i%2,kinds[(i+wave*20)%kinds.length],8+i%5*6,9+Math.floor(i/5)*7);b._placedAt=b._barrackBuildT0=b._refineryBuildT0=b._powerBuildT0=-100;b._freeHarvesterPending=false;g.destroyBuilding(b,{debug:true});}g.cam.zoom=.55;g.centerCameraOn(24*g.TILE,30*g.TILE);},{kinds:KINDS,wave});
    await advance(Math.max(...Object.values(report.collapse.initial.durations))+.3);report.collapse.repeated['wave'+wave]=await p.evaluate(()=>OUTank3D.destructionDiagnostics());
   }
   const end=report.collapse.repeated.wave1;report.collapse.repeated.spawns=40;check(end.activeCount===0,'Repeated collapses finish without active-record leaks');check(repeatedBefore.activeCount+repeatedBefore.settledCount+40>end.capacity,'Repeated destruction exercises rubble eviction beyond capacity');
   check(end.activeCount+end.settledCount<=end.capacity,'Rubble records stay within documented retention capacity');check(end.memory.geometries<=repeatedBefore.memory.geometries&&end.memory.textures<=repeatedBefore.memory.textures,'Forty repeated collapses reuse loaded geometry and texture resources');await shot('repeated-rubble');
  }
  if(run('perf')){
   await p.waitForFunction(()=>OUTank3D.destructionReady,null,{timeout:180000});
   await p.evaluate(()=>{for(const u of g.units)u.alive=false;for(const b of bs)b.alive=false;for(let y=10;y<g.MAP_H;y++)for(let x=10;x<g.MAP_W;x++)g.buildOcc[y*g.MAP_W+x]=0;for(const [kind,tx,ty] of [['hq',9,10],['power',15,11],['barracks',18,11],['refinery',21,10],['factory',26,10],['radar',31,11],['repair',33,15],['turret',31,18]]){const b=g.addBuilding(0,kind,tx,ty);b._placedAt=b._barrackBuildT0=b._refineryBuildT0=b._powerBuildT0=-100;b._freeHarvesterPending=false;}g.hqWork.reset();g.setFog(false);window.army=Array.from({length:60},(_,i)=>g.addUnit(0,i%2?'ifv':'tank',(20+i%10)*g.TILE,(20+Math.floor(i/10))*g.TILE,{skipMvp:true}));for(const u of army)u._qaStart=[u.x,u.y];g.cam.zoom=.65;g.centerCameraOn(25*g.TILE,24*g.TILE);window.qaSamples={render:[],frame:[],atlas:[]};window.qaLast=null;
    const draw=OURender.draw,atlas=OUTank3D.beginFrame;OURender.draw=function(...a){const t=performance.now();if(qaLast!=null)qaSamples.frame.push(t-qaLast);qaLast=t;const v=draw.apply(this,a);qaSamples.render.push(performance.now()-t);return v;};OUTank3D.beginFrame=function(...a){const t=performance.now(),v=atlas.apply(this,a);qaSamples.atlas.push(performance.now()-t);return v;};});
   await advance(.5);await cdp.send('Profiler.enable');await cdp.send('Profiler.start');
   for(const phase of ['idle','move','combat','collapses']){
    await p.evaluate(phase=>{qaSamples={render:[],frame:[],atlas:[]};qaLast=null;g.state.selection.clear();for(const u of army)if(u.alive)g.state.selection.add(u.id);if(phase==='move')g.commands.issueMoveAll(30*g.TILE,28*g.TILE);if(phase==='combat'){window.target=g.addBuilding(1,'factory',32,28);target._placedAt=-100;target.hp=target.hpMax=100000;g.commands.issueAttack(target.id);g.centerCameraOn(30*g.TILE,28*g.TILE);}if(phase==='collapses')for(let i=0;i<4;i++){const b=g.addBuilding(1,['power','refinery','barracks','repair'][i],12+i*6,33);b._placedAt=b._barrackBuildT0=b._refineryBuildT0=b._powerBuildT0=-100;b._freeHarvesterPending=false;g.destroyBuilding(b,{debug:true});}},phase);
    await advance(2.4);report.performance[phase]=await p.evaluate(()=>{const stat=a=>{a.sort((a,b)=>a-b);return {n:a.length,median:a[Math.floor(a.length/2)],p95:a[Math.floor(a.length*.95)],max:a.at(-1)};};return {render:stat(qaSamples.render),frame:stat(qaSamples.frame),atlas:stat(qaSamples.atlas),time:g.state.t,targetHP:window.target?.hp,moving:army.filter(u=>Math.hypot(u.vx||0,u.vy||0)>1).length,moved:army.filter(u=>Math.hypot(u.x-u._qaStart[0],u.y-u._qaStart[1])>8).length,destruction:OUTank3D.destructionDiagnostics?.()};});await shot('play-'+phase);
   }
   const {profile}=await cdp.send('Profiler.stop'),counts=new Map();for(const id of profile.samples||[])counts.set(id,(counts.get(id)||0)+1);report.performance.hotspots=profile.nodes.map(n=>({name:n.callFrame.functionName,url:n.callFrame.url,n:counts.get(n.id)||0})).sort((a,b)=>b.n-a.n).slice(0,20);
   check(report.performance.move.moved>0,'Real move command moves the sixty-vehicle formation');
   check(report.performance.collapses.targetHP<100000,'Real attack command applies damage during sixty-vehicle combat');
   check(report.performance.collapses.time-report.performance.idle.time>6,'Simulation continues through movement, combat and simultaneous collapses');
  }
  check(report.errors.length===0,'No uncaught script, WebGL shader or asset console errors');check(report.failedRequests.length===0,'Cold load has no failed script/model/texture requests');
  report.result='PASS';
 }catch(error){report.result='FAIL';report.failure=String(error.stack||error);try{await shot('failure');}catch{}throw error;}
 finally{
  report.finishedAt=new Date().toISOString();report.screenshots=shotFiles;writeReport();
  if(shotFiles.length){const contact=await context.newPage({viewport:{width:1440,height:1000}});await contact.setContent('<body style="margin:0;padding:16px;background:#171c21;color:#dde5ed;font:16px sans-serif"><h2>Realism v11 — actual game captures</h2><main style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">'+shotFiles.map(({label,file})=>'<section><div style="padding:5px">'+label+'</div><img style="display:block;width:100%" src="data:image/png;base64,'+fs.readFileSync(file).toString('base64')+'"></section>').join('')+'</main></body>');await contact.screenshot({path:prefix+'-'+mode+'-contact.png',fullPage:true});}
  await browser.close();console.log(JSON.stringify({result:report.result,checks:report.checks.length,report:prefix+'-'+mode+'.json',errors:report.errors,failedRequests:report.failedRequests}));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
