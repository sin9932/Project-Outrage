// Shared screen-space decorations. Entity order, positions and gameplay state
// remain in render.js; identical rings/health strips only rasterize once.
(function(g){
 'use strict';
 const entries=new Map();let bytes=0,hits=0,misses=0;
 function image(key,w,h,paint){
  let e=entries.get(key);
  if(e){entries.delete(key);entries.set(key,e);hits++;return e.canvas;}
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(w));canvas.height=Math.max(1,Math.ceil(h));paint(canvas.getContext('2d',{willReadFrequently:true}));
  e={canvas,bytes:canvas.width*canvas.height*4};entries.set(key,e);bytes+=e.bytes;misses++;
  while(bytes>8*1024*1024&&entries.size>1){const key=entries.keys().next().value;bytes-=entries.get(key).bytes;entries.delete(key);}
  return canvas;
 }
 function selection(ctx,x,y,rx,ry,player){
  // Tiny floating-point cancellation from world projection must not turn a
  // constant radius into a different cache entry for every vehicle position.
  rx=Math.round(rx*10000)/10000;ry=Math.round(ry*10000)/10000;
  const pad=3,w=rx*2+pad*2,h=ry*2+pad*2,cx=rx+pad,cy=ry+pad;
  const sprite=image(['ring',rx,ry,player].join('|'),w,h,c=>{
   c.beginPath();c.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);
   const grad=c.createRadialGradient(cx,cy,0,cx,cy,Math.max(rx,ry)),rgb=player?'40,255,106':'255,42,42';
   grad.addColorStop(0,'rgba('+rgb+',.35)');grad.addColorStop(.5,'rgba('+rgb+',.12)');grad.addColorStop(1,'rgba('+rgb+',0)');
   c.fillStyle=grad;c.fill();c.strokeStyle='rgba('+rgb+',.95)';c.lineWidth=3;c.stroke();
  });ctx.drawImage(sprite,x-cx,y-cy);
 }
 function health(ctx,x,y,blocks,ratio,zoom){
  const w=10*zoom,h=8*zoom,gap=3*zoom,total=blocks*w+(blocks-1)*gap,filled=Math.max(0,Math.min(blocks,Math.round(blocks*ratio))),color=ratio<.2?'255,70,60':ratio<.5?'255,220,70':'40,255,90';
  const sprite=image(['hp',zoom,blocks,filled,color].join('|'),total+2,h+2,c=>{
   c.fillStyle='rgba(0,0,0,.45)';for(let i=0;i<blocks;i++)c.fillRect(1+i*(w+gap),1,w,h);
   c.fillStyle='rgba('+color+',.95)';for(let i=0;i<filled;i++)c.fillRect(1+i*(w+gap),1,w,h);
  });ctx.drawImage(sprite,x-total/2-1,y-1);
 }
 g.OUUnitOverlayCache=Object.freeze({selection,health,stats:()=>({entries:entries.size,bytes,hits,misses})});
})(globalThis);
