import './building_condition.js?v=hud1';
import {infantrySequences,specialistSequences,infantryPick} from './infantry_atlas.js?v=sp3';
import {drawFilteredSprite} from './sprite_resample_cache.js?v=ff1';
import {drawSparseSprite,sparseBounds,sparseArt} from './sparse_sprite.js?v=ff1';
import {infantryClip,infantryFacing,INFANTRY_GAIT} from './rifleman_motion.js?v=22';
import {sampleEngineerMotion} from './engineer_art.js?v=22';
import {engineerSpriteFrame} from './engineer_sprite_motion.js?v=rts2d3';
import {trimSpritePages} from './prerender_page_cache.js?v=1';
const root=new URL('../asset/prerendered/v27-rifleman/',import.meta.url);
const pages=new Map(),pending=new Map(),poses=new Map(),previous=new Map(),pins=new Set(),prefetched=new Set(),heldPages=new Map();
let serial=0,bytes=0,manifest=null,worker,active=0;
const clamp=x=>Math.max(0,Math.min(1,x));
export const spriteStats={ready:false,hits:0,misses:0,held:0,pages:0,bytes:0,pinnedBytes:0,streamBytes:0,budget:0,evicted:0,pending:0,error:null};
const engineerRoot=new URL('../asset/prerendered/engineer-v10/',import.meta.url);
const loadManifest=url=>fetch(url).then(r=>{if(!r.ok)throw Error('Sprite manifest '+r.status);return r.json();});
// The run revision repacks several pages. Keep sheet coordinates and bitmaps
// on one cache key, including the worker's requests for the shadow masks.
function spriteURL(path){
 const url=new URL(path,root);
 if(path.startsWith('../infantry-v4/'))url.search='?v=run1';
 if(path.startsWith('../specialists-v2/'))url.search='?v=2';
 return url;
}
let infantry=null,specialists=null;
export function hasSpecialist(kind){
 return (kind==='engineer'||kind==='sniper')&&!!specialists&&!!globalThis.OUInfantryMotion?.spriteAt;
}
// Sheets listed here store faction paint as a share of each pixel, so fire and
// glow in front of the paint keep their own colour. See tests/buildings-v28.
const sharedPaint=new Set();
async function loadBuildings(folder,version){
 const m=await loadManifest(new URL('../'+folder+'/manifest.json',root));
 if(m.version!==version||m.paint!=='share')throw Error('Building sheet contract mismatch');
 for(const seq of Object.values(m.sequences))for(const f of seq.frames)for(const part of ['color','shadow'])for(const piece of pieces(f[part]))sharedPaint.add(piece.page);
 return m.sequences;
}
export const spriteReady=Promise.all([loadManifest(new URL('manifest.json',root)),loadManifest(new URL('manifest.json',engineerRoot)),
 // Without the V4 sheets, infantry keeps its previous artwork.
 loadManifest(spriteURL('../infantry-v4/manifest.json')).then(infantrySequences).catch(error=>{spriteStats.infantryError=String(error);return null;}),
 // Likewise the base buildings: the set is replaced as a whole or not at all.
 loadBuildings('buildings-v28',28).catch(error=>{spriteStats.buildingError=String(error);return null;}),
 loadBuildings('industry-v29',29).catch(error=>{spriteStats.industryError=String(error);return null;}),
 loadManifest(spriteURL('../specialists-v2/manifest.json')).then(specialistSequences).catch(error=>{spriteStats.specialistError=String(error);return null;})
]).then(([m,e,upgrade,buildings,industry,crew])=>{
 spriteStats.industryVersion=industry?29:null;
 specialists=crew;spriteStats.specialistVersion=crew?2:null;
 infantry=upgrade;spriteStats.infantryVersion=infantry?4:null;spriteStats.buildingVersion=buildings?28:null;
 // firstIdle: the idle frame that continues the last assembly frame.
 const radar=buildings?{...buildings['radar-idle'],firstIdle:0}:{...m.sequences['radar-idle'],duration:3.84,firstIdle:5};
 manifest={...m.sequences,...buildings,...industry,...e.sequences,...infantry,...specialists,'radar-idle':radar};
 spriteStats.radar={cycleSeconds:radar.duration,frames:radar.count,rotation:'full circle'};const playback=globalThis.OUInfantryMotion?.C?.movementPlayback||1;
 spriteStats.engineer=crew?{version:2,run_seconds:.6/playback,crawl_seconds:.2/playback}:
  {...e.contract,run_seconds:.24,crawl_seconds:.24};
 spriteStats.ready=true;}).catch(e=>{spriteStats.error=String(e);});
