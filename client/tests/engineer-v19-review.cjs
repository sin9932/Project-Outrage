const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try {const p=await b.newPage({viewport:{width:1000,height:800}});p.on('pageerror',e=>console.log('ERROR',String(e)));await p.goto('http://127.0.0.1:8776/index.html?debug=1&bake=19');await p.waitForFunction(()=>globalThis.OUTank3D?.mcvReady,null,{timeout:120000});await p.evaluate(()=>OUTank3D.baking=true);
const root='C:/Users/User/AppData/Local/Temp/outrage-trace-v19';fs.mkdirSync(root,{recursive:true});
for(const [name,n,dir] of [['down',9,0],['up',9,0],['ready',1,0],['run',6,0],['crawl',6,0],['die',15,4],['idle1',15,5],['idle2',15,6]]){
for(let i=0;i<n;i++){const frame=await p.evaluate(({name,n,dir,i})=>{const f=['run','crawl'].includes(name)?i/n:i/Math.max(1,n-1),u={id:999999,kind:'engineer',alive:true,x:0,y:0,faceDir:dir,hp:100,hpMax:100,team:0,_artClip:{name,f}};return OUTank3D.exportSprite(u,10+i*.1,'#a0212a',480);},{name,n,dir,i});fs.writeFileSync(root+'/'+name+'-'+i+'.png',Buffer.from(frame.color.split(',')[1],'base64'));}
console.log('REVIEW',name,n);}
} finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});