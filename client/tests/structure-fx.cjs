// node client/tests/structure-fx.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const g=require('./game-fixture.cjs');
const atlas=fs.readFileSync('asset/fx/structure-plume.webp');
assert.equal(atlas.toString('ascii',8,16),'WEBPVP8X');
assert.equal(atlas.readUIntLE(24,3)+1,8*256);
assert.equal(atlas.readUIntLE(27,3)+1,6*256);
assert(atlas[20]&16,'atlas needs transparent edges');

g.state.t=10;
g.setFog(false);
g.addBuilding(0,'hq',1,1);
g.addBuilding(1,'hq',30,28);
OUGroundMarks.reset();
const kinds=['power','refinery','barracks','factory','repair','radar','turret','hq'];
const pt=()=>({x:400,y:360});
let depth=0,images=0,strokes=0,captures=0;
const noop=()=>{};
const ctx={canvas:{width:820,height:720},
  save(){depth++;},restore(){assert(depth>0);depth--;},
  drawImage(src,...v){assert(src);assert(v.every(Number.isFinite));images++;},
  stroke(){strokes++;},createRadialGradient:()=>({addColorStop:noop}),
  translate:noop,rotate:noop,scale:noop,beginPath:noop,moveTo:noop,lineTo:noop,
  closePath:noop,clip:noop,ellipse:noop,fillRect:noop};
const el=document.createElement;
document.createElement=tag=>tag==='canvas'?{getContext:()=>ctx}:el(tag);
globalThis.OUTank3D={captureBuildingFrame(b){
  assert(b.alive,'capture happens while the sprite is available');
  captures++;
  return {canvas:{width:310,height:211},x:-80,y:-100,w:160,h:110};
}};
function draw(visible){
  images=strokes=0;
  OUStructureFX.drawFragments(ctx,FX.explosions,pt,1,visible);
  FX.drawExplosions(ctx,pt,{zoom:1},visible);
  assert.equal(depth,0);
}
for(const [i,kind] of kinds.entries()){
  const b=g.addBuilding(0,kind,12,11);
  g.state.selection.add(b.id);
  g.destroyBuilding(b);
  g.destroyBuilding(b);
  assert(!b.alive&&!g.state.selection.has(b.id));
  assert.equal(g.buildOcc[b.ty*g.MAP_W+b.tx],0);
  assert.equal(captures,i+1);
  assert.equal(FX.explosions.length,1);
  const e=FX.explosions[0];
  assert.equal(e.structure,kind);
  assert.equal(e.t,0);
  assert(e.fragments.shards.length>=12);
  assert.equal(e.chips.some(q=>q.ore),kind==='refinery');
  assert.equal(FX.exp1Fxs.length+FX.debris.length+FX.smokeEmitters.length,0);
  assert.equal(OUGroundMarks.stats().scorches,i+1);
  FX.updateExplosions(.12);
  draw(()=>false);
  assert.equal(images+strokes,0);
  draw(()=>true);
  assert(images>e.fragments.shards.length&&strokes>=1);
  assert.equal(e.t,.12,'rendering does not advance time');
  FX.updateExplosions(.9);
  assert.equal(e.fragments,null);
  assert.equal(FX.explosions.length,1);
  FX.updateExplosions(2.2);
  assert.equal(FX.explosions.length,0);
}

g.setFog(true);
const hidden=g.addBuilding(1,'factory',16,17);
g.visible[0].fill(0);
g.destroyBuilding(hidden);
assert.equal(FX.explosions.length,0);
assert.equal(captures,kinds.length);
assert.equal(OUGroundMarks.stats().scorches,kinds.length);
g.setFog(false);
globalThis.OUTank3D=undefined;
g.destroyBuilding(g.addBuilding(0,'repair',11,16));
g.state.t+=1/60;
g.sim.tickSim(1/60);
assert(FX.explosions[0].t>0);
assert.equal(FX.explosions[0].fragments,null);
draw(()=>true);
assert(images>0);
FX.updateExplosions(4);
FX.addVehicleExplosion({x:125,y:150,r:24});
assert.equal(FX.explosions[0].structure,undefined);
assert.equal(FX.explosions[0].parts.length,10);
FX.updateExplosions(2);
assert.equal(FX.explosions.length,0);
console.log('STRUCTURE_FX_PASS',kinds.length,'types, fog, fragments, simulation lifetime and vehicle effects');
