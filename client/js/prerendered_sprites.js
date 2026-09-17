import {infantryClip,infantryFacing,INFANTRY_GAIT} from './rifleman_motion.js?v=21';
import {sampleEngineerMotion} from './engineer_art.js?v=21';
import {engineerClip} from './engineer_motion.js?v=21';
const root=new URL('../asset/prerendered/v21/',import.meta.url);
const pages=new Map(),pending=new Map(),poses=new Map(),previous=new Map(),pins=new Set(),prefetched=new Set();
let serial=0,bytes=0,manifest=null,worker,active=0;
const LIMIT=256*1024*1024,clamp=x=>Math.max(0,Math.min(1,x));
export const spriteStats={ready:false,hits:0,misses:0,held:0,pages:0,bytes:0,pending:0,error:null};
export const spriteReady=fetch(new URL('manifest.json',root)).then(r=>{if(!r.ok)throw Error('Sprite manifest '+r.status);return r.json();}).then(m=>{manifest=m.sequences;spriteStats.ready=true;}).catch(e=>{spriteStats.error=String(e);});
function pump(){
 if(!worker){worker=new Worker(new URL('./prerender_palette_worker.js?v=20',import.meta.url));worker.onmessage=({data})=>{
  const job=[...pending.values()].find(j=>j.id===data.id);if(!job)return;active--;pending.delete(job.key);
  if(data.error){spriteStats.error=data.error;job.resolve(false);}
  else{const image=data.image,n=image.width*image.height*4;pages.set(job.key,image);bytes+=n;
   for(const [k,v] of pages){if(bytes<=LIMIT)break;if(pins.has(k))continue;pages.delete(k);bytes-=v.width*v.height*4;v.close();}
   job.resolve(true);
  }
  spriteStats.pages=pages.size;spriteStats.bytes=bytes;spriteStats.pending=pending.size;pump();
 };}
 while(active<2){const job=[...pending.values()].filter(j=>!j.sent).sort((a,b)=>a.priority-b.priority||b.touched-a.touched)[0];if(!job)break;job.sent=true;active++;worker.postMessage({id:job.id,url:new URL(job.page,root).href,color:job.color});}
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
export async function prepareSprites(colors){
 await spriteReady;if(!manifest)throw Error(spriteStats.error||'Sprite manifest missing');
 pins.clear();const jobs=[];
 for(const color of new Set(colors))for(const kind of ['hq','factory','power','barracks','refinery','repair','radar','turret']){
  for(const name of ['idle','build','sellTail','damaged-sellTail']){
   const seq=manifest[kind+'-'+name];if(!seq)continue;
   for(const f of name.endsWith('sellTail')?seq.frames:[seq.frames[0]]){
    queueFrame(f,color,1,true);
    for(const part of ['color','shadow'])for(const piece of pieces(f[part])){const job=pending.get(piece.page+'|'+(part==='color'?color:''));if(job)jobs.push(job.promise);}
   }
  }
 }
 await Promise.all(jobs);if(spriteStats.error)throw Error(spriteStats.error);
}
export function drawSpriteSlot(ctx,slot,p){
 const {canvas,x,y,res,size}=slot;
 ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 if(slot.sprite){const k=size/res;
  const rect=d=>[p.x+(d.ox-res/2)*k,p.y+(d.oy-res/2)*k,d.w*k,d.h*k];
  const draw=d=>ctx.drawImage(d.canvas,d.x,d.y,d.w,d.h,...rect(d));
  if(slot.base){
   ctx.save();ctx.beginPath();ctx.rect(...rect(slot.base));for(const patch of slot.patches)ctx.rect(...rect(patch));ctx.clip('evenodd');draw(slot.base);ctx.restore();
   for(const patch of slot.patches)draw(patch);
  }else draw(slot);
 }
 else ctx.drawImage(canvas,x,y,res,res,p.x-size/2,p.y-size/2,size,size);
 ctx.restore();
}
export function pruneSpritePoses(live,time){for(const [id,p] of poses)if(!live.has(id)||time<p.seen)poses.delete(id);for(const id of previous.keys())if(!live.has(id))previous.delete(id);}
function motion(u,time){
 const rifle=u.kind==='infantry',state=sampleEngineerMotion(u,time,poses,window.OUTankMotion,rifle?INFANTRY_GAIT:undefined),clip=rifle?infantryClip(u,time,state):engineerClip(u,time,state),p=state.prev;
 p.x=u.x;p.y=u.y;p.seen=time;poses.set(u.id,p);
 return {key:u.kind+'-'+clip.name+'-'+((((u.kind==='infantry'?infantryFacing(u):u.faceDir??u.dir??6))%8+8)%8),f:clip.f,loop:clip.loop};
}
function building(u,time,power,progress){
 if(u._collapseAt!=null||u._industrialDeath!=null||u._factoryDeath!=null||u._sentryDeath!=null)return null;
 const kind=u.kind,damaged=u.hp/u.hpMax<.2;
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
 return {key:kind+'-'+seq,f,loop,seconds:loop};
}
function cachedSlot(seq,i,zoom,color,key){
 const frame=seq.frames[i],size=seq.span*20/Math.sqrt(2)*zoom;
 function slot(part,tint){const data=frame[part],ps=pieces(data);if(ps.some(p=>!pages.has(p.page+'|'+(tint||''))))return null;
  const bind=p=>({...p,canvas:pages.get(p.page+'|'+(tint||''))});
  return {...(data.base?{base:bind(data.base),patches:data.patches.map(bind)}:bind(data)),res:seq.res,size,sprite:true,sequence:key,index:i};}
 const c=slot('color',color),shadow=slot('shadow',null);return c&&shadow?{color:c,shadow}:null;
}
export function chooseSprite(u,time,zoom,color,power,progress){
 if(!manifest)return null;
 const pick=(u.kind==='engineer'||u.kind==='infantry')?motion(u,time):building(u,time,power,progress);
 if(!pick)return null;const seq=manifest[pick.key];if(!seq)return null;
 let f=pick.seconds?pick.f/seq.duration:pick.f;f=pick.loop?((f%1)+1)%1:clamp(f);
 const i=Math.min(seq.count-1,Math.floor(f*(pick.loop?seq.count:seq.count-1)));
 queueFrame(seq.frames[i],color);
 // Stream a short look-ahead instead of flooding the worker with entire clips.
 for(const delta of [1,3,6]){const next=pick.loop?(i+delta)%seq.count:Math.min(seq.count-1,i+delta);queueFrame(seq.frames[next],color,1);}
 if(u.kind==='factory')prefetchFactory(color);
 let result=cachedSlot(seq,i,zoom,color,pick.key);
 if(result){previous.set(u.id,{key:pick.key,i,color,unit:u});spriteStats.hits++;return result;}
 spriteStats.misses++;
 const old=previous.get(u.id);
 if(old&&old.unit===u&&old.color===color)result=cachedSlot(manifest[old.key],old.i,zoom,color,old.key);
 if(!result)result=cachedSlot(seq,0,zoom,color,pick.key);
 if(!result&&!/build/i.test(pick.key)){const seedKey=u.kind+'-idle',seed=manifest[seedKey];if(seed)result=cachedSlot(seed,0,zoom,color,seedKey);}
 if(result){spriteStats.held++;return result;}
 // A known offline asset must never trigger expensive architecture shaders.
 return {pending:true};
}
