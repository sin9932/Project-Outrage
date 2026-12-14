// node client/tests/structure-fx.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const g=require('./game-fixture.cjs');
const sheet=fs.readFileSync('asset/fx/structure-plume.webp');
assert.equal(sheet.toString('ascii',8,16),'WEBPVP8X');
assert.equal(sheet.readUIntLE(24,3)+1,8*320);
assert.equal(sheet.readUIntLE(27,3)+1,8*320);
assert(sheet[20]&16,'atlas needs transparent edges');

// The two bakes must have alpha and one shared decoder each.
const cars=fs.readFileSync('asset/fx/vehicle-plume.webp');
assert.equal(cars.toString('ascii',8,16),'WEBPVP8X');
assert.equal(cars.readUIntLE(24,3)+1,6*256);
assert.equal(cars.readUIntLE(27,3)+1,6*256);
assert(cars[20]&16);
let loads=0;
const atlas={complete:true,naturalWidth:2560},vehicle={complete:true,naturalWidth:1536};
const ImageStub=globalThis.Image;
globalThis.Image=class {constructor(){return [atlas,vehicle][loads++];}};
vm.runInThisContext(fs.readFileSync('js/structure_fx.js','utf8'));
globalThis.Image=ImageStub;
assert(atlas.src.startsWith('./asset/fx/structure-plume.webp?'));
assert(vehicle.src.startsWith('./asset/fx/vehicle-plume.webp?'));
g.state.t=10;
g.setFog(false);
g.addBuilding(0,'hq',1,1);
g.addBuilding(1,'hq',30,28);
OUGroundMarks.reset();
const kinds=['power','refinery','barracks','factory','repair','radar','turret','hq'];
const pt=()=>({x:400,y:360});
let depth=0,images=[],captures=0;
const ctx={canvas:{width:820,height:720},translate(){},scale(){},save(){depth++;},restore(){assert(depth>0);depth--;},
  drawImage(src,...v){assert(src);assert(v.every(Number.isFinite));images.push([src,...v]);}};
globalThis.OUTank3D={captureBuildingFrame(){captures++;}};
function draw(visible,zoom=1,project=pt){
  images=[];
  FX.drawExplosions(ctx,project,{zoom},visible);
  assert.equal(depth,0);
  return images.filter(v=>v[0]===atlas);
}
for(const [i,kind] of kinds.entries()){
  const b=g.addBuilding(0,kind,12,11);
  g.state.selection.add(b.id);
  g.destroyBuilding(b);
  g.destroyBuilding(b);
  assert(!b.alive&&!g.state.selection.has(b.id));
  assert.equal(g.buildOcc[b.ty*g.MAP_W+b.tx],0);
  assert.equal(FX.explosions.length,1);
  const e=FX.explosions[0];
  assert.equal(e.structure,true);
  assert.equal(e.radius,(b.tw+b.th)*g.TILE*.25);
  assert.equal(e.t,0);
  assert(!('fragments' in e||'chips' in e||'parts' in e));
  assert.equal(FX.exp1Fxs.length+FX.debris.length+FX.smokeEmitters.length,0);
  assert.equal(OUGroundMarks.stats().scorches,i+1);
  draw(()=>false);
  assert.equal(images.length,0);
  draw(()=>true,1,()=>({x:-3020,y:-3020}));
  assert.equal(images.length,0);
  for(let frame=0;frame<64;frame++){
    if(frame>0)FX.updateExplosions(1/30);
    const before=e.t;
    const calls=draw(()=>true);
    assert.equal(calls.length,1);
    assert.deepEqual(calls[0].slice(1,5),[frame%8*320,Math.floor(frame/8)*320,320,320]);
    const big=draw(()=>true,1.5);
    assert(Math.abs(big[0][7]-calls[0][7]*1.5)<1e-4);
    assert.equal(e.t,before);
  }
  FX.updateExplosions(1/30);
  assert.equal(FX.explosions.length,0);
}
assert.equal(loads,2);
assert.equal(captures,0,'Destruction must never sample the building sprite');

g.setFog(true);
const hidden=g.addBuilding(1,'factory',16,17);
g.visible[0].fill(0);
g.destroyBuilding(hidden);
assert.equal(FX.explosions.length,0);
assert.equal(OUGroundMarks.stats().scorches,kinds.length);
// The center stays hidden. The explosion survives destruction of the factory
// and can still be seen from any exposed corner, never from outside its base.
const partial=g.addBuilding(1,'factory',16,17);
const tile=(x,y)=>Math.floor(y/g.TILE)*g.MAP_W+Math.floor(x/g.TILE);
const sight=(x,y)=>g.visible[0][tile(x,y)];
g.visible[0][partial.ty*g.MAP_W+partial.tx]=1;
assert(!sight(partial.x,partial.y));
g.destroyBuilding(partial);
assert.equal(FX.explosions.length,1);
assert.equal(draw(sight).length,1);
g.visible[0].fill(0);
g.visible[0][partial.ty*g.MAP_W+partial.tx-1]=1;
assert.equal(draw(sight).length,0);
g.visible[0][(partial.ty+partial.th-1)*g.MAP_W+partial.tx+partial.tw-1]=1;
assert.equal(draw(sight).length,1);
FX.updateExplosions(3);
g.setFog(false);
globalThis.OUTank3D=undefined;
g.destroyBuilding(g.addBuilding(0,'repair',11,16));
g.state.t+=1/60;
g.sim.tickSim(1/60);
assert(FX.explosions[0].t>0);
assert.equal(draw(()=>true).length,1);
for(let i=0;i<15;i++)FX.addBuildingExplosion({x:125,y:150,tw:3,th:3});
assert.equal(draw(()=>true).length,16);
assert.equal(loads,2);
FX.updateExplosions(4);
const count=OUGroundMarks.stats().scorches;
const units=['tank','ifv','harvester','mcv'].map((kind,i)=>g.addUnit(0,kind,g.TILE*(9+i),g.TILE*14));
for(const u of units){
  g.applyDamage(u,1e5,null,1);
  g.applyDamage(u,1e5,null,1);
  assert(!u.alive);
}
assert.equal(OUGroundMarks.stats().scorches,count+4);
assert.equal(FX.explosions.length,4);
assert(FX.explosions.every(e=>e.structure===false&&!e.parts&&e.ttl===1.2));
assert.equal(FX.debris.length+FX.exp1Fxs.length,0);
draw(()=>false);
assert.equal(images.length,0);
for(let i=0;i<36;i++){
  assert.equal(draw(()=>true).length,0,'vehicle used building sheet');
  const calls=images.filter(v=>v[0]===vehicle);
  assert.equal(calls.length,4);
  assert.deepEqual(calls[0].slice(1,5),[i%6*256,Math.floor(i/6)*256,256,256]);
  assert(calls[2][7]>calls[1][7]);
  FX.updateExplosions(1/30);
}
assert.equal(FX.explosions.length,0);
assert.equal(loads,2);
g.setFog(true);
g.visible[0].fill(0);
g.applyDamage(g.addUnit(1,'tank',15*g.TILE,16*g.TILE),1e5,null,0);
assert.equal(FX.explosions.length,0);
assert.equal(OUGroundMarks.stats().scorches,count+4);
console.log('STRUCTURE_FX_PASS',kinds.length,'buildings, four vehicles, two flipbooks, fog, timing, scorch marks');
