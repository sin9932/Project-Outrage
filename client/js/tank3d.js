import {infantryHit} from './infantry_atlas.js?v=sp3';
import {growInstanceCapacity} from './instanced_capacity.js?v=construction1';
import {uploadInstances} from './instance_upload.js?v=1';
import {drawFilteredSprite} from './sprite_resample_cache.js?v=ff1';
import {VehicleSpriteCache} from './vehicle_sprite_cache.js?v=ff1';
import {growCanvas} from './canvas_surface.js?v=1';
import {CellBounds} from './cell_bounds.js?v=1';
import {shareWheelMeshes,shadowParts,partVisible} from './vehicle_batches.js?v=1';
import {updateSkinnedGeometry} from './skinned_geometry.js?v=27';
import {RIFLE_GRIPS} from './rifleman_motion.js?v=22';
import {poseInfantry,INFANTRY_ART} from './infantry_art.js?v=22';
import {hasSpecialist,chooseSprite,infantryEffect,pruneSpritePoses,drawSpriteSlot,spriteStats,spriteReady,prepareSprites,burningArt,expectConstruction} from './prerendered_sprites.js?v=run1-ff1-sp3-hud1-yard29';
import {installBattleWear} from './battle_wear.js?v=13';
import {prepareBuildingMechanics,poseBuildingMechanics,hasMovingMechanics,mechanicsDiagnostics,generationLightPower} from './building_mechanics.js?v=13-hud1';
import {prepareBuildingDamage,resetBuildingDamage,applyBuildingDamage,isBuildingDamaged,damagedLightPower,damageDiagnostics} from './building_damage.js?v=13-hud1';
import {prepareCraneClearance,applyCraneClearance,resetCraneClearance,craneClearanceBounds} from './crane_clearance.js?v=12';
import * as THREE from 'three';
import {createServiceArms} from './depot_arms.js';
import {DepotLayers,TOOLS} from './depot_layers.js';
import {createArchitectureShadowLight,prepareArchitectureShadows,configureArchitectureShadowMesh,disposeArchitectureShadowMesh} from './architecture_shadows.js?v=11';
import {initializeArchitecturalOcclusion,applyArchitecturalOcclusion,architecturalOcclusionDiagnostics} from './architectural_occlusion.js?v=11';
import {BakedDestruction,DESTRUCTION_KINDS,installBakedCollapseShader,collapseFrame,collapseSettled,collapseOpacity} from './baked_destruction.js?v=11';
import {captureDestructionSource,exportDestructionSource} from './destruction_source.js?v=11';
import { GroundShadows } from './ground_shadows.js?v=run1-ff1-sp3-hud1-yard29';
import { createEngineer, poseEngineer, ENGINEER_ART } from './engineer_art.js?v=22';
import {createLongbow,poseLongbow} from './rocket_art.js?v=1';
import { createIFV, IFV_ART } from './ifv_art.js?v=10';
import { applyIndustrialFinish,initializeIndustrialMaterials,restoreIndustrialEnvironment,prepareIndustrialGeometry,industrialMaterialStats,stampIndustrialCoordinates } from './industrial_finish.js?v=13';
import { createPowerPlant } from './power_art.js?v=13';
import { addArchitecturalDetail } from './architectural_detail.js?v=13';
import { INDUSTRIAL_KINDS,createBuildingArt,poseBuildingArt,constructionProgress,addFactoryLighting,addYardLighting } from './building_art.js?v=17';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from '../vendor/three/addons/utils/BufferGeometryUtils.js';

// Fixed isometric renderer: baked building/engineer frames share depth composition
// with live geometry for vehicles and aimed turrets. Factory dispatch is baked.
const api = window.OUTank3D = { status: 'loading', draws: 0, error: null,prepareSprites,drawFilteredSprite };
// Sprite sheets do not require a WebGL context. Keep the building and vehicle
// readiness flags independent from the infantry palette/page cache.
function hasInfantryAtlas(){
 return spriteStats.infantryVersion===4&&!!window.OUInfantryMotion?.spriteAt;
}
Object.defineProperty(api,'infantryReady',{get:()=>hasInfantryAtlas()||
 (api.status==='ready'&&assets.has('infantry'))});
const enabled = new URLSearchParams(location.search).get('tank3d') !== '0';
if(new URLSearchParams(location.search).has('bake'))api.exportDestructionSource=exportDestructionSource;
let config = window.OUTankConfig;
const span = config.renderSpan;
let renderer, scene, camera, model, hull, turret, barrel, barrelRest;
let wheels = [], materials = [], currentColor = null, extraParts=[];
const assets=new Map();
const poseByUnit = new Map();
const frameSlots = new Map();
const framePages = [];
const groundShadows=new GroundShadows();
api.hasSpecialist=hasSpecialist;
const atlasSoldier=u=>u.kind==='infantry'?hasInfantryAtlas():hasSpecialist(u.kind);
const isLegacySoldier=u=>(u.kind==='sniper'||u.kind==='infantry')&&!atlasSoldier(u);
const depots=new DepotLayers();
const destruction=new BakedDestruction(()=>renderer?.info.memory);
let detailMeshes=[], crowdMeshes=[];
let lightPower=()=>1;
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const v = new THREE.Vector3();

function pose(u,time){
 if(u.kind===TOOLS){assets.get(TOOLS).pose(u.depot);return;}
 resetBuildingDamage(model);
 resetCraneClearance(model);
 poseIntact(u,time);
 applyBuildingDamage(model,u,time);
 poseBuildingMechanics(model,u,time,lightPower(u));
 model.updateMatrixWorld(true);
}
function poseIntact(u, time) {
  if(u._collapseAt!=null){model.updateMatrixWorld(true);return;}
  if(u.kind==='infantry'){poseInfantry(assets.get('infantry'),u,time,poseByUnit,window.OUTankMotion);return;}
  if(u.kind==='engineer'){poseEngineer(assets.get('engineer'),u,time,poseByUnit,window.OUTankMotion);return;}
  if(u.kind==='mcv'||u.kind==='hq'){
    const a=assets.get(u.kind),M=window.OUMCV;
    const work=u.kind==='hq'&&!isBuildingDamaged(u)?window.OUHQWork.progress(u,time):null;
    a.buildAction.enabled=work==null;a.workAction.enabled=work!=null;
    a.buildAction.time=(u._bakeProgress??M.progress(u,time))*a.buildClip.duration;
    if(work!=null)a.workAction.time=work*a.workClip.duration;
    a.buildMixer.update(0);
    applyCraneClearance(model,u._bakeProgress??M.progress(u,time));
    a.workLights.visible=u.kind==='hq'&&M.progress(u,time)>.92;
    hull.scale.setScalar(u._bakeProgress!=null?M.mobileScale+(M.modelScale-M.mobileScale)*(u._bakeProgress*u._bakeProgress*(3-2*u._bakeProgress)):M.visualScale(u,time));
    model.rotation.set(0,u.kind==='mcv'?Math.PI/2-window.OUTankMotion.readPose(u).bodyYaw:0,0);
    model.position.y=u._mcvSelling?-Math.max(0,time-u._mcvSellT0-M.seconds)*20:0;
    if(u.kind==='mcv')animateWheels(u,time,window.OUTankMotion.readPose(u).bodyYaw);
    model.updateMatrixWorld(true);return;
  }
  if(INDUSTRIAL_KINDS.includes(u.kind)){poseBuildingArt(assets.get(u.kind),u,time);return;}
  if(u.kind==='factory'){
    const F=window.OUFactory,a=assets.get('factory');
    const progress=u._bakeProgress??F.progress(u,u._factoryDeath??time);
    a.buildAction.time=progress*a.buildClip.duration;a.buildMixer.update(0);
    model.rotation.set(0,F.modelYaw,0);hull.scale.setScalar(1);
    // Use the same construction clock for authored frames and live poses.
    // Install the entrance fixtures only after the shell has risen.
    const lightPhase=Math.max(0,Math.min(1,(progress-.88)/.12));
    a.workLights.visible=lightPhase>0;
    a.workLights.position.y=-4*(1-lightPhase*lightPhase*(3-2*lightPhase));
    const roof=F.roof(u,u._factoryDeath??time)*1.22;
    model.getObjectByName('RoofL').rotation[F.roofAxis]=roof;model.getObjectByName('RoofR').rotation[F.roofAxis]=-roof;
    model.getObjectByName('Door').scale.y=1-.98*F.door(u,u._factoryDeath??time);
    if(u._factoryDeath!=null){const d=Math.max(0,(time-u._factoryDeath)/F.deathSeconds);hull.scale.y=Math.max(.02,1-d);}
    model.updateMatrixWorld(true);return;
  }
  if(u.kind==='turret'){
    const C=window.OUSentry,death=u._sentryDeath!=null?Math.max(0,(time-u._sentryDeath)/C.deathSeconds):0;
    const asset=assets.get('turret'),progress=u._bakeProgress??C.progress(u,u._sentryDeath??time);
    asset.buildAction.time=progress*asset.buildClip.duration;
    asset.buildMixer.update(0);
    model.rotation.set(0,Math.PI/2,0);hull.scale.setScalar(1);
    turret.scale.setScalar(1);turret.rotation.set(death*1.1,-(u.turretYaw||0),death*.6);
    turret.position.y=.66-death*.6;
    const age=time-(u.lastShotAt??-999);
    barrel.rotation.z=age>=0&&age<.4?age*35:0;
    if(death){hull.scale.multiplyScalar(Math.max(.01,1-death*.25));turret.scale.multiplyScalar(Math.max(.01,1-death));}
    model.updateMatrixWorld(true);return;
  }

  if(u.kind==='launcher'||u.kind==='rocketFlight'){
    poseLongbow(assets.get(u.kind),u);
    if(u.kind==='launcher')animateWheels(u,time,window.OUTankMotion.readPose(u).bodyYaw);
    return;
  }
  if(u.kind==='ifv'){
    const mode=u.passKind||null,heads=assets.get('ifv').weaponModes;
    heads.missile.visible=!mode;heads.occupied.visible=mode==='infantry'||mode==='sniper';heads.repair.visible=mode==='engineer';
    barrel.visible=heads.occupied.visible;barrel.scale.z=mode==='sniper'?1.6:1;
  }
  hull.scale.setScalar(config.modelScale||1);
  const m = window.OUTankMotion;
  const {bodyYaw,turretYaw} = m.readPose(u);
  model.rotation.y = Math.PI / 2 - bodyYaw;
  if(turret){turret.rotation.y=bodyYaw-turretYaw;barrel.position.copy(barrelRest);barrel.position.z-=m.recoil(u,time);}
  if(u.kind==='harvester'){
    const d=u.harvesterDock,gate=model.getObjectByName('Tailgate'),cargo=model.getObjectByName('Cargo');
    gate.rotation.x=d?.phase==='unload'?-1.8*Math.min(1,(time-d.started)/.4):d?.phase==='close'?-1.8*Math.max(0,1-(time-d.started)/.4):0;
    cargo.visible=u.carry>0;cargo.scale.y=Math.max(.05,Math.min(1,u.carry/Math.max(1,u.carryMax)));
    model.getObjectByName('Rotor').rotation.x=(u.harvestUntil||0)>time&&window.OUHarvester.canHarvest(u)?time*9:0;
  }
  animateWheels(u,time,bodyYaw);
}

