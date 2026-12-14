// Two orthographic volume bakes from Higgsfield Diesel Exhaust Smoke and
// Wheel Spark Cloud. Vehicle frames use a wider, split ignition and a lower
// smoke column. Each sheet is decoded once, even when many units are lost.
(function(g){
 'use strict';
 const fps=30,anchor=.612;
 function sheet(src,tile,columns,glowTime){
  const atlas=new Image();
  atlas.src=src;
  return {atlas,tile,columns,frames:columns*columns,glowTime};
 }
 const building=sheet('./asset/fx/structure-plume.webp?v=common1',320,8,.58);
 const vehicle=sheet('./asset/fx/vehicle-plume.webp?v=1',256,6,.31);

 function create(b,unit){
  const w=b.w||(b.tw||1)*unit,h=b.h||(b.th||1)*unit;
  // Retain just the occupied rectangle, independent of the dead building.
  return {structure:true,x:b.x,y:b.y,tw:b.tw||1,th:b.th||1,tile:unit,
   radius:(w+h)*.25,t:0,ttl:building.frames/fps};
 }
 // One visibility rule at creation, compositing and sound playback. A plume
 // can extend far outside the base, so test occupied cells, never its halo.
 function visibleAt(e,visible,tile=e.tile){
  if(visible(e.x,e.y))return true;
  if(!tile||!e.tw||!e.th)return false;
  const x0=e.x-(e.tw-1)*tile/2,y0=e.y-(e.th-1)*tile/2;
  for(let y=0;y<e.th;y++)for(let x=0;x<e.tw;x++){
   if(visible(x0+x*tile,y0+y*tile))return true;
  }
  return false;
 }
 function createVehicle(u){
  // Fit the first flash over the hull. Mirror alternate vehicles in a group.
  return {structure:false,x:u.x,y:u.y,radius:(u.r||24)*1.42,mirror:!!(u.id&1),t:0,ttl:vehicle.frames/fps};
 }
 function draw(ctx,event,p,zoom,light){
  const {atlas,tile,columns,frames,glowTime}=event.structure?building:vehicle;
  const i=Math.floor(event.t*fps+1e-7);
  if(i<0||i>=frames)return;
  const r=event.radius*zoom,size=r*4.15;
  const x=p.x-size*.5,y=p.y-size*anchor;
  if(x>=ctx.canvas.width||y>=ctx.canvas.height||x+size<=0||y+size<=0)return;
  ctx.save();
  ctx.imageSmoothingEnabled=true;
  if(event.t<glowTime){
   ctx.globalCompositeOperation='lighter';
   ctx.globalAlpha=(1-event.t/glowTime)**2;
   ctx.drawImage(light,p.x-r*2.1,p.y-r*1.15,r*4.2,r*2.3);
  }
  if(atlas.complete&&atlas.naturalWidth===columns*tile){
   ctx.globalCompositeOperation='source-over';
   ctx.globalAlpha=1;
   if(event.mirror){ctx.translate(2*p.x,0);ctx.scale(-1,1);}
   ctx.drawImage(atlas,i%columns*tile,Math.floor(i/columns)*tile,tile,tile,x,y,size,size);
  }
  ctx.restore();
 }
 g.OUStructureFX=Object.freeze({create,createVehicle,visibleAt,draw});
})(globalThis);