function pump(){
 if(!worker){worker=new Worker(new URL('./prerender_palette_worker.js?v=28',import.meta.url));worker.onmessage=({data})=>{
  const job=[...pending.values()].find(j=>j.id===data.id);if(!job)return;active--;pending.delete(job.key);
  if(data.error){
   if(job.page.startsWith('../infantry-v4/')){
    spriteStats.infantryError=data.error;
    infantry=null;spriteStats.infantryVersion=null;
    for(const key of pins)if(key.startsWith('../infantry-v4/'))pins.delete(key);
   }else if(job.page.startsWith('../specialists-v2/')){
    spriteStats.specialistError=data.error;
    specialists=null;spriteStats.specialistVersion=null;
    for(const key of pins)if(key.startsWith('../specialists-v2/'))pins.delete(key);
   }else spriteStats.error=data.error;
   job.resolve(false);
  }
  else{const image=data.image,n=image.width*image.height*4;pages.set(job.key,image);bytes+=n;
   const trimmed=trimSpritePages(pages,new Set([...pins,...heldPages.keys()]),bytes,job.key);bytes=trimmed.bytes;
   spriteStats.pinnedBytes=trimmed.pinnedBytes;spriteStats.streamBytes=trimmed.streamBytes;spriteStats.budget=trimmed.budget;spriteStats.evicted+=trimmed.evicted;
   job.resolve(true);
  }
  spriteStats.pages=pages.size;spriteStats.bytes=bytes;spriteStats.pending=pending.size;pump();
 };}
 while(active<2){const job=[...pending.values()].filter(j=>!j.sent).sort((a,b)=>a.priority-b.priority||b.touched-a.touched)[0];if(!job)break;job.sent=true;active++;worker.postMessage({id:job.id,url:spriteURL(job.page).href,color:job.color,share:sharedPaint.has(job.page)});}
}
function ensure(page,color,priority=0,pin=false){
 const key=page+'|'+(color||'');if(pin)pins.add(key);
 const item=pages.get(key);if(item){pages.delete(key);pages.set(key,item);return item;}
 const old=pending.get(key);if(old){old.priority=Math.min(old.priority,priority);old.touched=performance.now();return null;}
 let resolve;const promise=new Promise(r=>resolve=r);
 pending.set(key,{id:++serial,key,page,color,priority,promise,resolve,touched:performance.now(),sent:false});spriteStats.pending=pending.size;pump();return null;
}
function pieces(part){return part.base?[part.base,...part.patches]:[part];}
function queueFrame(frame,color,priority=0,pin=false){for(const part of ['color','shadow'])for(const piece of pieces(frame[part]))ensure(piece.page,part==='color'?color:null,priority,pin);}
function prefetchFactory(color){
 const token='factory|'+color;if(prefetched.has(token))return;prefetched.add(token);
 for(const key of Object.keys(manifest))if(key.startsWith('factory-')&&(key.includes('dispatch-')||key.endsWith('close')))queueFrame(manifest[key].frames[0],color,2,false);
}
// The assembly clip plays once, right after placement: read it while the building
// is still in production, so that no picture is skipped.
let expected='';
export function expectConstruction(kinds,color){
 const token=kinds.join()+'|'+color;if(!manifest||token===expected)return;expected=token;
 for(const kind of kinds){const seq=manifest[kind+'-build'];if(seq)seq.frames.forEach((f,i)=>queueFrame(f,color,2+i/seq.count));}
}
export async function prepareSprites(colors){
 await spriteReady;if(!manifest)throw Error(spriteStats.error||'Sprite manifest missing');
 pins.clear();const jobs=new Set();
 function warm(f,color,priority=1){
  queueFrame(f,color,priority,true);
  for(const part of ['color','shadow'])for(const piece of pieces(f[part])){
   const job=pending.get(piece.page+'|'+(part==='color'?color:''));
   if(job)jobs.add(job.promise);
  }
 }
 for(const color of new Set(colors)){
  // Keep the active soldier pages resident: turns and deaths must not show old poses.
  if(specialists){for(const seq of Object.values(specialists))for(const f of seq.frames)warm(f,color,0);}
  else for(const [key,seq]of Object.entries(manifest))if(key.startsWith('engineer-v10-'))for(const f of seq.frames)warm(f,color,0);
  for(const kind of ['hq','factory','power','barracks','refinery','repair','radar','turret']){
   // Both damage states share their static pages with idle. Leave flame
   // overlays in the streaming budget instead of pinning them per faction.
   for(const name of ['idle','build','sellTail','damaged-sellTail']){
    const seq=manifest[kind+'-'+name];if(!seq)continue;
    for(const f of name.endsWith('sellTail')||(kind==='radar'&&name==='idle')?seq.frames:[seq.frames[0]])warm(f,color);
   }
  }
  if(infantry)for(const seq of Object.values(infantry))for(const f of seq.frames)warm(f,color);
 }
 await Promise.all(jobs);if(spriteStats.error)throw Error(spriteStats.error);
}
export function drawSpriteSlot(ctx,slot,p){
 const {canvas,x,y,res,size}=slot;
 const smoothing=ctx.imageSmoothingEnabled,quality=ctx.imageSmoothingQuality;
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 if(slot.sprite){const k=size/res;
  const rect=d=>[p.x+(d.ox-res/2)*k,p.y+(d.oy-res/2)*k,d.w*k,d.h*k];
  const draw=d=>drawFilteredSprite(ctx,d.canvas,d.x,d.y,d.w,d.h,...rect(d));
  if(slot.base)drawSparseSprite(ctx,slot,p.x,p.y,k);
  else draw(slot);
 }
 else if(slot.displayReady&&slot.w){const k=size/res;drawFilteredSprite(ctx,canvas,x,y,slot.w,slot.h,p.x+(slot.ox-res/2)*k,p.y+(slot.oy-res/2)*k,slot.w*k,slot.h*k);}
 else if(slot.silhouette||slot.displayReady)drawFilteredSprite(ctx,canvas,x,y,res,res,p.x-size/2,p.y-size/2,size,size);
 else ctx.drawImage(canvas,x,y,res,res,p.x-size/2,p.y-size/2,size,size);
 ctx.imageSmoothingEnabled=smoothing;ctx.imageSmoothingQuality=quality;
}
function releasePrevious(id){
 const old=previous.get(id);if(!old)return;
 for(const key of old.pages){const n=heldPages.get(key)-1;if(n)heldPages.set(key,n);else heldPages.delete(key);}
 previous.delete(id);
}
function rememberFrame(u,key,i,color){
 const old=previous.get(u.id);if(old?.unit===u&&old.key===key&&old.i===i&&old.color===color)return;
 releasePrevious(u.id);
 const frame=manifest[key].frames[i],keys=new Set();
 for(const part of ['color','shadow'])for(const piece of pieces(frame[part]))keys.add(piece.page+'|'+(part==='color'?color||'':''));
 for(const page of keys)heldPages.set(page,(heldPages.get(page)||0)+1);
 previous.set(u.id,{key,i,color,unit:u,pages:keys});
}
export function pruneSpritePoses(live,time,visible=live){for(const [id,p] of poses)if(!live.has(id)||time<p.seen)poses.delete(id);for(const id of previous.keys())if(!visible.has(id))releasePrevious(id);}
function motion(u,time){
 if(u.kind==='engineer')return engineerSpriteFrame(u,time,poses);
 const rifle=u.kind==='infantry',state=sampleEngineerMotion(u,time,poses,window.OUTankMotion,rifle?INFANTRY_GAIT:undefined),clip=infantryClip(u,time,state),p=state.prev;
 p.x=u.x;p.y=u.y;p.seen=time;poses.set(u.id,p);
 return {key:u.kind+'-'+clip.name+'-'+((((u.kind==='infantry'?infantryFacing(u):u.faceDir??u.dir??6))%8+8)%8),f:clip.f,loop:clip.loop};
}
function building(u,time,power,progress){
 if(u._collapseAt!=null||u._industrialDeath!=null||u._factoryDeath!=null||u._sentryDeath!=null)return null;
 const kind=u.kind,damaged=globalThis.OUBuildingCondition.damaged(u);
 if(kind==='hq'&&u._mcvSelling&&time-u._mcvSellT0>window.OUMCV.seconds)return {key:damaged?'hq-damaged-sellTail':'hq-sellTail',f:(time-u._mcvSellT0-window.OUMCV.seconds)/.25,loop:false};
 let seq=damaged?'damaged':'idle',f=time,loop=true;
 const bp=kind==='hq'?window.OUMCV.progress(u,time):kind==='factory'?window.OUFactory.progress(u,time):kind==='turret'?window.OUSentry.progress(u,time):progress(u,time);
 if(bp<1){seq=damaged&&kind!=='turret'?'damagedBuild':'build';f=bp;loop=false;}
 else if(kind==='turret')return null;
 else if(kind==='factory'&&u._factoryDispatch){seq=(damaged?'damaged-':'')+'dispatch-'+u._factoryDispatch.kind;f=(time-u._factoryDispatch.started)/(window.OUFactory.doorSeconds+window.OUFactory.driveSeconds);loop=false;}
 else if(kind==='factory'&&window.OUFactory.door(u,time)>0){seq=(damaged?'damaged-':'')+'close';f=(time-u._factoryDoorClosedAt)/window.OUFactory.closeSeconds;loop=false;}
 else if(kind==='factory'&&window.OUFactory.roof(u,time)>0){seq=(damaged?'damaged-':'')+'air';f=(time-u._factoryAirAt)/2.6;loop=false;}
 else if(kind==='hq'&&!damaged&&window.OUHQWork.progress(u,time)!=null){seq='work';f=window.OUHQWork.progress(u,time);loop=false;}
 else if(kind==='refinery'&&!damaged&&time-(u._activeT0??-100)<1.4){seq='active';f=(time-u._activeT0)/1.4;loop=false;}
 else if(power<.5)seq=damaged?'damagedOffline':'offline';
 if(kind==='radar'&&seq==='idle'){
  const age=Math.max(0,time-(u._placedAt??0)-window.OUTech.assemblySeconds(kind));
  // Ease up from the build endpoint, independent of when the camera first sees it.
  const ramp=.22,elapsed=age<ramp?age*age/(2*ramp):age-ramp/2,turn=manifest['radar-idle'];
  return {key:'radar-idle',index:(turn.firstIdle+Math.floor(elapsed/turn.duration*turn.count+1e-9))%turn.count,f:0,loop:true};
 }
 return {key:kind+'-'+seq,f,loop,seconds:loop};
}
const spriteSize=seq=>seq.span*20/Math.SQRT2;
export const burningArt=kind=>!!manifest?.[kind+'-damaged']?.burns;
export function infantryEffect(u,time){
 const scout=u.kind==='sniper',atlas=scout?specialists:infantry;
 if(!atlas||!globalThis.OUInfantryMotion?.spriteAt)return null;
 const low=scout?u.firePose?.low:globalThis.OUInfantryMotion.poseAt(u,time).blend>.5;
 const name=low?'ProneAttack':'Attack';
 const seq=atlas[(scout?'sniper-v2-':'infantry-v4-')+name+'-'+(u.fireDir??u.faceDir??u.dir??6)];
 if(!seq)return null;
 const [x,y,h]=seq.effect,k=spriteSize(seq)/seq.res;
 return {x:x*k,y:y*k,lift:h*k};
}
function cachedSlot(seq,i,zoom,color,key,baseOnly=false){
 const frame=seq.frames[i],size=spriteSize(seq)*zoom*(key.startsWith('engineer-v10-')?(globalThis.OUSoldierArtScale?.engineer??1):1);
 function slot(part,tint){const data=(baseOnly&&frame[part].base)||frame[part],ps=pieces(data);if(ps.some(p=>!pages.has(p.page+'|'+(tint||''))))return null;
  const bind=p=>({...p,canvas:pages.get(p.page+'|'+(tint||''))});
  return {...(data.base?{base:bind(data.base),patches:data.patches.map(bind),bounds:data.bounds??=sparseBounds(data),art:data.art??=sparseArt(data)}:bind(data)),res:seq.res,size,sprite:true,sequence:key,index:i};}
 const c=slot('color',color),shadow=slot('shadow',null);return c&&shadow?{color:c,shadow}:null;
}
// Preload a yard's short, reversible sequence once per transition, including
// while the MCV is still turning. Do not pin these pages after the move.
const yardTransitions=new WeakMap();
export function chooseSprite(u,time,zoom,color,power,progress){
 if(!manifest)return null;
 if(spriteStats.industryVersion&&(u._mcvPending||u._mcvPhase||u._mcvSelling)){
  const token=u._mcvPending??u._mcvSellT0??u._mcvT0;
  if(yardTransitions.get(u)!==token){
   yardTransitions.set(u,token);
   const seq=manifest[globalThis.OUBuildingCondition.damaged(u)?'hq-damagedBuild':'hq-build'];
   if(seq)for(const frame of seq.frames)queueFrame(frame,color,1);
  }
 }
 const pick=hasSpecialist(u.kind)?infantryPick(u,time,specialists):
  u.kind==='infantry'&&infantry&&globalThis.OUInfantryMotion?.spriteAt?infantryPick(u,time,infantry):
  (u.kind==='engineer'||u.kind==='infantry')?motion(u,time):building(u,time,power,progress);
 if(!pick)return null;const seq=manifest[pick.key];if(!seq)return null;
 let i=pick.index;
 if(i==null){
  let f=pick.seconds?pick.f/seq.duration:pick.f;f=pick.loop?((f%1)+1)%1:clamp(f);
  i=Math.min(seq.count-1,Math.floor(f*(pick.loop?seq.count:seq.count-1)));
 }
 queueFrame(seq.frames[i],color);
 // Stream a short look-ahead instead of flooding the worker with entire clips.
 if(pick.index==null)for(const delta of [1,3,6]){const next=pick.loop?(i+delta)%seq.count:Math.min(seq.count-1,i+delta);queueFrame(seq.frames[next],color,1);}
 if(u.kind==='factory')prefetchFactory(color);
 let result=cachedSlot(seq,i,zoom,color,pick.key);
 if(result){rememberFrame(u,pick.key,i,color);spriteStats.hits++;return result;}
 spriteStats.misses++;
 const old=previous.get(u.id);
 const held=old&&old.unit===u&&old.color===color;
 // Immediately display the broken geometry while the first fire patch is decoding.
 if(spriteStats.industryVersion&&(u.kind==='hq'||u.kind==='repair')&&seq.burns&&(!held||old.key!==pick.key)){
  result=cachedSlot(seq,i,zoom,color,pick.key,true);
 }
 if(!result&&held)result=cachedSlot(manifest[old.key],old.i,zoom,color,old.key);
 if(!result)result=cachedSlot(seq,0,zoom,color,pick.key);
 if(!result&&!/build/i.test(pick.key)){const seedKey=u.kind+'-idle',seed=manifest[seedKey];if(seed)result=cachedSlot(seed,0,zoom,color,seedKey);}
 if(result){spriteStats.held++;return result;}
 // A known offline asset must never trigger expensive architecture shaders.
 return {pending:true};
}
