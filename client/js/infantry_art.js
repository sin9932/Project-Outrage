import * as T from 'three';
import {createHumanRig,ENGINEER_ART,sampleEngineerMotion} from './engineer_art.js?v=21';
import {applyInfantryClip,infantryClip,infantryFacing,INFANTRY_GAIT} from './rifleman_motion.js?v=21';
export const INFANTRY_ART=Object.freeze({...ENGINEER_ART,renderSpan:8,modelScale:1.34});
// Shared human anatomy, separate equipment and motion. +Y up, +Z muzzle forward.
// All dimensions below are hull metres. Runtime team tint is shoulder armor only.
export function createInfantry(){
 const a=createHumanRig(),r=a.rig;a.hull.scale.setScalar(INFANTRY_ART.modelScale);
 const remove=[];
 a.model.traverse(o=>{
  if(/Hardhat|Vest opening|Pocket welt|Tailored open|Folded shirt collar|Watch|Wristwatch|Boot lace/.test(o.name))remove.push(o);
  if(o.isMesh){
   const m=o.material.clone();o.material=m;
   if(/cotton workwear/.test(m.name))m.color.setHex(0x454a45);
   if(/shirt|protective vest/.test(m.name))m.color.setHex(0x777d70);
   if(/leather boots/.test(m.name))m.color.setHex(0x292c28);
  }
 });
 remove.forEach(o=>o.removeFromParent());r.bag.clear();
 r.pelvis.scale.set(1,1,1);
 const material=(name,color,roughness,metalness=0)=>{const m=new T.MeshStandardMaterial({color,roughness,metalness});m.name=name;m.userData.organic=true;return m;};
 const steel=material('Rifleman | worn olive steel',0x909687,.54,.55),rim=material('Rifleman | polished armor edges',0xc3c5b3,.37,.7);
 const dark=material('Rifleman | armor underlay',0x252c29,.87),leather=material('Rifleman | brown webbing',0x765134,.92),flap=material('Rifleman | pouch flaps',0xa67b49,.82);
 const team=material('TeamColor | rifleman shoulder armor',0xffffff,.54,.3),gunmetal=material('AK47 | blued steel',0x333d3e,.4,.72),wood=material('AK47 | laminated walnut',0x89502a,.66),sight=material('AK47 | edge highlights',0x737d79,.4,.7);
 // Deterministic finish: small chips, scratches and broad stains, no random per-frame work.
 const tex=document.createElement('canvas');tex.width=tex.height=256;const c=tex.getContext('2d');c.fillStyle='#ccccbd';c.fillRect(0,0,256,256);
 let seed=21847;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<1500;i++){const v=140+Math.floor(rand()*100);c.fillStyle='rgb('+v+','+v+','+v+')';c.fillRect(rand()*256,rand()*256,rand()*4+.5,rand()*2+.5);}
 for(let i=0;i<90;i++){c.strokeStyle=i%3?'#b0b1a4':'#e8e8d6';c.lineWidth=.5;c.beginPath();let x=rand()*256,y=rand()*256;c.moveTo(x,y);c.lineTo(x+rand()*20,y+rand()*4);c.stroke();}
 const t=new T.CanvasTexture(tex);t.colorSpace=T.SRGBColorSpace;for(const m of [steel,team,leather,flap]){m.map=t;m.bumpMap=t;m.bumpScale=.0018;}
 const add=(p,n,g,m,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.name=n;o.position.set(x,y,z);p.add(o);return o;};
 const box=(p,n,x,y,z,w,h,d,m)=>add(p,n,new T.BoxGeometry(w,h,d),m,x,y,z);
 const ell=(p,n,x,y,z,w,h,d,m)=>{const o=add(p,n,new T.SphereGeometry(1,24,16),m,x,y,z);o.scale.set(w,h,d);return o;};
 const panel=(p,n,points,depth,m,x=0,y=0,z=0,bevel=.014)=>{const shape=new T.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();return add(p,n,new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,steps:1,curveSegments:4}),m,x,y,z);};
 const line=(p,n,pts,radius,m)=>add(p,n,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v))),18,radius,6,false),m);
 const chest=[[-.245,.05],[-.28,.38],[-.23,.53],[.23,.53],[.28,.38],[.245,.05]];
 panel(r.torso,'Brown armored carrier',chest,.07,leather,0,0,.15,.025);
 panel(r.torso,'Shaped steel breastplate',[[-.185,.12],[-.21,.38],[-.16,.45],[.16,.45],[.21,.38],[.185,.12]],.035,steel,0,0,.238,.026);
 panel(r.torso,'Steel back plate',[[-.18,.10],[-.205,.39],[-.15,.47],[.15,.47],[.205,.39],[.18,.10]],.030,steel,0,0,-.20,.030);
 for(const s of [-1,1]){
  line(r.torso,'Leather shoulder harness',[[s*.23,.07,.255],[s*.24,.42,.255],[s*.23,.65,.14],[s*.22,.62,-.21],[s*.22,.12,-.24]],.027,leather);
  box(r.torso,'Harness steel buckle',s*.232,.46,.285,.062,.065,.015,rim);
  for(let j=0;j<2;j++)panel(r.torso,'Belt ammunition pouch',[[-.056,-.085],[-.062,.065],[.062,.065],[.056,-.085]],.073,leather,s*(.08+j*.14),-.06,.18,.009);
  for(let j=0;j<2;j++)box(r.torso,'Pouch cap',s*(.08+j*.14),-.002,.264,.118,.045,.018,flap);
 }
 for(let i=0;i<2;i++){
  const s=i?1:-1;
  ell(r.arms[i],'Shoulder flexible underlap',0,-.02,0,.153,.15,.137,dark);
  const cap=add(r.arms[i],'Faction steel shoulder shell',new T.SphereGeometry(1,12,12),team,0,.014,0);cap.scale.set(.162,.115,.150);
  panel(r.arms[i],'Segmented lower pauldron',[[-.105,-.12],[-.125,-.01],[.125,-.01],[.105,-.12]],.024,team,0,-.02,.128,.012);
  panel(r.elbows[i],'Forearm vambrace',[[-.058,-.26],[-.083,-.06],[.078,-.04],[.055,-.26]],.024,steel,0,0,.064,.012);
  panel(r.knees[i],'Angular steel kneecap',[[-.079,-.06],[-.085,.025],[0,.07],[.085,.025],[.079,-.06],[0,-.088]],.026,steel,0,0,.088,.01);
  ell(r.knees[i],'Boot gaiter',0,-.41,-.01,.098,.16,.097,dark);
  box(r.knees[i],'Gaiter buckle',s*.09,-.31,.005,.024,.038,.05,flap);
  for(let j=0;j<2;j++)box(r.torso,'Side utility pouch',s*.255,-.07,-.03-j*.13,.11,.15,.10,leather);
 }
 const helmet=add(r.head,'Steel combat helmet',new T.SphereGeometry(1,32,20,0,Math.PI*2,0,Math.PI*.59),steel,0,.11,-.018);helmet.scale.set(.199,.234,.201);
 line(r.head,'Helmet crown reinforcing rib',[[0,.13,.18],[0,.30,.105],[0,.347,-.017],[0,.30,-.14],[0,.09,-.215]],.009,rim);
 for(const s of [-1,1]){
  panel(r.head,'Helmet cheek guard',[[-.04,-.06],[-.055,.07],[.045,.07],[.045,-.065]],.024,steel,s*.155,-.015,.024,.006);
  line(r.head,'Chin strap',[[s*.175,.0,.014],[s*.14,-.15,.07],[0,-.21,.08]],.012,dark);
 }
 ell(r.head,'Short dark beard',0,-.148,.105,.103,.060,.047,dark);
 const gun=new T.Group();gun.name='AK47';a.hull.add(gun);r.weapon=gun;
 // Rifle axis +Z, receiver origin. Conventional curved box magazine, not drum.
 box(gun,'AK milled receiver',0,0,0,.072,.10,.34,gunmetal);
 ell(gun,'AK receiver cover',0,.052,-.006,.039,.025,.164,gunmetal);
 box(gun,'AK wooden foregrip',0,-.004,.265,.074,.073,.21,wood);
 const stock=panel(gun,'AK walnut buttstock',[[.15,.015],[.45,.008],[.46,-.12],[.35,-.10],[.24,-.044],[.15,-.04]],.065,wood,-.032,0,0,.008);stock.rotation.y=Math.PI/2;
 box(gun,'Steel buttplate',0,-.032,-.48,.087,.126,.012,gunmetal);
 const barrel=add(gun,'AK barrel',new T.CylinderGeometry(.014,.016,.38,12),gunmetal,0,.025,.55);barrel.rotation.x=Math.PI/2;
 const gas=add(gun,'AK gas tube',new T.CylinderGeometry(.015,.015,.26,12),gunmetal,0,.070,.36);gas.rotation.x=Math.PI/2;
 box(gun,'Front sight post',0,.074,.693,.024,.102,.018,gunmetal);
 const ring=add(gun,'Front sight hood',new T.TorusGeometry(.023,.005,6,12),sight,0,.122,.693);
 box(gun,'Rear sight',0,.091,.10,.040,.025,.050,sight);
 const mag=panel(gun,'AK curved magazine',[[-.07,0],[.055,0],[.07,-.13],[.13,-.29],[.015,-.32],[-.045,-.19]],.054,gunmetal);
 mag.rotation.y=Math.PI/2;mag.position.set(-.027,-.04,.052);
 for(let j=0;j<3;j++)line(gun,'Magazine stamped rib',[[.03,-.08,.025+j*.021],[.03,-.20,.045+j*.021],[.03,-.32,.09+j*.021]],.0035,sight);
 const grip=box(gun,'AK pistol grip',0,-.133,-.105,.049,.15,.055,wood);grip.rotation.x=-.25;
 line(gun,'Trigger guard',[[-.028,-.045,-.085],[-.028,-.11,-.06],[-.028,-.105,.015],[-.028,-.045,.024]],.004,gunmetal);
 box(gun,'Charging handle',.052,.024,.032,.065,.013,.028,sight);
 line(gun,'Receiver seam',[[.039,.02,-.14],[.039,.02,.14]],.0025,sight);
 const muzzle=new T.Group();muzzle.name='InfantryMuzzle';muzzle.position.set(0,.025,.75);gun.add(muzzle);r.muzzle=muzzle;
 a.extraParts.push(gun);a.materials=[team];return a;
}
export function poseInfantry(asset,u,time,cache,motion){
 const state=sampleEngineerMotion(u,time,cache,motion,INFANTRY_GAIT),clip=globalThis.OUTank3D?.baking&&u._artClip?u._artClip:infantryClip(u,time,state);
 asset.model.rotation.y=Math.PI/2-motion.fromDir(infantryFacing(u));
 applyInfantryClip(asset,clip);Object.assign(state.prev,{x:u.x,y:u.y,seen:time});cache.set(u.id,state.prev);
}
