// One shared RGBA flipbook, baked from the animated Higgsfield Diesel Exhaust
// Smoke and Wheel Spark Cloud meshes plus a volume pass. The anchor is the
// projection of the original ground contact in the orthographic FX camera.
(function(g){
 'use strict';
 const tile=320,columns=8,frames=64,fps=30,anchor=.612;
 const atlas=new Image();
 atlas.src='./asset/fx/structure-plume.webp?v=common1';

 function create(b,unit){
  const w=b.w||(b.tw||1)*unit,h=b.h||(b.th||1)*unit;
  return {structure:true,x:b.x,y:b.y,radius:(w+h)*.25,t:0,ttl:frames/fps};
 }

 function draw(ctx,event,p,zoom,light){
  const i=Math.floor(event.t*fps+1e-7);
  if(i<0||i>=frames)return;
  const r=event.radius*zoom,size=r*4.15;
  const x=p.x-size*.5,y=p.y-size*anchor;
  if(x>=ctx.canvas.width||y>=ctx.canvas.height||x+size<=0||y+size<=0)return;
  ctx.save();
  ctx.imageSmoothingEnabled=true;
  if(event.t<.58){
   ctx.globalCompositeOperation='lighter';
   ctx.globalAlpha=(1-event.t/.58)**2;
   ctx.drawImage(light,p.x-r*2.1,p.y-r*1.15,r*4.2,r*2.3);
  }
  if(atlas.complete&&atlas.naturalWidth===columns*tile){
   ctx.globalCompositeOperation='source-over';
   ctx.globalAlpha=1;
   ctx.drawImage(atlas,i%columns*tile,Math.floor(i/columns)*tile,tile,tile,x,y,size,size);
  }
  ctx.restore();
 }
 g.OUStructureFX=Object.freeze({create,draw});
})(globalThis);
