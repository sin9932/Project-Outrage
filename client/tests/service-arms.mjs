// Node 24. Read real GLBs, compose the instance pages, check the rig and picking.
// No GPU. The stand-in for WebGLRenderer only checks submitted scene matrices.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
const base=new URL('../',import.meta.url);
const three=new URL('vendor/three/three.module.js',base).href;
let total=0;
class NullRenderer {
  domElement={width:1,height:1,addEventListener(){}};
  shadowMap={};compile(){}compileAsync(){}
  capabilities={maxTextureSize:2048,getMaxAnisotropy:()=>1};info={render:{calls:0}};
  setPixelRatio(){}setClearColor(){}setScissorTest(){}setViewport(){}clear(){}
  setSize(width,height){Object.assign(this.domElement,{width,height});}
  render(scene){
    scene.traverseVisible(o=>{
      if(!o.isInstancedMesh)return;
      assert(o.count>0&&o.count<=o.instanceMatrix.count);
      assert(o.instanceMatrix.array.subarray(0,16*o.count).every(Number.isFinite));
      total+=o.count;
    });
  }
}
globalThis.NullRenderer=NullRenderer;
registerHooks({
  resolve(specifier,context,next){
    if(specifier.endsWith('/HDRLoader.js')){
      return {url:'data:text/javascript,export class HDRLoader { async loadAsync(){return {dispose(){}}} }',shortCircuit:true};
    }
    if(specifier==='three')return {url:three,shortCircuit:true};
    return next(specifier,context);
  },
  load(url,context,next){
    if(url===new URL('js/tank3d.js',base).href){
      return {format:'module',shortCircuit:true,source:fs.readFileSync(new URL(url),'utf8')
        .replace('new THREE.WebGLRenderer(','new globalThis.NullRenderer(')};
    }
    return next(url,context);
  }
});
// Tests inspect model data, not decoded texture pixels.
const fetchBytes=globalThis.fetch;
globalThis.Worker=class {
  postMessage({id}){this.onmessage({data:{id,image:{width:1024,height:1024}}});}
};
Object.assign(globalThis,{createImageBitmap:async blob=>({width:1,height:1,close(){}}),self:globalThis,window:globalThis,location:{search:''},
  fetch:async url=>String(url?.url||url).startsWith("blob:")?fetchBytes(url):new Response(fs.readFileSync(new URL(url))),
  document:{createElement:()=>({getContext(){return {canvas:this,beginPath(){},rect(){},clip(){},moveTo(){},lineTo(){},stroke(){},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},putImageData(){},createRadialGradient(){return {addColorStop(){}};},fillRect(){},clearRect(){},drawImage(){},save(){},restore(){}};}})}});
for(const script of ['tank_config','ifv_config','rocket','tank_motion','sentry','harvester','factory','tech','mcv','hq_assembly','hq_work','service_depot']){
  await import(new URL('js/'+script+'.js',base));
}
const {GLTFLoader}=await import(new URL('vendor/three/addons/loaders/GLTFLoader.js',base));
GLTFLoader.prototype.loadAsync=async function(url){
  const f=fs.readFileSync(fileURLToPath(url));
  return this.parseAsync(f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength),'');
};
const T=await import('three');
T.TextureLoader.prototype.loadAsync=async()=>new T.Texture();
T.PMREMGenerator.prototype.compileEquirectangularShader=()=>{};
T.PMREMGenerator.prototype.fromEquirectangular=()=>({texture:new T.Texture()});
const {createServiceArms,sampleArm}=await import(new URL('js/depot_arms.js',base));
const rig=createServiceArms();
const mod=await import(new URL('js/tank3d.js',base));
assert(await mod.ready);assert(OUTank3D.mcvReady&&!OUTank3D.assetError);
// Exercise the renderer contract using the same module URL as the game.
const spriteImport=fs.readFileSync(new URL('js/tank3d.js',base),'utf8')
  .match(/from '(\.\/prerendered_sprites\.js[^']*)'/)[1];
