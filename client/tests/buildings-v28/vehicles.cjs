// Developer tool: photograph the game's own vehicles for the factory exit clips.
// node vehicles.cjs <output folder>
// The vehicle keeps the in-game renderer, so nothing changes when it leaves the hall.
const fs=require('fs'),http=require('http'),path=require('path');
const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright');
const ROOT=path.join(__dirname,'../..'),OUT=path.resolve(process.argv[2]);
const server=http.createServer((q,r)=>fs.readFile(path.join(ROOT,decodeURIComponent(q.url.split('?')[0])),(e,d)=>{
 if(e){r.writeHead(404);return r.end();}
 const type={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css'}[path.extname(q.url.split('?')[0])];
 r.writeHead(200,type?{'content-type':type}:{});r.end(d);}));
(async()=>{
 fs.mkdirSync(OUT,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
 try{
  const p=await b.newPage();await p.goto(`http://127.0.0.1:${server.address().port}/index.html?debug=1`);
  await p.waitForFunction(()=>window.OUTank3D?.mcvReady&&!OUTank3D.warming,null,{timeout:120000});
  const report={frames:43,texelsPerMetre:1472/52*2,vehicles:{}};
  for(const kind of ['tank','ifv','harvester','mcv']){
   const track=[];
   for(let i=0;i<report.frames;i++){
    const r=await p.evaluate(({kind,i,n})=>{
     const a=OUTank3D,F=OUFactory,T=110,time=100+i/(n-1)*(F.doorSeconds+F.driveSeconds);a.baking=true;
     const b={id:1,kind:'factory',tx:10,ty:10,tw:4,th:3,x:12*T,y:11.5*T,w:4*T,h:3*T,team:0,_factoryDispatch:{kind,started:100}};
     const u=Object.assign(F.vehicle(b,time,T),{hp:100,hpMax:100});
     const span=kind==='mcv'?window.OUMCV.renderSpan||a.exportSprite(u,time,'#ff00ff',64).span:a.exportSprite(u,time,'#ff00ff',64).span;
     const res=Math.round(span*1472/52*2),s=a.exportSprite(u,time,'#ff00ff',res);
     return {...s,res,x:(u.x-b.x)/20,size:a.artMetrics(u,time).size};
    },{kind,i,n:report.frames});
    for(const part of ['color','shadow'])fs.writeFileSync(path.join(OUT,`${kind}-${i}-${part}.png`),Buffer.from(r[part].split(',')[1],'base64'));
    track.push(r.x);report.vehicles[kind]={span:r.span,res:r.res,size:r.size,x:track};
   }
   console.log(kind,JSON.stringify({...report.vehicles[kind],x:[track[0],track.at(-1)]}));
  }
  fs.writeFileSync(path.join(OUT,'vehicles.json'),JSON.stringify(report));
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
