// Visual only. One pre-rendered volume, projected fragments and timed secondary
// bursts. The match owns the clock and releases the footprint immediately.
(function(g){
 'use strict';
 const plume=new Image();
 plume.src='./asset/fx/structure-plume.webp?v=1';
 const sat=t=>Math.max(0,Math.min(1,t)),pi=Math.PI;
 // Start, horizontal offset, height, radius, life. Distances use the projected
 // footprint radius so effects follow map zoom and each structure's dimensions.
 const patterns={
  hq:[[0,-.36,.36,1.3,1.55],[.1,.38,.25,1.1,1.35],[.26,.14,.65,1.23,1.75],[.43,-.1,.1,.83,1.44]],
  factory:[[0,.54,.06,.96,1.36],[.1,.14,.3,1.2,1.49],[.23,-.43,.42,1.28,1.62]],
  refinery:[[0,.42,.04,.88,1.21],[.14,-.45,.83,.94,1.56],[.21,-.08,.27,1.45,1.76]],
  power:[[0,-.42,.79,1.11,1.53],[.12,.42,.74,1.19,1.47],[.23,.05,.14,1.43,1.71]],
  radar:[[0,-.11,1.14,.98,1.45],[.2,.1,.15,1.68,1.8]],
  barracks:[[0,.02,.32,1.41,1.46],[.13,-.39,-.03,.93,1.29],[.19,.46,.09,.85,1.5]],
  repair:[[0,.48,.31,.88,1.24],[.1,-.48,.34,1.01,1.28],[.25,.03,.05,1.17,1.49]],
  turret:[[0,0,.46,1.65,1.29],[.13,-.23,.12,1.14,1.1]]
 };
 function random(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 }
 function shatter(frame,r,rand,kind){
  const {canvas,x,y,w,h}=frame,cols=kind==='factory'||kind==='hq'?5:4,rows=3;
  const dx=canvas.width/cols,dy=canvas.height/rows;
  const cw=Math.ceil(dx*1.48)+4,ch=Math.ceil(dy*1.48)+4;
  const page=document.createElement('canvas');
  page.width=cols*cw;page.height=rows*ch;
  const c=page.getContext('2d',{willReadFrequently:true});
  if(!c)return null;
  const nodes=Array.from({length:rows+1},(_,j)=>Array.from({length:cols+1},(_,i)=>[
   dx*(i+(i&&i<cols?(rand()-.5)*.42:0)),dy*(j+(j&&j<rows?(rand()-.5)*.42:0))
  ]));
  const shards=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const loop=[nodes[j][i],nodes[j][i+1],nodes[j+1][i+1],nodes[j+1][i]];
   const x0=Math.floor(Math.min(...loop.map(p=>p[0]))),y0=Math.floor(Math.min(...loop.map(p=>p[1])));
   const sw=Math.ceil(Math.max(...loop.map(p=>p[0])))-x0,sh=Math.ceil(Math.max(...loop.map(p=>p[1])))-y0;
   const sx=i*cw+2,sy=j*ch+2;
   // Cut once, not on every draw. A single software surface contains every piece.
   c.save();c.translate(sx-x0,sy-y0);c.beginPath();
   for(const [px,py] of loop)c.lineTo(px,py);
   c.closePath();c.clip();c.drawImage(canvas,x0,y0,sw,sh,x0,y0,sw,sh);c.restore();
   const cx=x+(x0+sw/2)*w/canvas.width,cy=y+(y0+sh/2)*h/canvas.height;
   const side=Math.sign(cx)||1,top=j===0;
   const throwTop=top&&['power','radar','refinery'].includes(kind);
   const delay=kind==='factory'?(cols-1-i)*.039:rand()*.095;
   shards.push({sx,sy,sw,sh,w:sw*w/canvas.width,h:sh*h/canvas.height,cx,cy,
    dx:side*r*(throwTop ? .51+rand()*.32:rand()*.46-.12),
    dy:r*(rand()-.5)*.44-cy,hop:r*(throwTop ? .46:rand()*.16),
    spin:side*(rand()-.24)*(throwTop?2.45:1.13),delay,life:.34+rand()*.18+(top ? .13:0)});
  }
  return {page,shards};
 }
 function create(b,tile,frame){
  const kind=b.kind,rand=random(7741+(b.id||0)*997);
  const radius=Math.max(45,((b.w||(b.tw||1)*tile)+(b.h||(b.th||1)*tile))*.25);
  const fragments=frame?shatter(frame,radius,rand,kind):null;
  const chips=Array.from({length:Math.min(48,20+Math.ceil(radius*.105))},(_,i)=>{
   const a=rand()*2*pi,d=.43+rand()*1.24;
   return {x:d*Math.cos(a),y:d*Math.sin(a)*.5,height:.24+rand()*.99,
    phase:a,spin:(rand()-.5)*14,at:rand()*.23,life:.38+rand()*.68,
    width:.016+rand()*.04,rock:i%3===0,ore:kind==='refinery'&&i%2===0};
  });
  return {x:b.x,y:b.y,structure:kind,radius,t:0,ttl:3.2,fragments,chips};
 }
 function inFrame(ctx,p,r){
  return p.x>-2*r&&p.y>-1.6*r&&p.x<ctx.canvas.width+2*r&&p.y<ctx.canvas.height+3*r;
 }
 function drawFragments(ctx,events,project,z,visible){
  for(const e of events){
   if(!e.fragments||!visible(e.x,e.y))continue;
   const p=project(e.x,e.y);
   if(!inFrame(ctx,p,e.radius*z))continue;
   ctx.save();ctx.translate(p.x,p.y);ctx.scale(z,z);
   for(const f of e.fragments.shards){
    const t=sat((e.t-f.delay)/f.life),fall=t*t,spread=t*(2-t);
    const fade=sat(1-(e.t-f.delay-f.life*.62)/.32);
    if(fade<=0)continue;
    const x=f.cx+f.dx*spread,y=f.cy+f.dy*fall-f.hop*4*t*(1-t);
    ctx.save();ctx.translate(x,y);ctx.rotate(f.spin*t);ctx.globalAlpha=fade;
    ctx.drawImage(e.fragments.page,f.sx,f.sy,f.sw,f.sh,-f.w*.5,-f.h*.5,f.w,f.h);
    ctx.restore();
   }
   ctx.restore();
  }
 }
 let glow;
 function bloom(ctx,x,y,r,a){
  if(a<=0)return;
  if(!glow){
   glow=document.createElement('canvas');glow.width=glow.height=128;
   const c=glow.getContext('2d',{willReadFrequently:true});
   const g=c.createRadialGradient(64,64,0,64,64,64);
   g.addColorStop(0,'#ffde8a');g.addColorStop(.19,'#ff9a32ce');
   g.addColorStop(.56,'#ff581336');g.addColorStop(1,'#fd3e0800');
   c.fillStyle=g;c.fillRect(0,0,128,128);
  }
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=sat(a);
  ctx.drawImage(glow,x-r,y-r,r*2,r*2);ctx.restore();
 }
 function puff(ctx,t,x,y,r,alpha,flip,aspect=1){
  if(t<0||t>=1||alpha<=0)return;
  if(!plume.complete||plume.naturalWidth!==2048){
   bloom(ctx,x,y,r*.72,sat(1-t*1.7)*alpha);return;
  }
  const i=Math.floor(t*48);
  ctx.save();ctx.globalAlpha=sat(alpha);ctx.translate(x,y);
  ctx.scale(flip?-1:1,aspect);
  ctx.drawImage(plume,i%8*256,(i>>3)*256,256,256,-r,-r,2*r,2*r);
  ctx.restore();
 }
 function discharge(ctx,t,r){
  if(t>.54||Math.floor(20*t)%4===3)return;
  const rand=random(37+Math.floor(t*20)),path=[];
  for(let i=0;i<=12;i++)path.push([(i/6-1)*r*.84,(-.32-.55*Math.sin(i*pi/12)+.46*(rand()-.5))*r]);
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.beginPath();
  for(const [x,y] of path)ctx.lineTo(x,y);
  ctx.strokeStyle='#439fff';ctx.globalAlpha=.62;ctx.lineWidth=r*.04;ctx.stroke();
  ctx.strokeStyle='#d2f6ff';ctx.globalAlpha=1;ctx.lineWidth=r*.012;ctx.stroke();ctx.restore();
 }
 function fragments(ctx,e,r,low){
  const time=e.t;
  for(let i=0;i<e.chips.length;i+=low?2:1){
   const q=e.chips[i],t=(time-q.at)/q.life;
   if(t<0||t>=1)continue;
   const x=q.x*t*r,y=(q.y*t-.23*(1-t)-4*t*(1-t)*q.height)*r;
   const s=q.width*r;
   ctx.globalAlpha=sat((1-t)*4);
   if(q.rock||q.ore){
    ctx.save();ctx.translate(x,y);ctx.rotate(q.phase+q.spin*t);
    ctx.fillStyle=q.ore?'#e2a533':'#302d2d';
    ctx.fillRect(-s,-s*.56,s*2,s);
    ctx.fillStyle=q.ore?'#ffe590':'#aa9d87';ctx.fillRect(-s,-s*.56,s*1.83,s*.27);
    ctx.restore();
   }else{
    const len=.036;
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.lineTo(x-q.x*r*len,y-(q.y+.23-4*(1-2*t)*q.height)*r*len);
    ctx.strokeStyle=t<.49?'#fff5c7':'#ff9b39';ctx.lineWidth=Math.max(1,r*.009);ctx.stroke();
   }
  }
 }
 function draw(ctx,e,p,z,low){
  const r=e.radius*z,t=e.t;
  if(!inFrame(ctx,p,r))return;
  ctx.save();ctx.translate(p.x,p.y);ctx.globalCompositeOperation='source-over';
  if(t<.59){
   const u=sat(t/.59),wave=r*(.28+1.38*Math.sqrt(u));
   bloom(ctx,0,-.31*r,r*1.68,.58*(1-u)**2);
   if(!low){
    ctx.beginPath();ctx.ellipse(0,0,wave,wave*.5,0,0,2*pi);
    ctx.globalAlpha=.61*(1-u)**2;ctx.strokeStyle='#fff0c9';ctx.lineWidth=r*(.014+.052*u);ctx.stroke();
    for(let i=0;i<12;i++){
     const a=i*pi/6;
     puff(ctx,.58+.36*u,Math.cos(a)*wave,Math.sin(a)*wave*.5,r*(.38+.27*u),.51*(1-u),i%2,.57);
    }
   }
  }
  if(t>1.1&&!low){
   const u=(t-1.1)/2.1;
   puff(ctx,.55+.445*u,u*r*.42,(-.46-u*.66)*r,r*(1+u*.57),.54*sat(u*5),true);
  }
  const pattern=patterns[e.structure]||patterns.barracks;
  for(let i=0;i<pattern.length;i++){
   const [delay,x,y,size,duration]=pattern[i];
   const age=(t-delay)/duration;
   if(age<0||age>=1)continue;
   const px=(x+age*.14)*r,py=-(y+age*.57)*r,scale=size*r;
   puff(ctx,age,px,py,scale,1,i%2);
   if(age<.43)bloom(ctx,px,py,scale*.94,.38*sat(1-age/.43));
  }
  if(e.structure==='power')discharge(ctx,t,r);
  if(t<1.32)fragments(ctx,e,r,low);
  ctx.restore();
 }
 g.OUStructureFX=Object.freeze({create,drawFragments,draw});
})(globalThis);
