const fs=require('fs'),assert=require('assert/strict');
const src=fs.readFileSync('client/js/sim.js','utf8'),a=src.indexOf('    const oreCandidates='),b=src.indexOf('    function tickUnits(dt)',a);
const args=['ore','occVeh','MAP_W','MAP_H','tileOfX','tileOfY','inMap','idx','isWalkableTile','tileToWorldCenter','dist2'];
const optimized=new Function(...args,src.slice(a,b)+'return {rebuildOreCandidates,findBestOrePatch};');
const old=new Function(...args,'u','center',fs.readFileSync('docs/old-ore-search.txt','utf8')+'return findBestOrePatch(center);');
let seed=2931;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const W=64,H=64,T=110,ore=new Uint16Array(W*H),occ=new Uint8Array(W*H),blocked=new Uint8Array(W*H);
const env=[ore,occ,W,H,x=>Math.floor(x/T),y=>Math.floor(y/T),(x,y)=>x>=0&&y>=0&&x<W&&y<H,(x,y)=>y*W+x,(x,y)=>!blocked[y*W+x],(x,y)=>({x:(x+.5)*T,y:(y+.5)*T}),(x,y,a,b)=>(x-a)**2+(y-b)**2];
const search=optimized(...env);let checks=0;
for(let map=0;map<50;map++){
 for(let i=0;i<ore.length;i++){ore[i]=rnd()<.04?100:0;occ[i]=rnd()<.5?1:0;blocked[i]=rnd()<.1?1:0;}
 if(map===0)ore.fill(0);if(map===1)occ.fill(1);
 search.rebuildOreCandidates();
 for(let n=0;n<100;n++){
  const u={x:rnd()*W*T,y:rnd()*H*T},center=n%2?{x:rnd()*W*T,y:rnd()*H*T}:undefined;
  assert.deepEqual(search.findBestOrePatch(u,center),old(...env,u,center));checks++;
  // Depletion within the same tick must not return stale ore.
  if(n%5===0)ore[Math.floor(rnd()*ore.length)]=0;
 }
}
console.log('PASS ore search preserves choice and tie order: '+checks+' checks');
