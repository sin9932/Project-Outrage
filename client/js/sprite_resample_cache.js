import {memoryCanvas} from './canvas_surface.js?v=1';

// Prefilter immutable frames once at display resolution. Repeated high-quality
// minification of large atlases forces expensive GPU raster work on every draw.
const sources=new WeakMap(),entries=new Map();let serial=0,bytes=0;
const limit=160*1024*1024;
export const resampleStats={filtered:0,entries:0,bytes:0};
// source may be a function: it only runs when the pixels are really needed.
const pixels=source=>typeof source==='function'?source():source;
export function drawFilteredSprite(ctx,source,sx,sy,sw,sh,dx,dy,dw,dh,identity=source,frame=''){
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='low';
  if(sw<=dw*1.15&&sh<=dh*1.15){ctx.drawImage(pixels(source),sx,sy,sw,sh,dx,dy,dw,dh);return;}
  let id=sources.get(identity);if(!id){id=++serial;sources.set(identity,id);}
  const width=Math.max(1,Math.ceil(dw)),height=Math.max(1,Math.ceil(dh));
  const key=[id,frame,sx,sy,sw,sh,width,height].join('|');let item=entries.get(key);
  if(item){entries.delete(key);entries.set(key,item);}
  else{
    const canvas=memoryCanvas(width,height);
    const c=canvas.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    c.drawImage(pixels(source),sx,sy,sw,sh,0,0,width,height);item={canvas,bytes:width*height*4};entries.set(key,item);bytes+=item.bytes;
    while(bytes>limit&&entries.size>1){const k=entries.keys().next().value;bytes-=entries.get(k).bytes;entries.delete(k);}
    resampleStats.filtered++;resampleStats.entries=entries.size;resampleStats.bytes=bytes;
  }
  ctx.drawImage(item.canvas,0,0,width,height,dx,dy,dw,dh);
}
