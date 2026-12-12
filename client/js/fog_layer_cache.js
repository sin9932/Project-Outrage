// Retains the shroud/fog overlay between frames. It depends only on the player's
// vision and the map projection. The simulation refills its vision arrays in
// place, so changes are found by comparing against a private copy.
(function(g){
 'use strict';
 const EPS=1.5; // overlap that hides seams between neighbouring tiles
 const VIEW=['width','height','mapW','mapH','originX','originY','stepX','stepY'];
 const same=(a,b)=>{if(!b||a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true;};
 class FogLayerCache {
  constructor(){
   this.canvas=document.createElement('canvas');this.ctx=this.canvas.getContext('2d');
   this.view=null;this.hits=0;this.rebuilds=0;
   this.canvas.addEventListener('contextrestored',()=>this.reset());
  }
  // view.originX/Y: screen centre of tile (0,0). view.stepX/Y: half tile diamond.
  draw(ctx,view,explored,visible){
   const valid=this.view&&VIEW.every(k=>this.view[k]===view[k])&&same(explored,this.explored)&&same(visible,this.visible);
   if(valid)this.hits++;
   else{
    const c=this.ctx,{width:W,height:H}=view;
    if(this.canvas.width!==W||this.canvas.height!==H){this.canvas.width=W;this.canvas.height=H;}
    c.fillStyle='rgba(0,0,0,1)';c.fillRect(0,0,W,H);this.erase(view,explored);
    c.fillStyle='rgba(0,0,0,0.10)';c.fillRect(0,0,W,H);this.erase(view,visible); // explored, not in sight
    this.view=view;this.explored=explored.slice();this.visible=visible.slice();this.rebuilds++;
   }
   ctx.drawImage(this.canvas,0,0);
  }
  // Each unbroken run of cells along tx is one hexagon: the outline around its
  // first and last tile diamonds. Far fewer shapes than one diamond per tile.
  erase(v,cells){
   const c=this.ctx,hw=v.stepX+EPS,hh=v.stepY+EPS;
   c.globalCompositeOperation='destination-out';c.fillStyle='rgba(0,0,0,1)';c.beginPath();
   for(let ty=0;ty<v.mapH;ty++)for(let tx=0,row=ty*v.mapW;tx<v.mapW;tx++){
    if(!cells[row+tx])continue;
    const first=tx;while(tx+1<v.mapW&&cells[row+tx+1])tx++;
    const x0=v.originX+(first-ty)*v.stepX,y0=v.originY+(first+ty)*v.stepY,x1=v.originX+(tx-ty)*v.stepX,y1=v.originY+(tx+ty)*v.stepY;
    if(x1+hw<0||x0-hw>v.width||y1+hh<0||y0-hh>v.height)continue;
    c.moveTo(x0,y0-hh);c.lineTo(x1,y1-hh);c.lineTo(x1+hw,y1);c.lineTo(x1,y1+hh);c.lineTo(x0,y0+hh);c.lineTo(x0-hw,y0);c.closePath();
   }
   c.fill();c.globalCompositeOperation='source-over';
  }
  reset(){this.view=null;}
  stats(){return {hits:this.hits,rebuilds:this.rebuilds,bytes:this.canvas.width*this.canvas.height*4};}
 }
 g.OUFogLayerCache=FogLayerCache;
})(globalThis);
