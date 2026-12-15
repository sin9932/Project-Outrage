import * as THREE from 'three';

const C=globalThis.OURocket;
const vec=new THREE.Vector3(),forward=new THREE.Vector3(0,0,1);
const group=(parent,x=0,y=0,z=0)=>{
 const part=new THREE.Group();part.position.set(x,y,z);parent.add(part);return part;
};
function paint(name,color,metalness=.36,roughness=.57){
 const m=new THREE.MeshStandardMaterial({color,metalness,roughness});m.name=name;return m;
}
function palette(){
 const lamp=paint('Light | Longbow',0xffe3a0);lamp.emissive.set(0xffb658);lamp.emissiveIntensity=2;
 return {team:paint('TeamColor | Longbow',0xffffff,.22,.51),ivory:paint('Ceramic | ivory',0xebe6d5,.16,.42),
  steel:paint('Armor | brushed',0xb6b7a5),dark:paint('Frame | graphite',0x303638),
  olive:paint('Armor | olive',0x818266),tire:paint('Rubber | tire',0x242325,.02,.91),
  glass:paint('Cab | glass',0x1c364c,.52,.22),lamp};
}
function put(parent,geometry,m,x,y,z){
 const mesh=new THREE.Mesh(geometry,m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
const box=(p,m,x,y,z,w,h,d)=>put(p,new THREE.BoxGeometry(w,h,d),m,x,y,z);
function round(p,m,x,y,z,r,h,axis='z',end=r){
 const o=put(p,new THREE.CylinderGeometry(end,r,h,20),m,x,y,z);
 if(axis==='z')o.rotation.x=Math.PI/2;
 if(axis==='x')o.rotation.z=-Math.PI/2;
 return o;
}
// Same mesh on the rack and in flight. Its origin is the visual centre.
function projectile(p,m){
 const o=group(p);
 const ring=(a,b,r,mat,end=r)=>round(o,mat,0,0,(a+b)/2-C.center,r,b-a,'z',end);
 ring(0,.29,.37,m.dark,.45);ring(.29,.51,.48,m.steel);
 ring(.51,1.22,.51,m.ivory);ring(1.22,1.4,.52,m.team);
 ring(1.4,3.22,.51,m.ivory);ring(3.22,3.49,.516,m.dark);
 ring(3.49,4.53,.51,m.ivory,.485);ring(4.53,4.68,.49,m.steel);
 ring(4.68,5.23,.485,m.team,.40);ring(5.23,5.71,.40,m.team,.22);
 ring(5.71,C.length,.22,m.team,.015);
 for(let i=0;i<4;i++){
  const a=group(o);a.rotation.z=(i+.5)*Math.PI/2;
  const fin=new THREE.Shape();fin.moveTo(.42,-2.78);fin.lineTo(.98,-2.96);fin.lineTo(.98,-2.59);fin.lineTo(.43,-1.64);fin.closePath();
  const blade=put(a,new THREE.ExtrudeGeometry(fin,{depth:.065,bevelEnabled:false}),m.team,0,.032,0);
  blade.rotation.x=Math.PI/2;
 }
 return o;
}
export function createLongbow(flying=false){
 const model=new THREE.Group(),hull=group(model),m=palette(),wheels=[];
 const art={model,hull,wheels,materials:[m.team],config:C,turret:null,barrel:null,barrelRest:null,extraParts:[]};
 if(flying){projectile(hull,m);return art;}
 box(hull,m.dark,0,.79,0,2.19,.49,6.55);
 box(hull,m.olive,0,1.18,-.04,2.55,.34,6.52);
 box(hull,m.dark,0,.67,3.4,2.8,.34,.28);
 box(hull,m.steel,0,.82,3.53,2.44,.10,.06);
 box(hull,m.olive,0,1.48,2.3,2.52,1.18,2.12);
 box(hull,m.team,0,1.94,2.33,2.57,.43,2.12);
 box(hull,m.dark,0,1.23,3.38,1.44,.67,.11);
 for(let i=0;i<6;i++)box(hull,m.steel,0,1.01+.095*i,3.445,1.37,.033,.04);
 box(hull,m.glass,0,2.26,2.28,2.39,.69,1.96);
 box(hull,m.team,0,2.62,2.23,2.59,.17,2.13);
 box(hull,m.olive,0,2.72,2.23,2.48,.10,2.06);
 box(hull,m.dark,0,2.35,3.27,.09,.61,.06);
 for(const s of [-1,1]){
  box(hull,m.steel,s*.99,1.19,3.42,.43,.39,.16);
  box(hull,m.lamp,s*.99,1.19,3.51,.29,.22,.04);
  for(const z of [1.34,2.04,3.21])box(hull,m.team,1.19*s,2.31,z,.12,.58,.12);
  box(hull,m.dark,s*1.4,2.24,3.08,.32,.06,.07);
  box(hull,m.steel,s*1.56,2.26,3.08,.09,.37,.24);
  box(hull,m.dark,s*1.24,1.5,2.31,.08,.07,.32);
  box(hull,m.steel,1.23*s,1.19,2.07,.42,.1,1.65);
  box(hull,m.olive,1.14*s,1.06,.39,.53,.96,1.5);
  for(const z of [-.12,.83])box(hull,m.steel,s*1.15,1.10,z,.57,.92,.08);
  box(hull,m.team,1.13*s,1.38,-1.84,.51,.21,2.79);
  box(hull,m.steel,s*.92,1.53,-2.52,.37,.72,.74);
  round(hull,m.dark,s*1.10,C.bed,C.pivot,.25,.17,'x');
  for(const z of [-2.45,-1.06,2.1]){
   const w=group(hull,s*1.15,C.wheelRadius,z);wheels.push(w);
   round(w,m.tire,0,0,0,.54,.49,'x');
   for(let i=0;i<18;i++){
    const a=i*Math.PI/9;
    box(w,m.tire,0,.545*Math.cos(a),.545*Math.sin(a),.5,.067,.105).rotation.x=a;
   }
   round(w,m.steel,s*.25,0,0,.32,.053,'x');round(w,m.dark,s*.28,0,0,.24,.06,'x');
   round(w,m.olive,s*.32,0,0,.15,.08,'x');
  }
 }
 const bed=group(hull,0,C.bed,C.pivot);
 box(bed,m.dark,0,0,2.55,1.48,.18,5.28);
 for(const s of [-1,1]){
  box(bed,m.steel,s*.66,.14,2.52,.11,.24,5.18);
  for(let i=0;i<6;i++)box(bed,i%2?m.olive:m.dark,s*.71,.18,.25+i*.86,.17,.29,.63);
 }
 const rocket=projectile(bed,m);rocket.position.set(0,C.offset,C.center);
 return {...art,extraParts:[bed,rocket],bed,rocket};
}
export function poseLongbow(art,u){
 const {model,hull,bed,rocket}=art;
 hull.scale.setScalar(C.modelScale);
 if(bed){
  model.rotation.y=Math.PI/2-globalThis.OUTankMotion.readPose(u).bodyYaw;
  bed.rotation.x=-C.pose(u);rocket.visible=!u.emptyRack;
 }else{
  // Tangent in the game plane plus altitude. No directional atlas or yaw snaps.
  model.quaternion.setFromUnitVectors(forward,vec.set(u.nx,u.nz,u.ny).normalize());
 }
 model.updateMatrixWorld(true);
}
