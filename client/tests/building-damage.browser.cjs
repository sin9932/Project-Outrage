const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright');
const fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[],requests=[];
 p.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),r.url());});
 p.on('pageerror',e=>errors.push(e.stack));p.on('request',r=>{if(r.url().includes('/destruction/'))requests.push(r.url());});
 p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text());});
 await p.goto('http://127.0.0.1:8776/index.html?debug=1&damage-test=12');
 await p.waitForFunction(()=>window.OUTank3D?.mcvReady||window.OUTank3D?.assetError,null,{timeout:120000});
 assert(await p.evaluate(()=>OUTank3D.mcvReady),await p.evaluate(()=>OUTank3D.assetError));
 await p.locator('#fogOff').check();await p.locator('#startBtn').click();await p.waitForFunction(()=>OUTankTest.running);
 await p.keyboard.press('Escape');
 const result=await p.evaluate(()=>{
  const g=OUTankTest,a=OUTank3D;g.ai.tick=()=>{};
  const kinds=['hq','factory','radar','power','barracks','refinery','repair','turret'];
  const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1200;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#303940';ctx.fillRect(0,0,1600,1200);
  const reports=[];
  for(let i=0;i<kinds.length;i++){
   const b=g.addBuilding(0,kinds[i],18+(i%4)*8,18+Math.floor(i/4)*10);b._placedAt=-100;b._freeHarvesterPending=false;
   const t=g.state.t+100,before=JSON.stringify(b),x=i%4*400,y=Math.floor(i/4)*600,frames=[];
   for(let j=0;j<3;j++){
    b.hp=b.hpMax*(j===1?.1:1);
    const c=document.createElement('canvas');c.width=c.height=480;const cc=c.getContext('2d',{willReadFrequently:true});
    a.beginFrame([b],t,{ctx:cc,project:()=>({x:240,y:240}),zoom:kinds[i]==='hq'?.5:.85,color:()=> '#2587c6'});
    a.draw(cc,b,{x:240,y:240},1,'#2587c6',t);frames.push(cc.getImageData(0,0,480,480).data);
    if(j<2)ctx.drawImage(c,x,y+j*280,400,400);
   }
   let changed=0,restored=true;for(let k=0;k<frames[0].length;k++){if(frames[0][k]!==frames[1][k])changed++;if(frames[0][k]!==frames[2][k])restored=false;}
   b.hp=b.hpMax*.1;const damaged=JSON.stringify(b),one=a.damagePose(b,t),two=a.damagePose(b,t+.7),readOnly=JSON.stringify(b)===damaged;
   b.hp=b.hpMax*.2;const threshold=a.damagePose(b,t);b.hp=b.hpMax;const repaired=a.damagePose(b,t);
   ctx.fillStyle='white';ctx.font='18px sans-serif';ctx.fillText(kinds[i]+' / intact',x+12,y+24);ctx.fillText('red HP / damaged',x+12,y+305);
   reports.push({kind:b.kind,changed,restored,one,two,readOnly,threshold:threshold.active,repaired:repaired.active});
  }
  return {reports,image:canvas.toDataURL(),assetError:a.assetError};
 });
 fs.writeFileSync('docs/visual-v13-buildings.png',Buffer.from(result.image.split(',')[1],'base64'));delete result.image;
 result.errors=errors;result.destructionRequests=requests;
 fs.writeFileSync('docs/visual-v13-damage.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result));
 assert(!result.assetError);assert.equal(requests.length,0);assert.equal(errors.length,0);
 for(const r of result.reports){assert(r.changed>100,r.kind+' unchanged');assert(r.restored,r.kind+' repair mismatch');assert(r.one.parts.length>0,r.kind+' missing damage rig');assert(r.one.parts.some(p=>p.removedIndices>0),r.kind+' no fracture');assert(r.readOnly&&!r.threshold&&!r.repaired);}
 console.log('DAMAGE_VISUAL_PASS');
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
