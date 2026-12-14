/* Screen-space combat lighting, composited over terrain and unit pixels before fog.
 * Draw from the simulation's shot records. Never advance effects from the paint loop. */
(function(g){
 'use strict';
 const clamp=x=>Math.min(1,Math.max(0,x)), mix=(a,b,t)=>a+(b-a)*t;
 const SHELL=0,RIFLE=1,SCOUT=2,VEHICLE=3,HOSTILE=4;
 // RGB falloff, inner tint, rim. The neutral core retains contrast on snow.
 const colors=[
  ['255,91,12','#ffcc64','#ff9749'],['255,158,34','#ffe9a7','#ffd47a'],
  ['47,140,255','#aaedff','#79d6ff'],['0,200,247','#99fffa','#51e3ff'],
  ['255,42,75','#ffd1ab','#ff7e85']
 ];
 const N=128,HALO=0,CORE=1,TAIL=2,BURST=3;
 let sheet;
 function makeSheet(){
  const canvas=document.createElement('canvas');
  canvas.width=N*4;canvas.height=N*colors.length;
  const c=canvas.getContext('2d');
  function spot(col,stops){
   const x=(col+.5)*N,y=N/2;
   const grad=c.createRadialGradient(x,y,0,x,y,N/2-2);
   for(const [t,color] of stops)grad.addColorStop(t,color);
   c.fillStyle=grad;c.fillRect(col*N,0,N,N);
  }
  for(const [rgb,tint,rim] of colors){
   const rgba=a=>'rgba('+rgb+','+a+')';
   spot(HALO,[[0,rgba(.94)],[.20,rgba(.66)],[.49,rgba(.30)],[.78,rgba(.07)],[1,rgba(0)]]);
   spot(CORE,[[0,'white'],[.109,'#fffffa'],[.17,tint],[.30,rgba(.85)],[.56,rgba(.26)],[1,rgba(0)]]);
   const tail=c.createLinearGradient(2*N+2,0,3*N-2,0);
   tail.addColorStop(0,rgba(0));tail.addColorStop(.53,rgba(.64));tail.addColorStop(.86,tint);tail.addColorStop(1,'white');
   c.fillStyle=tail;
   c.beginPath();c.moveTo(2*N+2,64);c.lineTo(3*N-5,4);c.lineTo(3*N-2,64);c.lineTo(3*N-5,124);c.fill();
   c.save();c.translate(3.5*N,N/2);
   for(let i=0;i<14;i++){
    const l=[59,24,38,21,42,26,19][i%7];
    c.fillStyle=i%2?rim:tint;
    c.beginPath();c.moveTo(-4,-4);c.lineTo(l,0);c.lineTo(-4,4);c.fill();
    c.rotate(Math.PI/7);
   }
   c.restore();c.translate(0,N);
  }
  return canvas;
 }
 const litTrace=t=>t.kind==='mg'||t.kind==='tmg'||t.kind==='snip';
 function draw(ctx,{project,visible,inView,zoom:z,heightToScreen,player,
                    bullets,traces,flashes,missileTrailFades=[]}){
  const count=bullets.length+traces.length+flashes.length+missileTrailFades.length;
  if(!count)return;
  sheet??=makeSheet();
  // Drop secondary decoration under load, not the light travelling with each round.
  const busy=count>48,scale=z*heightToScreen,margin=140*z;
  const tint=(team,base)=>team===player?base:HOSTILE;
  const sceneAlpha=ctx.globalAlpha;
  ctx.save();
  ctx.globalCompositeOperation='lighter';ctx.shadowBlur=0;ctx.lineCap='round';
  function tile(type,col,x,y,rx,ry,amount){
   if(amount<=.003)return;
   ctx.globalAlpha=sceneAlpha*Math.min(1,amount);
   ctx.drawImage(sheet,col*N,type*N,N,N,x-rx,y-ry,rx*2,ry*2);
  }
  function shine(type,x,y,lift,r,amount){
   // Ground pool at the world position. The raised colour wash overlaps nearby sprites.
   const radius=r*z,pool=radius*(type===RIFLE?1.35:1.12);
   tile(type,HALO,x,y,pool,pool*.51,amount*.73/(1+lift/pool));
   tile(type,CORE,x,y-lift,radius*.36,radius*.36,amount);
   if(!busy)tile(type,HALO,x,y-lift,radius*.7,radius*.56,amount*.34);
  }
  function streak(type,x0,y0,x,y,w,alpha){
   const dx=x-x0,dy=y-y0,len=Math.hypot(dx,dy);
   if(len<.3||alpha<=.003)return;
   ctx.save();
   ctx.transform(dx/len,dy/len,-dy/len,dx/len,x,y);
   if(!busy)tile(type,TAIL,-len/2,0,len/2,w*2,.28*alpha);
   tile(type,TAIL,-len/2+1,0,len/2,w*.5,alpha);
   ctx.restore();
  }
  function flare(type,p,lift,r,alpha,spin){
   shine(type,p.x,p.y,lift,r,alpha);
   const size=r*z,y=p.y-lift;
   tile(type,CORE,p.x,y,size*.9,size*.072,alpha*.87);
   if(busy)return;
   ctx.save();ctx.translate(p.x,y);ctx.rotate(spin);
   tile(type,BURST,0,0,size*.48,size*.36,alpha*.88);ctx.restore();
  }
  // Stop the tapered tail at fog. Also check interior points when its two ends
  // are visible but a long segment crosses unobserved tiles.
  function clearFraction(x,y,tx,ty){
   const n=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/16));
   if(!Number.isFinite(n))return 0;
   for(let i=1;i<=n;i++)if(!visible(mix(x,tx,i/n),mix(y,ty,i/n)))return (i-1)/n;
   return 1;
  }
  function trail(points,type,opacity){
   if(!points||points.length<2)return;
   const step=busy?3:1;
   let j=points.length-1,prev=points[j];
   let b=project(prev.x,prev.y);
   ctx.strokeStyle=colors[type][2];ctx.lineWidth=1.9*z;
   while(j>0){
    const i=Math.max(0,j-step),cur=points[i];
    const a=project(cur.x,cur.y);
    if((inView(a.x,a.y,margin)||inView(b.x,b.y,margin))&&visible(prev.x,prev.y)&&
       clearFraction(prev.x,prev.y,cur.x,cur.y)===1){
     ctx.globalAlpha=sceneAlpha*opacity*(.07+.56*j/(points.length-1));
     ctx.beginPath();ctx.moveTo(a.x,a.y-(cur.z||0)*scale);ctx.lineTo(b.x,b.y-(prev.z||0)*scale);ctx.stroke();
    }
    prev=cur;b=a;j=i;
   }
  }
  for(const m of missileTrailFades)trail(m.trail,tint(m.team,VEHICLE),clamp(m.life/.35));
  for(const bl of bullets){
   if(!visible(bl.x,bl.y))continue;
   const p=project(bl.x,bl.y);
   if(!inView(p.x,p.y,margin))continue;
   if(bl.kind==='shell'){
    const t=clamp(bl.t||0),back=Math.max(0,t-.15);
    const lift=u=>Math.sin(Math.PI*u)*(bl.h??24)*z+(bl.z0||0)*(1-u)*scale;
    const a=mix(bl.x0,bl.x1,back),b=mix(bl.y0,bl.y1,back);
    const f=clearFraction(bl.x,bl.y,a,b);
    const q=project(mix(bl.x,a,f),mix(bl.y,b,f)),h=lift(t);
    streak(SHELL,q.x,q.y-lift(mix(t,back,f)),p.x,p.y-h,4.1*z,1);
    shine(SHELL,p.x,p.y,h,51,1);
   }else if(bl.kind==='missile'){
    const type=tint(bl.team,VEHICLE),h=(bl.z||0)*scale;
    trail(bl._trail,type,1);
    shine(type,p.x,p.y,h,34,1);
    tile(type,CORE,p.x,p.y-h,13*z,2*z,.93);
   }else shine(RIFLE,p.x,p.y,0,21,1);
  }
  for(const tr of traces){
   if(!litTrace(tr)||tr.delay>0||tr.life<=0)continue;
   const scout=tr.kind==='snip',ifv=tr.fx==='ifv';
   const type=scout?tint(tr.team,SCOUT):ifv?tint(tr.team,VEHICLE):RIFLE;
   const span=tr.maxLife??(scout ? .8 : .11),age=span-tr.life;
   const duration=scout ? .126 : span*.86,t=clamp(age/duration);
   const x=mix(tr.x0,tr.x1,t),y=mix(tr.y0,tr.y1,t);
   if(!visible(x,y))continue;
   const p=project(x,y),h=(tr.z0||0)*scale*(1-t);
   const alpha=scout?Math.pow(clamp(tr.life/span),2):clamp(tr.life/(span*.22));
   const tail=scout?0:Math.max(0,t-.27);
   const tx=mix(tr.x0,tr.x1,tail),ty=mix(tr.y0,tr.y1,tail);
   const f=clearFraction(x,y,tx,ty);
   const a=project(mix(x,tx,f),mix(y,ty,f));
   const lift=(tr.z0||0)*scale*(1-mix(t,tail,f));
   const headVisible=inView(p.x,p.y,margin);
   if(!headVisible&&!inView(a.x,a.y,margin))continue;
   streak(type,a.x,a.y-lift,p.x,p.y-h,(scout?1.7:ifv?2.45:1.95)*z,alpha);
   if(!headVisible)continue;
   const power=scout?clamp((duration+.105-age)/.105):alpha;
   if(power>0)shine(type,p.x,p.y,h,scout?36:ifv?26:19,power);
   if(t===1&&power>0&&!busy)tile(type,BURST,p.x,p.y,16*z,9*z,power);
  }
  for(const flash of flashes){
   if(flash.delay>0||flash.life<=0||!visible(flash.x,flash.y))continue;
   const p=project(flash.x,flash.y);
   if(!inView(p.x,p.y,margin))continue;
   const {fx,team}=flash;
   const type=fx==='sniper'?tint(team,SCOUT):fx==='ifv'?tint(team,VEHICLE):
    fx==='tank'||fx==='impact'?SHELL:RIFLE;
   const u=clamp(flash.life/(flash.maxLife||.06));
   const radius=flash.r*(fx==='infantry'?3.8:fx==='tank'?2.85:fx==='sniper'?2.25:fx==='impact'?1.55:1.25);
   const h=(flash.z||0)*scale;
   flare(type,p,h,radius*(1.23-.23*u),Math.sqrt(u),flash.x+flash.y);
   if(fx==='impact'&&!busy){
    const r=radius*(1.05-u*.7)*z;
    ctx.globalAlpha=sceneAlpha*u*.55;ctx.lineWidth=1.5*z;ctx.strokeStyle=colors[type][2];
    ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.51,0,0,2*Math.PI);ctx.stroke();
   }
  }
  ctx.restore();
 }
 g.OUCombatLights=Object.freeze({draw,litTrace});
})(globalThis);
