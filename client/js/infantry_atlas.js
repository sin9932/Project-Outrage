// Neutral colour and shadow pairs are relative to the active pre-render root.
const v4={Idle:15,Run:6,Attack:2,Duck:2,Crouch:1,Down:2,Prone:1,Crawl:6,ProneAttack:2,Up:2,Fall:30};
const shared={Idle:6,Lower:3,Prone:1,Crawl:6,Fall:30};
const specialists={
 engineer:{...shared,Run:9},
 sniper:{...shared,Stalk:14,Attack:2,ProneAttack:2,Cycle:12,ProneCycle:12}
};
function sheets(data,folder,resolution,version){
 const {hz,dirs,res,span,frames}=data;
 if(data.version!==version||hz!==30||dirs.join()!=='e,ne,n,nw,w,sw,s,se'||res!==resolution||span!==8)
  throw Error('Incompatible '+folder+' atlas');
 function page(rect,part){
  if(!/^(color|shadow)-[0-9]+\.webp$/.test(rect.page)||!rect.page.startsWith(part+'-')||
     ![rect.x,rect.y,rect.w,rect.h,rect.ox,rect.oy].every(Number.isFinite)||rect.w<=0||rect.h<=0)
   throw Error('Invalid '+folder+' rectangle');
  if(part==='color'&&rect.bands?.length!==2*Math.ceil(rect.h/4))throw Error('Invalid '+folder+' silhouette');
  return {...rect,page:'../'+folder+'/'+rect.page};
 }
 const pairs=frames.map(f=>({color:page(f.color,'color'),shadow:page(f.shadow,'shadow')}));
 const sequences={};
 function add(prefix,seqs,spec){
  for(const [name,count] of Object.entries(spec)){
   const {ticks,loop,views,effects}=seqs[name];
   if(!Number.isInteger(ticks)||ticks<0||typeof loop!=='boolean')throw Error('Invalid timing for '+name);
   if(name==='Attack'||name==='ProneAttack'){
    if(ticks!==3||loop||effects.length!==8||effects.some(p=>p.length!==3||!p.every(Number.isFinite)))
     throw Error('Invalid '+name+' timing or effect offsets');
   }
   if(views.length!==(name==='Fall'?1:8))throw Error('Missing direction for '+name);
   views.forEach((ids,dir)=>{
    if(ids.length!==count||ids.some(i=>!pairs[i]))throw Error('Incomplete '+name);
    const key=prefix+name+'-'+(name==='Fall'?7:dir);
    // V2 source holds each crawl drawing for three ticks. In play all six-key
    // crawl sheets follow the single-tick V4 clock before playback scaling.
    sequences[key]={res,span,count,loop,ticks:name==='Crawl'?1:ticks,effect:effects?.[dir],frames:ids.map(i=>pairs[i])};
   });
  }
 }
 return {sequences,add};
}
export function infantrySequences(data){
 const atlas=sheets(data,'infantry-v4',384,4);
 atlas.add('infantry-v4-',data.seqs,v4);
 return atlas.sequences;
}
export function specialistSequences(data){
 const atlas=sheets(data,'specialists-v2',320,2);
 for(const [kind,spec] of Object.entries(specialists)){
  const seqs=data.roles[kind];
  atlas.add(kind+'-v2-',seqs,spec);
  for(const name of ['Idle','Lower','Run','Stalk','Fall','Crawl','Cycle','ProneCycle']){
   if(!(name in spec))continue;
   const step={Idle:10,Run:2,Stalk:3,Lower:1,Fall:1,Crawl:3,Cycle:2,ProneCycle:2}[name];
   if(seqs[name].ticks!==step||seqs[name].loop!==['Idle','Run','Stalk','Crawl'].includes(name))
    throw Error('Invalid specialist timing '+name);
  }
 }
 return atlas.sequences;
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
 const key=(unit.kind==='infantry'?'infantry-v4-':unit.kind+'-v2-')+name+'-'+dir;
 const seq=sequences[key];
 const frame=seq.ticks?Math.floor(tick/seq.ticks):0;
 return {key,index:seq.loop?frame%seq.count:Math.min(frame,seq.count-1)};
}
