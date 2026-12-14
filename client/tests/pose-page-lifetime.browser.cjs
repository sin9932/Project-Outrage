const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright'),fs=require('fs'),assert=require('assert/strict');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage();await p.goto('http://127.0.0.1:8784/js/crush_index.js');
 const report=await p.evaluate(async()=>{
  const {VehicleSpriteCache}=await import('/js/vehicle_sprite_cache.js?v=perf4'),SIDE=160,SHEET=SIDE*SIDE*4,cache=new VehicleSpriteCache(SIDE);cache.limit=cache.poolLimit=SHEET; // one capture fills a sheet
  const c=document.createElement('canvas');c.width=128;c.height=64;const x=c.getContext('2d');
  function make(key,color){x.clearRect(0,0,128,64);x.fillStyle=color;x.fillRect(8,8,48,48);x.fillRect(72,8,48,48);return cache.capturePage([{key:key+'a',x:0,y:0,res:64,size:64},{key:key+'b',x:64,y:0,res:64,size:64}],c,c);}
  const first=make('one','#f00').get('onea'),hash=()=>first.color.canvas.toDataURL(),before=hash();
  make('two','#0f0');const pinned=hash()===before,evicted=!cache.get('onea');
  cache.beginFrame();const third=make('three','#00f').get('threea').color,recycled=cache.reused>0;
  const crop=document.createElement('canvas');crop.width=crop.height=64;const cx=crop.getContext('2d');cx.drawImage(third.canvas,third.x,third.y,64,64,0,0,64,64);
  const clear=cx.getImageData(0,0,1,1).data[3]===0,blue=Array.from(cx.getImageData(20,20,1,1).data).join(',')==='0,0,255,255';
  for(let i=0;i<200;i++){cache.beginFrame();make('frame'+i,i%2?'#345678':'#abcdef');}
  // A bounded pose stores only its own rectangle, at its original place in the cell.
  const shared=new VehicleSpriteCache(),px=e=>String(e.canvas.getContext('2d').getImageData(e.x,e.y,e.w,e.h).data);
  const put=(k,color)=>{x.clearRect(0,0,128,64);x.fillStyle=color;x.fillRect(8,8,48,48);return shared.capturePage([{key:k,x:0,y:0,res:64,size:64}],c,c).get(k).color;};
  // Later poses join the same sheet without touching the ones already there.
  const early=put('early','#f00'),kept=px(early);for(let i=0;i<60;i++)put('later'+i,'#0f0');
  const sheets=shared.pages.size===1&&px(early)===kept&&early.canvas.width>=128&&early.canvas.height>=128;
  const tight=new VehicleSpriteCache();x.clearRect(0,0,128,64);x.fillStyle='#f0f';x.fillRect(24,16,16,24);
  const e=tight.capturePage([{key:'t',x:0,y:0,res:64,size:64,bounds:{left:24/64,right:40/64,top:16/64,bottom:40/64}}],c,c).get('t').color;
  cx.clearRect(0,0,64,64);cx.drawImage(e.canvas,e.x,e.y,e.w,e.h,e.ox,e.oy,e.w,e.h);
  const whole=document.createElement('canvas');whole.width=whole.height=64;const wx=whole.getContext('2d');wx.drawImage(c,0,0,64,64,0,0,64,64);
  const cropped=e.w<32&&e.h<40&&String(cx.getImageData(0,0,64,64).data)===String(wx.getImageData(0,0,64,64).data);
  return {sheets,SHEET,pinned,evicted,recycled,clear,blue,cropped,stats:cache.stats()};
 });assert(report.sheets&&report.pinned&&report.evicted&&report.recycled&&report.clear&&report.blue&&report.cropped,JSON.stringify(report));assert(report.stats.bytes<=report.SHEET&&report.stats.poolBytes<=report.SHEET);assert(report.stats.created<=4,JSON.stringify(report));
 fs.writeFileSync('docs/pose-page-lifetime.json',JSON.stringify(report,null,2));console.log('POSE_PAGE_LIFETIME_PASS',JSON.stringify(report));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
