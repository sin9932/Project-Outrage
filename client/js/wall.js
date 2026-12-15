// Concrete overlays share building occupancy. A line costs one order, irrespective
// of how many unobstructed gaps it closes. Only the paid endpoint has sale value.
(function(g){
 'use strict';
 const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
 const strength=300,span=5,adjacent=8;
 const maps=new WeakMap();
 const key=(x,y)=>x+65536*y;
 function at(list,x,y){
  const b=maps.get(list)?.get(key(x,y));
  return b?.alive?b:null;
 }
 function attach(list,b,free){
  if(!maps.has(list))maps.set(list,new Map());
  maps.get(list).set(key(b.tx,b.ty),b);
  b.wallStage=0;b.wallLinks=0;b.wallFill=!!free;
  for(let i=0;i<4;i++){
   const [dx,dy]=dirs[i],n=at(list,b.tx+dx,b.ty+dy);
   if(n&&n.team===b.team){b.wallLinks|=1<<i;n.wallLinks|=1<<((i+2)%4);}
  }
 }
 function detach(list,b){
  maps.get(list)?.delete(key(b.tx,b.ty));
  for(let i=0;i<4;i++){
   const [dx,dy]=dirs[i],n=at(list,b.tx+dx,b.ty+dy);
   if(n&&n.team===b.team)n.wallLinks&=~(1<<((i+2)%4));
  }
  b.wallLinks=0;
 }
 function allowed(list,team,x,y){
  return list.some(b=>b.team===team&&b.kind!=='wall'&&b.kind!=='turret'&&!b.civ&&g.OUTech.operational(b)&&
   Math.max(b.tx-x,x-(b.tx+b.tw-1),b.ty-y,y-(b.ty+b.th-1))<=adjacent);
 }
 function fill(list,team,x,y,blocked){
  const cells=[];
  for(const [dx,dy] of dirs){
   const gap=[];
   for(let i=1;i<=span;i++){
    const tx=x+i*dx,ty=y+i*dy,n=at(list,tx,ty);
    if(n){if(n.team===team)cells.push(...gap);break;}
    if(i===span||blocked(tx,ty,1,1,'wall'))break;
    gap.push({tx,ty});
   }
  }
  return cells;
 }
 // Low projectiles stop at the first occupied wall tile. Lofted shots bypass.
 function intercept(list,a,b,tile){
  const grid=maps.get(list);
  if(!grid?.size)return null;
  const vx=b.x-a.x,vy=b.y-a.y,sx=Math.sign(vx),sy=Math.sign(vy);
  let x=Math.floor(a.x/tile),y=Math.floor(a.y/tile);
  const ex=Math.floor(b.x/tile),ey=Math.floor(b.y/tile);
  const dx=sx?tile/Math.abs(vx):Infinity,dy=sy?tile/Math.abs(vy):Infinity;
  let tx=sx?((x+(sx>0))*tile-a.x)/vx:Infinity,ty=sy?((y+(sy>0))*tile-a.y)/vy:Infinity;
  const n=Math.abs(x-ex)+Math.abs(y-ey);
  for(let i=0;i<n;i++){
   if(y===ey||(x!==ex&&tx<=ty)){x+=sx;tx+=dx;}else{y+=sy;ty+=dy;}
   const hit=grid.get(key(x,y));
   if(hit?.alive)return hit;
  }
  return null;
 }
 // Strength is the divisor for a layer-loss roll. A single explosion can
 // remove at most one stage on each tile, even for a direct hit plus splash.
 function strike(b,power,random=Math.random){
  if(!b.alive||power<=0||random()>=Math.min(1,power/strength))return false;
  b.wallStage++;b.hp=Math.max(0,strength*(3-b.wallStage)/3);
  return true;
 }
 g.OUWall=Object.freeze({strength,span,adjacent,attach,detach,at,fill,allowed,intercept,strike,clear:list=>maps.delete(list)});
})(globalThis);
