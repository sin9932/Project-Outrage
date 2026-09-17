import {sampleEngineerMotion} from './engineer_art.js?v=17';
const root=new URL('../asset/prerendered/v17/',import.meta.url);
const pages=new Map(),pending=new Map(),poses=new Map();
let serial=0,bytes=0,manifest=null,worker;
const LIMIT=192*1024*1024;
const clamp=x=>Math.max(0,Math.min(1,x));
export const spriteStats={ready:false,hits:0,misses:0,pages:0,bytes:0,error:null};
export const spriteReady=fetch(new URL('manifest.json',root)).then(r=>{if(!r.ok)throw Error('Sprite manifest '+r.status);return r.json();}).then(m=>{manifest=m.sequences;spriteStats.ready=true;}).catch(e=>{spriteStats.error=String(e);});
function ensure(page,color){
 const key=page+'|'+(color||'');let item=pages.get(key);
 if(item){pages.delete(key);pages.set(key,item);return item;}
 if(pending.has(key))return null;
 if(!worker){
  worker=new Worker(new URL('./prerender_palette_worker.js?v=17',import.meta.url));
  worker.onmessage=({data})=>{
   const job=[...pending.values()].find(j=>j.id===data.id);if(!job)return;
   pending.delete(job.key);
   if(data.error){spriteStats.error=data.error;return;}
   const image=data.image,n=image.width*image.height*4;pages.set(job.key,image);bytes+=n;
   while(bytes>LIMIT&&pages.size>1){const [k,v]=pages.entries().next().value;pages.delete(k);bytes-=v.width*v.height*4;v.close();}
   spriteStats.pages=pages.size;spriteStats.bytes=bytes;
  };
 }
 const id=++serial;pending.set(key,{id,key});
 worker.postMessage({id,url:new URL(page,root).href,color});return null;
}
export function drawSpriteSlot(ctx,slot,p){
 const {canvas,x,y,res,size}=slot;
 if(slot.sprite){
  const k=size/res;
  ctx.drawImage(canvas,x,y,slot.w,slot.h,p.x+(slot.ox-res/2)*k,p.y+(slot.oy-res/2)*k,slot.w*k,slot.h*k);
 }else ctx.drawImage(canvas,x,y,res,res,p.x-size/2,p.y-size/2,size,size);
}
export function pruneSpritePoses(live,time){
 for(const [id,p] of poses)if(!live.has(id)||time<p.seen)poses.delete(id);
}
function motion(u,time){
 const {prev,posture,move,phase}=sampleEngineerMotion(u,time,poses,window.OUTankMotion);
 let seq='ready',f=(time%2)/2,loop=true;
 if(u._engineerDeath!=null){seq=u._deathProne>.7?'proneDie':'die';f=(time-u._engineerDeath)/(seq==='die'?1.5:1.2);loop=false;}
 else if(posture.state==='down'){seq='down';f=(time-u.proneAt)/.24;loop=false;}
 else if(posture.state==='up'){seq='up';f=(time-u.proneUntil)/.42;loop=false;}
 else if(posture.blend>.5){seq=move?'crawl':'prone';f=phase/(Math.PI*2);}
 else if(move){seq='run';f=phase/(Math.PI*2);}
 else{
  const idle=time-prev.idleSince,local=(idle-7)%10;
  if(idle>=7&&local<3.2){seq=Math.floor((idle-7)/10)%2?'idle2':'idle1';f=local/3.2;loop=false;}
 }
 prev.x=u.x;prev.y=u.y;prev.seen=time;poses.set(u.id,prev);
 return {key:'engineer-'+seq+'-'+(((u.faceDir??u.dir??6)%8+8)%8),f,loop};
}
function building(u,time,power,progress){
 if(u._collapseAt!=null||u._industrialDeath!=null||u._factoryDeath!=null||u._sentryDeath!=null)return null;
 const kind=u.kind,damaged=u.hp/u.hpMax<.2;
 if(kind==='factory'&&(u._factoryDispatch||window.OUFactory.door(u,time)>0||window.OUFactory.roof(u,time)>0))return null;
 if(kind==='hq'&&u._mcvSelling&&time-u._mcvSellT0>window.OUMCV.seconds)return null;
 let seq=damaged?'damaged':'idle',f=time,loop=true;
 const buildingProgress=kind==='hq'?window.OUMCV.progress(u,time):kind==='factory'?window.OUFactory.progress(u,time):kind==='turret'?window.OUSentry.progress(u,time):progress(u,time);
 if(buildingProgress<1){seq=damaged&&kind!=='turret'?'damagedBuild':'build';f=buildingProgress;loop=false;}
 else if(kind==='turret')return null;
 else if(kind==='hq'&&!damaged&&window.OUHQWork.progress(u,time)!=null){seq='work';f=window.OUHQWork.progress(u,time);loop=false;}
 else if(kind==='refinery'&&!damaged&&time-(u._activeT0??-100)<1.4){seq='active';f=(time-u._activeT0)/1.4;loop=false;}
 else if(power<.5){seq=damaged?'damagedOffline':'offline';}
 return {key:kind+'-'+seq,f,loop,seconds:loop};
}
export function chooseSprite(u,time,zoom,color,power,progress){
 if(!manifest)return null;
 const pick=u.kind==='engineer'?motion(u,time):building(u,time,power,progress);
 if(!pick)return null;
 const seq=manifest[pick.key];if(!seq)return null;
 let f=pick.seconds?pick.f/seq.duration:pick.f;
 f=pick.loop?((f%1)+1)%1:clamp(f);
 const i=Math.min(seq.count-1,Math.floor(f*(pick.loop?seq.count:seq.count-1))),frame=seq.frames[i];
 // Queue each page once, so construction/death cannot stall between atlas pages.
 for(const page of seq.pages)ensure(page,page.includes('-color-')?color:null);
 const canvas=ensure(frame.color.page,color),shadow=ensure(frame.shadow.page,null);
 if(!canvas||!shadow){spriteStats.misses++;return null;}
 spriteStats.hits++;
 const size=seq.span*20/Math.sqrt(2)*zoom;
 const slot=(data,image)=>({...data,canvas:image,res:seq.res,size,sprite:true,sequence:pick.key,index:i});
 return {color:slot(frame.color,canvas),shadow:slot(frame.shadow,shadow)};
}
