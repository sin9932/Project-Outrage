// Retains one static ground pass (terrain, or the additive lighting above it),
// apart from fog, marks and entities. A moving camera gets a layer that reaches
// past the screen edges and only has to be shifted. A resting or zooming camera
// gets a screen-sized one, because the next zoom step throws it away.
(function(g){
 'use strict';
 const MARGIN=256; // spare pixels around the viewport while the camera moves
 const REST=6;     // unchanged frames before a moved camera counts as resting
 const whole=v=>Math.abs(v-Math.round(v))<1e-3;
 class TerrainFrameCache {
  constructor(){
   this.canvas=document.createElement('canvas');this.ctx=this.canvas.getContext('2d');
   this.key=null;this.lastView=null;this.margin=0;this.still=0;this.hits=0;this.rebuilds=0;this.bypasses=0;
   this.canvas.addEventListener('contextrestored',()=>this.reset());
  }
  // view: {key,x,y}. key covers everything except panning; x/y is the screen
  // position of the world origin. render(ctx,dx,dy,w,h) paints the pass moved by
  // dx/dy and must cover the top left w*h pixels.
  draw(ctx,view,terrain,ore,frameOf,render){
   const last=this.lastView,W=ctx.canvas.width,H=ctx.canvas.height;this.lastView=view;
   if(last?.key!==view.key){this.still=0;render(ctx,0,0,W,H);this.bypasses++;return;}
   const moving=last.x!==view.x||last.y!==view.y;
   this.still=moving?0:this.still+1;
   let dx=view.x-this.x,dy=view.y-this.y;
   // Whole-pixel shifts stay sharp. Once the camera rests, a fractional offset
   // is redrawn so that the still picture is exact. Input can skip frames while
   // the camera moves, so a single unchanged frame is not rest.
   const inside=Math.abs(dx)<=this.margin&&Math.abs(dy)<=this.margin,settled=this.still<REST||whole(dx)&&whole(dy);
   if(!inside||!settled||!this.holds(view.key,terrain,ore,frameOf)){
    this.build(W,H,moving?MARGIN:0,view,terrain,ore,frameOf,render);dx=dy=0;
   }else this.hits++;
   ctx.drawImage(this.canvas,this.margin-Math.round(dx),this.margin-Math.round(dy),W,H,0,0,W,H);
  }
  holds(key,terrain,ore,frameOf){
   if(this.key!==key||this.terrainSource!==terrain||this.oreSource!==ore)return false;
   for(let i=0;i<terrain.length;i++)if(this.terrain[i]!==terrain[i]||this.ore[i]!==frameOf(ore[i]))return false;
   return true;
  }
  build(W,H,margin,view,terrain,ore,frameOf,render){
   const w=W+margin*2,h=H+margin*2;
   if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
   else this.ctx.clearRect(0,0,w,h);
   render(this.ctx,margin,margin,w,h);
   this.terrainSource=terrain;this.oreSource=ore;
   if(this.terrain?.length!==terrain.length){this.terrain=new Float64Array(terrain.length);this.ore=new Float64Array(terrain.length);}
   this.terrain.set(terrain);for(let i=0;i<ore.length;i++)this.ore[i]=frameOf(ore[i]);
   this.key=view.key;this.x=view.x;this.y=view.y;this.margin=margin;this.rebuilds++;
  }
  reset(){this.key=null;}
  stats(){return {hits:this.hits,rebuilds:this.rebuilds,bypasses:this.bypasses,bytes:this.canvas.width*this.canvas.height*4};}
 }
 g.OUTerrainFrameCache=TerrainFrameCache;
})(globalThis);