const art=await import(new URL(spriteImport,new URL('js/',base)));
await art.spriteReady;
assert.equal(art.spriteStats.industryVersion,29);
assert.equal(art.spriteStats.error,null);
const sample=(u,t=7,power=1)=>{
  const slot=art.chooseSprite(u,t,1,'#1c8ae3',power,OUTech.industrialProgress);
  assert(slot?.color&&slot?.shadow);
  assert.equal(slot.shadow.res,slot.color.res);
  return slot.color;
};
for(const kind of ['hq','repair']){
  const u={kind,alive:true,id:kind,team:0,_placedAt:1,hp:100,hpMax:100};
  assert(art.burningArt(kind));
  assert.equal(sample(u).sequence,kind+'-idle');
  assert.equal(sample(u,7,0).sequence,kind+'-offline');
  u.hp=50;
  assert.equal(sample(u).sequence,kind+'-damaged');
  assert(sample(u).patches.length>0);
  assert.equal(sample(u,7,0).sequence,kind+'-damagedOffline');
  if(kind==='hq'){
    u._mcvPhase='deploy';u._mcvT0=1;
    assert.equal(sample(u,1.34).sequence,'hq-damagedBuild');
    u.hp=100;
    const middle=sample(u,1.4);
    u._mcvPhase='pack';
    assert.equal(sample(u,1.4).index,middle.index);
    u._mcvPhase=null;u._hqWork={started:6};
    assert.equal(sample(u).sequence,'hq-work');
    OUMCV.beginSell(u,7);
    assert.equal(sample(u,7.92).sequence,'hq-sellTail');
  }else{
    assert.equal(sample(u,1.4).sequence,'repair-damagedBuild');
    u.hp=100;
    assert.equal(sample(u,1.4).sequence,'repair-build');
  }
}
const p={x:490,y:312},ctx={canvas:{height:768,width:1440},drawImage(){},save(){},restore(){},translate(){},scale(){},
  createRadialGradient(){return {addColorStop(){}};},fillRect(){},beginPath(){},rect(){},clip(){},moveTo(){},lineTo(){},stroke(){}};
const view={ctx,project:()=>p,zoom:1,color:()=> '#1c8ae3'};
let id=1000;
// Compare the actual mounted mesh with the simulation hand-off, and validate
// flight transforms through the full vertical arc as well as every azimuth.
const {createLongbow,poseLongbow}=await import(new URL('js/rocket_art.js',base));
const truck=createLongbow(),flying=createLongbow(true);
for(let i=0;i<16;i++){
  const bodyYaw=i*Math.PI/8,angle=(i/15-.5)*Math.PI;
  const u={kind:'launcher',id:++id,team:0,alive:true,x:0,y:0,bodyYaw,turretYaw:bodyYaw,hp:185,hpMax:185,rack:1};
  poseLongbow(truck,u);
  const pos=truck.rocket.getWorldPosition(new T.Vector3()).multiplyScalar(OURocket.scale);
  const w=OURocket.origin(u);
  assert(pos.distanceTo(new T.Vector3(w.x,w.z,w.y))<1e-5);
  const b={kind:'rocketFlight',id:'flight-'+id+'-1',team:0,alive:true,x:0,y:0,z:120,
    nx:Math.cos(bodyYaw)*Math.cos(angle),ny:Math.sin(bodyYaw)*Math.cos(angle),nz:Math.sin(angle)};
  poseLongbow(flying,b);
  const heading=new T.Vector3(0,0,1).applyQuaternion(flying.model.quaternion);
  assert(heading.distanceTo(new T.Vector3(b.nx,b.nz,b.ny))<1e-6);
  u.emptyRack=true;
  poseLongbow(truck,u);
  assert(!truck.rocket.visible);
  total=0;
  OUTank3D.beginFrame([u,b],7+i/60,view);
  assert(total>0);
  assert(OUTank3D.draw(ctx,u,p,1,'#1c8ae3',7));
  assert(OUTank3D.draw(ctx,b,p,1,'#1c8ae3',7));
  assert.equal(p.y,312);
}
console.log('Longbow hand-off, 3D orientation, empty rack and aerial instancing passed');
for(const kind of Object.keys(OUService.tracks)){
  const u={id:++id,kind,x:0,y:0,alive:true,team:0,hp:40,hpMax:100,bodyYaw:Math.PI/2,turretYaw:0,_serviceLock:true,carry:0,carryMax:1000};
  const b={kind:'repair',id:++id,x:0,y:0,w:300,h:300,hp:100,hpMax:100,team:0,_placedAt:1,alive:true,bay:{kind,uid:u.id,active:true,phase:'work',open:1,scan:0}};
  for(let i=0;i<=56;i++){
    b.bay.scan=i/12;
    b.bay.open=Math.min(1,i/12,(56-i)/12);
    rig.pose(b);
    for(const side of [-1,1]){
      const m=rig.hull.getObjectByName((side===1?'Near':'Far')+'_Torch');
      const a=m.localToWorld(new T.Vector3(1.16,0,0));
      const d=new T.Vector3(...sampleArm(b,side).point);
      assert(a.distanceTo(d)<1e-6,'arc and tip must coincide');
    }
    if(i%14)continue;
    total=0;
    const old=JSON.stringify([b,u]);
    OUTank3D.beginFrame([u,b],6+i/12,view);
    assert(total>10&&OUTank3D.pages===1,'vehicle and tools share depth');
    OUTank3D.drawGroundShadows(ctx,[b,u],view.project,6);
    assert(OUTank3D.draw(ctx,u,p,1,'#1c8ae3',6));
    assert(OUTank3D.draw(ctx,b,p,1,'#1c8ae3',6));
    assert(OUTank3D.hitTest(u,{x:p.x,y:p.y-16},p,1,6));
    assert.equal(JSON.stringify([b,u]),old);
  }
  console.log(kind,'rig, tip projection, instancing and read-only poses passed');
}

