import * as THREE from 'three';

// Render-only six-wheel IFV. Metres, +Y up, +Z forward.
// Existing simulation owns heading, weapons, passengers and selection.
export const IFV_ART = window.OUIFV;
export function createIFV() {
  const model=new THREE.Group(),hull=new THREE.Group(),turret=new THREE.Group(),barrel=new THREE.Group(),wheels=[];
  model.add(hull);hull.add(turret);turret.position.set(0,IFV_ART.turretHeight,IFV_ART.turretForward);turret.add(barrel);
  const mat=(name,color,metalness,roughness)=>{const m=new THREE.MeshStandardMaterial({color,metalness,roughness});m.name=name;return m;};
  const armor=mat('IFV | silver armor',0xa9b5bd,.35,.67),frame=mat('IFV | graphite',0x46535f,.35,.72);
  const black=mat('IFV | wells',0x0d1418,.1,.88),rubber=mat('IFV | rubber',0x171a1a,.02,.9);
  const team=mat('TeamColor | IFV',0xffffff,.25,.67),glass=mat('IFV | glass',0x152a37,.3,.32);
  const box=(parent,name,x,y,z,w,h,d,m=armor)=>{
    const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.name=name;o.position.set(x,y,z);parent.add(o);return o;
  };
  const cyl=(parent,name,x,y,z,r,h,m=frame,axis='y')=>{
    const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,16),m);o.name=name;o.position.set(x,y,z);
    if(axis==='x')o.rotation.z=Math.PI/2;if(axis==='z')o.rotation.x=Math.PI/2;parent.add(o);return o;
  };
  // Sloped glacis and angled side armour, without inflated rounded corners.
  const verts=[-1.03,.57,-2.08,1.03,.57,-2.08,1.03,.57,2.08,-1.03,.57,2.08,
               -.87,1.64,-1.86,.87,1.64,-1.86,.87,1.64,1.33,-.87,1.64,1.33];
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setIndex([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7].reverse());geo.computeVertexNormals();
  const shell=new THREE.Mesh(geo.toNonIndexed(),armor);shell.geometry.computeVertexNormals();shell.geometry.setIndex(Array.from({length:shell.geometry.attributes.position.count},(_,i)=>i));hull.add(shell);
  box(hull,'Belly plate',0,.61,0,1.92,.27,3.85,frame);
  for(const x of [-1.13,1.13]){
    box(hull,'Fender rail',x,1.08,0,.42,.12,4.12,frame);
    box(hull,'Faction shoulder armor',x*.84,1.47,-.22,.13,.37,2.78,team);
    box(hull,'Faction roof shoulder',x*.62,1.666,-.37,.34,.045,2.66,team);
    for(const z of [-1.35,0,1.35]){
      const wheel=new THREE.Group();wheel.position.set(x,.49,z);hull.add(wheel);wheels.push(wheel);
      cyl(wheel,'All terrain tire',0,0,0,.46,.31,rubber,'x');
      cyl(wheel,'Wheel dish',Math.sign(x)*.18,0,0,.29,.055,armor,'x');
      cyl(wheel,'Wheel bearing',Math.sign(x)*.22,0,0,.10,.065,frame,'x');
      for(let a=0;a<6;a++)cyl(wheel,'Wheel bolt',Math.sign(x)*.22,Math.sin(a*Math.PI/3)*.19,Math.cos(a*Math.PI/3)*.19,.026,.03,frame,'x');
      for(let a=0;a<16;a++){const lug=box(wheel,'Tire tread',0,Math.sin(a*Math.PI/8)*.449,Math.cos(a*Math.PI/8)*.449,.33,.07,.10,rubber);lug.rotation.x=-a*Math.PI/8;}
    }
    for(const z of [-1.1,-.35,.4]) {
      box(hull,'Armor seam',x*.90,1.40,z+.32,.04,.34,.025,frame);
      for(const dz of [-.22,.22])cyl(hull,'Panel rivet',x*.885,1.43,z+dz,.025,.025,armor,'x');
    }
  }
  for(const x of [-.46,.46]){
    box(hull,'Windshield frame',x,1.62,1.05,.63,.045,.39,frame);
    box(hull,'Armored visor',x,1.65,1.05,.51,.025,.24,glass);
    box(hull,'Headlight recess',x*1.55,1.00,1.96,.24,.16,.035,black);
    box(hull,'Headlight lens',x*1.55,1.00,1.984,.16,.09,.02,armor);
  }
  box(hull,'Rear ramp inset',0,1.11,-2.035,1.42,.79,.055,black);
  box(hull,'Rear ramp',0,1.13,-2.071,1.25,.65,.035,frame);
  for(const x of [-.48,.48])box(hull,'Ramp hinge',x,.79,-2.10,.22,.1,.1,armor);
  for(let z=-1.65;z<-.6;z+=.14)box(hull,'Engine deck louvre',0,1.674,z,1.1,.035,.065,frame);
  cyl(turret,'Turret bearing',0,-.07,0,.66,.15,black);
  const missile=new THREE.Group(),occupied=new THREE.Group(),repair=new THREE.Group();turret.add(missile,occupied,repair);
  missile.name='IFV_Missile';occupied.name='IFV_GunDome';repair.name='IFV_Repair';
  box(missile,'Weapon cradle',0,.15,0,1.15,.42,1.02,frame);
  for(const x of [-.59,.59]){
    box(missile,'Missile pod',x,.30,.12,.31,.49,1.16,team);
    box(missile,'Pod top service inset',x,.56,-.12,.16,.035,.34,frame);
    for(const y of [.19,.4])cyl(missile,'Launcher bore',x,y,.712,.085,.015,black,'z');
  }
  const dome=new THREE.Mesh(new THREE.SphereGeometry(.69,20,10,0,Math.PI*2,0,Math.PI/2),armor);
  dome.position.y=.07;dome.scale.set(1,.76,1.08);occupied.add(dome);
  cyl(occupied,'Faction turret collar',0,.08,0,.70,.23,team);
  cyl(occupied,'Commander hatch',0,.62,-.13,.27,.08,frame);
  box(occupied,'Faction roof badge',0,.68,-.13,.32,.025,.22,team);
  for(const x of [-.42,.42])box(occupied,'Vision slit',x,.27,.51,.17,.07,.07,black);
  box(repair,'Maintenance head',0,.2,0,.82,.42,.8,team);
  box(repair,'Tool arm',0,.4,.65,.18,.18,1.1,frame);
  for(const x of [-.18,.18])box(repair,'Repair claw',x,.4,1.18,.09,.28,.32,frame);
  box(repair,'Service stripe',0,.43,-.1,.58,.04,.22,team);
  cyl(barrel,'Autocannon sleeve',0,.30,.74,.10,.65,frame,'z');
  cyl(barrel,'Autocannon barrel',0,.30,1.21,.055,.5,black,'z');
  const socket=(parent,name,x,y,z)=>{const n=new THREE.Object3D();n.name=name;n.position.set(x,y,z);parent.add(n);};
  socket(barrel,'IFV_MuzzleGun',0,IFV_ART.gunHeight,IFV_ART.gunForward);
  for(let i=0;i<2;i++)socket(missile,'IFV_MuzzleMissile_'+i,(i?1:-1)*IFV_ART.missileSide,IFV_ART.missileHeight,IFV_ART.missileForward);
  socket(repair,'IFV_MuzzleRepair',0,IFV_ART.repairHeight,IFV_ART.repairForward);
  cyl(turret,'Optic',0,.4,.46,.10,.08,glass,'z');
  cyl(hull,'Antenna',-.62,2.14,-1.37,.017,1.05,frame);
  return {model,hull,turret,barrel,wheels,materials:[team],weaponModes:{missile,occupied,repair}};
}
