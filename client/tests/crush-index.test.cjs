const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync('client/js/crush_index.js','utf8'),ctx);
const UNIT={infantry:{cls:'inf'},sniper:{cls:'inf'},engineer:{cls:'inf'},tank:{cls:'veh'},ifv:{cls:'veh'},harvester:{cls:'veh'}};
const TEAM={PLAYER:0,ENEMY:1},TILE=110,tileOfX=x=>Math.floor(x/TILE),tileOfY=tileOfX,dist2=(a,b,c,d)=>(a-c)**2+(b-d)**2;
let seed=17019;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const units=Array.from({length:600},(_,i)=>({id:i,kind:Object.keys(UNIT)[i%6],x:random()*2500-110,y:random()*2500-110,r:10+random()*45,alive:true,team:i%3,hidden:false,inTransport:null}));
const state={selection:new Set(units.map(u=>u.id))},index=ctx.window.OUCrushIndex.create({units,UNIT,TEAM,TILE,state,tileOfX,tileOfY,dist2});
function expected(m){
 if(m.kind!=='tank'&&m.kind!=='harvester')return [];
 const enemy=m.team===0?1:0;
 return units.filter(u=>u.alive&&u.team===enemy&&!u.inTransport&&!u.hidden&&UNIT[u.kind].cls==='inf'&&((tileOfX(u.x)===tileOfX(m.x)&&tileOfY(u.y)===tileOfY(m.y))||dist2(m.x,m.y,u.x,u.y)<=(m.r+u.r)**2*1.45)).map(u=>u.id);
}
let checks=0;
for(let tick=0;tick<120;tick++){
 for(const u of units){u.alive=true;u.hidden=random()<.08;u.inTransport=random()<.08?900:null;state.selection.add(u.id);}
 index.rebuild();
 for(let i=0;i<units.length;i++){
  const u=units[i];u.x+=random()*330-165;u.y+=random()*330-165;index.update(u);
  const dead=expected(u),before=units.filter(v=>v.alive).map(v=>v.id);
  index.crush(u);
  assert.deepEqual(before.filter(id=>!units[id].alive),dead);
  for(const id of dead)assert(!state.selection.has(id));
  checks++;
 }
}
// Same tile far apart, adjacent tile near a corner, very large radii, IFV immunity.
for(const scenario of [{mx:110,my:110,ux:219,uy:219,r:1,kind:'tank'},
 {mx:109.99,my:100,ux:110.01,uy:100,r:25,kind:'tank'},
 {mx:0,my:0,ux:550,uy:0,r:600,kind:'harvester'},
 {mx:110,my:110,ux:110,uy:110,r:25,kind:'ifv'}]){
 units.length=0;const m={id:0,kind:scenario.kind,team:0,x:scenario.mx,y:scenario.my,r:scenario.r,alive:true},u={id:1,kind:'infantry',team:1,x:scenario.ux,y:scenario.uy,r:17,alive:true};units.push(m,u);state.selection.add(1);index.rebuild();const dead=expected(m);index.crush(m);assert.equal(!u.alive,dead.includes(1));checks++;
}
console.log('PASS crush index matches brute force: '+checks+' checks');
