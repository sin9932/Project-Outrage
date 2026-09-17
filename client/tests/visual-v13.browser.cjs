const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text());});
 await p.goto('http://127.0.0.1:8776/index.html?debug=1&visual=13');
 await p.waitForFunction(()=>OUTank3D.mcvReady||OUTank3D.assetError,null,{timeout:120000});assert(await p.evaluate(()=>OUTank3D.mcvReady),await p.evaluate(()=>OUTank3D.assetError));
 await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);await p.keyboard.press('Escape');
 const report=await p.evaluate(async()=>{
 const a=OUTank3D,g=OUTankTest;g.ai.tick=()=>{};const output={fans:{},power:{},engineer:{}};
 for(const kind of ['hq','factory','barracks','refinery','radar','repair','power','turret']){
 const b=g.addBuilding(0,kind,12,12);b._placedAt=-100;b.hp=b.hpMax;
 const before=JSON.stringify(b),one=a.mechanicsPose(b,10),two=a.mechanicsPose(b,10.2),off=a.mechanicsPose(b,10,0),off2=a.mechanicsPose(b,11,0);
 output.fans[kind]={count:one.fans.length,moves:one.fans.some((v,i)=>v.angle!==two.fans[i].angle),offStill:JSON.stringify(off.fans)===JSON.stringify(off2.fans),readOnly:before===JSON.stringify(b),meshes:one.fans.map(f=>f.meshes)};
 b.alive=false;
 }
 const b=g.addBuilding(0,'power',16,16);b._placedAt=-100;
 const sheet=document.createElement('canvas');sheet.width=1600;sheet.height=600;const sc=sheet.getContext('2d');sc.fillStyle='#303940';sc.fillRect(0,0,1600,600);
 const frames=[];for(let i=0;i<4;i++){
 b.hp=b.hpMax*(i<2?1:.1);const c=document.createElement('canvas');c.width=c.height=600;const ctx=c.getContext('2d',{willReadFrequently:true}),time=10+i*.21;
 a.beginFrame([b],time,{ctx,project:()=>({x:300,y:340}),zoom:1.1,color:()=> '#268bd0',lightPower:()=>1});a.draw(ctx,b,{x:300,y:340},1.1,'#268bd0',time);
 frames.push(ctx.getImageData(0,0,600,600).data);sc.drawImage(c,i*400,40,400,400);sc.fillStyle='white';sc.font='20px sans-serif';sc.fillText(i<2?'Generating '+i:'Broken / flicker '+i,i*400+12,30);
 }
 let pulse=0,damage=0;for(let i=0;i<frames[0].length;i++){if(frames[0][i]!==frames[1][i])pulse++;if(frames[0][i]!==frames[2][i])damage++;}output.power={pulse,damage,parts:a.damagePose(b,11).parts};output.powerImage=sheet.toDataURL();
 const u=g.addUnit(0,'engineer',700,700);u.dir=6;const snapshots=[];a.engineerPose(u,10);for(let i=1;i<=12;i++){u.x+=1.5;snapshots.push(a.engineerPose(u,10+i*.06));}
 output.engineer={poses:snapshots,unchangedKind:u.kind};
 // Close-up uses the same procedural model, materials and pose function as gameplay.
 const T=await import('three'),E=await import('./js/engineer_art.js?v=13'),asset=E.createEngineer(),scene=new T.Scene(),renderer=new T.WebGLRenderer({antialias:true,alpha:false});
 asset.materials[0].color.set('#a61ba0');renderer.setSize(1000,900);renderer.setClearColor('#343d43');renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;
 scene.add(asset.model,new T.HemisphereLight(0xffffff,0x58616b,2));const light=new T.DirectionalLight(0xffffff,3);light.position.set(3,5,5);scene.add(light);
 const camera=new T.PerspectiveCamera(30,1000/900,.1,50);camera.position.set(3.2,2.5,6);camera.lookAt(0,1.55,0);
 const ss=document.createElement('canvas');ss.width=2000;ss.height=900;const cc=ss.getContext('2d');
 renderer.render(scene,camera);cc.drawImage(renderer.domElement,0,0);
 camera.position.set(.35,3.03,2.8);camera.lookAt(0,2.76,.05);camera.fov=22;camera.updateProjectionMatrix();renderer.render(scene,camera);cc.drawImage(renderer.domElement,1000,0);
 output.engineerImage=ss.toDataURL();renderer.dispose();
 return output;
 });
 for(const [key,file] of [['powerImage','docs/visual-v13-power.png'],['engineerImage','docs/visual-v13-engineer.png']]){fs.writeFileSync(file,Buffer.from(report[key].split(',')[1],'base64'));delete report[key];}
 report.errors=errors;fs.writeFileSync('docs/visual-v13-check.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({fans:report.fans,power:report.power,errors}));
 for(const kind of ['hq','factory','barracks','refinery','repair','power']){assert(report.fans[kind].count>0,kind+' has no moving fan');assert(report.fans[kind].moves&&report.fans[kind].offStill&&report.fans[kind].readOnly);}
 assert(report.power.pulse>100&&report.power.damage>5000);assert.equal(errors.length,0);
 assert(report.engineer.poses.some((v,i)=>i&&Math.abs(v.knees[0]-report.engineer.poses[i-1].knees[0])>.01),'Knees do not articulate');
 console.log('VISUAL_V13_PASS');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
