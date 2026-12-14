// Immutable GPU-produced pose pages. Keep pixel resolution and all motion keys.
// Recycle evicted canvases only after the next frame releases its sprite slots.
export class VehicleSpriteCache {
  constructor(){this.entries=new Map();this.pages=new Map();this.bytes=0;this.limit=128*1024*1024;this.hits=0;this.misses=0;this.retired=[];this.free=new Map();this.freeBytes=0;this.poolLimit=16*1024*1024;this.created=0;this.reused=0;this.pageCaptures=0;}
  beginFrame(){
    for(const p of this.retired){
      // Very small exported poses may enter the immutable resample cache.
      if(p.bytes>this.poolLimit||p.filtered)continue;
      while(this.freeBytes+p.bytes>this.poolLimit&&this.free.size){const k=this.free.keys().next().value,list=this.free.get(k),old=list.shift();this.freeBytes-=old.bytes;if(!list.length)this.free.delete(k);}
      const k=p.width+'x'+p.height;let list=this.free.get(k);
      if(!list)this.free.set(k,list=[]);
      list.push(p);this.freeBytes+=p.bytes;
    }
    this.retired.length=0;
  }
  get(key){const e=this.entries.get(key);if(!e){this.misses++;return null;}this.pages.delete(e.page);this.pages.set(e.page,true);this.hits++;return e;}
  allocate(width,height){
    const list=this.free.get(width+'x'+height);let p=list?.pop();
    if(p){this.freeBytes-=p.bytes;this.reused++;p.keys.length=0;if(!list.length)this.free.delete(width+'x'+height);}
    else{
      const make=()=>{const c=document.createElement('canvas');c.width=width;c.height=height;return c;};
      p={canvas:make(),shadow:make(),width,height,bytes:width*height*8,keys:[]};
      p.colorContext=p.canvas.getContext('2d');p.shadowContext=p.shadow.getContext('2d');this.created++;
    }
    return p;
  }
  publish(p,items){
    this.pages.set(p,true);this.bytes+=p.bytes;const result=new Map();
    for(const item of items){
      const e={...item,canvas:p.canvas,shadow:p.shadow,page:p};
      p.keys.push(item.key);this.entries.set(item.key,e);result.set(item.key,e);
    }
    while(this.bytes>this.limit&&this.pages.size>1){
      const old=this.pages.keys().next().value;this.pages.delete(old);this.bytes-=old.bytes;
      for(const k of old.keys)if(this.entries.get(k)?.page===old)this.entries.delete(k);
      this.retired.push(old);
    }
    return result;
  }
  capturePage(items,source,shadow){
    if(!items.length)return new Map();
    const cell=Math.max(...items.map(e=>Math.max(32,Math.ceil(e.size))));
    const cols=Math.max(1,Math.min(Math.ceil(Math.sqrt(items.length)),Math.floor(2048/cell))),rows=Math.ceil(items.length/cols);
    const p=this.allocate(cols*cell,rows*cell),packed=[];
    p.filtered=items.some(e=>Math.max(32,Math.ceil(e.size))>e.size*1.15);
    p.colorContext.clearRect(0,0,p.width,p.height);p.shadowContext.clearRect(0,0,p.width,p.height);
    p.colorContext.imageSmoothingQuality=p.shadowContext.imageSmoothingQuality='high';
    for(let i=0;i<items.length;i++){
      const e=items[i],x=i%cols*cell,y=Math.floor(i/cols)*cell,res=Math.max(32,Math.ceil(e.size));
      p.colorContext.drawImage(source,e.x,e.y,e.res,e.res,x,y,res,res);
      p.shadowContext.drawImage(shadow,e.x,e.y,e.res,e.res,x,y,res,res);
      packed.push({...e,x,y,res});
    }
    this.pageCaptures++;return this.publish(p,packed);
  }
  capture(key,source,shadow,x,y,res,size){
    const old=this.entries.get(key);if(old)return old;
    const outputRes=Math.max(32,Math.ceil(size)),p=this.allocate(outputRes,outputRes);
    p.filtered=outputRes>size*1.15;
    for(const [c,src] of [[p.colorContext,source],[p.shadowContext,shadow]]){
      c.clearRect(0,0,outputRes,outputRes);c.imageSmoothingQuality='high';c.drawImage(src,x,y,res,res,0,0,outputRes,outputRes);
    }
    return this.publish(p,[{key,x:0,y:0,res:outputRes,size}]).get(key);
  }
  stats(){return {entries:this.entries.size,pages:this.pages.size,bytes:this.bytes,hits:this.hits,misses:this.misses,poolBytes:this.freeBytes,created:this.created,reused:this.reused,pageCaptures:this.pageCaptures};}
}
