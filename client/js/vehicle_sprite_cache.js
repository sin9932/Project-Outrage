// Immutable GPU-produced vehicle poses, packed into a few large sheets.
// One canvas per pose is not an option: browsers accelerate only a limited
// number of canvases (Firefox: about 200, none below 128x128) and silently run
// the rest in memory, where every WebGL copy becomes a slow read-back.
// Sheets leave as a whole and are reused once the next frame has released them.
const FULL={left:0,top:0,right:1,bottom:1},PAD=3,GAP=1;
const outputSize=e=>Math.max(32,Math.ceil(e.size));
function cell(e,field){
  const res=outputSize(e),b=e[field]||FULL;
  const ox=Math.max(0,Math.floor(b.left*res)-PAD),oy=Math.max(0,Math.floor(b.top*res)-PAD);
  return {res,ox,oy,w:Math.min(res,Math.ceil(b.right*res)+PAD)-ox,h:Math.min(res,Math.ceil(b.bottom*res)+PAD)-oy};
}
export class VehicleSpriteCache {
  constructor(side=1024){this.side=side;this.entries=new Map();this.pages=new Map();this.open=null;this.bytes=0;this.limit=128*1024*1024;this.hits=0;this.misses=0;this.retired=[];this.free=[];this.poolLimit=16*1024*1024;this.created=0;this.reused=0;this.pageCaptures=0;}
  get freeBytes(){return this.free.reduce((n,p)=>n+p.bytes,0);}
  beginFrame(){
    for(const p of this.retired){
      // Very small exported poses may enter the immutable resample cache.
      if(p.filtered||p.canvas.width!==this.side||this.freeBytes+p.bytes>this.poolLimit)continue;
      this.free.push(p);
    }
    this.retired.length=0;
  }
  get(key){const e=this.entries.get(key);if(!e){this.misses++;return null;}this.pages.delete(e.page);this.pages.set(e.page,true);this.hits++;return e;}
  sheet(w,h){
    let p=w<=this.side&&h<=this.side?this.free.pop():null;
    if(p){this.reused++;p.keys.length=0;p.context.clearRect(0,0,p.canvas.width,p.canvas.height);}
    else{
      const canvas=document.createElement('canvas');canvas.width=Math.max(this.side,w);canvas.height=Math.max(this.side,h);
      p={canvas,context:canvas.getContext('2d'),bytes:canvas.width*canvas.height*4,keys:[]};this.created++;
    }
    p.x=p.y=p.row=0;p.filtered=false;this.pages.set(p,true);this.bytes+=p.bytes;this.evict(p);return this.open=p;
  }
  evict(keep){
    for(const old of this.pages.keys()){
      if(this.bytes<=this.limit)break;
      if(old===keep)continue;
      this.pages.delete(old);this.bytes-=old.bytes;
      for(const k of old.keys)if(this.entries.get(k)?.page===old)this.entries.delete(k);
      this.retired.push(old);
    }
  }
  // Both silhouettes of a pose stay on one sheet, side by side on a shelf.
  place(color,shade){
    const w=color.w+GAP+shade.w+GAP,h=Math.max(color.h,shade.h)+GAP;let p=this.open;
    const fits=()=>{if(p.x+w>p.canvas.width){p.x=0;p.y+=p.row;p.row=0;}return p.x+w<=p.canvas.width&&p.y+h<=p.canvas.height;};
    if(!p||!this.pages.has(p)||!fits())p=this.sheet(w,h);
    color.x=p.x;shade.x=p.x+color.w+GAP;color.y=shade.y=p.y;p.x+=w;p.row=Math.max(p.row,h);return p;
  }
  // Each item is one square source cell. Only the rectangle its pose covers is
  // stored: most of a cell is empty, and that space limited reuse in battles.
  capturePage(items,source,shadow){
    const result=new Map();if(!items.length)return result;
    for(const e of items){
      const color=cell(e,'bounds'),shade=cell(e,'shadowBounds'),page=this.place(color,shade),c=page.context;
      page.filtered||=outputSize(e)>e.size*1.15;c.imageSmoothingQuality='high';
      for(const [r,src] of [[color,source],[shade,shadow]]){const k=e.res/r.res;c.drawImage(src,e.x+r.ox*k,e.y+r.oy*k,r.w*k,r.h*k,r.x,r.y,r.w,r.h);}
      const slot=r=>({...r,canvas:page.canvas,size:e.size,displayReady:true});
      const entry={key:e.key,color:slot(color),shade:slot(shade),page};
      page.keys.push(e.key);this.entries.set(e.key,entry);result.set(e.key,entry);
    }
    this.pageCaptures++;return result;
  }
  stats(){return {entries:this.entries.size,pages:this.pages.size,bytes:this.bytes,hits:this.hits,misses:this.misses,poolBytes:this.freeBytes,created:this.created,reused:this.reused,pageCaptures:this.pageCaptures};}
}
