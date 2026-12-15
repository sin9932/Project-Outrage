// Smoke lives in world space. Each puff keeps its birth position and time
// even after the projectile and the original launcher have gone away.
(function(g){
 'use strict';
 let mist,glow;
 function brush(hot){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d'),r=ctx.createRadialGradient(48,48,0,48,48,48);
  const stops=hot?['#ffffef','#ffe98c','#ff781db0','#f7471100']:
   ['#fff7ea','#efe6d7','#bdbab3ab','#78787400'];
  [0,.2,.54,1].forEach((p,i)=>r.addColorStop(p,stops[i]));
  ctx.fillStyle=r;ctx.fillRect(0,0,96,96);return c;
 }
 function draw(ctx,bullets,fades,project,seen,zoom,time,art){
  const C=g.OURocket,lift=g.OUTankConfig.heightToScreen*zoom;
  const inView=(x,y,m)=>x>=-m&&y>=-m&&x<=ctx.canvas.width+m&&y<=ctx.canvas.height+m;
  function puff(texture,x,y,r,alpha){
   if(!inView(x,y,r))return;
   ctx.globalAlpha=alpha;ctx.drawImage(texture,x-r,y-r,r*2,r*2);
  }
  function smoke(b,age){
   if(!mist)mist=brush(false);
   for(const s of b.trail){
    const t=(age-s.when)/C.smokeLife;
    if(t>=1||!seen(s.x,s.y))continue;
    const p=project(s.x,s.y),j=s.when*173+b.ownerId;
    const r=(14+24*t)*(1+.23*Math.sin(j))*zoom;
    puff(mist,p.x+(18*t+Math.sin(j*7)*(4+t*15))*zoom,
     p.y-s.z*lift-(19*t+Math.cos(j*3)*(4+t*9))*zoom,r,.69*(1-t)**1.55);
   }
  }
  if(!bullets.some(b=>b.kind==='rocketFlight')&&!fades.some(m=>m.rocket))return;
  ctx.save();
  for(const m of fades)if(m.rocket)smoke(m,m.age+C.smokeLife-m.life);
  for(const b of bullets)if(b.kind==='rocketFlight')smoke(b,b.age);
  for(const b of bullets){
   if(b.kind!=='rocketFlight'||!seen(b.x,b.y))continue;
   const p=project(b.x,b.y);p.y-=lift*b.z;
   if(!inView(p.x,p.y,130*zoom))continue;
   const t=C.tail(b),q=project(t.x,t.y);q.y-=lift*t.z;
   if(!glow)glow=brush(true);
   ctx.globalCompositeOperation='lighter';
   const flicker=1+.14*Math.sin(b.age*78);
   for(let i=6;i>=0;i--){
    const u=i*.12*flicker;
    puff(glow,q.x+(q.x-p.x)*u,q.y+(q.y-p.y)*u,zoom*(20-i*2),.91-i*.11);
   }
   ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
   art?.draw(ctx,b,p,zoom,null,time);
  }
  ctx.restore();
 }
 g.OURocketFX=Object.freeze({draw});
})(globalThis);
