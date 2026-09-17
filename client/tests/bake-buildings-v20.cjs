const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),path=require('path');
const root='C:/Users/User/AppData/Local/Temp/outrage-sprite-v20';fs.mkdirSync(root,{recursive:true});
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{const p=await b.newPage({viewport:{width:1000,height:800}});p.on('pageerror',e=>{throw e;});await p.goto('http://127.0.0.1:8776/index.html?debug=1&bake=20');await p.waitForFunction(()=>globalThis.OUTank3D?.mcvReady,null,{timeout:180000});await p.evaluate(()=>OUTank3D.baking=true);
const old=JSON.parse(fs.readFileSync('client/asset/prerendered/v19/manifest.json')),specs=Object.values(old.sequences).filter(s=>s.kind!=='engineer').map(({frames,pages,...s})=>({...s,res:Math.ceil(s.span*20/Math.sqrt(2)*2/16)*16,density:2}));
for(const damaged of [false,true]){const prefix=damaged?'damaged-':'';
for(const kind of ['tank','ifv','harvester','mcv'])specs.push({kind:'factory',seq:prefix+'dispatch-'+kind,key:'factory-'+prefix+'dispatch-'+kind,count:43,duration:1.75,res:1472,span:52,density:2});
specs.push({kind:'factory',seq:prefix+'close',key:'factory-'+prefix+'close',count:10,duration:.35,res:1472,span:52,density:2});
specs.push({kind:'factory',seq:prefix+'air',key:'factory-'+prefix+'air',count:64,duration:2.6,res:1472,span:52,density:2});}
for(const damaged of [false,true])specs.push({kind:'hq',seq:damaged?'damaged-sellTail':'sellTail',key:damaged?'hq-damaged-sellTail':'hq-sellTail',count:9,duration:.25,res:1760,span:62,density:2});
const manifest=process.env.BAKE_FILTER?JSON.parse(fs.readFileSync(path.join(root,'source.json'))):{version:20,density:2,sequences:[]};if(process.env.BAKE_FILTER)manifest.sequences=manifest.sequences.filter(s=>!s.key.includes(process.env.BAKE_FILTER));let id=300000;
for(const spec of specs){const dir=path.join(root,spec.key);fs.mkdirSync(dir,{recursive:true});
if(process.env.BAKE_FILTER&&!spec.key.includes(process.env.BAKE_FILTER))continue;
for(let i=0;i<spec.count;i++){const frame=await p.evaluate(({spec,i,id})=>{const f=i/Math.max(1,spec.count-1),t=10+i/spec.count*spec.duration,u={id,kind:spec.kind,alive:true,x:0,y:0,dir:0,hp:spec.seq.startsWith('damaged')?10:100,hpMax:100,team:0,_placedAt:-100,_bakeProgress:spec.seq.toLowerCase().includes('build')?f:1,_bakePower:spec.seq.toLowerCase().includes('offline')?0:1,tw:4,th:3,w:512,h:384,tx:-2,ty:-1.5};
if(spec.seq.endsWith('sellTail')){u._mcvSelling=true;u._mcvSellT0=t-OUMCV.seconds-f*.25;u._bakeProgress=0;}
if(spec.seq==='work')u._hqWork={started:t-f*3.2};if(spec.seq==='active')u._activeT0=t-f*1.4;
if(spec.seq.includes('dispatch-'))u._factoryDispatch={kind:spec.seq.split('dispatch-')[1],started:t-f*1.75};
if(spec.seq.endsWith('close'))u._factoryDoorClosedAt=t-f*.35;
if(spec.seq.endsWith('air'))u._factoryAirAt=t-f*2.6;
return OUTank3D.exportSprite(u,t,'#ff00ff',spec.res);},{spec,i,id});
for(const part of ['color','shadow'])fs.writeFileSync(path.join(dir,i+'-'+part+'.png'),Buffer.from(frame[part].split(',')[1],'base64'));}
id++;manifest.sequences.push(spec);fs.writeFileSync(path.join(root,'source.json'),JSON.stringify(manifest));console.log('BAKED',spec.key,spec.res,spec.count);}
console.log('BAKE_COMPLETE',manifest.sequences.length);
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});