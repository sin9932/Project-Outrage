const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),path=require('path');
const root='C:/Users/User/AppData/Local/Temp/outrage-sprite-v17';fs.mkdirSync(root,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await browser.newPage({viewport:{width:1000,height:800}});p.on('pageerror',e=>console.log('PAGE_ERROR',String(e)));await p.goto('http://127.0.0.1:8776/index.html?debug=1&bake=17');await p.waitForFunction(()=>OUTank3D.mcvReady,null,{timeout:120000});await p.evaluate(()=>OUTank3D.baking=true);
const specs=[];
for(const kind of ['hq','factory','power','barracks','refinery','repair','radar']){
 for(const seq of ['idle','damaged','build','damagedBuild','offline','damagedOffline']){
 const count=seq.includes('Build')||seq==='build'?48:seq==='offline'?1:kind==='radar'&&seq==='idle'?96:32;
 specs.push({kind,seq,count,duration:kind==='radar'&&seq==='idle'?Math.PI*2/.17:2,res:kind==='hq'?640:512});
 }
 if(kind==='hq')specs.push({kind,seq:'work',count:64,duration:3.2,res:640});
 if(kind==='refinery')specs.push({kind,seq:'active',count:32,duration:1.4,res:512});
}
specs.push({kind:'turret',seq:'build',count:36,duration:1.2,res:256});
for(let dir=0;dir<8;dir++)for(const [seq,count,duration] of [['ready',8,2],['run',12,.6],['idle1',48,3.2],['idle2',48,3.2],['down',8,.24],['prone',1,1],['crawl',12,.8],['up',12,.42],['die',36,1.5],['proneDie',24,1.2]])specs.push({kind:'engineer',seq,dir,count,duration,res:320});
const manifest=process.env.ENGINEER_ONLY?JSON.parse(fs.readFileSync(path.join(root,'source.json'))):{version:17,sequences:[]};if(process.env.ENGINEER_ONLY)manifest.sequences=manifest.sequences.filter(s=>s.kind!=='engineer');let serial=200000;
for(const spec of specs){
 if(process.env.ENGINEER_ONLY&&spec.kind!=='engineer')continue;
 const id=++serial,key=spec.kind+'-'+spec.seq+(spec.dir!=null?'-'+spec.dir:'');const dir=path.join(root,key);fs.mkdirSync(dir,{recursive:true});
 await p.evaluate(({spec,id})=>{window.bakeUnit={id,kind:spec.kind,alive:true,x:0,y:0,dir:spec.dir||0,faceDir:spec.dir||0,hp:100,hpMax:100,_placedAt:-100,team:0,tw:4,w:192};if(spec.kind==='engineer')OUTank3D.engineerPose(bakeUnit,0);},{spec,id});
 let span=0;
 for(let i=0;i<spec.count;i++){
  const frame=await p.evaluate(({spec,i})=>{
   const u=bakeUnit,f=i/Math.max(1,spec.count-1);let t=10+i/spec.count*spec.duration;
   if(spec.kind!=='engineer'){
    u.hp=spec.seq.startsWith('damaged')?10:100;u._bakePower=spec.seq.toLowerCase().includes('offline')?0:1;
    u._bakeProgress=spec.seq.toLowerCase().includes('build')?f:1;
    if(spec.seq==='work')u._hqWork={started:t-f*3.2};
    if(spec.seq==='active')u._activeT0=t-f*1.4;
   }else{
    if(spec.seq==='ready')t=i/spec.count*2;
    if(spec.seq==='run'){t=.1+i*.05;u.x=(i+.01)*20*1.18*2.5/spec.count;}
    if(spec.seq==='idle1')t=7+f*3.19;
    if(spec.seq==='idle2')t=17+f*3.19;
    if(['down','prone','crawl','up','proneDie'].includes(spec.seq)){u.proneAt=-10;u.proneUntil=100;}
    if(spec.seq==='down'){u.proneAt=1;t=1+f*.24;}
    if(spec.seq==='prone')t=1;
    if(spec.seq==='crawl'){t=1+i*.08;u.x=(i+.01)*20*1.18*1.4/spec.count;}
    if(spec.seq==='up'){u.proneUntil=1;t=1+f*.42;}
    if(spec.seq==='die'||spec.seq==='proneDie'){u._engineerDeath=1;u._deathProne=spec.seq==='proneDie'?1:0;t=1+f*spec.duration;}
   }
   return OUTank3D.exportSprite(u,t,'#ff00ff',spec.res);
  },{spec,i});
  span=frame.span;for(const part of ['color','shadow'])fs.writeFileSync(path.join(dir,i+'-'+part+'.png'),Buffer.from(frame[part].split(',')[1],'base64'));
 }
 manifest.sequences.push({...spec,key,span});fs.writeFileSync(path.join(root,'source.json'),JSON.stringify(manifest));console.log('BAKED',key,spec.count);
}
console.log('BAKE_COMPLETE',manifest.sequences.length);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
