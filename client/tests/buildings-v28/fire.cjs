// Developer tool: burn the damaged frames with the effects shipped with the models.
// node fire.cjs <keyed frames folder>
// Still plates become loops; assembly, exits and the hatch get fire frame by frame.
const fs=require('fs'),http=require('http'),path=require('path');
const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright');
const FRAMES=path.resolve(process.argv[2]),ASSET=path.join(__dirname,'../../asset/model/buildings/damaged'),FPS=15;
const SPAN={power:31,barracks:26,refinery:43,radar:36,factory:52};
// Fire repeats after two seconds, sparks and tumbling ore after four.
const LOOP={power:60,refinery:60,factory:30,barracks:30,radar:30};
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
 if(u==='/'){r.writeHead(200,{'content-type':'text/html'});return r.end('<!doctype html>');}
 const file=u.startsWith('/frames/')?path.join(FRAMES,u.slice(8)):path.join(ASSET,u);
 fs.readFile(file,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':{'.mjs':'text/javascript','.json':'application/json'}[path.extname(u)]||'image/png'});r.end(d);});});
const jobs=[];
for(const key of fs.readdirSync(FRAMES).filter(k=>k.includes('-damaged'))){
 const kind=key.split('-')[0],seq=key.slice(kind.length+1),count=fs.readdirSync(path.join(FRAMES,key)).filter(f=>/^\d+-color\.png$/.test(f)).length;
 const frames=[];
 if(seq==='damaged')for(let i=0;i<LOOP[kind];i++)frames.push({from:0,to:i,t:i/FPS,fire:1,extra:true});
 else if(seq==='damagedOffline')for(let i=0;i<30;i++)frames.push({from:0,to:i,t:i/FPS,fire:1,extra:false});
 else for(let i=0;i<count;i++){
  const seconds=seq.includes('dispatch')?1.75:seq.includes('air')?2.6:seq.includes('close')?.35:1.6,p=i/(count-1);
  // The wreck only catches fire once its last parts are standing.
  frames.push({from:i,to:i,t:p*seconds,fire:seq==='damagedBuild'?Math.max(0,Math.min(1,(p-.84)/.16)):1,extra:seq!=='damagedBuild'});
 }
 jobs.push({key,kind,frames});
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const p=await b.newPage();await p.goto(`http://127.0.0.1:${server.address().port}/`);
  await p.evaluate(async()=>{
   const json=f=>fetch(f).then(r=>r.json()),{makeDamageRenderer}=await import('/fx/damage.mjs');
   const atlas=new Image();atlas.src='/fx/combustion.png';await atlas.decode();
   const models=await json('/models.json'),ore=await json('/fx/ore.json'),faults=await json('/fx/faults.json');
   window.burn=async({key,kind,span,frame})=>{
    const still=new Image();still.src=`/frames/${key}/plain-${frame.from}.png`;await still.decode();
    const c=document.createElement('canvas');c.width=c.height=still.width;const x=c.getContext('2d');x.drawImage(still,0,0);
    if(frame.fire>0){
     const model={...models[kind],fx:models[kind].fx.map(f=>({...f,width:f.width*frame.fire}))};
     const draw=makeDamageRenderer({models:{[kind]:model},atlas,ore:frame.extra?ore:{...ore,frames:[]},faults:frame.extra?faults:faults.map(()=>[])});
     // The sheet is centred on its own view; move it so the footprint centre matches ours.
     const k=still.width/span;draw(x,kind,still.width/2+k*model.view[0],still.width/2-k*model.view[1],k*model.ortho,frame.t,{body:false});
    }
    return c.toDataURL().split(',')[1];
   };
  });
  for(const {key,kind,frames} of jobs){
   const dir=path.join(FRAMES,key);
   for(const f of new Set(frames.map(f=>f.from))){const plain=path.join(dir,`plain-${f}.png`);if(!fs.existsSync(plain))fs.renameSync(path.join(dir,`${f}-color.png`),plain);}
   for(const frame of frames)fs.writeFileSync(path.join(dir,`${frame.to}-color.png`),Buffer.from(await p.evaluate(a=>burn(a),{key,kind,span:SPAN[kind],frame}),'base64'));
   console.log('FIRE',key,frames.length);
  }
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
