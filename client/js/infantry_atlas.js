// V4 pages are relative to the existing v21 sprite root. Sequences share
// colour/shadow pairs, including both rest poses.
export function infantrySequences(data){
 const {version,hz,dirs,seqs,res,span,frames}=data;
 if(version!==4||hz!==30||dirs.join()!=='e,ne,n,nw,w,sw,s,se'||res!==384||span!==8)
  throw Error('Incompatible infantry atlas');
 function page(rect,part){
  if(!/^(color|shadow)-[0-9]+\.webp$/.test(rect.page)||!rect.page.startsWith(part+'-')||
     ![rect.x,rect.y,rect.w,rect.h,rect.ox,rect.oy].every(Number.isFinite)||rect.w<=0||rect.h<=0)
   throw Error('Invalid infantry rectangle');
  if(part==='color'&&rect.bands?.length!==2*Math.ceil(rect.h/4))throw Error('Invalid infantry silhouette');
  return {...rect,page:'../infantry-v4/'+rect.page};
 }
 const pairs=frames.map(f=>({color:page(f.color,'color'),shadow:page(f.shadow,'shadow')}));
 const sequences={};
 for(const [name,count] of Object.entries({Idle:15,Run:6,Attack:2,Duck:2,Crouch:1,Down:2,
                                            Prone:1,Crawl:6,ProneAttack:2,Up:2,Fall:30})){
  const {ticks,loop,views,effects}=seqs[name];
  if(name==='Attack'||name==='ProneAttack'){
   if(ticks!==3||loop||effects.length!==8||effects.some(p=>p.length!==3||!p.every(Number.isFinite)))
    throw Error('Invalid '+name+' timing or effect offsets');
  }
  if(views.length!==(name==='Fall'?1:8))throw Error('Missing direction for '+name);
  views.forEach((ids,dir)=>{
   if(ids.length!==count||ids.some(i=>!pairs[i]))throw Error('Incomplete '+name);
   const key='infantry-v4-'+name+'-'+(name==='Fall'?7:dir);
   sequences[key]={res,span,count,loop,ticks,effect:effects?.[dir],frames:ids.map(i=>pairs[i])};
  });
 }
 return sequences;
}
// Use the same origin, zoom and frame that were actually drawn.
export function infantryHit(slot,screen,origin){
 const k=slot.res/slot.size;
 const x=(screen.x-origin.x)*k+slot.res/2-slot.ox;
 const y=(screen.y-origin.y)*k+slot.res/2-slot.oy;
 if(x<0||y<0||x>=slot.w||y>=slot.h)return false;
 const row=2*Math.floor(y/4);
 return x>=slot.bands[row]-1&&x<slot.bands[row+1]+2;
}
export function infantryPick(unit,time,sequences){
 const {name,dir,tick}=globalThis.OUInfantryMotion.spriteAt(unit,time);
 const key='infantry-v4-'+name+'-'+dir;
 const seq=sequences[key];
 const frame=seq.ticks?Math.floor(tick/seq.ticks):0;
 return {key,index:seq.loop?frame%seq.count:Math.min(frame,seq.count-1)};
}
