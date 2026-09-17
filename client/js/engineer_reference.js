// Native RA2 reference frames; no 3D rig substitution or interpolated poses.
// Screen directions: E, NE, N, NW, W, SW, S, SE. Source starts at N.
const root=new URL('../asset/engineer-reference-v18/',import.meta.url);
const states=new Map(),tinted=new Map(),frames=[];
let manifest;
const swatch=document.createElement('canvas').getContext('2d');swatch.canvas.width=swatch.canvas.height=1;
export const referenceStatus={ready:false,error:null,frames:0};
export const engineerReferenceReady=Promise.all([
 fetch(new URL('manifest.json',root)).then(r=>{if(!r.ok)throw Error('Engineer manifest '+r.status);return r.json();}),
 fetch(new URL('atlas.png',root)).then(r=>{if(!r.ok)throw Error('Engineer atlas '+r.status);return r.blob();}).then(createImageBitmap)
]).then(([m,image])=>{
 manifest=m;const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});c.canvas.width=image.width;c.canvas.height=image.height;c.drawImage(image,0,0);
 for(const f of m.frames)frames.push(c.getImageData(f.x,f.y,80,80));
 image.close();referenceStatus.ready=true;referenceStatus.frames=frames.length;
}).catch(e=>{referenceStatus.error=String(e);throw e;});
export function pruneEngineerReference(live,time){
 for(const [id,p] of states)if(!live.has(id)||time<p.seen)states.delete(id);
}
function paletteFrame(index,color){
 const key=index+'|'+color;
 let canvas=tinted.get(key);if(canvas){tinted.delete(key);tinted.set(key,canvas);return canvas;}
 const source=frames[index],data=new Uint8ClampedArray(source.data);
 swatch.clearRect(0,0,1,1);swatch.fillStyle=color;swatch.fillRect(0,0,1,1);const rgb=swatch.getImageData(0,0,1,1).data;
 for(let i=0;i<data.length;i+=4){
  const r=data[i],g=data[i+1],b=data[i+2];
  // The supplied web GIF uses red remap ramps. Exclude the ochre skin/helmet.
  if(r>g&&g===b&&(g===0||(r>=153&&g<=102))){
   const chroma=r-g;for(let k=0;k<3;k++)data[i+k]=Math.min(255,g+chroma*rgb[k]/255);
  }
 }
 canvas=document.createElement('canvas');canvas.width=canvas.height=80;
 canvas.getContext('2d').putImageData(new ImageData(data,80,80),0,0);tinted.set(key,canvas);
 while(tinted.size>512)tinted.delete(tinted.keys().next().value);
 return canvas;
}
export function referenceSample(u,time){
 let p=states.get(u.id);
 if(!p||p.unit!==u||time<p.seen)p={unit:u,x:u.x,y:u.y,seen:time,idleSince:time,phase:0,moving:false};
 const dt=time-p.seen,distance=Math.hypot(u.x-p.x,u.y-p.y);
 const posture=globalThis.OUInfantryMotion?.poseAt(u,time)||{state:'ready',blend:0};
 if(dt>0){
  p.moving=distance>.005&&distance<Math.max(200,dt*1000);
  if(p.moving){
   // One native six-frame loop per 0.6 s at nominal movement speed.
   // Distance, not an outstanding order or wall clock, advances the gait.
   const nominal=(u.speed||272)*(posture.blend>.5?(globalThis.OUInfantryMotion?.C.crawlSpeed||.38):1);
   p.phase+=distance/Math.max(1,nominal*.6);p.idleSince=time;
  }
 }
 let sequence='ready',local=0;
 if(u._engineerDeath!=null){
  const age=Math.max(0,time-u._engineerDeath);
  if(u._deathProne>.7){sequence='proneDie';local=Math.min(2,Math.floor(age/.1));}
  else{sequence='die';local=Math.min(14,Math.floor(age/.1));}
 }else if(posture.state==='down'){
  sequence='down';local=Math.min(1,Math.floor((time-u.proneAt)/(globalThis.OUInfantryMotion.C.down/2)));
 }else if(posture.state==='up'){
  sequence='up';local=Math.min(1,Math.floor((time-u.proneUntil)/(globalThis.OUInfantryMotion.C.up/2)));
 }else if(posture.blend>.5){sequence=p.moving?'crawl':'prone';local=p.moving?Math.floor((p.phase%1)*6):0;}
 else if(p.moving){sequence='run';local=Math.floor((p.phase%1)*6);}
 else{
  const idle=time-p.idleSince,elapsed=(idle-7)%10;
  if(idle>=7&&elapsed<1.5){sequence=Math.floor((idle-7)/10)%2?'idle2':'idle1';local=Math.min(14,Math.floor(elapsed/.1));}
 }
 const dir=((Math.round(u.faceDir??u.dir??6)%8)+8)%8,sourceDir=(dir+6)%8;
 const spec=manifest?.sequences[sequence],sourceIndex=sequence==='proneDie'?161+local:spec?spec.start+sourceDir*spec.stride+Math.max(0,local):0;
 p.x=u.x;p.y=u.y;p.seen=time;states.set(u.id,p);
 return {sequence,local,sourceIndex,dir,sourceDir,moving:p.moving,phase:p.phase};
}
export function chooseEngineerReference(u,time,zoom,color){
 if(!referenceStatus.ready)return null;
 const sample=referenceSample(u,time),pixelScale=(globalThis.OUInfantryVisual?.bodyHeight||47.3)/26;
 const canvas=paletteFrame(sample.sourceIndex,color);
 return {color:{canvas,x:0,y:0,w:80,h:80,ox:0,oy:0,res:80,size:80*pixelScale*zoom,sprite:true,pixelArt:true,sequence:'engineer-'+sample.sequence+'-'+sample.dir,index:sample.local,sourceIndex:sample.sourceIndex},shadow:null};
}
export function engineerReferenceHit(slot,screen,origin){
 if(!slot?.pixelArt)return false;
 const k=slot.size/80,x=Math.floor((screen.x-origin.x)/k+40),y=Math.floor((screen.y-origin.y)/k+40);
 if(x<0||y<0||x>=80||y>=80)return false;
 const d=frames[slot.sourceIndex]?.data;if(!d)return false;
 // Small interaction tolerance around the visible body, excluding its navy shadow.
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
  const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=80||yy>=80)continue;
  const i=(yy*80+xx)*4;if(d[i+3]&&!(d[i]===0&&d[i+1]===0&&d[i+2]===51))return true;
 }
 return false;
}