// A rear crossing is drawn before the building by the game's depth sort.
// Exercise this path, regular floor-first drawing, culling and reuse.
const {DepotLayers,TOOLS}=await import(new URL('js/depot_layers.js',base));
const layers=new DepotLayers();
const deck={kind:'repair',id:55,team:0,x:0,y:0,w:330,h:330,alive:true,_placedAt:1};
const car={kind:'tank',id:56,team:0,x:0,y:-110,alive:true};
const frame=(visible,time=7)=>{
  layers.reset();
  return layers.plan(visible,time,view.project);
};
assert.equal(frame([deck],1.1).length,1);
assert.equal(frame([{...deck,_industrialSelling:true}]).length,1);
assert.equal(frame([{...deck,_collapseAt:5}]).length,1);
const cells=new Map([[deck.id,'existing floor'],[TOOLS+'-'+deck.id,'tools']]);
const order=[];
const draw=u=>layers.draw(ctx,u,1,cells,(_,slot)=>order.push(slot));
for(const list of [[deck,car],[car,deck]]){
  order.length=0;
  assert.equal(frame(list).length,3);
  assert.equal(layers.shadows(list).length,3);
  for(const u of list)assert.equal(draw(u),u===deck);
  assert.deepEqual(order,['existing floor','tools']);
}
order.length=0;
frame([deck,car]);
assert.deepEqual(layers.shadows([car]),[car]);
assert(!draw(car));assert.deepEqual(order,[],'never reveal a hidden floor');
car.y=0;car._serviceLock=true;
deck.bay={uid:car.id,phase:'work',kind:car.kind,open:1,lift:1,active:true,scan:2};
assert.equal(frame([deck,car]).length,2);
assert(layers.lift(car)>0);
assert.deepEqual(layers.shadows([deck]),[deck]);
assert(draw(deck));assert.deepEqual(order,['existing floor'],'no hidden customer or sparks');
let arcs=0;
ctx.createRadialGradient=()=>{arcs++;return {addColorStop(){}};};
for(const phase of ['work','hold','fold']){
  deck.bay.phase=phase;
  if(phase==='fold'){deck.bay.uid=null;car.alive=false;}
  const visible=car.alive?[car,deck]:[deck];
  frame(visible);layers.shadows(visible);arcs=0;draw(deck);
  assert.equal(arcs,phase==='work'?2:0);
}
assert.equal(layers.lift(car),0);
assert.equal(frame([]).length,0);
assert(!draw(deck));
console.log('Crossing order, construction, sale, fog, lift, weld and idle reset passed');
