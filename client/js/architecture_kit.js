import * as T from 'three';

// Shared architectural geometry and local light spill. Metres, +Y up.
// Glows are bounded translucent surfaces; no per-building dynamic lights or
// full-screen bloom pass. They move with their mechanical parent.
const geometries=new Map(),glows=new Map();
function cached(key,build){if(!geometries.has(key))geometries.set(key,build());return geometries.get(key);}
export function material(name,color,metalness=.38,roughness=.62){
 const m=new T.MeshStandardMaterial({color,metalness,roughness});m.name=name;return m;
}
export function palette(){
 const p={metal:material('Architecture | satin silver',0x858a8d,.48,.56),
  edge:material('Architecture | cast edges',0x45494c,.56,.57),
  dark:material('Architecture | service recess',0x25282a,.3,.8),
  black:material('Architecture | black wells',0x0c1113,.05,.93),
  concrete:material('Architecture | concrete',0x666762,.04,.94),
  team:material('TeamColor | architecture',0xffffff,.28,.59),
  safety:material('Safety | ochre',0xb99740,.25,.65),
  ivory:material('Architecture | dish ceramic',0xc5c3b7,.27,.64)};
 for(const [key,color] of [['cyan',0x64efff],['warm',0xffc66e],['white',0xdbf7ff]]){
  p[key]=material('Light | '+key,color,.05,.3);p[key].color.multiplyScalar(.12);p[key].emissive.set(color);p[key].emissiveIntensity=1.65;
 }
 p.furnace=material('Light | molten ore',0x3d1702,.0,1);p.furnace.emissive.set(0xff7304);p.furnace.emissiveIntensity=1.0;
 return p;
}
export function mesh(parent,name,geometry,mat,x=0,y=0,z=0){
 const o=new T.Mesh(geometry,mat);o.name=name;o.position.set(x,y,z);parent.add(o);return o;
}
export function box(parent,name,x,y,z,w,h,d,mat,bevel=.045){
 const r=Math.min(bevel,w*.18,h*.18,d*.18);
 const geo=cached('box:'+w+':'+h+':'+d+':'+r,()=>{
  if(r<.015)return new T.BoxGeometry(w,h,d);
  const a=w/2-r,b=h/2-r,s=new T.Shape();
  s.moveTo(-a,-b);s.lineTo(a,-b);s.lineTo(a,b);s.lineTo(-a,b);s.closePath();
  const g=new T.ExtrudeGeometry(s,{depth:d-2*r,bevelEnabled:true,bevelSize:r,bevelThickness:r,bevelSegments:1,steps:1,curveSegments:1});
  g.translate(0,0,-d/2+r);return g;
 });
 return mesh(parent,name,geo,mat,x,y,z);
}
export function cyl(parent,name,x,y,z,r,h,mat,n=24,top=r,open=false){
 return mesh(parent,name,cached('cyl:'+r+':'+h+':'+n+':'+top+':'+open,()=>new T.CylinderGeometry(top,r,h,n,1,open)),mat,x,y,z);
}
export function beam(parent,name,a,b,r,mat,n=8){
 const aa=new T.Vector3(...a),bb=new T.Vector3(...b),delta=bb.clone().sub(aa);
 const o=cyl(parent,name,...aa.clone().add(bb).multiplyScalar(.5).toArray(),r,delta.length(),mat,n);
 o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());return o;
}
export function plate(parent,name,profile,depth,mat,x=0,y=0,z=0,bevel=.04){
 const s=new T.Shape();profile.forEach(([a,b],i)=>i?s.lineTo(a,b):s.moveTo(a,b));s.closePath();
 const g=new T.ExtrudeGeometry(s,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,steps:1});g.translate(0,0,-depth/2);
 return mesh(parent,name,g,mat,x,y,z);
}
export function octagon(parent,name,x,y,z,w,d,h,mat,cut=.45){
 const o=plate(parent,name,[[-w/2+cut,-d/2],[w/2-cut,-d/2],[w/2,-d/2+cut],[w/2,d/2-cut],[w/2-cut,d/2],[-w/2+cut,d/2],[-w/2,d/2-cut],[-w/2,-d/2+cut]],h,mat,x,y,z,.025);
 o.rotation.x=-Math.PI/2;return o;
}
export function vent(parent,x,y,z,r,p){
 cyl(parent,'Cast fan bezel',x,y,z,r,.16,p.edge);
 cyl(parent,'Recessed fan',x,y+.09,z,r*.84,.03,p.black);
 const rotor=new T.Group();rotor.name='Vent rotor';rotor.position.set(x,y+.115,z);rotor.userData.rotorAxis='y';parent.add(rotor);
 for(let i=0;i<7;i++){const a=i*Math.PI*2/7,o=box(rotor,'Fan vane',Math.cos(a)*r*.28,0,Math.sin(a)*r*.28,r*.73,.035,r*.16,p.metal,0);o.rotation.y=-a+.28;}
 cyl(parent,'Fan hub',x,y+.15,z,r*.17,.09,p.edge,16);
 return rotor;
}
export function slats(parent,x,y,z,w,h,p,n=7){
 box(parent,'Vent recess',x,y,z,w,h,.035,p.black,0);
 for(let i=0;i<n;i++)box(parent,'Horizontal louvre',x,y-h/2+(i+.5)*h/n,z+.035,w*.96,.045,.075,p.edge,0);
}
export function pipe(parent,points,r,p){
 for(let i=1;i<points.length;i++)beam(parent,'Service pipe',points[i-1],points[i],r,p,12);
 for(const pos of points)cyl(parent,'Pipe coupling',...pos,r*1.22,.15,p,12);
}
export function lightStrip(parent,x,y,z,w,h,d,p,mat=p.cyan){
 const g=new T.Group();g.position.set(x,y,z);parent.add(g);
 box(g,'Recessed luminaire housing',0,0,0,w+.12,h+.1,d+.075,p.dark,.025);
 box(g,'Light | protected lens',0,.01,.065,w,h,d,mat,.018);return g;
}
function glowMaterial(color){
 if(glows.has(color))return glows.get(color);
 const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d');
 const g=ctx.createRadialGradient(32,32,1,32,32,32);g.addColorStop(0,'rgba(255,255,255,.7)');g.addColorStop(.35,'rgba(255,255,255,.3)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
 const mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),color,transparent:true,opacity:.42,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false});
 mat.name='Light spill | '+color;mat.userData.noShadow=true;glows.set(color,mat);return mat;
}
export function spill(parent,x,y,z,w,d,color=0xffbe62,vertical=false){
 const o=mesh(parent,'Local light spill',cached('plane',()=>new T.PlaneGeometry(1,1)),glowMaterial(color),x,y,z);
 o.scale.set(w,d,1);if(!vertical)o.rotation.x=-Math.PI/2;o.renderOrder=2;return o;
}
export function foundation(parent,w,d,p){
 octagon(parent,'Chamfered concrete plinth',0,.19,0,w,d,.38,p.concrete,.5);
 octagon(parent,'Inset service deck',0,.41,0,w-.4,d-.4,.08,p.edge,.4);
 for(const x of [-w*.42,w*.42])for(const z of [-d*.42,d*.42]){
  box(parent,'Recessed corner guide',x,.47,z,.75,.045,.24,p.dark,.01);
  box(parent,'Light | apron guide',x,.50,z,.54,.035,.075,p.cyan,.01);
 }
}
export function barrel(parent,x,y,z,p){
 cyl(parent,'Service drum',x,y+.4,z,.3,.8,p.dark,16);
 for(const dy of [.12,.65])cyl(parent,'Drum band',x,y+dy,z,.31,.055,p.edge,16);
 cyl(parent,'Drum cap',x,y+.81,z,.27,.04,p.metal,16);
}
export function crate(parent,x,y,z,p){
 box(parent,'Supply crate',x,y+.37,z,.78,.74,.78,p.edge,.04);
 for(const a of [-.28,.28])box(parent,'Crate strap',x+a,y+.38,z,.07,.79,.84,p.metal,.01);
}
