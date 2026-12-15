// Cached isometric concrete panels, facing the same axes as the vehicle rigs.
// Every tile owns its post and half of each adjoining span.
(function(g){
 'use strict';
 const cache=new Map();
 const tint=(c,k)=>'rgb('+[1,3,5].map(i=>Math.min(255,Math.round(parseInt(c.slice(i,i+2),16)*k))).join(',')+')';
 function tile(team,links,stage,variant){
  const id=team+':'+links+':'+stage+':'+variant;
  if(cache.has(id))return cache.get(id);
  const a=document.createElement('canvas');a.width=360;a.height=396;
  const c=a.getContext('2d');c.scale(3,3);c.translate(60,85);
  function poly(ps,fill,edge,w=.48){
   c.beginPath();for(const [x,y] of ps)c.lineTo(x,y);c.closePath();c.fillStyle=fill;c.fill();
   if(edge){c.lineWidth=w;c.strokeStyle=edge;c.stroke();}
  }
  function line(ps,col,w){c.beginPath();for(const p of ps)c.lineTo(...p);c.lineWidth=w;c.strokeStyle=col;c.stroke();}
  let seed=23+stage*15+variant*34;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const dark='#29282a',light='#ece2cb',shadow='#16131370';
  const pt=(x,y,z)=>[(x-y)*.5,(x+y)*.25-z];
  function block(x0,x1,y0,y1,z0,z1,col,lower=0,outline=true){
   const bottom=[[x0-lower,y0-lower],[x1+lower,y0-lower],[x1+lower,y1+lower],[x0-lower,y1+lower]].map(([x,y])=>pt(x,y,z0));
   const top=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([x,y])=>pt(x,y,z1));
   for(const i of [1,2]){
    const j=i+1;
    poly([bottom[i],bottom[j],top[j],top[i]],tint(col,i===1?.63:.94),outline?shadow:null);
   }
   poly(top,tint(col,1.30),outline?shadow:null);
   if(outline)line(top.slice(1),light,.52);
  }
  function slab(i){
   const x=i%2===0,d=i<2?1:-1;
   const beam=(start,end,width,z0,z1,col,flare=0)=>{
    const a=d===1?start:-end,b=d===1?end:-start;
    if(x)block(a,b,-width,width,z0,z1,col,flare);else block(-width,width,a,b,z0,z1,col,flare);
   };
   beam(0,55,15,0,6,'#5b5551',2);
   beam(0,55,10,6,13,'#938b78',4);
   const height=stage===0?39:stage===1?33:14;
   beam(0,55,10,12,height,stage?'#847c70':'#a59e89');
   if(stage<2)beam(0,55,10.6,25,33,team);
   if(stage===0)beam(0,55,11,38,41,'#726e67');
   if(stage){
    for(let j=0;j<6;j++){
     const h=height+rnd()*(stage===2?12:7);
     beam(j*9,j*9+9,10,height-.5,h,j%2?'#544e48':'#776957');
     if(j%2){const p=x?pt(d*j*9,0,h):pt(0,d*j*9,h);line([p,[p[0]+1,p[1]-6],[p[0]+4,p[1]-8]],dark,1);}
    }
   }
   const face=(u,v)=>x?pt(d*u,10.8,v):pt(10.8,d*u,v);
   for(let j=0;j<19;j++)line([face(14+rnd()*38,13+rnd()*(height-13)),].flatMap(p=>[p,[p[0]+.6,p[1]+rnd()*1.5]]),j%3?'#20161249':'#fff5d765',.55);
   for(const u of [20,46])line([face(u,18),face(u,19.5)],dark,1.4);
   if(stage)line([[29,height],[32,height-5],[26,height-9],[36,height-11],[31,9]].map(v=>face(...v)),dark,1.4);
  }
  poly([[-24,1],[0,-13],[39,-1],[6,16]],shadow);
  for(const i of [2,3,0,1])if(links&(1<<i))slab(i);
  block(-21,21,-21,21,0,5,'#484448');
  block(-14,14,-14,14,5,19,'#887f6c',6);
  block(-14,14,-14,14,18,stage===2?23:36,stage?'#76685c':'#aaa392');
  if(stage<2)block(-14.4,14.4,-14.4,14.4,25,33,team);
  block(-15,15,-15,15,stage===2?22:35,stage===2?27:stage?40:47,stage?'#534a43':'#555254',1.8);
  if(!stage)block(-10,10,-10,10,47,48,'#938f84');
  else{
   for(let j=0;j<7;j++){
    const x=rnd()*20-10,y=rnd()*20-10,z=stage===2?27:40;
    block(x,x+5,y,y+5,z-1,z+2+rnd()*4,'#61574d');
   }
   line([[-9,-39],[-4,-31],[-6,-27],[0,-21],[-3,-13]],dark,1.6);
  }
  for(let i=0;i<2;i++){
   const side=(u,v)=>i?pt(u,17,v):pt(17,u,v);
   line([side(-13,8),side(13,8)],'#282528',4);
   for(let j=-12;j<12;j+=9)line([side(j,6),side(j+4,10)],'#e8a72b',2);
   if(!stage){line([side(-5,21),side(5,21)],dark,4);line([side(-3,21),side(3,21)],'#ffcc54',2);}
  }
  if(cache.size>=192)cache.delete(cache.keys().next().value);cache.set(id,a);return a;
 }
 function draw(ctx,b,p,z,color,time){
  const age=time-b._placedAt,k=age>=0&&age<.28?.15+.85*Math.sin(age/.28*1.571):1;
  const a=tile(/^#[0-9a-f]{6}$/i.test(color)?color:'#a02220',b.wallLinks||0,b.wallStage||0,b.id%2);
  ctx.drawImage(a,p.x-60*z,p.y-85*z*k,120*z,132*z*k);
 }
 function debris(ctx,events,now,project,seen,z){
  for(const e of events||[]){
   const age=now-e.time;
   if(age<0||age>1.25||!seen(e.x,e.y))continue;
   const p=project(e.x,e.y);
   ctx.save();ctx.translate(p.x,p.y);ctx.scale(z,z);
   for(let j=0;j<(e.breach?22:10);j++){
    const a=j*8.37+e.x,w=.60+(j%7)*.06,t=Math.min(1,age/w);
    const x=Math.cos(a)*t*(30+j%5*10),y=Math.sin(a)*t*30-(1-t)*34-104*t*(1-t);
    const size=1+j%4;
    ctx.globalAlpha=Math.min(1,(1.25-age)*4);
    ctx.fillStyle=['#51483e','#989181','#d2c9ab','#302c28'][j%4];ctx.fillRect(x,y,size*1.7,size);
    ctx.globalAlpha=(1-age/1.25)**2*.33;ctx.fillStyle='#d0b894';
    ctx.beginPath();ctx.arc(x*.8,Math.sin(a)*14-12-23*age,3+age*24,0,Math.PI*2);ctx.fill();
   }
   ctx.restore();
  }
 }
 g.OUWallArt=Object.freeze({draw,debris});
})(globalThis);
