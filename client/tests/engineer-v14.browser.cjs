const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text());});
 await p.goto('http://127.0.0.1:8776/index.html?debug=1&engineer=14');await p.waitForFunction(()=>OUTank3D.mcvReady||OUTank3D.assetError,null,{timeout:120000});
 assert(await p.evaluate(()=>OUTank3D.mcvReady));await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);await p.keyboard.press('Escape');
 const report=await p.evaluate(async()=>{
 const T=await import('three'),E=await import('./js/engineer_art.js?v=14'),a=E.createEngineer(),scene=new T.Scene(),renderer=new T.WebGLRenderer({antialias:true});
 renderer.setSize(420,470);renderer.setClearColor('#39434a');renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;
 a.materials[0].color.set('#326da4');scene.add(a.model,new T.HemisphereLight(0xffffff,0x4f5966,2));const light=new T.DirectionalLight(0xffeddb,3);light.position.set(-3,6,4);scene.add(light);
 const camera=new T.OrthographicCamera(-1.7,1.7,1.90,-1.90,.01,50);camera.position.set(4,3.7,5);camera.lookAt(0,1.3,0);
 const canvas=document.createElement('canvas');canvas.width=420*8;canvas.height=470*3;const c=canvas.getContext('2d');const poses=[];
 function frame(u,t,col,row,label,cache){camera.lookAt(0,row===2&&col>=3?.65:1.3,0);E.poseEngineer(a,u,t,cache,OUTankMotion);renderer.render(scene,camera);c.drawImage(renderer.domElement,col*420,row*470);c.fillStyle='white';c.font='20px sans-serif';c.fillText(label,col*420+10,row*470+26);poses.push({label,sequence:a.model.userData.sequence,head:a.rig.head.getWorldPosition(new T.Vector3()).toArray(),pelvis:a.rig.pelvis.position.toArray()});}
 for(let dir=0;dir<8;dir++){const cache=new Map(),u={id:dir,kind:'engineer',alive:true,x:0,y:0,dir};E.poseEngineer(a,u,0,cache,OUTankMotion);u.x=10;frame(u,.1,dir,0,'Run '+dir,cache);u.x=24;frame(u,.2,dir,1,'Run '+dir+' stride',cache);}
 let u={id:20,kind:'engineer',alive:true,x:0,y:0,dir:6},cache=new Map();frame(u,0,0,2,'Ready',cache);frame(u,8.4,1,2,'Idle: hardhat',cache);frame(u,18.4,2,2,'Idle: watch',cache);
 OUInfantryMotion.hit(u,20);frame(u,20.12,3,2,'Down',cache);frame(u,20.4,4,2,'Prone',cache);u.x+=8;frame(u,20.5,5,2,'Crawl',cache);frame(u,23.7,6,2,'Up',cache);u._engineerDeath=25;frame(u,26,7,2,'Death',cache);
 const g=OUTankTest,e=g.addUnit(0,'engineer',15*g.TILE,16*g.TILE);e.hp=e.hpMax=100;const t=g.state.t;g.applyDamage(e,10,null,1);
 const down=OUInfantryMotion.poseAt(e,t+.12),prone=OUInfantryMotion.poseAt(e,t+.4),speed=OUInfantryMotion.speed(e,t+.4);
 const before=JSON.stringify(e);OUTank3D.engineerPose(e,t+.4);const readOnly=JSON.stringify(e)===before;
 g.state.t=t+.5;g.applyDamage(e,10,null,1);const secondDamage=90-e.hp,refreshed=e.proneUntil;
 g.applyDamage(e,10000,null,1);const corpse=OUTank3D.engineerGhosts(g.state.t)[0],deathPose=OUTank3D.engineerPose(corpse,g.state.t+.9),removed=OUTank3D.engineerGhosts(g.state.t+5).length===0;
 const stopped={id:99,kind:'engineer',alive:true,x:0,y:0,dir:6,order:{type:'move',x:100,y:0}},sc=new Map();E.poseEngineer(a,stopped,0,sc,OUTankMotion);stopped.x=10;E.poseEngineer(a,stopped,.1,sc,OUTankMotion);const movingPhase=a.model.userData.phase;E.poseEngineer(a,stopped,.2,sc,OUTankMotion);const blockedStill=a.model.userData.phase===movingPhase&&a.model.userData.sequence==='ready';
 const meshes=[];a.model.traverse(o=>{if(o.isMesh)meshes.push(o.name);});
 return {image:canvas.toDataURL(),blockedStill,poses,down,prone,speed,readOnly,secondDamage,refreshed,death:!e.alive,deathPose,removed,briefcases:meshes.filter(n=>n==='Rounded document briefcase').length};
 });
 fs.writeFileSync('docs/engineer-v14-sequences.png',Buffer.from(report.image.split(',')[1],'base64'));delete report.image;report.errors=errors;fs.writeFileSync('docs/engineer-v14-check.json',JSON.stringify(report,null,2));
 assert(report.blockedStill);assert.equal(report.briefcases,1);assert.equal(report.down.state,'down');assert.equal(report.prone.state,'prone');assert.equal(report.speed,.38);assert(report.readOnly&&report.death&&report.removed);assert(Math.abs(report.secondDamage-7)<.001);assert.equal(report.deathPose.sequence,'die');assert.equal(errors.length,0);
 for(const name of ['run','idle1','idle2','down','prone','crawl','up','die'])assert(report.poses.some(v=>v.sequence===name),name);
 console.log('ENGINEER_V14_PASS',JSON.stringify({errors,briefcases:report.briefcases,speed:report.speed,secondDamage:report.secondDamage}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
