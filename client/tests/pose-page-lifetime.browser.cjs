const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage();await p.goto('http://127.0.0.1:8784/js/crush_index.js');
 const report=await p.evaluate(async()=>{
  const {VehicleSpriteCache}=await import('/js/vehicle_sprite_cache.js?v=perf4'),cache=new VehicleSpriteCache();cache.limit=65536;cache.poolLimit=65536;
  const c=document.createElement('canvas');c.width=128;c.height=64;const x=c.getContext('2d');
  function make(key,color){x.clearRect(0,0,128,64);x.fillStyle=color;x.fillRect(8,8,48,48);x.fillRect(72,8,48,48);return cache.capturePage([{key:key+'a',x:0,y:0,res:64,size:64},{key:key+'b',x:64,y:0,res:64,size:64}],c,c);}
  const first=make('one','#f00').get('onea'),hash=()=>first.canvas.toDataURL(),before=hash();
  make('two','#0f0');const pinned=hash()===before,evicted=!cache.get('onea');
  cache.beginFrame();const third=make('three','#00f').get('threea'),recycled=cache.reused>0;
  const crop=document.createElement('canvas');crop.width=crop.height=64;const cx=crop.getContext('2d');cx.drawImage(third.canvas,third.x,third.y,64,64,0,0,64,64);
  const clear=cx.getImageData(0,0,1,1).data[3]===0,blue=Array.from(cx.getImageData(20,20,1,1).data).join(',')==='0,0,255,255';
  for(let i=0;i<200;i++){cache.beginFrame();make('frame'+i,i%2?'#345678':'#abcdef');}
  return {pinned,evicted,recycled,clear,blue,stats:cache.stats()};
 });assert(report.pinned&&report.evicted&&report.recycled&&report.clear&&report.blue);assert(report.stats.bytes<=65536&&report.stats.poolBytes<=65536);assert(report.stats.created<=4,JSON.stringify(report));
 fs.writeFileSync('docs/pose-page-lifetime.json',JSON.stringify(report,null,2));console.log('POSE_PAGE_LIFETIME_PASS',JSON.stringify(report));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
