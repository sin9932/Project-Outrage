// Fixed isometric HUD. Project each footprint corner, then draw the meter in
// the local frame of the left-to-back roof edge. No change to the hit box.
(function(g){
 'use strict';
 const inks={
  green:['#cbffab','#35f638','#08981c','#98ff7d'],
  yellow:['#fffbc0','#ffdc27','#cf8405','#ffed76'],
  red:['#ffc2a4','#ff4833','#ba170b','#ff8473']
 };
 function corners(ctx,ground,rise){
  ctx.beginPath();
  for(let i=0;i<4;i++){
   const a=ground[i];
   const stem=Math.min(rise*.28,16),roof=a.y-rise;
   ctx.moveTo(a.x,roof+stem);ctx.lineTo(a.x,roof);
   ctx.moveTo(a.x,a.y-stem);ctx.lineTo(a.x,a.y);
   for(const j of [(i+1)%4,(i+3)%4]){
    const b=ground[j],dx=b.x-a.x,dy=b.y-a.y;
    const k=Math.min(.24,19/Math.hypot(dx,dy));
    ctx.moveTo(a.x,roof);ctx.lineTo(a.x+dx*k,roof+dy*k);
    ctx.moveTo(a.x,a.y);ctx.lineTo(a.x+dx*k,a.y+dy*k);
   }
  }
  ctx.lineWidth=2.3;ctx.strokeStyle='rgba(4,14,15,.56)';ctx.stroke();
  ctx.lineWidth=1;ctx.strokeStyle='#fbfff1';ctx.stroke();
 }
 function label(ctx,text,x,y){
  ctx.save();
  ctx.font='bold 13px "Segoe UI", "Malgun Gothic", "Noto Sans CJK KR", sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  const w=Math.ceil(ctx.measureText(text).width)+14,h=22;
  const l=Math.round(Math.max(1,Math.min(ctx.canvas.width-w-1,x-w*.5)));
  const t=Math.round(Math.max(1,Math.min(ctx.canvas.height-h-1,y-h*.5)));
  ctx.fillStyle='#290d0a';ctx.fillRect(l,t,w,h);
  ctx.fillStyle='#ff9078';ctx.fillRect(l+1,t+1,w-2,h-2);
  ctx.fillStyle='#9d4030';ctx.fillRect(l+2,t+2,w-3,h-3);
  ctx.fillStyle='#100d0c';ctx.fillRect(l+2,t+2,w-4,h-4);
  ctx.fillStyle='#ff735f';ctx.fillText(text,l+w*.5,t+11);
  ctx.restore();
 }
 function draw(ctx,b,project,tile,zoom,levels,primary){
  if(!(b.hp>0&&b.hpMax>0))return;
  const x=b.tx*tile,y=b.ty*tile,w=b.tw*tile,h=b.th*tile;
  const roof=34*levels*zoom;
  const back=project(x,y),right=project(x+w,y),front=project(x+w,y+h),left=project(x,y+h);
  const dx=back.x-left.x,dy=back.y-left.y,length=Math.hypot(dx,dy);
  if(length<1)return;
  const scale=Math.max(.86,Math.min(1.38,zoom)),height=Math.round(8*scale);
  const ratio=Math.min(1,b.hp/b.hpMax),fill=Math.max(1,(length-4)*ratio);
  const ink=inks[g.OUBuildingCondition.band(b)];
  ctx.save();
  ctx.lineCap='butt';
  corners(ctx,[back,right,front,left],roof);
  ctx.translate(left.x,left.y-roof);
  ctx.rotate(Math.atan2(dy,dx));
  const t=-height+1;
  ctx.fillStyle='#f5fbea';ctx.fillRect(-1,t-1,length+2,height+2);
  ctx.fillStyle='#060c09';ctx.fillRect(0,t,length,height);
  ctx.fillStyle='#242928';ctx.fillRect(2,t+2,length-4,height-4);
  ctx.fillStyle=ink[1];ctx.fillRect(2,t+2,fill,height-4);
  ctx.fillStyle=ink[0];ctx.fillRect(2,t+2,fill,1);
  ctx.fillStyle=ink[2];ctx.fillRect(2,t+height-3,fill,1);
  const count=Math.max(1,Math.round((length-4)/(5*scale)));
  ctx.fillStyle='rgba(2,9,5,.68)';
  for(let n=1;n<count;n++)ctx.fillRect(2+n*(length-4)/count,t+2,1,height-4);
  const hp=Math.min(Math.ceil(b.hp),Math.ceil(b.hpMax))+'/'+Math.ceil(b.hpMax);
  ctx.font='900 '+Math.round(11*scale)+'px Consolas, "DejaVu Sans Mono", monospace';
  ctx.textAlign='right';ctx.textBaseline='bottom';ctx.lineJoin='round';
  ctx.strokeStyle='#050904';ctx.lineWidth=3.3;ctx.fillStyle=ink[3];
  const span=Math.max(length-2,52);
  ctx.strokeText(hp,length-1,t-1,span);
  ctx.fillText(hp,length-1,t-1,span);
  ctx.restore();
  if(primary)label(ctx,primary,(back.x+front.x)/2,(back.y+front.y)/2-roof*.63);
 }
 g.OUBuildingHUD=Object.freeze({draw,label});
})(globalThis);