function sampleWheelAngle(u,time,bodyYaw,wheelConfig=config){
  let rec = poseByUnit.get(u.id);
  if (!rec || rec.unit !== u) rec = { unit:u, x:u.x, y:u.y, wheel:0, seen:time };
  const dx = u.x - rec.x, dy = u.y - rec.y;
  const forward = dx * Math.cos(bodyYaw) + dy * Math.sin(bodyYaw);
  if (Math.hypot(dx,dy) < 200) rec.wheel += forward / (window.OUTankMotion.SCALE * wheelConfig.wheelRadius * (wheelConfig.modelScale||1));
  if(u._factoryDistance!=null)rec.wheel=u._factoryDistance/(window.OUTankMotion.SCALE*wheelConfig.wheelRadius*(wheelConfig.modelScale||1));
  rec.x = u.x; rec.y = u.y; rec.seen = time;
  poseByUnit.set(u.id,rec);
  return rec.wheel;
}
function animateWheels(u,time,bodyYaw){
  const angle=sampleWheelAngle(u,time,bodyYaw);
  for (const w of wheels) w.rotation.x = angle;
}

function teamColor(color) {
  if (color === currentColor) return;
  currentColor = color;
  const tint = new THREE.Color(color);
  for (const mat of materials) {
    mat.color.copy(tint);
    if (mat.name.includes('recessed')) mat.color.multiplyScalar(.45);
    if (mat.emissive) mat.emissive.copy(tint).multiplyScalar(.05);
  }
}

// Merge rigid decorations by material inside each articulated part. Moving
// pivots and wheel nodes remain intact; geometry is baked into its own parent.
function mergeCompatible(geometries){
  // Extruded architecture is non-indexed; imported and primitive parts may
  // be indexed. Normalize this layout before merging their common attributes.
  if(geometries.some(g=>g.index)&&geometries.some(g=>!g.index))for(let i=0;i<geometries.length;i++){
    if(!geometries[i].index)continue;const original=geometries[i];geometries[i]=original.toNonIndexed();original.dispose();
  }
  // Procedural GLBs have optional UV/tangent attributes; retain the common contract.
  const names=new Set(geometries.flatMap(g=>Object.keys(g.attributes)));
  for(const name of names)if(!geometries.every(g=>g.hasAttribute(name)))for(const g of geometries)g.deleteAttribute(name);
  return mergeGeometries(geometries,false);
}
function mergeRigidParts(kind) {
  addArchitecturalDetail(kind,hull);
  applyArchitecturalOcclusion(kind,model);
  if(DESTRUCTION_KINDS.includes(kind)){
    const yaw=model.rotation.y;
    if(kind==='turret')model.rotation.y=Math.PI/2;
    model.updateMatrixWorld(true);stampIndustrialCoordinates(model);
    model.rotation.y=yaw;model.updateMatrixWorld(true);
  }
  captureDestructionSource(kind,model);
  prepareBuildingMechanics(kind,model,extraParts);
  prepareBuildingDamage(kind,model,extraParts);
  model.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])applyIndustrialFinish(m);});
  model.updateMatrixWorld(true);
  const parts=new Set([hull,turret,barrel,...wheels,...extraParts].filter(Boolean));
  for(const root of parts){
    const groups=new Map(),inverse=root.matrixWorld.clone().invert();
    function visit(o){
      if(o!==root&&parts.has(o))return;
      if(o!==root&&o.isMesh&&!Array.isArray(o.material)){
        const list=groups.get(o.material)||[];list.push(o);groups.set(o.material,list);
      }
      for(const c of o.children)visit(c);
    }
    visit(root);
    for(const [material,meshes] of groups){
      if(meshes.length<2)continue;
      const geometries=meshes.map(m=>m.geometry.clone().applyMatrix4(inverse.clone().multiply(m.matrixWorld)));
      const merged=mergeCompatible(geometries);
      for(const g of geometries)g.dispose();
      if(!merged)continue;
      const mesh=new THREE.Mesh(merged,material);mesh.name=root.name+'_batch_'+material.name;
      root.add(mesh);
      for(const old of meshes)old.removeFromParent();
    }
  }
}

// At army scale, combine static metal/rubber materials into vertex colors.
// Keep articulated pivots and separate live team-color materials. This reduces
// draw calls without replacing geometry with sprites or changing hit geometry.
function buildCrowdDetail() {
  const parts=new Set([hull,turret,barrel,...wheels,...extraParts].filter(Boolean));
  const plain=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.7});
  applyIndustrialFinish(plain);
  for(const root of parts){
    const groups=new Map(), inverse=root.matrixWorld.clone().invert();
    function visit(o){
      if(o!==root&&parts.has(o))return;
      if(o!==root&&o.isMesh&&!Array.isArray(o.material)){
        // Keep mapped albedo when batching weathered factory parts.
        const key=(o.material.userData.organic||o.material.userData.industrialSurface||o.material.map||o.material.aoMap||o.material.emissiveIntensity>1||/TeamColor|Lamp|Light/.test(o.material.name))?o.material:plain;
        const list=groups.get(key)||[];list.push(o);groups.set(key,list);
      }
      for(const c of o.children)visit(c);
    }
    visit(root);
    for(const [material,meshes] of groups){
      if(meshes.length<2)continue;
      const geometries=meshes.map(m=>{
        const g=m.geometry.clone().applyMatrix4(inverse.clone().multiply(m.matrixWorld));
        if(material===plain){
          const values=new Float32Array(g.attributes.position.count*3),c=m.material.color;
          for(let i=0;i<values.length;i+=3){const ao=g.attributes.color;const j=i/3;values[i]=c.r*(ao?ao.getX(j):1);values[i+1]=c.g*(ao?ao.getY(j):1);values[i+2]=c.b*(ao?ao.getZ(j):1);}
          g.setAttribute('color',new THREE.BufferAttribute(values,3));
        }
        return g;
      });
      const geometry=mergeCompatible(geometries);
      for(const g of geometries)g.dispose();
      if(!geometry)continue;
      const m=new THREE.Mesh(geometry,material);m.visible=false;root.add(m);
      crowdMeshes.push(m);detailMeshes.push(...meshes);
    }
  }
}

function remember(kind){if(kind!=='infantry')model.traverse(o=>{if(o.isMesh)o.geometry=prepareIndustrialGeometry(o.geometry);});
 const asset={config,model,hull,turret,barrel,barrelRest,wheels,materials,detailMeshes,crowdMeshes,extraParts};
 // Vehicles only: their parts move as rigid bodies and keep their materials.
 if(['tank','ifv','harvester','launcher'].includes(kind)){shareWheelMeshes(wheels);asset.shadowParts=shadowParts(model,[hull,turret,barrel,...wheels,...extraParts].filter(Boolean));}
 assets.set(kind,asset);}
function selectAsset(kind){
 const a=assets.get(kind);if(!a)return false;
 if(model===a.model)return true;
 ({config,model,hull,turret,barrel,barrelRest,wheels,materials,detailMeshes,crowdMeshes,extraParts}=a);
 for(const [k,v] of assets)v.model.visible=k===kind;
 currentColor=null;return true;
}

