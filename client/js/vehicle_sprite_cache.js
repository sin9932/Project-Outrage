// Immutable GPU-produced pose pages. Keep pixel resolution and all motion keys.
// Recycle evicted canvases only after the next frame releases its sprite slots.
const FULL={left:0,top:0,right:1,bottom:1},PAD=3,STEP=16;
const outputSize=e=>Math.max(32,Math.ceil(e.size));
// Page sizes are rounded so evicted canvases fit the next frame's poses.
function layout(items,field){
  const cells=items.map(e=>{
    const res=outputSize(e),b=e[field]||FULL;
    const ox=Math.max(0,Math.floor(b.left*res)-PAD),oy=Math.max(0,Math.floor(b.top*res)-PAD);
    return {res,ox,oy,w:Math.min(res,Math.ceil(b.right*res)+PAD)-ox,h:Math.min(res,Math.ceil(b.bottom*res)+PAD)-oy};
  });
  const round=v=>Math.ceil(v/STEP)*STEP,w=round(Math.max(...cells.map(c=>c.w))),h=round(Math.max(...cells.map(c=>c.h)));
  const cols=Math.max(1,Math.min(Math.ceil(Math.sqrt(items.length)),Math.floor(2048/w)));
  cells.forEach((c,i)=>{c.x=i%cols*w;c.y=Math.floor(i/cols)*h;});
  return {cells,width:cols*w,height:Math.ceil(items.length/cols)*h};
}
export class VehicleSpriteCache {
  constructor(){this.entries=new Map();this.pages=new Map();this.bytes=0;this.limit=128*1024*1024;this.hits=0;this.misses=0;this.retired=[];this.free=new Map();this.freeBytes=0;this.poolLimit=16*1024*1024;this.created=0;this.reused=0;this.pageCaptures=0;}
  beginFrame(){
    for(const p of this.retired){
      // Very small exported poses may enter the immutable resample cache.
      if(p.bytes>this.poolLimit||p.filtered)continue;
      while(this.freeBytes+p.bytes>this.poolLimit&&this.free.size){const k=this.free.keys().next().value,list=this.free.get(k),old=list.shift();this.freeBytes-=old.bytes;if(!list.length)this.free.delete(k);}
      const k=p.size;let list=this.free.get(k);
      if(!list)this.free.set(k,list=[]);
      list.push(p);this.freeBytes+=p.bytes;
    }
    this.retired.length=0;
  }
  get(key){const e=this.entries.get(key);if(!e){this.misses++;return null;}this.pages.delete(e.page);this.pages.set(e.page,true);this.hits++;return e;}
  allocate(color,shade){
    const size=[color.width,color.height,shade.width,shade.height].join('x');
    const list=this.free.get(size);let p=list?.pop();
    if(p){this.freeBytes-=p.bytes;this.reused++;p.keys.length=0;if(!list.length)this.free.delete(size);}
    else{
      const make=s=>{const c=document.createElement('canvas');c.width=s.width;c.height=s.height;return c;};
      p={size,canvas:make(color),shadow:make(shade),bytes:(color.width*color.height+shade.width*shade.height)*4,keys:[]};
      p.colorContext=p.canvas.getContext('2d');p.shadowContext=p.shadow.getContext('2d');this.created++;
    }
    return p;
  }
  publish(p,items){
    this.pages.set(p,true);this.bytes+=p.bytes;const result=new Map();
    for(const item of items){
      const e={...item,page:p};
      p.keys.push(item.key);this.entries.set(item.key,e);result.set(item.key,e);
    }
    while(this.bytes>this.limit&&this.pages.size>1){
      const old=this.pages.keys().next().value;this.pages.delete(old);this.bytes-=old.bytes;
      for(const k of old.keys)if(this.entries.get(k)?.page===old)this.entries.delete(k);
      this.retired.push(old);
    }
    return result;
  }
  // Each item is one square source cell. Only the rectangle its pose covers is
  // stored: most of a cell is empty, and that space limited reuse in battles.
  capturePage(items,source,shadow){
    if(!items.length)return new Map();
    const color=layout(items,'bounds'),shade=layout(items,'shadowBounds'),p=this.allocate(color,shade),packed=[];
    p.filtered=items.some(e=>outputSize(e)>e.size*1.15);
    for(const [c,src,page] of [[p.colorContext,source,color],[p.shadowContext,shadow,shade]]){
      c.clearRect(0,0,page.width,page.height);c.imageSmoothingQuality='high';
      items.forEach((e,i)=>{const r=page.cells[i],k=e.res/r.res;c.drawImage(src,e.x+r.ox*k,e.y+r.oy*k,r.w*k,r.h*k,r.x,r.y,r.w,r.h);});
    }
    items.forEach((e,i)=>packed.push({key:e.key,color:{...color.cells[i],canvas:p.canvas,size:e.size,displayReady:true},shade:{...shade.cells[i],canvas:p.shadow,size:e.size,displayReady:true}}));
    this.pageCaptures++;return this.publish(p,packed);
  }
  stats(){return {entries:this.entries.size,pages:this.pages.size,bytes:this.bytes,hits:this.hits,misses:this.misses,poolBytes:this.freeBytes,created:this.created,reused:this.reused,pageCaptures:this.pageCaptures};}
}
