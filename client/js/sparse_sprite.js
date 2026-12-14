import {drawFilteredSprite} from './sprite_resample_cache.js?v=perf10';

// A building frame is a base rectangle plus replacement patches. Composing it
// allocates a canvas the size of the building, so do it only when no
// display-resolution copy exists yet. Colour, shadow and each team's palette
// share one sequence and index: the base page is what tells them apart.
const pages=new WeakMap(),composed=new Map();let serial=0,bytes=0;
const limit=48*1024*1024;
export const sparseStats={composed:0};

export function sparseBounds({base,patches}){
 let x0=base.ox,y0=base.oy,x1=x0+base.w,y1=y0+base.h;
 for(const p of patches){x0=Math.min(x0,p.ox);y0=Math.min(y0,p.oy);x1=Math.max(x1,p.ox+p.w);y1=Math.max(y1,p.oy+p.h);}
 return {ox:x0,oy:y0,w:x1-x0,h:y1-y0};
}
function compose(slot,bounds){
 const page=slot.base.canvas;let id=pages.get(page);if(!id)pages.set(page,id=++serial);
 const key=id+'|'+slot.sequence+'|'+slot.index,old=composed.get(key);
 if(old){composed.delete(key);composed.set(key,old);return old.canvas;}
 const {ox,oy,w,h}=bounds,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
 for(const p of [slot.base,...slot.patches]){c.clearRect(p.ox-ox,p.oy-oy,p.w,p.h);c.drawImage(p.canvas,p.x,p.y,p.w,p.h,p.ox-ox,p.oy-oy,p.w,p.h);}
 const item={canvas,bytes:w*h*4};composed.set(key,item);bytes+=item.bytes;sparseStats.composed++;
 while(bytes>limit&&composed.size>1){const first=composed.keys().next().value;bytes-=composed.get(first).bytes;composed.delete(first);}
 return canvas;
}
export function drawSparseSprite(ctx,slot,x,y,k){
 const b=slot.bounds;
 drawFilteredSprite(ctx,()=>compose(slot,b),0,0,b.w,b.h,x+(b.ox-slot.res/2)*k,y+(b.oy-slot.res/2)*k,b.w*k,b.h*k,slot.base.canvas,slot.sequence+'|'+slot.index);
}