export const ready = (async () => {
  if (!enabled) { api.status='disabled'; return false; }
  try {
    renderer = new THREE.WebGLRenderer({alpha:true, antialias:true, powerPreference:'high-performance'});
    renderer.setPixelRatio(1);
    renderer.setClearColor(0,0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.domElement.addEventListener('webglcontextlost', event => {
      event.preventDefault(); api.status='lost'; window.OUHQAssembly?.clear();
    });
    renderer.domElement.addEventListener('webglcontextrestored', async () => {
      api.status='restoring';
      try{
        await restoreIndustrialEnvironment(renderer,scene);
        if(batchScene){batchScene.environment=scene.environment;batchScene.environmentIntensity=scene.environmentIntensity;batchScene.environmentRotation.copy(scene.environmentRotation);}
        window.OUHQAssembly?.clear();
        if(architectureShadowKey)architectureShadowKey.shadow.needsUpdate=true;
        renderer.shadowMap.needsUpdate=true;api.status='ready';
      }catch(error){api.status='error';api.error='Environment restoration failed: '+error;console.error('[tank3d context]',error);}
    });
    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-span/2,span/2,span/2,-span/2,.1,100);
    camera.position.set(10,Math.sqrt(200/3),10); // 30 degrees, 2:1 ground projection
    camera.lookAt(0,0,0);
    scene.add(new THREE.HemisphereLight(0xf0f0f0,0x686868,.45));
    const key = new THREE.DirectionalLight(0xffffff,2.3);
    key.position.set(-4,8,3); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff,.25);
    fill.position.set(5,3,-4); scene.add(fill);
    await initializeIndustrialMaterials(renderer,scene);api.materialStats=()=>({...industrialMaterialStats});api.materialDiagnostics=api.materialStats;
    await initializeArchitecturalOcclusion();api.occlusionDiagnostics=architecturalOcclusionDiagnostics;
    const gltf = await new GLTFLoader().loadAsync(new URL(config.modelUrl,import.meta.url).href);
    model = gltf.scene;
    hull = model.getObjectByName('Hull'); turret = model.getObjectByName('Turret'); barrel = model.getObjectByName('Barrel');
    if (!hull || !turret || !barrel || !model.getObjectByName('Muzzle')) throw Error('Tank hierarchy is incomplete');
    model.updateMatrixWorld(true);
    const tip=model.getObjectByName('Muzzle').getWorldPosition(new THREE.Vector3());
    const pivot=turret.getWorldPosition(new THREE.Vector3());
    const c=config;
    if (Math.abs(pivot.z-c.turretForward)>.001 || Math.abs(tip.z-pivot.z-c.muzzleForward)>.001 || Math.abs(tip.y-c.muzzleHeight)>.001)
      throw Error('GLB attachment points do not match tank_config.js');
    barrelRest = barrel.position.clone();
    model.traverse(o => {
      if (/^Wheel_[LR]_\d$/.test(o.name)) wheels.push(o);
      if (!o.isMesh) return;
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        if (/TeamColor|Lamp/.test(mat.name) && !materials.includes(mat)) materials.push(mat);
      }
    });
    mergeRigidParts('tank');
    model.updateMatrixWorld(true);
    buildCrowdDetail();
    scene.add(model);
    // Ground silhouettes are rendered in a dedicated ground pass.
    remember('tank');
    api.status='preparing';
    api.asset = { animations:gltf.animations.map(a=>a.name), meshCount:0 };
    model.traverse(o=>{if(o.isMesh)api.asset.meshCount++;});
    const hg=await new GLTFLoader().loadAsync(new URL(window.OUHarvester.modelUrl,import.meta.url).href);
    config=window.OUHarvester;model=hg.scene;hull=model.getObjectByName('Hull');turret=null;barrel=null;barrelRest=null;
    wheels=[];materials=[];detailMeshes=[];crowdMeshes=[];
    extraParts=['Tailgate','Cargo','Rotor'].map(n=>model.getObjectByName(n));
    if(!hull||extraParts.some(p=>!p)||!model.getObjectByName('IntakeSocket')||!model.getObjectByName('DischargeSocket'))throw Error('Harvester hierarchy incomplete');
    model.updateMatrixWorld(true);
    for(const [node,key] of [['IntakeSocket','intake'],['DischargeSocket','discharge']]){
      const p=model.getObjectByName(node).getWorldPosition(new THREE.Vector3()),c=config[key];
      if(Math.abs(p.z-c.forward)>.001||Math.abs(p.y-c.height)>.001)throw Error('Harvester socket contract mismatch');
    }
    model.traverse(o=>{if(/^Wheel_[LR]_\d$/.test(o.name))wheels.push(o);if(o.isMesh)for(const mat of Array.isArray(o.material)?o.material:[o.material])if(/TeamColor|Lamp/.test(mat.name)&&!materials.includes(mat))materials.push(mat);});
    mergeRigidParts();model.updateMatrixWorld(true);buildCrowdDetail();scene.add(model);
    remember('harvester');selectAsset('tank');
    api.harvesterReady=true;
    const sg=await new GLTFLoader().loadAsync(new URL(window.OUSentry.modelUrl,import.meta.url).href);
    config=window.OUSentry;model=sg.scene;hull=model.getObjectByName('Hull');turret=model.getObjectByName('Turret');barrel=model.getObjectByName('Barrel');
    if(!hull||!turret||!barrel||!model.getObjectByName('Muzzle'))throw Error('Sentry hierarchy incomplete');
    const buildClip=sg.animations.find(a=>a.name==='Build');
    if(!buildClip)throw Error('Sentry Build clip missing: '+sg.animations.map(a=>a.name).join(','));
    const buildMixer=new THREE.AnimationMixer(model),buildAction=buildMixer.clipAction(buildClip);
    buildAction.setLoop(THREE.LoopOnce,1);buildAction.clampWhenFinished=true;buildAction.play();buildAction.paused=true;
    buildAction.time=buildClip.duration;buildMixer.update(0);
    model.updateMatrixWorld(true);const sentryTip=model.getObjectByName('Muzzle').getWorldPosition(new THREE.Vector3());
    if(Math.abs(sentryTip.z-config.muzzleForward)>.001||Math.abs(sentryTip.y-config.muzzleHeight)>.001)throw Error('Sentry muzzle contract mismatch');
    barrelRest=barrel.position.clone();wheels=[];materials=[];detailMeshes=[];crowdMeshes=[];
    extraParts=['Pedestal','HeadAssembly','AmmoRack','GunHinge','GunSlide',...Array.from({length:5},(_,i)=>'Leg_'+i)].map(n=>model.getObjectByName(n));
    if(extraParts.some(n=>!n))throw Error('Sentry assembly nodes missing');
    mergeRigidParts('turret');model.updateMatrixWorld(true);buildCrowdDetail();scene.add(model);remember('turret');Object.assign(assets.get('turret'),{buildClip,buildMixer,buildAction});selectAsset('tank');
    api.sentryReady=true;
    const fc=await fetch(new URL('../asset/model/factory/contract.json?v=3',import.meta.url)).then(r=>{if(!r.ok)throw Error('Factory contract unavailable');return r.json();});
    if(fc.revision!==3||fc.exitLocal[0]!==window.OUFactory.portalX||fc.roofAxis!==window.OUFactory.roofAxis||JSON.stringify(fc.footprint)!==JSON.stringify(window.OUFactory.footprint)||fc.modelYaw!==window.OUFactory.modelYaw||fc.exitHeading!==window.OUFactory.heading||fc.worldUnitsPerMetre!==window.OUFactory.scale)throw Error('Factory exit axis contract mismatch');
    const fg=await new GLTFLoader().loadAsync(new URL(window.OUFactory.modelUrl,import.meta.url).href);
    config=window.OUFactory;model=fg.scene;hull=model.getObjectByName('Hull');turret=null;barrel=null;barrelRest=null;
    wheels=[];materials=[];detailMeshes=[];crowdMeshes=[];
    extraParts=['Floor','Ramp','WallL','WallR','Rear','Front','RoofFrame','RoofL','RoofR','Door','Equipment'].map(n=>model.getObjectByName(n));
    if(!hull||extraParts.some(n=>!n))throw Error('Factory articulated hierarchy incomplete');
    const fClip=fg.animations.find(a=>a.name==='Build');if(!fClip)throw Error('Factory Build clip missing');
    const fm=new THREE.AnimationMixer(model),fa=fm.clipAction(fClip);fa.setLoop(THREE.LoopOnce,1);fa.clampWhenFinished=true;fa.play();fa.paused=true;fa.time=fClip.duration;fm.update(0);
    model.traverse(o=>{if(o.isMesh)for(const mat of Array.isArray(o.material)?o.material:[o.material])if(/TeamColor/.test(mat.name)&&!materials.includes(mat))materials.push(mat);});
    const factoryLights=addFactoryLighting(hull);extraParts.push(factoryLights);
    mergeRigidParts('factory');model.updateMatrixWorld(true);buildCrowdDetail();scene.add(model);remember('factory');Object.assign(assets.get('factory'),{buildClip:fClip,buildMixer:fm,buildAction:fa,workLights:factoryLights});
    // A complete vehicle replaces the old flat dispatch marker.
    config=IFV_ART;
    const ifv=createIFV();({model,hull,turret,barrel,wheels,materials}=ifv);
    barrelRest=barrel.position.clone();extraParts=Object.values(ifv.weaponModes);detailMeshes=[];crowdMeshes=[];
    mergeRigidParts('ifv');model.updateMatrixWorld(true);buildCrowdDetail();scene.add(model);remember('ifv');assets.get('ifv').weaponModes=ifv.weaponModes;
    for(const kind of ['launcher','rocketFlight']){
      const truck=createLongbow(kind==='rocketFlight');
      ({config,model,hull,turret,barrel,barrelRest,wheels,materials,extraParts}=truck);
      detailMeshes=[];crowdMeshes=[];
      mergeRigidParts(kind);model.updateMatrixWorld(true);buildCrowdDetail();
      scene.add(model);remember(kind);
      Object.assign(assets.get(kind),{bed:truck.bed,rocket:truck.rocket});
    }
    selectAsset('tank');api.factoryReady=true;
    const mg=await new GLTFLoader().loadAsync(new URL(window.OUMCV.modelUrl,import.meta.url).href);
    const contract=await fetch(new URL('../asset/model/mcv/contract.json?v=10',import.meta.url)).then(r=>{if(!r.ok)throw Error('MCV contract unavailable');return r.json();});
    if(contract.revision!==10||contract.runtimeSeconds!==window.OUMCV.seconds||contract.worldUnitsPerMetre!==window.OUMCV.scale||contract.packedRearMetres!==window.OUMCV.packedRearMetres||contract.modelScale!==window.OUMCV.modelScale||contract.mobileScale!==window.OUMCV.mobileScale||contract.up!=='+Y'||contract.heading!=='+Z')throw Error('MCV model dimensions/timing contract mismatch');
    const mc=mg.animations.find(c=>c.name==='Deploy');if(!mc||Math.abs(mc.duration-3)>.02||mc.tracks.some(t=>t.name.endsWith('.scale')))throw Error('Rigid MCV Deploy clip contract mismatch');
    const work=mg.animations.find(c=>c.name==='Work');
    if(contract.workClip!=='Work'||contract.workSeconds!==window.OUHQWork.seconds||!work||Math.abs(work.duration-contract.workSeconds)>.02||work.tracks.some(t=>t.name.endsWith('.scale')))throw Error('Rigid construction-yard Work clip contract mismatch');
    const deployTracks=new Set(mc.tracks.map(t=>t.name));
    if(work.tracks.length!==mc.tracks.length||work.tracks.some(t=>!deployTracks.has(t.name)))throw Error('Construction-yard Work pose coverage mismatch');
    for(const kind of ['mcv','hq']){
      config={...window.OUMCV,modelScale:kind==='hq'?window.OUMCV.modelScale:window.OUMCV.mobileScale,renderSpan:kind==='hq'?window.OUMCV.hqSpan:window.OUMCV.renderSpan};
      model=mg.scene.clone(true);hull=model.getObjectByName('Hull');turret=barrel=barrelRest=null;
      wheels=[];materials=[];extraParts=[];detailMeshes=[];crowdMeshes=[];
      hull?.scale.setScalar(config.modelScale);
      if(!hull||['Cab','Container_1','VaultPetal_0_0','PortalArch_0','CranePlatform','TowerSleeve','Mast_1','BoomHinge','BoomExtension','Workshop','ThermalFin_0','UtilityPlant_0','WorkGimbal','WorkCable_0','WorkCable_1','WorkCable_2','WorkCable_3','WorkGripper','WorkJaw_-1','WorkJaw_1','WorkContainer','WorkSupplyLid','WarehouseShutter_0','WarehouseShutter_1'].some(n=>!model.getObjectByName(n)))throw Error('Mechanical MCV hierarchy incomplete');
      const yardLights=addYardLighting(hull);
      model.traverse(o=>{if(!o.isMesh)extraParts.push(o);if(/^Wheel_[LR]_\d$/.test(o.name))wheels.push(o);if(o.isMesh)for(const mat of Array.isArray(o.material)?o.material:[o.material])if(/TeamColor/.test(mat.name)&&!materials.includes(mat))materials.push(mat);});
      const mx=new THREE.AnimationMixer(model),ac=mx.clipAction(mc);ac.setLoop(THREE.LoopOnce,1);ac.clampWhenFinished=true;ac.play();ac.paused=true;ac.time=kind==='hq'?mc.duration:0;mx.update(0);
      const wa=mx.clipAction(work);wa.setLoop(THREE.LoopOnce,1);wa.clampWhenFinished=true;wa.play();wa.paused=true;wa.enabled=false;
      if(kind==='mcv'){
        // Both forms share the complete yard's surface coordinates. Folding a
        // plate must carry its scratches and paint instead of re-projecting it.
        hull.scale.setScalar(window.OUMCV.modelScale);ac.time=mc.duration;mx.update(0);model.updateMatrixWorld(true);
        stampIndustrialCoordinates(model);
        hull.scale.setScalar(config.modelScale);ac.time=0;mx.update(0);model.updateMatrixWorld(true);
      }
      prepareCraneClearance(model);extraParts.push(model.getObjectByName('Crane clearance telescopic collar'));
      mergeRigidParts(kind);model.updateMatrixWorld(true);buildCrowdDetail();scene.add(model);remember(kind);Object.assign(assets.get(kind),{buildClip:mc,buildMixer:mx,buildAction:ac,workClip:work,workAction:wa,workLights:yardLights});
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    // Source-sprite silhouettes rebuilt as proper lit architecture.
    for(const kind of INDUSTRIAL_KINDS){
      const art=kind==='power'?createPowerPlant():createBuildingArt(kind);({config,model,hull,materials,extraParts}=art);
      turret=barrel=barrelRest=null;wheels=[];detailMeshes=[];crowdMeshes=[];
      mergeRigidParts(kind);model.updateMatrixWorld(true);buildCrowdDetail();scene.add(model);remember(kind);
      Object.assign(assets.get(kind),{base:art.base,body:art.body,azimuth:art.azimuth,rotor:art.rotor});
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    const tools=createServiceArms();
    ({model,hull,config,materials}=tools);
    turret=barrel=barrelRest=null;wheels=[];detailMeshes=[];crowdMeshes=[];extraParts=[];
    stampIndustrialCoordinates(model);scene.add(model);remember(TOOLS);
    assets.get(TOOLS).pose=tools.pose;
    api.industrialReady=true;
    config=ENGINEER_ART;
    const engineer=createEngineer();
    ({model,hull,materials}=engineer);
    turret=barrel=barrelRest=null;wheels=[];extraParts=engineer.extraParts;detailMeshes=[];crowdMeshes=[];
    mergeRigidParts();model.updateMatrixWorld(true);buildCrowdDetail();scene.add(model);remember('engineer');
    Object.assign(assets.get('engineer'),{legs:engineer.legs,arms:engineer.arms,rig:engineer.rig});
    await new Promise(resolve=>setTimeout(resolve,0));
    // Only live units need GPU programs. Buildings use offline rendered pages.
    // Compile surface and ground variants asynchronously instead of blocking
    // the UI with the first render of every building shader.
    const warmCanvas=document.createElement('canvas');warmCanvas.width=warmCanvas.height=768;
    const warmUnits=['tank','harvester','ifv','mcv','turret','launcher'].map((kind,i)=>({id:-10000-i,kind,alive:true,x:0,y:0,hp:100,hpMax:100,bodyYaw:0,turretYaw:0,_placedAt:-100,carry:0,carryMax:1,team:0}));
    // Prepare loaded cargo and IFV attachments before their first gameplay use.
    warmUnits.push({...warmUnits[1],id:-10010,carry:1},...['infantry','sniper','engineer'].map((passKind,i)=>({...warmUnits[2],id:-10011-i,passKind})));
    for(const crowd of [true,false]){
      for(const [kind,a] of assets){const low=crowd&&!DESTRUCTION_KINDS.includes(kind);for(const m of a.detailMeshes)m.visible=!low;for(const m of a.crowdMeshes)m.visible=low;}
      prepareBatchPage(1,1);
      for(const u of warmUnits)appendPose(u,10,0,0,64,new THREE.Color('#ffffff'),assets.get(u.kind).config.renderSpan);
      for(const shadows of [false,true]){
        prepareArchitectureShadows(renderer,architectureShadowKey,1,1,span,shadows);
        await renderer.compileAsync(batchScene,batchCamera);
      }
      renderer.shadowMap.enabled=false;
      await renderer.compileAsync(groundShadows.scene,batchCamera);
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    api.status='ready';api.warming=true;
    // Bind both existing detail modes as well as compiling their programs.
    for(const zoom of [.5,1])for(const u of warmUnits){
      api.warmFrame=true;api.beginFrame([u],10,{ctx:warmCanvas.getContext('2d'),project:()=>({x:384,y:384}),zoom,color:()=> '#ffffff'});api.warmFrame=false;
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    api.warming=false;
    frameSlots.clear();vehicleSprites.beginFrame();groundShadows.beginFrame();poseByUnit.clear();
    await spriteReady;
    selectAsset('tank');api.mcvReady=true;
    api.destructionReady=true; // Explosion-only destruction: no fracture assets are loaded.
    return true;
  } catch (error) {
    if(assets.has('tank')){selectAsset('tank');api.status='ready';api.assetError=String(error);console.error('[vehicle3d asset]',error);return true;}
    api.status='error'; api.error=String(error);
    console.error('[tank3d] Real-time renderer unavailable; using existing fallback.',error);
    return false;
  }
})();

// Pool one instanced draw per articulated geometry/material. Camera-plane offsets
// place live 3D poses into atlas cells, so a page requires one scene submission.
let batchScene,batchCamera,architectureShadowKey;
const skinSlots=new Map();
const batches=new Map(),offsetMatrix=new THREE.Matrix4(),instanceMatrix=new THREE.Matrix4();
const cameraRight=new THREE.Vector3(),cameraUp=new THREE.Vector3(),white=new THREE.Color(1,1,1);
function prepareBatchPage(cols,rows){
  skinSlots.clear();
  if(!batchScene){
    batchScene=new THREE.Scene();batchScene.environment=scene.environment;batchScene.environmentIntensity=scene.environmentIntensity;batchScene.environmentRotation.copy(scene.environmentRotation);batchCamera=camera.clone();
    for(const o of scene.children)if(o.isLight){if(o.isDirectionalLight&&!architectureShadowKey){architectureShadowKey=createArchitectureShadowLight(o);batchScene.add(architectureShadowKey,architectureShadowKey.target);}else batchScene.add(o.clone());}
    // Batch meshes stay at identity; instance buffers own their transforms.
    // Architecture light changes explicitly update their world matrix.
    batchScene.updateMatrixWorld(true);batchScene.matrixWorldAutoUpdate=false;
    camera.updateMatrixWorld(true);
    cameraRight.setFromMatrixColumn(camera.matrixWorld,0);cameraUp.setFromMatrixColumn(camera.matrixWorld,1);
  }
  batchCamera.left=-span*cols/2;batchCamera.right=span*cols/2;
  batchCamera.top=span*rows/2;batchCamera.bottom=-span*rows/2;batchCamera.updateProjectionMatrix();
  for(const b of batches.values()){b.mesh.count=0;b.mesh.visible=false;}
  groundShadows.beginPage();
}
const colorBounds=new CellBounds(),shadowBounds=new CellBounds();
function appendPose(u,time,cellX,cellY,capacity,tint,viewSpan=span,localOffset=null,measure=false){
  if(measure){colorBounds.reset();shadowBounds.reset();}
  selectAsset(u.kind);pose(u,time);
  offsetMatrix.makeTranslation(cameraRight.x*cellX+cameraUp.x*cellY,cameraRight.y*cellX+cameraUp.y*cellY,cameraRight.z*cellX+cameraUp.z*cellY);
  offsetMatrix.scale(new THREE.Vector3(span/viewSpan,span/viewSpan,span/viewSpan));
  if(localOffset)offsetMatrix.multiply(new THREE.Matrix4().makeTranslation(...localOffset));
  const posedSkeletons=new Set(),parts=assets.get(u.kind).shadowParts;
  const castShadow=(source,count)=>{
    const cast=groundShadows.append(source,offsetMatrix,count,collapseFrame(u,time));
    if(measure&&cast)shadowBounds.add(source.geometry,cast,cameraRight,cameraUp);
  };
  model.traverseVisible(src=>{
    if(!src.isMesh||Array.isArray(src.material))return;
    const slot=src.isSkinnedMesh?(skinSlots.get(src.uuid)||0):0;if(src.isSkinnedMesh)skinSlots.set(src.uuid,slot+1);const shared=src.userData.batch,batchKey=src.isSkinnedMesh?src.uuid+':skin:'+slot:shared?.key||src.uuid;
    const room=capacity*(shared?.uses||1);
    let b=batches.get(batchKey);
    if(b)growInstanceCapacity(b,room,{ground:'assemblyGroundOffset',fractureFrame:'collapseFrame',damage:'battleDamage'});
    if(!b){
      const team=/TeamColor/.test(src.material.name),mat=src.material.clone();
      // Material.clone does not copy shader callbacks. Reinstall on atlas copies.
      delete mat.userData.industrialFinish;applyIndustrialFinish(mat);
      if(mat.userData.collapseKind)installBakedCollapseShader(mat,mat.userData.collapseKind);
      if(team){mat.color.set(0xffffff);if(mat.emissive)mat.emissive.set(0);}
      const luminaire=/Light|Lamp|glow|emissive/i.test(src.material.name)||src.material.emissiveIntensity>1;
      if(luminaire&&mat.isMeshStandardMaterial){
        const prior=mat.onBeforeCompile,key=mat.customProgramCacheKey();
        mat.onBeforeCompile=(shader,r)=>{prior.call(mat,shader,r);shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif');};
        mat.customProgramCacheKey=()=>key+'|powered-luminaire';
      }
      let geometry=src.isSkinnedMesh?src.geometry.clone():src.geometry,ground=null,fractureFrame=null,damage=null;
      if(u._collapseAt!=null||['turret','factory','hq','mcv',...INDUSTRIAL_KINDS].includes(u.kind)){
        // Each atlas cell has a different camera-plane offset. Remove that offset
        // before clipping the underground assembly against the real ground plane.
        geometry=src.geometry.clone();ground=new THREE.InstancedBufferAttribute(new Float32Array(room),1);
        geometry.setAttribute('assemblyGroundOffset',ground);
        const surfaceCompile=mat.onBeforeCompile,surfaceProgram=mat.customProgramCacheKey();
        mat.onBeforeCompile=(shader,renderer)=>{
          surfaceCompile.call(mat,shader,renderer);
          shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float assemblyGroundOffset;\nvarying float assemblyHeight;');
          shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nassemblyHeight=(instanceMatrix*vec4(transformed,1.0)).y-assemblyGroundOffset;');
          shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float assemblyHeight;');
          shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(assemblyHeight<0.0)discard;');
        };
        mat.customProgramCacheKey=()=> surfaceProgram+'|assembly-ground-v2';
      }
      if(mat.userData.collapseKind){if(geometry===src.geometry)geometry=src.geometry.clone();fractureFrame=new THREE.InstancedBufferAttribute(new Float32Array(room),1);geometry.setAttribute('collapseFrame',fractureFrame);}
      if(installBattleWear(mat,u.kind)){if(geometry===src.geometry)geometry=src.geometry.clone();damage=new THREE.InstancedBufferAttribute(new Float32Array(room),1);geometry.setAttribute('battleDamage',damage);}
      const mesh=new THREE.InstancedMesh(geometry,mat,room);mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      configureArchitectureShadowMesh(mesh,u._collapseAt!=null||DESTRUCTION_KINDS.includes(u.kind));
      b={mesh,skin:!!src.isSkinnedMesh,ground,fractureFrame,damage,core:src.material.userData.powerCore,team,luminaire,capacity:room,dark:src.material.name.includes('recessed')};batches.set(batchKey,b);batchScene.add(mesh);
    }
    let shadowSource=src;if(src.isSkinnedMesh){if(!posedSkeletons.has(src.skeleton)){src.skeleton.update();posedSkeletons.add(src.skeleton);}updateSkinnedGeometry(src,b.mesh.geometry);shadowSource={uuid:batchKey,geometry:b.mesh.geometry,matrixWorld:src.matrixWorld,material:src.material,skinSnapshot:true};}
    if(!parts && u.kind!=='rocketFlight')castShadow(shadowSource,capacity);
    if(measure)colorBounds.add(src.geometry,src.matrixWorld,cameraRight,cameraUp);
    const n=b.mesh.count++;b.mesh.visible=true;
    if(b.damage)b.damage.setX(n,isBuildingDamaged(u)?1:0);
    if(b.ground)b.ground.setX(n,offsetMatrix.elements[13]);
    if(b.fractureFrame)b.fractureFrame.setX(n,collapseFrame(u,time));
    instanceMatrix.multiplyMatrices(offsetMatrix,src.matrixWorld);b.mesh.setMatrixAt(n,instanceMatrix);
    b.mesh.setColorAt(n,b.team?(b.dark?tint.clone().multiplyScalar(.45):tint):b.luminaire?white.clone().multiplyScalar(lightPower(u)*(b.core!=null?generationLightPower(u,time,b.core):damagedLightPower(u,time))):white);
  });
  if(parts)for(const {node,shape} of parts)if(partVisible(node,model))castShadow({uuid:shape.uuid,geometry:shape.geometry,matrixWorld:node.matrixWorld},capacity*shape.uses);
}

// Render fresh poses into frame-local pages before painter-order composition.
// Pages hold live geometry samples. Each refreshed page crosses WebGL ->
// Canvas2D once, while completed cells can be reused between animation samples.
// Retain completed atlas cells between animation samples. Camera panning still
// composites at display refresh; geometry/shadow updates use authored motion rates.
const animatedSnapshots=new Map();
const vehicleSprites=new VehicleSpriteCache();
function vehicleVisualKey(u,time,zoom,color,power,crowd){
 if(u.kind==='launcher'&&(u.emptyRack||u.rack>0))return null;
 if(api.baking||!['tank','ifv','harvester','launcher'].includes(u.kind))return null;
 const a=assets.get(u.kind),m=window.OUTankMotion,p=m.readPose(u),tau=Math.PI*2;
 const angle=(x,n)=>((Math.round(x/tau*n)%n)+n)%n;
 const wheel=sampleWheelAngle(u,time,p.bodyYaw,a.config);
 const dock=u.harvesterDock,age=dock?Math.max(0,Math.min(1,(time-dock.started)/.4)):0;
 const harvesting=u.kind==='harvester'&&(u.harvestUntil||0)>time&&window.OUHarvester.canHarvest(u);
 return [u.kind,zoom,color,power,crowd,u.hp/u.hpMax<.2,angle(p.bodyYaw,128),u.kind==='harvester'?0:angle(p.turretYaw,128),
  angle(wheel,8),Math.round(m.recoil(u,time)*128),u.passKind||'',u.kind==='harvester'?Math.round((u.carry||0)/Math.max(1,u.carryMax)*32):0,
  dock?.phase||'',Math.round(age*16),harvesting?angle(time*9,16):0].join('|');
}
function animationRate(u){
 if(u.kind==='turret')return 0;
 if(DESTRUCTION_KINDS.includes(u.kind))return 15;
 if(u.kind==='engineer'||u.kind==='infantry')return 24;
 if(u.kind==='mcv')return 24;
 return 0;
}
// A finished sentry looks the same until its head turns or recoils. Keep its
// last cell while it rests; a turning head stays live, without extra copies.
const sentryYaw=new WeakMap();
function sentryKey(u,time,zoom,color,power,crowd){
 const yaw=u.turretYaw||0,resting=sentryYaw.get(u)===yaw;sentryYaw.set(u,yaw);
 if(api.baking||!resting||u._sentryDeath!=null||!window.OUSentry.complete(u,time)||isBuildingDamaged(u)||
  time-(u.lastShotAt??-999)<.4||hasMovingMechanics(assets.get('turret').model))return null;
 return ['sentry',yaw,zoom,color,power,crowd].join('|');
}
function snapshotKey(u,time,zoom,color,power,crowd){
 if(u.kind==='turret')return sentryKey(u,time,zoom,color,power,crowd);
 const rate=animationRate(u);if(api.baking||!rate)return null;
 const tick=Math.floor(time*rate+(u.kind==='engineer'?0:(Number(u.id)||0)*.381966));
 return [tick,zoom,color,power,crowd,isBuildingDamaged(u),u.dir,u.faceDir,u._engineerDeath,
 u._bakeProgress,u.proneAt,u.proneUntil,u._hqWork?.started,u._placedAt,u._industrialSelling,u._mcvSelling,u._mcvPhase,u._factoryDeath,
 u._collapseAt,u._activeT0,!!u._factoryDispatch,!!u.inTransport].join('|');
}
function retainCell(map,id,unit,key,source,sourceShadow,x,y,res,size){
 let item=map.get(id);
 if(!item||item.res!==res)item={canvas:document.createElement('canvas'),shadow:document.createElement('canvas')};
 for(const [canvas,src] of [[item.canvas,source],[item.shadow,sourceShadow]]){
  growCanvas(canvas,res,res);
  const c=canvas.getContext('2d');c.clearRect(0,0,res,res);c.drawImage(src,x,y,res,res,0,0,res,res);
 }
 Object.assign(item,{unit,key,res,size});map.set(id,item);
}
api.beginFrame = function(units,time,view) {
  if(api.baking&&!api.exporting||api.warming&&!api.warmFrame)return;
  api.spriteEntities=0;api.sprites=spriteStats;
  api.draws=0; api.gpuDrawCalls=0; frameSlots.clear();vehicleSprites.beginFrame();groundShadows.beginFrame();destruction.beginFrame(time);
  const gpu=api.status==='ready',infantry=hasInfantryAtlas()||hasSpecialist('sniper');
  const available=u=>u.alive&&(atlasSoldier(u)||(gpu&&(assets.has(u.kind)||isLegacySoldier(u))));
  const live=new Set(units.filter(available).map(u=>u.id));
  for(const [id,p] of poseByUnit) if(!live.has(id)||time<p.seen) poseByUnit.delete(id);
  for(const id of animatedSnapshots.keys())if(!live.has(id))animatedSnapshots.delete(id);
  if(!view||(!gpu&&!infantry))return;
  const {ctx,project,zoom,color}=view;
  lightPower=view.lightPower||(()=>1);
  const viewWidth=view.width||ctx.canvas.width;
  let visible=units.filter(u=>{
    if(!available(u)||u.hidden||u.inTransport)return false;
    if(isLegacySoldier(u)){const p=project(u.x,u.y),margin=90*zoom;return p.x+margin>=0&&p.y+margin>=0&&p.x-margin<=viewWidth&&p.y-margin<=ctx.canvas.height;}
    const cfg=atlasSoldier(u)?INFANTRY_ART:assets.get(u.kind).config;
    const size=cfg.renderSpan*cfg.scale/Math.sqrt(2)*zoom,p=project(u.x,u.y);
    const screenY=u.kind==='rocketFlight'?p.y-u.z*window.OUTankConfig.heightToScreen*zoom:p.y;
    return p.x+size/2>=0&&screenY+size/2>=0&&p.x-size/2<=viewWidth&&screenY-size/2<=ctx.canvas.height;
  });
  pruneSpritePoses(live,time,new Set(visible.map(u=>u.id)));
  depots.reset();
  if(gpu&&!api.baking&&!api.warming&&assets.has(TOOLS))visible=depots.plan(visible,time,project);
  const groups=new Map(),settled=new Map(),pending=new Map(),animationKeys=new Map();
  const vehicleKeys=new Map(),vehicleLeaders=new Map(),vehicleAliases=new Map();
  api.animationCacheHits=0;api.animationUpdates=0;api.animationCacheEntries=animatedSnapshots.size;
  const isSettled=u=>u.kind===TOOLS ? !u.customer&&!u.depot.bay?.open : isBuildingDamaged(u)||u.kind==='power'||hasMovingMechanics(assets.get(u.kind)?.model)?false:u._collapseAt!=null?collapseSettled(u,time):u.kind==='hq'?!u._mcvPhase&&!u._mcvSelling&&window.OUHQWork.progress(u,time)==null:
    u.kind==='factory'?u._factoryDeath==null&&!u._factoryDispatch&&window.OUFactory.complete(u,time)&&window.OUFactory.door(u,time)===0&&window.OUFactory.roof(u,time)===0:
    ['barracks','refinery','repair','power'].includes(u.kind)&&u._industrialDeath==null&&constructionProgress(u,time)>=1&&!(u.kind==='refinery'&&time-(u._activeT0??-100)<1.4);
  const pixelSize=viewSpan=>Math.max(64,Math.min(api.baking?2048:768,Math.ceil(viewSpan*20/Math.sqrt(2)*zoom)));
  const cache=window.OUHQAssembly;
  for(const u of visible){
    if(isLegacySoldier(u)&&!api.baking){const slot=view.sprite2D?.(u,time,zoom);if(slot){frameSlots.set(u.id,slot);groundShadows.slots.set(u.id,groundShadows.fromSprite(slot,false));api.spriteEntities++;}continue;}
    const baked=!api.baking&&u.kind!==TOOLS&&chooseSprite(u,time,zoom,color(u),lightPower(u),constructionProgress);
    if(baked?.pending)continue;
    if(baked){frameSlots.set(u.id,baked.color);groundShadows.slots.set(u.id,baked.color.sequence.startsWith('engineer-v10-')?groundShadows.fromSprite(baked.color,/-(prone|crawl|death)-/.test(baked.color.sequence)):baked.shadow);api.spriteEntities++;continue;}
    if(!gpu||!assets.has(u.kind))continue;
    const vehicleKey=vehicleVisualKey(u,time,zoom,color(u),lightPower(u),visible.length>=48);
    if(vehicleKey){
      const cached=vehicleSprites.get(vehicleKey);vehicleKeys.set(u.id,vehicleKey);
      if(cached){frameSlots.set(u.id,cached.color);groundShadows.slots.set(u.id,cached.shade);continue;}
      const leader=vehicleLeaders.get(vehicleKey);
      if(leader!=null){vehicleAliases.set(u.id,leader);continue;}
      vehicleLeaders.set(vehicleKey,u.id);
    }
    const viewSpan=assets.get(u.kind).config.renderSpan;
    const animatedKey=snapshotKey(u,time,zoom,color(u),lightPower(u),visible.length>=48);
    if(animatedKey!=null&&!isSettled(u)){
     const snap=animatedSnapshots.get(u.id);animationKeys.set(u.id,animatedKey);
     if(snap&&snap.unit===u&&snap.key===animatedKey){
      frameSlots.set(u.id,{canvas:snap.canvas,x:0,y:0,res:snap.res,size:snap.size});
      groundShadows.slots.set(u.id,{canvas:snap.shadow,x:0,y:0,res:snap.res,size:snap.size});
      api.animationCacheHits++;continue;
     }
     api.animationUpdates++;
    }
    if(isSettled(u)){
      const res=pixelSize(viewSpan),k=cache.key(color(u),res)+(u.kind==='hq'?'':':'+u.kind)+':light'+lightPower(u),size=viewSpan*20/Math.sqrt(2)*zoom;
      settled.set(u.id,{k,res,size});
      const canvas=cache.get(k),shadowCanvas=cache.get(k+':shadow');
      if(canvas&&shadowCanvas){frameSlots.set(u.id,{canvas,x:0,y:0,res,size});groundShadows.slots.set(u.id,{canvas:shadowCanvas,x:0,y:0,res,size});continue;}
      if(pending.has(k))continue;
      pending.set(k,u.id);
    }
    const pageSpan=viewSpan<=8?8:viewSpan<=24?24:64;
    const pageKey=isSettled(u)?'static:'+viewSpan:(u.kind==='turret'?'aimed:':'animated:')+pageSpan;
    if(!groups.has(pageKey))groups.set(pageKey,[]);groups.get(pageKey).push(u);
  }
  if(!gpu)return;
  const res=Math.max(64,Math.min(api.baking?2048:768,Math.ceil(span*window.OUTankConfig.scale/Math.sqrt(2)*zoom)));
  const crowd=!api.baking&&(res<=160 || visible.length>=48);
  for(const [kind,a] of assets){const low=crowd&&!DESTRUCTION_KINDS.includes(kind);for(const m of a.detailMeshes)m.visible=!low;for(const m of a.crowdMeshes)m.visible=low;}
  api.detail=crowd?'crowd':'full';
  const maxSide=Math.min(2048,renderer.capabilities.maxTextureSize);
  renderer.autoClear=false;
  let pageCount=0;
  for(const [pageKey,group] of groups){
  const viewSpan=Number(pageKey.split(':')[1]);
  const size=viewSpan*window.OUTankConfig.scale/Math.sqrt(2)*zoom;
  const res=Math.max(64,Math.min(api.baking?2048:768,Math.ceil(size*(pageKey.startsWith('aimed:')?2:1))));
  const cols=Math.max(1,Math.min(Math.ceil(Math.sqrt(group.length)),Math.floor(maxSide/res)));
  const capacity=cols*Math.max(1,Math.floor(maxSide/res));
  for(let start=0;start<group.length;start+=capacity){
    const chunk=group.slice(start,start+capacity);
    const rows=Math.ceil(chunk.length/cols),width=cols*res,height=rows*res;
    if(renderer.domElement.width<width||renderer.domElement.height<height)renderer.setSize(Math.max(renderer.domElement.width,width),Math.max(renderer.domElement.height,height),false);
    renderer.setScissorTest(false);renderer.setViewport(0,0,width,height);renderer.clear();
    prepareBatchPage(cols,rows);
    let canvas=framePages[pageCount];
    if(!canvas)canvas=framePages[pageCount]=document.createElement('canvas');
    growCanvas(canvas,width,height);
    const pageItems=[];
    for(let i=0;i<chunk.length;i++){
      const u=chunk[i],x=(i%cols)*res,y=Math.floor(i/cols)*res;
      const cx=((i%cols)+.5-cols/2)*span,cy=(rows/2-Math.floor(i/cols)-.5)*span,tint=new THREE.Color(color(u));
      const unitSpan=assets.get(u.kind).config.renderSpan,unitSize=unitSpan*20/Math.sqrt(2)*zoom;
      const vehicleKey=vehicleKeys.get(u.id);
      appendPose(u,time,cx,cy,capacity,tint,unitSpan,null,!!vehicleKey);
      if(vehicleKey)pageItems.push({key:vehicleKey,x,y,res,size:unitSize,bounds:colorBounds.fraction(unitSpan),shadowBounds:shadowBounds.fraction(unitSpan)});
      if(u.kind===TOOLS&&u.customer){
        const v=u.customer,D=window.OUService;
        appendPose(v,time,cx,cy,capacity,tint,unitSpan,[(v.x-u.x)/D.scale,D.height(u.depot.bay),(v.y-u.y)/D.scale]);
      }
      if(u.kind==='factory'){
        const vehicle=window.OUFactory.vehicle(u,time,u.w/u.tw);
        if(vehicle&&assets.has(vehicle.kind))appendPose(vehicle,time,cx,cy,capacity,tint,unitSpan,[(vehicle.x-u.x)/20,0,(vehicle.y-u.y)/20]);
      }
      frameSlots.set(u.id,{canvas,x,y,res,size:unitSize});
    }
    for(const b of batches.values())if(b.mesh.count)uploadInstances(b.mesh.count,b.mesh.instanceMatrix,b.mesh.instanceColor,b.ground,b.fractureFrame,b.damage);
    const shadowCanvas=groundShadows.capture(renderer,batchCamera,pageCount,width,height);
    for(let i=0;i<chunk.length;i++)groundShadows.slots.set(chunk[i].id,{canvas:shadowCanvas,x:(i%cols)*res,y:Math.floor(i/cols)*res,res,size:assets.get(chunk[i].kind).config.renderSpan*20/Math.sqrt(2)*zoom});
    prepareArchitectureShadows(renderer,architectureShadowKey,cols,rows,span,chunk.some(u=>u._collapseAt!=null||DESTRUCTION_KINDS.includes(u.kind)));
    renderer.render(batchScene,batchCamera);
    api.gpuDrawCalls+=renderer.info.render.calls;
    const copy=canvas.getContext('2d');copy.clearRect(0,0,width,height);
    copy.drawImage(renderer.domElement,0,renderer.domElement.height-height,width,height,0,0,width,height);
    const savedPage=vehicleSprites.capturePage(pageItems,canvas,shadowCanvas);
    for(let i=0;i<chunk.length;i++){
      const u=chunk[i],key=animationKeys.get(u.id),vehicleKey=vehicleKeys.get(u.id);
      if(vehicleKey){const saved=savedPage.get(vehicleKey);frameSlots.set(u.id,saved.color);groundShadows.slots.set(u.id,saved.shade);}
      if(key!=null)retainCell(animatedSnapshots,u.id,u,key,canvas,shadowCanvas,(i%cols)*res,Math.floor(i/cols)*res,res,assets.get(u.kind).config.renderSpan*20/Math.sqrt(2)*zoom);
      const entry=settled.get(u.id);if(!entry)continue;
      const still=document.createElement('canvas');growCanvas(still,res,res);
      still.getContext('2d').drawImage(canvas,(i%cols)*res,Math.floor(i/cols)*res,res,res,0,0,res,res);
      cache.put(entry.k,still);
      const shadowStill=document.createElement('canvas');growCanvas(shadowStill,res,res);
      shadowStill.getContext('2d').drawImage(shadowCanvas,(i%cols)*res,Math.floor(i/cols)*res,res,res,0,0,res,res);
      cache.put(entry.k+':shadow',shadowStill);
    }
    pageCount++;
  }
  }
  renderer.setScissorTest(false);renderer.autoClear=true;
  // Idle frames keep the two working pages: a new canvas may not be accelerated.
  framePages.length=Math.min(framePages.length,Math.max(pageCount,2));
  for(const [id,entry] of settled){
    const canvas=cache.get(entry.k),leader=pending.get(entry.k);
    if(canvas)frameSlots.set(id,{canvas,x:0,y:0,res:entry.res,size:entry.size});
    else if(!frameSlots.has(id)&&frameSlots.has(leader))frameSlots.set(id,frameSlots.get(leader));
    const shadowCanvas=cache.get(entry.k+':shadow');
    if(shadowCanvas)groundShadows.slots.set(id,{canvas:shadowCanvas,x:0,y:0,res:entry.res,size:entry.size});
    else if(!groundShadows.slots.has(id)&&groundShadows.slots.has(leader))groundShadows.slots.set(id,groundShadows.slots.get(leader));
  }
  for(const [id,leader]of vehicleAliases){
    const c=frameSlots.get(leader),s=groundShadows.slots.get(leader);if(c)frameSlots.set(id,c);if(s)groundShadows.slots.set(id,s);
  }
  api.vehicleCache=vehicleSprites.stats();
  groundShadows.pages.length=framePages.length;api.shadowDrawCalls=groundShadows.drawCalls;
  api.pages=pageCount;
  api.yardCache=cache.stats();
};

api.spriteFrame=id=>{const s=frameSlots.get(id);return s?.sprite?{sequence:s.sequence,index:s.index}:null;};
api.expectConstruction=expectConstruction;
api.showsFire=b=>isBuildingDamaged(b)&&burningArt(b.kind);
api.hasBuilding=kind=>DESTRUCTION_KINDS.includes(kind)&&assets.has(kind);
api.onBuildingDestroyed=()=>true;
api.buildingGhosts=()=>[];
api.craneBounds=(u,time)=>{selectAsset(u.kind);pose(u,time);return craneClearanceBounds(model);};
api.cranePose=(u,time)=>{selectAsset(u.kind);pose(u,time);const names=['CraneHead','BoomHinge','WorkGripper','WorkContainer','Crane clearance telescopic collar'];return Object.fromEntries(names.map(name=>{const n=model.getObjectByName(name);return [name,{local:n.position.toArray(),world:n.getWorldPosition(new THREE.Vector3()).toArray(),visible:n.visible}];}));};
const infantryCorpses=[];
api.onInfantryDeath=(u,t)=>{infantryCorpses.push({...u,id:'corpse-'+u.id,alive:true,selectable:false,attackable:false,_engineerDeath:t});};
api.infantryGhosts=t=>{for(let i=infantryCorpses.length-1;i>=0;i--)if(t-infantryCorpses[i]._engineerDeath>4.5||t<infantryCorpses[i]._engineerDeath)infantryCorpses.splice(i,1);return infantryCorpses;};
api.onEngineerDeath=api.onInfantryDeath;api.engineerGhosts=api.infantryGhosts;
api.infantryPose=(u,time)=>{if(!selectAsset('infantry'))return null;pose(u,time);const a=assets.get('infantry'),r=a.rig,local=n=>a.hull.worldToLocal(n.getWorldPosition(new THREE.Vector3())).toArray();return {sequence:model.userData.sequence,phase:model.userData.phase,joints:{feet:r.feet.map(local),knees:r.knees.map(local),hands:r.hands.map(local),head:local(r.head),weapon:local(r.weapon),grips:[0,1].map(i=>a.hull.worldToLocal(r.weapon.localToWorld(new THREE.Vector3(...RIFLE_GRIPS[i]))).toArray())}};};
 api.engineerPose=(u,time)=>{if(!selectAsset('engineer'))return null;pose(u,time);const a=assets.get('engineer'),r=a.rig,local=n=>a.hull.worldToLocal(n.getWorldPosition(new THREE.Vector3())).toArray();return {sequence:model.userData.sequence,phase:model.userData.phase,yaw:model.rotation.y,pelvis:r.pelvis.position.toArray(),knees:r.knees.map(n=>n.rotation.x),elbows:r.elbows.map(n=>n.rotation.x),feet:r.feet.map(n=>n.getWorldPosition(new THREE.Vector3()).toArray()),head:r.head.getWorldPosition(new THREE.Vector3()).toArray(),joints:{feet:r.feet.map(local),knees:r.knees.map(local),hands:r.hands.map(local),elbows:r.elbows.map(local),head:local(r.head),bag:local(r.bag)}};};

api.mechanicsPose=(u,time,power=1)=>{if(!selectAsset(u.kind))return null;pose(u,time);poseBuildingMechanics(model,u,time,power);return {fans:mechanicsDiagnostics(model),cores:[0,1,2].map(i=>generationLightPower(u,time,i))};};
api.damagePose=(u,time)=>{if(!selectAsset(u.kind))return null;pose(u,time);return {active:isBuildingDamaged(u),light:damagedLightPower(u,time),parts:damageDiagnostics(model)};};
api.buildingPose=(u,time)=>{if(!INDUSTRIAL_KINDS.includes(u.kind)||!api.hasBuilding(u.kind))return null;selectAsset(u.kind);pose(u,time);const a=assets.get(u.kind);return {progress:constructionProgress(u,time),base:a.base.position.y,body:a.body.position.y,azimuth:a.azimuth?.rotation.y,rotor:a.rotor?.rotation.y};};

api.destructionOpacity=collapseOpacity;
api.destructionDiagnostics=()=>destruction.diagnostics();
api.destructionPose=(id,time)=>destruction.pose(id,time);

api.setSpriteShadow=(u,slot,flat=false)=>groundShadows.slots.set(u.id,groundShadows.fromSprite(slot,flat));
api.shadowFrame=id=>{const s=groundShadows.slots.get(id);return s?{silhouette:!!s.silhouette,size:s.size,sequence:s.sequence,index:s.index}:null;};
api.drawGroundShadows=(ctx,entities,project,time)=>{api.shadowEntities=groundShadows.draw(ctx,depots.shadows(entities),project,time);};

api.draw = function(ctx,u,p,zoom,color,time) {
  if(!atlasSoldier(u)&&(api.status!=='ready'||(!assets.has(u.kind)&&!isLegacySoldier(u))))return false;
  if(depots.draw(ctx,u,zoom,frameSlots,drawSpriteSlot)){api.draws++;return true;}
  const slot=frameSlots.get(u.id);
  if(slot){
    const {canvas,x,y,res,size}=slot;
    const alpha=ctx.globalAlpha;
    if(u._engineerDeath!=null)ctx.globalAlpha*=Math.min(1,Math.max(0,(4.5-(time-u._engineerDeath))/.8));
    drawSpriteSlot(ctx,slot,p);
    if(u._engineerDeath!=null)ctx.globalAlpha=alpha;
    api.draws++;destruction.rendered(u);
  }
  return true;
};

api.hitTest = function(u,screen,origin,zoom,time) {
  if(atlasSoldier(u)){
    const slot=frameSlots.get(u.id);
    return !!slot?.bands&&infantryHit(slot,screen,origin);
  }
  if(api.status!=='ready'||(!assets.has(u.kind)&&!isLegacySoldier(u))) return false;
  if(isLegacySoldier(u)){const s=frameSlots.get(u.id);if(!s)return false;const k=s.size/s.res,px=(screen.x-origin.x)/k+s.res/2-s.ox,py=(screen.y-origin.y)/k+s.res/2-s.oy;return px>=0&&py>=0&&px<s.w&&py<s.h&&s.canvas.getContext('2d').getImageData(Math.floor(s.x+px),Math.floor(s.y+py),1,1).data[3]>12;}
  const pickSpan=assets.get(u.kind).config.renderSpan;
  const size=pickSpan*window.OUTankMotion.SCALE/Math.sqrt(2)*zoom;
  pointer.set((screen.x-origin.x)*2/size,-(screen.y-origin.y+(depots.lift(u)+(api.deckLift?.get(u.id)||0))*zoom)*2/size);
  if(Math.abs(pointer.x)>1 || Math.abs(pointer.y)>1) return false;
  camera.left=-pickSpan/2;camera.right=pickSpan/2;camera.top=pickSpan/2;camera.bottom=-pickSpan/2;camera.updateProjectionMatrix();
  selectAsset(u.kind);pose(u,time); ray.setFromCamera(pointer,camera);
  return ray.intersectObject(model,true).some(h=>partVisible(h.object,model)&&!h.object.material?.userData?.noShadow&&h.object.material?.opacity!==.2);
};

// Used by the browser integration test to compare the GLB attachment to physics.
api.infantryMuzzleWorld=(u,time)=>{
  const offset=infantryEffect(u,time);
  if(offset){
    // Invert the game's isometric projection without moving the unit.
    const {x,y,lift}=offset;
    return {x:u.x+x+2*y,y:u.y-x+2*y,z:lift/window.OUTankConfig.heightToScreen};
  }
  if(u.kind!=='infantry'||!selectAsset('infantry'))return null;
  pose(u,time);assets.get('infantry').rig.muzzle.getWorldPosition(v);
  return {x:u.x+v.x*20,y:u.y+v.z*20,z:v.y*20};
};
api.ifvMuzzleWorld=(u,time,port=0)=>{
  if(!selectAsset('ifv'))return null;pose(u,time);
  const name=u.passKind==='engineer'?'IFV_MuzzleRepair':u.passKind?'IFV_MuzzleGun':'IFV_MuzzleMissile_'+port%2;
  model.getObjectByName(name).getWorldPosition(v);
  return {x:u.x+v.x*IFV_ART.scale,y:u.y+v.z*IFV_ART.scale,z:v.y*IFV_ART.scale};
};

api.muzzleWorld = function(u,time) {
  if(api.status!=='ready') return null;
  selectAsset('tank');pose(u,time); model.getObjectByName('Muzzle').getWorldPosition(v);
  const s=window.OUTankMotion.SCALE;
  return {x:u.x+v.x*s,y:u.y+v.z*s,z:v.y*s};
};

const sentryGhosts=[];
api.onSentryDestroyed=(b,time)=>{sentryGhosts.push({...b,id:-b.id,alive:true,_sentryDeath:time});};
api.sentryGhosts=time=>{
 for(let i=sentryGhosts.length-1;i>=0;i--)if(time<sentryGhosts[i]._sentryDeath||time-sentryGhosts[i]._sentryDeath>window.OUSentry.deathSeconds)sentryGhosts.splice(i,1);
 return sentryGhosts;
};
api.sentryMuzzleWorld=(u,time)=>{
 if(!assets.has('turret'))return null;selectAsset('turret');pose(u,time);
 model.getObjectByName('Muzzle').getWorldPosition(v);
 return {x:u.x+v.x*20,y:u.y+v.z*20,z:v.y*20};
};

// Read-only diagnostic samples for animation regression and preview tooling.
api.sentryAssemblyPose=(u,time)=>{
 if(!assets.has('turret'))return null;selectAsset('turret');pose(u,time);
 return Object.fromEntries(extraParts.map(n=>[n.name,{position:n.position.toArray(),quaternion:n.quaternion.toArray(),scale:n.scale.toArray()}]));
};


const factoryGhosts=[];
api.onFactoryDestroyed=(b,time)=>factoryGhosts.push({...b,id:-b.id,alive:true,_factoryDeath:time,_factoryDispatch:null});
api.factoryGhosts=time=>{for(let i=factoryGhosts.length-1;i>=0;i--)if(time<factoryGhosts[i]._factoryDeath||time-factoryGhosts[i]._factoryDeath>window.OUFactory.deathSeconds)factoryGhosts.splice(i,1);return factoryGhosts;};
api.factoryPose=(u,time)=>{if(!assets.has('factory'))return null;selectAsset('factory');pose(u,time);return Object.fromEntries(extraParts.map(n=>[n.name,{position:n.position.toArray(),quaternion:n.quaternion.toArray(),scale:n.scale.toArray()}]));};

api.mcvPose=(u,t)=>{if(!assets.has(u.kind))return null;selectAsset(u.kind);pose(u,t);return Object.fromEntries(extraParts.map(n=>[n.name,{position:n.position.toArray(),quaternion:n.quaternion.toArray(),scale:n.scale.toArray()}]));};

api.artMetrics=(u,time)=>{if(!selectAsset(u.kind))return null;pose(u,time);const bounds=new THREE.Box3();model.traverseVisible(o=>{if(o.isMesh&&!o.material?.userData?.noShadow)bounds.expandByObject(o);});const size=bounds.getSize(new THREE.Vector3());return {size:size.toArray(),scale:hull.scale.x,shadow:!!groundShadows.slots.get(u.id)};};

api.ifvPose=(u,t)=>{if(!selectAsset('ifv'))return null;pose(u,t);const modes=assets.get('ifv').weaponModes;return {bodyRotation:model.rotation.y,turretRotation:turret.rotation.y,barrelScale:barrel.scale.z,...Object.fromEntries(Object.entries(modes).map(([k,v])=>[k,v.visible]))};
};

api.exportSprite=(u,time,color='#ff00ff',resolution=512)=>{
 api.exporting=true;
 const a=assets.get(u.kind),zoom=resolution/(a.config.renderSpan*20/Math.sqrt(2)),ctx=document.createElement('canvas').getContext('2d');
 ctx.canvas.width=ctx.canvas.height=resolution;
 api.beginFrame([u],time,{ctx,project:()=>({x:resolution/2,y:resolution/2}),zoom,color:()=>color,lightPower:()=>u._bakePower??1});
 const s=frameSlots.get(u.id),shadow=groundShadows.slots.get(u.id);
 const copy=slot=>{ctx.clearRect(0,0,resolution,resolution);ctx.drawImage(slot.canvas,slot.x,slot.y,slot.res,slot.res,0,0,resolution,resolution);return ctx.canvas.toDataURL();};
 const result={color:copy(s),shadow:copy(shadow),span:a.config.renderSpan};api.exporting=false;return result;
};
