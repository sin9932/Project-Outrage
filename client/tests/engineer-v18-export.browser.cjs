const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const output='C:/Users/User/AppData/Local/Temp/engineer-reference-review-v18';fs.mkdirSync(output,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await browser.newPage();await p.goto('http://127.0.0.1:8776/index.html?debug=1&review=18');await p.waitForFunction(()=>OUTank3D.mcvReady,null,{timeout:120000});
const results=await p.evaluate(async()=>{
 const {chooseEngineerReference,engineerReferenceReady}=await import('./js/engineer_reference.js?v=18');await engineerReferenceReady;
 const out=[];let id=910000;
 const specs=[['ready',1],['run',6],['crawl',6],['down',2],['up',2],['prone',1],['idle1',15],['idle2',15],['die',15],['proneDie',3]];
 for(const [seq,n] of specs)for(let dir=0;dir<(seq.startsWith('idle')||seq==='die'||seq==='proneDie'?1:8);dir++){
  const u={id:++id,alive:true,kind:'engineer',x:0,y:0,dir,faceDir:dir,speed:272};
  chooseEngineerReference(u,0,1,'#ff0000');
  const list=[];
  for(let i=0;i<n;i++){
   let t=.001+i*.1;
   if(seq==='run'){u.x=(i+.001)*272*.1;}
   if(['crawl','prone','down','up','proneDie'].includes(seq)){u.proneAt=-10;u.proneUntil=100;}
   if(seq==='crawl')u.x=(i+.001)*272*.38*.1;
   if(seq==='down'){u.proneAt=1;t=1+i*.1+.001;}
   if(seq==='up'){u.proneUntil=1;t=1+i*.1+.001;}
   if(seq==='idle1')t=7+i*.1+.001;
   if(seq==='idle2')t=17+i*.1+.001;
   if(seq==='die'||seq==='proneDie'){u._engineerDeath=1;u._deathProne=seq==='proneDie'?1:0;t=1+i*.1+.001;}
   const a=chooseEngineerReference(u,t,1,'#ff0000').color;
   const blue=chooseEngineerReference(u,t,1,'#4f8eef').color;
   list.push({sourceIndex:a.sourceIndex,index:a.index,sequence:a.sequence,red:a.canvas.toDataURL(),blue:blue.canvas.toDataURL()});
  }
  out.push({seq,dir,frames:list});
 }
 return out;
});
for(const item of results){
 const key=item.seq+'-'+item.dir,dir=path.join(output,key);fs.mkdirSync(dir,{recursive:true});
 for(let i=0;i<item.frames.length;i++)for(const color of ['red','blue']){fs.writeFileSync(path.join(dir,i+'-'+color+'.png'),Buffer.from(item.frames[i][color].split(',')[1],'base64'));delete item.frames[i][color];}
}
fs.writeFileSync(path.join(output,'review.json'),JSON.stringify(results,null,2));console.log('EXPORTED_REFERENCE_RENDERER',results.length);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
