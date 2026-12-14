// Project Outrage | V3. No library dependencies. ESM + Canvas 2D.
// X/Y are pixel coordinates for the centre of the square plate. L is its full side in pixels.
export function makeDamageRenderer({models:D, atlas, ore, faults, plates={}}) {
function xy(d,[x,y,z],X,Y,L){const p=L/d.ortho;return [X+p*((x-z)*Math.SQRT1_2-d.view[0]), Y-p*(y*Math.sqrt(.75)-(x+z)*Math.sqrt(.125)-d.view[1])]}
function glow(c,x,y,w,col){let g=c.createRadialGradient(x,y,0,x,y,w);for(let i=0;i<col.length;i++)g.addColorStop(i/(col.length-1),col[i]);c.fillStyle=g;c.fillRect(x-w,y-w,w*2,w*2)}
function vfx(c,atlas,n,t,X,Y,L){
 const d=D[n],u=L/d.ortho;
 c.save();c.lineJoin='round';c.lineCap='round';
 const imagept=p=>xy(d,p,X,Y,L);
 for(const fire of d.fx){
  const i=(Math.floor(t*15+1e-6)+fire.start)%30,[x,y]=imagept(fire.origin),w=fire.width*u;
  c.globalCompositeOperation='screen';
  c.globalAlpha=.67+.22*Math.sin(83*i)+.10*Math.sin(13*i);
  glow(c,x,y-w*.16,.573*w,['#ffb112d7','#ff45006b','#ff370000']);
  c.globalAlpha=1;c.globalCompositeOperation='source-over';
  c.drawImage(atlas,i%6*192,(i/6|0)*384,192,384,x-.445*w,y-1.914*w,w,2*w);
  c.globalCompositeOperation='screen';glow(c,x,y-.153*w,.318*w,['#ffeba886','#ffa90b41','#ff6a0000']);c.globalCompositeOperation='source-over';
 }
 if(n==='refinery'){
  const f=Math.floor(t*30+1e-6)%120;
  const falling=ore.frames.map(d=>d[f]).filter(p=>p[4]>.001).sort((a,b)=>a[0]+a[2]-b[0]-b[2]);
  for(const [x,y,z,theta,r,h] of falling){
   const [sx,sy]=imagept([x,y-r-h,z]);
   c.fillStyle='rgba(67,27,3,'+(.35-.32*h)+')';c.beginPath();c.ellipse(sx,sy,r*u*1.19,r*u*.61,.18,0,2*Math.PI);c.fill();
  }
  for(const [x,y,z,theta,r] of falling){
   const a=Math.cos(theta),b=Math.sin(theta);
   const vs=ore.verts.map(([p,q,w])=>[x+r*(p*a-q*b),y+r*(q*a+p*b),z+w*r]);
   const pp=vs.map(imagept);
   c.lineWidth=.38;
   for(const [A,B,C] of ore.faces){
    const v=vs[A],e=vs[B].map((k,i)=>k-v[i]),l=vs[C].map((k,i)=>k-v[i]);
    const X=e[1]*l[2]-e[2]*l[1],Y=e[2]*l[0]-e[0]*l[2],Z=e[0]*l[1]-e[1]*l[0];
    if(.612372*(X+Z)+.5*Y<=0)continue;
    const light=(-.54*X+.742*Y+.396*Z)/Math.hypot(X,Y,Z);
    c.fillStyle=c.strokeStyle=light>.73?'#fffaad':light>.41?'#ffdd51':light>.12?'#ffc032':light>-.27?'#e59d1d':light>-.64?'#a86414':'#79400c';
    c.beginPath();c.moveTo(...pp[A]);c.lineTo(...pp[B]);c.lineTo(...pp[C]);c.closePath();c.fill();c.stroke();
   }
  }
 }
 if(n==='power')for(const {n:id,g,paths} of faults[Math.floor(t*10+1e-6)%40]){
  if(g<.095)continue;
  let s=.68*g+.32;
  c.globalCompositeOperation='screen';c.globalAlpha=Math.min(1,g);
  for(let [idx,m]of [[0,.58],[16,.42],[8,.47]]){
   let [x,y]=imagept(paths[0][idx]);glow(c,x,y,u*m,['#bdfbffff','#167bff75','#1345ff00'])
  }
  c.globalCompositeOperation='source-over';
  let pp=paths.map(p=>p.map(imagept));
  for(let [width,color]of [[.34,'#0738ef24'],[.188,'#0f72ff6a'],[.101,'#39acffdf'],[.067,'#a3f8ff'],[.045,'#ffffff']]){
   pp.forEach((p,j)=>{c.beginPath();c.lineWidth=Math.max(.33,width*(j?.40:1)*s*u);c.strokeStyle=color;c.moveTo(...p[0]);for(let k=1;k<p.length;k++)c.lineTo(...p[k]);c.stroke()})
  }
 }
 c.restore();
}

  return function drawDamage(c, kind, x, y, L, seconds, {body=true, effects=true}={}) {
    if(!D[kind] || L<=0) return;
    if(body && plates[kind]) c.drawImage(plates[kind], x-L/2, y-L/2, L, L);
    if(effects) vfx(c,atlas,kind,((seconds%4)+4)%4,x,y,L);
  };
}
export async function loadDamage(kinds=['power','factory','barracks','refinery'],base=new URL('../',import.meta.url)) {
  const get=async p=>{
    const r=await fetch(new URL(p,base));
    if(!r.ok) throw new Error('Damage asset '+p+' / '+r.status);
    return r.json();
  };
  const tex=async p=>{
    const img=new Image();
    img.src=new URL(p,base).href;
    await img.decode();
    return img;
  };
  const [models,atlas,ore,faults,images]=await Promise.all([
    get('models.json'),tex('FX/combustion.png'),
    kinds.includes('refinery')?get('FX/ore.json'):null,
    kinds.includes('power')?get('FX/faults.json'):null,
    Promise.all(kinds.map(n=>tex('Plates/'+n+'.png')))
  ]);
  const plates=Object.fromEntries(kinds.map((n,i)=>[n,images[i]]));
  return makeDamageRenderer({models:Object.fromEntries(kinds.map(n=>[n,models[n]])),atlas,ore,faults,plates});
}
