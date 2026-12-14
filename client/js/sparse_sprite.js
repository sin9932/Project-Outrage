import {drawFilteredSprite} from './sprite_resample_cache.js?v=ff1';
import {memoryCanvas} from './canvas_surface.js?v=1';

// A building frame is a base rectangle plus replacement patches. Composing it
// allocates a canvas the size of the building, so do it only when no
// display-resolution copy exists yet. The base page tells colour, shadow and team
// palettes apart; sparseArt tells pictures apart, so frames that look the same
// (a still shadow under a moving rotor) are prepared once.
const pages=new WeakMap(),composed=new Map();let serial=0,bytes=0;
const limit=48*1024*1024;
export const sparseStats={composed:0};

const arts=new Map();
export function sparseArt({base,patches}){
 const key=[base,...patches].map(p=>[p.page,p.x,p.y,p.w,p.h,p.ox,p.oy].join()).join('|');
 let id=arts.get(key);if(!id)arts.set(key,id=arts.size+1);return id;
}
export function sparseBounds({base,patches}){
 let x0=base.ox,y0=base.oy,x1=x0+base.w,y1=y0+base.h;
 for(const p of patches){x0=Math.min(x0,p.ox);y0=Math.min(y0,p.oy);x1=Math.max(x1,p.ox+p.w);y1=Math.max(y1,p.oy+p.h);}
 return {ox:x0,oy:y0,w:x1-x0,h:y1-y0};
}
function compose(slot,bounds){
 const page=slot.base.canvas;let id=pages.get(page);if(!id)pages.set(page,id=++serial);
 const key=id+'|'+slot.art,old=composed.get(key);
 if(old){composed.delete(key);composed.set(key,old);return old.canvas;}
 const {ox,oy,w,h}=bounds,canvas=memoryCanvas(w,h);
 const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
 for(const p of [slot.base,...slot.patches]){c.clearRect(p.ox-ox,p.oy-oy,p.w,p.h);c.drawImage(p.canvas,p.x,p.y,p.w,p.h,p.ox-ox,p.oy-oy,p.w,p.h);}
 const item={canvas,bytes:w*h*4};composed.set(key,item);bytes+=item.bytes;sparseStats.composed++;
 while(bytes>limit&&composed.size>1){const first=composed.keys().next().value;bytes-=composed.get(first).bytes;composed.delete(first);}
 return canvas;
}
export function drawSparseSprite(ctx,slot,x,y,k){
 const b=slot.bounds;
 drawFilteredSprite(ctx,()=>compose(slot,b),0,0,b.w,b.h,x+(b.ox-slot.res/2)*k,y+(b.oy-slot.res/2)*k,b.w*k,b.h*k,slot.base.canvas,slot.art);
}
