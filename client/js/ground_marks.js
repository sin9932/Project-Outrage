/* World-space ground marks. Simulation samples motion; rendering never writes unit state.
   Dimensions are world units. Lifetimes use simulation seconds (pause/speed aware). */
(function(g){
  'use strict';
  const tuning=Object.freeze({launcher:{half:19,width:7,tire:true},tank:{half:18,width:8},ifv:{half:16,width:5,tire:true},harvester:{half:23,width:10},mcv:{half:32,width:7,tire:true}});
  const tracks=[],scorches=[],motion=new Map();
  const limits=Object.freeze({tracks:6000,scorches:192,spacing:6,trackLife:20,vehicleLife:45,buildingLife:75});
  let clock=0,texture;
  const fade=(age,life)=>Math.max(0,Math.min(1,(life-age)/(life*.35)));
  function reset(){tracks.length=scorches.length=0;motion.clear();trackPaths.clear();mergedTracks.clear();lastPathMark=null;clock=0;}
  function update(units,time,canSee=()=>true){
    if(time<clock)reset();clock=time;
    const live=new Set();
    for(const u of units){
      const cfg=tuning[u.kind];if(!cfg||!u.alive||u.hidden||u.inTransport)continue;
      live.add(u.id);let prev=motion.get(u.id);
      if(!prev||prev.unit!==u){motion.set(u.id,{unit:u,x:u.x,y:u.y,carry:0});continue;}
      const dx=u.x-prev.x,dy=u.y-prev.y,d=Math.hypot(dx,dy);
      if(d>0.001&&d<160&&canSee(u.x,u.y)){
        const ux=dx/d,uy=dy/d;
        for(let step=limits.spacing-prev.carry;step<=d;step+=limits.spacing){
          tracks.push({x:prev.x+ux*step,y:prev.y+uy*step,ux,uy,half:cfg.half,width:cfg.width,tire:!!cfg.tire,t:time});
        }
        prev.carry=(prev.carry+d)%limits.spacing;
      }else if(d>=160||!canSee(u.x,u.y))prev.carry=0;
      prev.x=u.x;prev.y=u.y;
    }
    for(const id of motion.keys())if(!live.has(id))motion.delete(id);
    let n=0;while(n<tracks.length&&time-tracks[n].t>=limits.trackLife)n++;if(n)tracks.splice(0,n);
    for(let i=scorches.length-1;i>=0;i--)if(time-scorches[i].t>=scorches[i].life)scorches.splice(i,1);
    if(tracks.length>limits.tracks)tracks.splice(0,tracks.length-limits.tracks);
  }
  function destroyed(u,time,building,tile=48){
    const rx=building?Math.max(tile*.65,(u.w||u.tw*tile||tile)*.55):Math.max(24,(u.r||24)*1.65);
    const ry=building?Math.max(tile*.65,(u.h||u.th*tile||tile)*.55):rx*.85;
    scorches.push({x:u.x,y:u.y,rx,ry,t:time,life:building?limits.buildingLife:limits.vehicleLife,seed:(u.id||0)%4});
    if(scorches.length>limits.scorches)scorches.shift();
  }
  function burnTexture(){
    if(texture)return texture;
    texture=document.createElement('canvas');texture.width=texture.height=192;
    const c=texture.getContext('2d');let seed=6719;
    const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<85;i++){
      const a=rand()*Math.PI*2,d=Math.sqrt(rand())*59,x=96+Math.cos(a)*d,y=96+Math.sin(a)*d,r=12+rand()*30;
      const grad=c.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,'rgba(20,16,12,.19)');grad.addColorStop(.45,'rgba(28,22,16,.12)');grad.addColorStop(1,'rgba(28,22,16,0)');
      c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2);
    }
    return texture;
  }
  // Small top-down ground tiles retain stamped pixels. No per-frame path
  // tessellation or thousands of save/rotate/fill/restore commands.
  const mergedTracks=new Map();
  const trackPaths=new Map();let lastPathMark=null;
  // One fade step changes the ground by less than one colour level.
  const fadeSteps=48,trackAlpha=(b,time)=>Math.round(fade(time-b.t,limits.trackLife)*fadeSteps)/fadeSteps;
  const markTileSize=512,markDensity=.5,markTileLimit=256;
  function drawTracks(ctx,time){
    if(!tracks.length){trackPaths.clear();mergedTracks.clear();lastPathMark=null;return;}
    if(lastPathMark&&time<lastPathMark.t){trackPaths.clear();mergedTracks.clear();lastPathMark=null;}
    const start=lastPathMark?tracks.lastIndexOf(lastPathMark)+1:0;
    if(lastPathMark&&!start){trackPaths.clear();mergedTracks.clear();lastPathMark=null;}
    for(let i=start;i<tracks.length;i++){
      const m=tracks[i],ageBucket=Math.floor(m.t),radius=m.half+m.width+6;
      const x0=Math.floor((m.x-radius)/markTileSize),x1=Math.floor((m.x+radius)/markTileSize);
      const y0=Math.floor((m.y-radius)/markTileSize),y1=Math.floor((m.y+radius)/markTileSize);
      for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++){
        const key=ageBucket+':'+tx+':'+ty;let b=trackPaths.get(key);
        // Hundreds of these exist in a long battle; kept in memory, they do not
        // use up the few canvases a browser accelerates (see canvas_surface.js).
        if(!b){const canvas=document.createElement('canvas');canvas.width=canvas.height=markTileSize*markDensity;b={canvas,c:canvas.getContext('2d',{willReadFrequently:true}),x:tx*markTileSize,y:ty*markTileSize,t:ageBucket,version:0};trackPaths.set(key,b);}
        b.version++;const c=b.c;c.fillStyle='#252017';
        for(const side of [-1,1]){
          const x=m.x-m.uy*m.half*side-b.x,y=m.y+m.ux*m.half*side-b.y;
          c.setTransform(m.ux*markDensity,m.uy*markDensity,-m.uy*markDensity,m.ux*markDensity,x*markDensity,y*markDensity);
          c.globalAlpha=m.tire?.19:.12;c.fillRect(-3,-m.width/2,6,m.width);
          c.globalAlpha=m.tire?.22:.20;
          if(m.tire){c.fillRect(-3,-m.width/2,6,1);c.fillRect(-3,m.width/2-1,6,1);}else c.fillRect(-1.1,-m.width/2,2.2,m.width);
        }
      }
    }
    lastPathMark=tracks.at(-1);
    const oldestBucket=Math.floor(tracks[0].t);
    for(const [key,b]of trackPaths)if(b.t<oldestBucket||time-b.t>=limits.trackLife)trackPaths.delete(key);
    while(trackPaths.size>markTileLimit)trackPaths.delete(trackPaths.keys().next().value);

    const groups=new Map();
    for(const b of trackPaths.values()){
      const key=b.x+':'+b.y;let group=groups.get(key);
      if(!group){group=[];groups.set(key,group);}group.push(b);
    }
    for(const key of mergedTracks.keys())if(!groups.has(key))mergedTracks.delete(key);
    // Only the current second still receives stamps. It is laid over the merged
    // older marks, so a moving column does not restack twenty seconds each frame.
    const open=Math.floor(time);
    ctx.globalAlpha=1;
    for(const [key,group]of groups){
      const settled=group.filter(b=>b.t<open),{x,y}=group[0];
      if(settled.length)ctx.drawImage(mergedTile(key,settled,time),x,y,markTileSize,markTileSize);
      for(const b of group)if(b.t>=open)ctx.drawImage(b.canvas,x,y,markTileSize,markTileSize);
    }
  }
  function mergedTile(key,group,time){
    let tile=mergedTracks.get(key);
    if(!tile){const canvas=document.createElement('canvas');canvas.width=canvas.height=markTileSize*markDensity;tile={canvas,c:canvas.getContext('2d'),signature:''};mergedTracks.set(key,tile);}
    const signature=group.map(b=>b.t+':'+b.version+':'+trackAlpha(b,time)).join('|');
    if(tile.signature!==signature){
      tile.c.clearRect(0,0,tile.canvas.width,tile.canvas.height);
      for(const b of group){tile.c.globalAlpha=trackAlpha(b,time);tile.c.drawImage(b.canvas,0,0);}
      tile.signature=signature;
    }
    return tile.canvas;
  }

  function draw(ctx,project,time,worldW,worldH){
    if(!tracks.length&&!scorches.length)return;
    ctx.save();ctx.beginPath();
    for(const [i,p]of [[0,project(0,0)],[1,project(worldW,0)],[2,project(worldW,worldH)],[3,project(0,worldH)]])i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);
    ctx.closePath();ctx.clip();
    const origin=project(0,0),px=project(1,0),py=project(0,1);
    ctx.transform(px.x-origin.x,px.y-origin.y,py.x-origin.x,py.y-origin.y,origin.x,origin.y);
    const tex=burnTexture();
    for(const s of scorches){ctx.save();ctx.globalAlpha=fade(time-s.t,s.life)*.95;ctx.translate(s.x,s.y);ctx.scale(s.rx,s.ry);ctx.rotate(s.seed*Math.PI/2);ctx.drawImage(tex,-1,-1,2,2);ctx.restore();}
    drawTracks(ctx,time);
    ctx.restore();
  }
  g.OUGroundMarks=Object.freeze({update,destroyed,draw,reset,limits,tuning,stats:()=>({tracks:tracks.length,scorches:scorches.length,vehicles:motion.size,clock})});
})(globalThis);
