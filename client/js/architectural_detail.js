import * as T from 'three';
import {palette,material,box,cyl,beam,pipe,plate,mesh} from './architecture_kit.js?v=11';

// Added structure has real thickness and follows the mechanical parent. Geometry
// remains separate until tank3d's material batching / fracture snapshot stages.
// All positions are metres; Y up. No gameplay state or building footprint changes.
function group(parent,name){const g=new T.Group();g.name=name;parent.add(g);return g;}
function pipeCurve(parent,name,points,r,mat){
 return mesh(parent,name,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,'centripetal'),18,r,8,false),mat);
}
function bolt(parent,name,x,y,z,r,mat,axis='z'){
 const o=cyl(parent,name,x,y,z,r,.045,mat,6);
 if(axis==='z')o.rotation.x=Math.PI/2;if(axis==='x')o.rotation.z=Math.PI/2;return o;
}
function doorPanel(parent,name,x,y,z,w,h,p){
 const g=group(parent,name);g.position.set(x,y,z);
 box(g,name+' neoprene seal',0,0,0,w+.08,h+.08,.065,p.black,.015);
 box(g,name+' brushed face',0,0,.035,w,h,.075,p.metal,.025);
 for(const dx of [-w*.43,w*.43])for(const dy of [-h*.42,h*.42])bolt(g,name+' captive corner fixing',dx,dy,.085,.045,p.pipe);
 box(g,name+' latch',w*.30,0,.105,.10,.25,.06,p.edge,.018);
 return g;
}
function ladder(parent,name,x,y,z,height,p){
 const g=group(parent,name);
 for(const dx of [-.28,.28])beam(g,name+' stiles',[x+dx,y,z],[x+dx,y+height,z],.042,p.pipe,8);
 for(let dy=.17;dy<height;dy+=.32)beam(g,name+' tread',[x-.29,y+dy,z],[x+.29,y+dy,z],.036,p.pipe,8);
 for(const dy of [.35,height-.25])for(const dx of [-.28,.28])beam(g,name+' wall bracket',[x+dx,y+dy,z],[x+dx,y+dy,z-.25],.035,p.edge,8);
 return g;
}
function walkway(parent,name,x,y,z,w,d,p,rails=true){
 const g=group(parent,name);
 box(g,name+' frame',x,y,z,w,.15,d,p.edge,.025);
 for(let dx=-w/2+.09;dx<w/2;dx+=.26)box(g,name+' pressed grating',x+dx,y+.09,z,.045,.035,d-.09,p.pipe,0);
 if(rails){
  for(const dx of [-w/2,w/2])beam(g,name+' railing post',[x+dx,y,z-d/2],[x+dx,y+1.0,z-d/2],.035,p.edge,8);
  for(const dy of [.52,1.0])beam(g,name+' railing',[x-w/2,y+dy,z-d/2],[x+w/2,y+dy,z-d/2],.035,p.pipe,8);
 }
 return g;
}
function barracks(parent,p){
 // Side service spine and a roof access ladder explain how the armored bunker
 // is serviced. Both stay behind the entry plane at z=4.4.
 for(const side of [-1,1]){
  const x=side*4.45;
  for(const z of [-2.25,0,2.25]){
   for(const y of [1.06,2.09])for(const dz of [-.56,.56])bolt(parent,'Barracks hatch fixing',x+side*.075,y,z+dz,.055,p.pipe,'x');
   box(parent,'Hatch drain lip',x+side*.08,.87,z,.095,.10,1.76,p.edge,.015);
  }
  pipeCurve(parent,'Barracks armored cable raceway',[[x,.78,-3.25],[x,2.58,-3.03],[x,2.74,-.15],[x,2.74,2.87]],.065,p.edge);
  for(const z of [-2.7,-.9,1.3,2.6])box(parent,'Cable raceway wall clamp',x+side*.055,2.75,z,.10,.21,.085,p.pipe,.01);
 }
 const access=ladder(parent,'Barracks roof access',0,.57,0,3.70,p);
 access.position.set(-4.58,0,-.30);access.rotation.y=-Math.PI/2;
 box(parent,'Barracks roof access plate',-3.21,4.38,-1.87,1.18,.10,1.62,p.edge,.035);
 for(const x of [-3.67,-2.75])for(const z of [-2.51,-1.23])bolt(parent,'Roof access captive stud',x,4.45,z,.045,p.pipe,'y');
 for(const x of [-1.36,1.36])for(const y of [.70,2.39])bolt(parent,'Entrance frame anchor',x,y,4.34,.08,p.pipe);
 for(const x of [-3.78,3.78])box(parent,'Barracks rib cast base shoe',x,.68,3.66,.83,.26,.75,p.edge,.04);
}
function refinery(parent,p){
 // The original trim cylinders carried end caps. Open their mouths and retain
 // a deep, dark inner lining so an exhaust never reads as a sealed drum lid.
 const body=parent.parent,stacks=[];
 body.traverse(o=>{if(!o.isMesh)return;
  if(o.name==='Stack cast rim')o.geometry=new T.CylinderGeometry(1.22,1.22,.25,32,1,true);
  if(o.name==='Stack identification band')o.geometry=new T.CylinderGeometry(1.14,1.18,.61,32,1,true);
  if(o.name==='Open exhaust well'){o.position.y=7.12;stacks.push([o.position.x,o.position.z]);}
 });
 for(const [x,z] of stacks){
  cyl(parent,'Refinery soot lined exhaust throat',x,7.39,z,1.08,.56,p.black,32,1.08,true);
  const lip=mesh(parent,'Refinery rolled exhaust lip',new T.TorusGeometry(1.15,.06,8,40),p.pipe,x,7.65,z);lip.rotation.x=Math.PI/2;
 }
 // A rear grated catwalk links the stack ladders. The entire +X docking column
 // (x>5.3) stays free, including all added conduits and access hardware.
 walkway(parent,'Rear process maintenance catwalk',-4.7,1.14,-7.19,8.6,1.32,p);
 for(const x of [-8.5,-5,-1])beam(parent,'Catwalk wall bracket',[x,.56,-7.0],[x,1.10,-7.6],.075,p.edge);
 ladder(parent,'Rear refinery access ladder',-8.20,.55,-7.91,1.61,p);
 pipeCurve(parent,'Insulated stack pressure crossover',[[-5.81,5.48,-5.45],[-5.3,5.48,-5.45],[-5.1,5.95,-5.45],[-3.70,5.95,-5.45]],.17,p.pipe);
 for(const [x,y] of [[-5.78,5.48],[-3.73,5.95]]){
  const flange=cyl(parent,'Pressure manifold ring flange',x,y,-5.45,.25,.09,p.edge,20);flange.rotation.z=Math.PI/2;
 }
 for(const x of [-7.7,-1]){
  for(const dx of [-.81,.81])for(const y of [.87,2.45])bolt(parent,'Process cabinet face fastener',x+dx,y,4.86,.065,p.pipe);
  pipeCurve(parent,'Cabinet sensor wiring',[[x+.83,2.64,4.26],[x+1.15,2.74,4.23],[x+1.2,1.00,4.27],[x+1.5,.70,4.27]],.040,p.edge);
 }
 for(const x of [-8.76,-6.44])for(const y of [.79,2.26])bolt(parent,'Control kiosk panel stud',x,y,7.04,.058,p.pipe);
 doorPanel(parent,'Kiosk electrical fuse panel',-7.6,1.06,7.02,1.72,.54,p);
 // Thick segmented footings carry the process hall down into the apron.
 for(const z of [-3.5,3.35])for(const x of [-8.8,1.75]){
  box(parent,'Process arch base casting',x,.70,z,.58,.34,.91,p.edge,.045);
  for(const dz of [-.30,.30])bolt(parent,'Arch footing anchor bolt',x,.9,z+dz,.07,p.pipe,'y');
 }
}
function radar(parent,hull,p){
 const dish=hull.getObjectByName('Main parabolic reflector');
 if(dish){
  const ribs=group(dish,'Reflector rear radial ribwork');
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4;
   const pts=[.42,1.50,2.55,3.53].map(r=>[Math.cos(a)*r,Math.sin(a)*r,.073*r*r-.15]);
   pipeCurve(ribs,'Reflector back stiffener',pts,.060,p.edge);
  }
  const hub=cyl(ribs,'Reflector rear bearing cover',0,0,-.17,.54,.18,p.metal,24);hub.rotation.x=Math.PI/2;
 }
 for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const g=group(parent,'Radar foundation anchor detail');g.rotation.y=a;
  box(g,'Cast antenna support shoe',0,.62,4.45,1.20,.22,.91,p.edge,.04);
  for(const x of [-.40,.40])for(const z of [4.16,4.7])bolt(g,'Antenna anchor stud',x,.78,z,.065,p.pipe,'y');
 }
 const c=doorPanel(parent,'Radar junction cabinet',-2.2,1.20,3.73,1.02,.98,p);c.rotation.y=-.48;
 pipeCurve(parent,'Radar pedestal feeder bundle',[[-2.6,.68,3.42],[-2.1,1.12,2.9],[-1.75,2.66,1.8],[-1.42,4.15,.99]],.070,p.edge);
}
function repair(parent,p){
 for(const side of [-1,1]){
  const x=side*6.83;
  for(const z of [-3.7,-.2,3.3]){
   const g=doorPanel(parent,'Repair compressor access',x,1.25,z,1.9,.98,p);g.rotation.y=side*Math.PI/2;
  }
  // The return hose remains outside the 5.8 m vehicle lift well.
  pipeCurve(parent,'Repair hydraulic feed',[[side*4.54,.8,-4.8],[side*4.25,1.18,-2.8],[side*4.25,1.00,2.6],[side*4.54,.85,4.7]],.060,p.pipe);
  for(const z of [-3,0,3])box(parent,'Hydraulic feed clamp',side*4.23,1.08,z,.09,.18,.15,p.edge,.01);
  for(const x2 of [side*5.3,side*6.1])for(const y of [6.28,6.78])bolt(parent,'Crane bridge splice plate fixing',x2,y,-2.96,.075,p.pipe);
 }
 box(parent,'Hoist I beam lower flange',0,6.07,-3.80,11.10,.11,.89,p.pipe,.025);
 for(const x of [-.82,.82]){
  const a=cyl(parent,'Hoist trolley bearing wheel',x,6.13,-3.18,.17,.13,p.edge,16);a.rotation.x=Math.PI/2;
 }
 ladder(parent,'Crane service ladder',-6.10,.54,-4.69,6.01,p);
}
function factory(hull,p){
 // Attach to the exported Wall/Equipment nodes so assembly clips remain valid.
 for(const [node,side] of [['WallL',1],['WallR',-1]]){
  const anchor=hull.getObjectByName(node);if(!anchor)continue;
  const g=group(anchor,'Factory '+node+' service detail');
  pipeCurve(g,'Factory continuous wall conduit',[[-7.1,1.58,side*6.67],[-6.4,1.76,side*6.74],[4.9,1.76,side*6.74],[6.2,1.25,side*6.74]],.068,p.pipe);
  for(const x of [-6,-2,2,6]){
   box(g,'Factory wall service seam',x,1.10,side*6.75,.045,1.12,.05,p.dark,0);
   for(const y of [.68,1.44])bolt(g,'Factory wall plate stud',x+.25,y,side*6.79,.058,p.pipe);
  }
 }
 const parent=hull.getObjectByName('Equipment');if(!parent)return null;
 const g=group(parent,'Factory machinery maintenance detail');
 walkway(g,'Factory side service gangway',-.6,.88,7.53,8.7,.70,p);
 for(const x of [-4.2,3.0])beam(g,'Gangway angled mounting bracket',[x,.47,6.8],[x,.79,7.64],.07,p.edge);
 const ladderNode=ladder(g,'Control drum service ladder',-7.20,.48,7.01,4.63,p);
 ladderNode.rotation.y=.05;
 return g;
}
function refineTurretMaterials(hull){
 const mats=new Map();hull.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])mats.set(m.name,m);});
 const team=mats.get('TeamColor | orchid'),silver=mats.get('Armor | silver'),edge=mats.get('Armor | machined edges'),steel=mats.get('Tracks | dark steel');
 if(!team||!silver||!edge||!steel)return null;
 // One roof ownership field; all supports, receiver armor and ammunition steel
 // are neutral. Reassign materials only: frozen AO and rigid-body meshes match.
 hull.traverse(o=>{if(!o.isMesh)return;
  if(/^(Team_foot|Base_flange|Orange_barrel_band)/.test(o.name))o.material=edge;
  else if(o.name==='Orange_receiver')o.material=silver;
  else if(/^(Ammo_drum|Belt_housing)/.test(o.name))o.material=steel;
  else if(o.name==='Top_silver_panel')o.material=team;
 });
 return null;
}
export function addArchitecturalDetail(kind,hull){
 if(hull.userData.architecturalDetail)return null;
 hull.userData.architecturalDetail=true;
 // HQ already has a dense connected mechanical rig. Unparented dressing would
 // float outside the MCV during packing; retain the authored joint assemblies.
 if(kind==='turret')return refineTurretMaterials(hull);
 if(kind==='hq'||kind==='mcv'||kind==='power')return null;
 const p=palette();p.pipe=material('Metal | brushed pipe',0x8a8d8f,.82,.29);
 const floor=hull.getObjectByName('Foundation'),footprints={barracks:[10.8,10.8],refinery:[21.8,16.3],radar:[10.8,10.8],repair:[16.2,16.2]};
 if(floor&&footprints[kind]){
  const [w,d]=footprints[kind],g=group(floor,'Concrete apron detail');
  box(g,'Concrete apron wearing course',0,.465,0,w-.60,.025,d-.60,p.concrete,.02);
  for(let x=-w/2+3.25;x<w/2-.6;x+=3.25)box(g,'Concrete expansion joint',x,.48,0,.026,.009,d-.63,p.dark,0);
  for(let z=-d/2+3.25;z<d/2-.6;z+=3.25)box(g,'Concrete expansion joint',0,.48,z,w-.63,.009,.026,p.dark,0);
 }
 if(kind==='factory')return factory(hull,p);
 const parent=hull.getObjectByName('Superstructure');if(!parent)return null;
 const g=group(parent,'Architectural service detail');
 if(kind==='barracks')barracks(g,p);
 if(kind==='refinery'){
  refinery(g,p);
  parent.traverse(o=>{if(!o.isMesh||!o.geometry.parameters?.openEnded)return;
   if(!/TeamColor/.test(o.material.name))o.material=o.material.clone();o.material.side=T.DoubleSide;
  });
 }
 if(kind==='radar')radar(g,hull,p);
 if(kind==='repair')repair(g,p);
 return g;
}
