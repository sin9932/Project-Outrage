// Offline only. Pass the extracted V4 release and render-infantry-stride.py output.
// Read the real authored step keys. No model or animation mixer ships here.
import {createRequire, registerHooks} from 'node:module';
import {readFileSync, writeFileSync, mkdirSync, copyFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

if(!process.argv[3])throw Error('Pass the extracted Outrage-Infantry-v4 and rendered stride directories');
const source=resolve(process.argv[2]);
const stride=resolve(process.argv[3]);
const out=new URL('../client/asset/prerendered/infantry-v4/',import.meta.url);
const sharp=createRequire(import.meta.url)('sharp');
const TURL=new URL('../client/vendor/three/three.module.js',import.meta.url);
registerHooks({resolve(id,context,next){
  return id==='three'?{url:TURL.href,shortCircuit:true}:next(id,context);
}});
const T=await import('three');
const {GLTFLoader}=await import('../client/vendor/three/addons/loaders/GLTFLoader.js');
const data=JSON.parse(readFileSync(join(source,'infantry.json')));
const bytes=readFileSync(join(source,data.asset));
// Geometry only. The colour pass is already in the V4 WebP frames.
const loader=new GLTFLoader().register(parser=>({
  name:'shadowsOnly',
  beforeRoot(){for(const mesh of parser.json.meshes)for(const primitive of mesh.primitives)delete primitive.material;}
}));
const {scene,animations}=await loader.parseAsync(
  bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
const mixer=new T.AnimationMixer(scene);
const meshes=[];
scene.traverse(m=>{if(m.isSkinnedMesh)meshes.push(m);});
assert(meshes.length);
assert.deepEqual(data.directionOrder,['e','ne','n','nw','w','sw','s','se']);
assert.equal(data.elevationDegrees,28);
assert.equal(data.ticksPerSecond,30);
const clips=data.motions;
const res=384, span=8, ratio=3/8;
const ppm=ratio*600/2.436; // V4 orthographic width in metres
const frames=[],seqs={},packed={color:[],shadow:[]};
const fromSheet=new Map();
mkdirSync(out,{recursive:true});
function pose(name,i){
  const clip=animations.find(c=>c.name===name);
  assert(clip,name);
  mixer.stopAllAction();
  const action=mixer.clipAction(clip);
  action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;
  action.play();
  mixer.setTime((i*clips[name].ticksPerFrame+.01)/data.ticksPerSecond);
  scene.updateMatrixWorld(true);
  return meshes.map(m=>{
    const {position}=m.geometry.attributes;
    const v=new T.Vector3(), xyz=new Float32Array(position.count*3);
    for(let j=0;j<position.count;j++){
      v.fromBufferAttribute(position,j);
      m.applyBoneTransform(j,v).applyMatrix4(m.matrixWorld).toArray(xyz,j*3);
    }
    return {xyz,indices:m.geometry.index.array};
  });
}
// Side runs use the same posed mesh for the colour and shadow passes.
function sideGeometry(i){
  const bytes=readFileSync(join(stride,'stride-'+i+'.bin'));
  assert(bytes.length && bytes.length%36===0);
  const xyz=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
  return [{xyz,indices:Uint32Array.from({length:xyz.length/3},(_,j)=>j)}];
}
// Scan a projected triangle at pixel centres into one union mask per pose.
function triangle(buf,ax,ay,bx,by,cx,cy){
  if(ay>by){[ax,bx]=[bx,ax];[ay,by]=[by,ay];}
  if(by>cy){[cx,bx]=[bx,cx];[cy,by]=[by,cy];}
  if(ay>by){[ax,bx]=[bx,ax];[ay,by]=[by,ay];}
  for(let row=Math.ceil(ay-.5);row<cy-.5;row++){
    const y=row+.5, x=ax+(cx-ax)*(y-ay)/(cy-ay);
    const z=y<by?ax+(bx-ax)*(y-ay)/(by-ay):bx+(cx-bx)*(y-by)/(cy-by);
    const l=Math.ceil(Math.min(x,z)-.5),r=Math.ceil(Math.max(x,z)-.5);
    if(l<0||r>res||row<0||row>=res)throw Error('Shadow outside projection');
    buf.fill(255,row*res+l,row*res+r);
  }
}
function view(dir){
  const a=-(dir+2)*Math.PI/4;
  return {c:Math.cos(a),s:Math.sin(a)};
}
// Sample the front of the authored silhouette once. Store its floor projection
// and lift in atlas pixels relative to the same pivot as the colour pass.
function effectOffsets(geometry,dirs){
  let z=-Infinity,x=0,h=0,n=0;
  for(const {xyz} of geometry)for(let i=2;i<xyz.length;i+=3)z=Math.max(z,xyz[i]);
  for(const {xyz} of geometry)for(let i=2;i<xyz.length;i+=3){
    if(xyz[i]>=z-.01){x+=xyz[i-2];h+=xyz[i-1];n++;}
  }
  x/=n;h/=n;
  assert(n>0&&z>0&&h>0);
  const el=data.elevationDegrees*Math.PI/180;
  return dirs.map(d=>{
    const {c,s}=view(d);
    return [x*c-z*s,(x*s+z*c)*Math.sin(el),h*Math.cos(el)].map(v=>Math.round(v*ppm*100)/100);
  });
}
async function shadow(geometry,dir){
  const {c,s}=view(dir);
  const buf=Buffer.alloc(res*res);
  for(const {xyz,indices} of geometry){
    const v=new Float32Array(xyz.length/3*2);
    for(let i=0,j=0;i<xyz.length;i+=3,j+=2){
      const x=xyz[i],h=xyz[i+1],z=xyz[i+2];
      // Same key light as GroundShadows. glTF +Y up, +Z towards the viewer at S.
      v[j]=res/2+ppm*(x*c-z*s+.875*h/Math.SQRT2);
      v[j+1]=res/2+ppm*.5*(x*s+z*c+.125*h/Math.SQRT2);
    }
    for(let k=0;k<indices.length;k+=3){
      const i=indices[k]*2,j=indices[k+1]*2,l=indices[k+2]*2;
      triangle(buf,v[i],v[i+1],v[j],v[j+1],v[l],v[l+1]);
    }
  }
  const alpha=await sharp(buf,{raw:{width:res,height:res,channels:1}})
    .blur(1.3).greyscale().raw().toBuffer();
  const rgba=Buffer.alloc(res*res*4);
  for(let i=0;i<alpha.length;i++)rgba[i*4+3]=alpha[i];
  return crop('shadow',rgba,res,res/2,res/2);
}
function crop(part,rgba,n,ax,ay){
  let l=n,r=-1,t=n,b=-1;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    if(rgba[(y*n+x)*4+3]<3)continue;
    l=Math.min(x,l);t=Math.min(y,t);r=Math.max(x,r);b=Math.max(y,b);
  }
  assert(l>0&&t>0&&r<n-1&&b<n-1&&r>l&&b>t,'empty or clipped '+part);
  l--;t--;r++;b++;
  const w=r-l+1,h=b-t+1,tile=Buffer.alloc(w*h*4);
  for(let y=0;y<h;y++)rgba.copy(tile,y*w*4,((t+y)*n+l)*4,((t+y)*n+l+w)*4);
  const rect={w,h,ox:res/2+l-ax,oy:res/2+t-ay};
  // Four source rows per band (~1.2 px at game zoom 1). Keep small gaps
  // between limbs clickable. Never read pixels during gameplay.
  if(part==='color'){
    rect.bands=[];
    for(let top=0;top<h;top+=4){
      let left=w,right=-1;
      for(let y=top;y<Math.min(h,top+4);y++)for(let x=0;x<w;x++){
        if(tile[(y*w+x)*4+3]<48)continue;
        left=Math.min(left,x);right=Math.max(right,x);
      }
      rect.bands.push(left,right);
    }
  }
  packed[part].push({rect,tile});return rect;
}
async function readColor(m,d,i,sideRun){
  if(m.tailSheets&&i>=m.bodyTicks){m={...m,sheets:m.tailSheets};i-=m.bodyTicks;}
  const key=m.sheets[m.sheets.length===1?0:d],sheet=data.sheets[key];
  const n=m.size||data.cellSize,side=n*ratio;
  if(sideRun){
    const img=sharp(join(stride,'stride-'+d+'-'+i+'.png'));
    const info=await img.metadata();
    assert(info.width===n && info.height===n && info.hasAlpha);
    const pixels=await img.resize(side,side).raw().toBuffer();
    return crop('color',pixels,side,m.anchor[0]*ratio,m.anchor[1]*ratio);
  }
  const index=(m.first||0)+i;
  assert(index<sheet.frames&&n*sheet.cols===sheet.width&&n*sheet.rows===sheet.height);
  if(!fromSheet.has(key)){
    const img=await sharp(join(source,sheet.file)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    assert(img.info.width===sheet.width&&img.info.height===sheet.height&&img.info.channels===4);
    fromSheet.set(key,img);
  }
  const img=fromSheet.get(key);
  const pixels=await sharp(img.data,{raw:img.info}).extract({
    left:index%sheet.cols*n,top:Math.floor(index/sheet.cols)*n,width:n,height:n
  }).resize(side,side).raw().toBuffer();
  return crop('color',pixels,side,m.anchor[0]*ratio,m.anchor[1]*ratio);
}
for(const name of ['Idle','Prone','Run','Crawl','Attack','ProneAttack','Duck','Crouch','Down','Up','Fall']){
  const m=clips[name];
  const dirs=name==='Fall'?[7]:[0,1,2,3,4,5,6,7];
  const seq=seqs[name]={ticks:m.ticksPerFrame,loop:m.loop,views:dirs.map(()=>[])};
  for(let i=0;i<m.frames;i++){
    const base=i===0&&({Attack:'Idle',ProneAttack:'Prone'})[name];
    const geometry=base?null:pose(name,i);
    const side=name==='Run'?sideGeometry(i):null;
    if(i===1&&(name==='Attack'||name==='ProneAttack'))seq.effects=effectOffsets(geometry,dirs);
    for(const [j,d] of dirs.entries()){
      if(base){seq.views[j].push(seqs[base].views[j][0]);continue;}
      const sideRun=side && (d===0 || d===4);
      const color=await readColor(m,d,i,sideRun);
      seq.views[j].push(frames.length);
      frames.push({color,shadow:await shadow(sideRun?side:geometry,d)});
    }
  }
  console.log(name,m.frames,'x',dirs.length);
  fromSheet.clear();
}
// Two transparent pixels between neighbours prevent filtering across atlas cells.
async function pack(part){
  // Keep each team-colour work buffer under 4 MiB in the palette worker.
  const width=part==='color'?1024:1536,limit=width;
  let buf=Buffer.alloc(width*limit*4),x=1,y=1,row=0,page=0;
  const name=()=>part+'-'+page+'.webp';
  async function flush(){
    const height=y+row+1;
    const result=await sharp(buf.subarray(0,width*height*4),{raw:{width,height,channels:4}})
      .webp({quality:94,alphaQuality:100,smartSubsample:true,effort:5})
      .toFile(fileURLToPath(new URL(name(),out)));
    console.log(name(),width,height,result.size);buf.fill(0);page++;x=1;y=1;row=0;
  }
  for(const {tile,rect} of packed[part].sort((a,b)=>b.rect.h-a.rect.h)){
    const {w,h}=rect;
    if(x+w>=width&&y+row+2+h>=limit)await flush();
    if(x+w>=width){x=1;y+=row+2;row=0;}
    assert(y+h<limit);
    Object.assign(rect,{page:name(),x,y});
    for(let j=0;j<h;j++)tile.copy(buf,((y+j)*width+x)*4,j*w*4,(j+1)*w*4);
    x+=w+2;row=Math.max(row,h);
  }
  await flush();
}
await pack('color');await pack('shadow');
const manifest={version:4,res,span,hz:data.ticksPerSecond,dirs:data.directionOrder,seqs,frames};
writeFileSync(new URL('manifest.json',out),JSON.stringify(manifest)+'\n');
copyFileSync(join(source,'Credits','Apache-2.0.txt'),new URL('Apache-2.0.txt',out));
const credits=readFileSync(join(source,'Credits','Motion.txt'),'utf8').trimEnd();
writeFileSync(new URL('Motion.txt',out),credits+`

In-game stride revision
East and west Run views retain the V4 motion phases with revised hip travel,
trunk pitch, leg poses and boot contacts. Shadows use the same posed mesh.
Upright infantry travel and play the 18-tick Run cycle at 1.10x in all directions.
`);
