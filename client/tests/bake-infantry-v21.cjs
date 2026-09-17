const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs'),path=require('path');
const root='C:/Users/User/AppData/Local/Temp/outrage-sprite-v21';fs.mkdirSync(root,{recursive:true});
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1000,height:800}});p.on('pageerror',e=>{throw e;});await p.goto('http://127.0.0.1:8776/index.html?debug=1&bake=21');await p.waitForFunction(()=>globalThis.OUTank3D?.mcvReady,null,{timeout:120000});await p.evaluate(()=>OUTank3D.baking=true);
const manifest={version:21,sequences:[]};
for(let dir=0;dir<8;dir++)for(const [seq,count,duration,loop] of [['ready',1,2,true],['run',24,.24,true],['fire',16,.4,false],['proneFire',16,.4,false],['idle1',33,2,false],['idle2',33,2,false],['down',13,.24,false],['prone',1,1,false],['crawl',24,.6,true],['up',17,.42,false],['die',46,1.5,false]]){
 if(process.env.PREVIEW&&![0,6].includes(dir))continue;
 const spec={kind:'infantry',seq,dir,count,duration,res:384,key:'infantry-'+seq+'-'+dir},out=path.join(root,spec.key);fs.mkdirSync(out,{recursive:true});let span=0;
 for(let i=0;i<count;i++){const frame=await p.evaluate(({spec,i,loop})=>{const u={id:900000+spec.dir,kind:'infantry',alive:true,x:0,y:0,faceDir:spec.dir,hp:100,hpMax:100,team:0,_artClip:{name:spec.seq,f:i/(loop?spec.count:Math.max(1,spec.count-1))}};return OUTank3D.exportSprite(u,i*.05,'#ff00ff',spec.res);},{spec,i,loop});
 span=frame.span;for(const part of ['color','shadow'])fs.writeFileSync(path.join(out,i+'-'+part+'.png'),Buffer.from(frame[part].split(',')[1],'base64'));}
 manifest.sequences.push({...spec,span});fs.writeFileSync(path.join(root,'source.json'),JSON.stringify(manifest));console.log('BAKED',spec.key,count);
}
for(let dir=0;dir<8;dir++){
 const spec={kind:'engineer',seq:'run',dir,count:32,duration:.32,res:384,key:'engineer-run-'+dir},out=path.join(root,spec.key);fs.mkdirSync(out,{recursive:true});
 for(let i=0;i<spec.count;i++){const frame=await p.evaluate(({spec,i})=>OUTank3D.exportSprite({id:990000+spec.dir,kind:'engineer',alive:true,x:0,y:0,faceDir:spec.dir,hp:100,hpMax:100,team:0,_artClip:{name:'run',f:i/spec.count}},i*.01,'#ff00ff',spec.res),{spec,i});spec.span=frame.span;for(const part of ['color','shadow'])fs.writeFileSync(path.join(out,i+'-'+part+'.png'),Buffer.from(frame[part].split(',')[1],'base64'));}
 manifest.sequences.push(spec);fs.writeFileSync(path.join(root,'source.json'),JSON.stringify(manifest));console.log('BAKED',spec.key);
}
console.log('BAKE_COMPLETE',manifest.sequences.length);
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});