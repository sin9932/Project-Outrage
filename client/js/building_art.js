import * as T from 'three';
import {palette,box,cyl,beam,plate,octagon,vent,slats,pipe,lightStrip,spill,foundation,barrel,crate,mesh} from './architecture_kit.js?v=13';

export const INDUSTRIAL_KINDS=['barracks','refinery','radar','repair','power'];
const CONFIG={barracks:{renderSpan:26,height:5.3},refinery:{renderSpan:43,height:10.5},radar:{renderSpan:36,height:13.5},repair:{renderSpan:36,height:7.8}};
function group(parent,name){const g=new T.Group();g.name=name;parent.add(g);return g;}

function barracks(base,body,p){
 foundation(base,10.8,10.8,p);
 // Original sprite: broad armoured bunker, clipped shoulders and four heavy
 // longitudinal ribs. The centre doorway remains visible on screen.
 const shell=plate(body,'Sloped armored barracks',[[-3.8,.5],[3.8,.5],[3.8,2.35],[2.70,4.02],[-2.70,4.02],[-3.8,2.35]],8.6,p.metal,0,0,0,.09);shell.rotation.y=Math.PI/2;
 box(body,'Recessed roof field',0,3.89,0,5.7,.12,6.9,p.dark,.04);
 for(const x of [-3.75,-1.25,1.25,3.75]){
  const rib=plate(body,'Bent armored roof frame',[[-4.05,.5],[-3.60,.5],[-3.55,2.38],[-2.70,3.94],[2.70,3.94],[3.55,2.38],[3.60,.5],[4.05,.5],[3.97,2.54],[2.94,4.35],[-2.94,4.35],[-3.97,2.54]],.52,p.edge,x,0,0,.05);rib.rotation.y=Math.PI/2;
  box(body,'Machined ridge',x,4.39,0,.52,.12,5.75,p.metal,.03);
 }
 // Two broad identification fields, surrounded by neutral structure.
 for(const x of [-2.5,2.5])box(body,'Faction shoulder panel',x,4.17,0,1.73,.11,4.9,p.team,.045);
 for(const z of [-2.8,0,2.8]){
  box(body,'Cross roof brace',0,4.33,z,8.1,.18,.28,p.metal,.035);
  if(z===0)for(const x of [-.63,.63])pipe(body,[[x,4.10,-2.4],[x,4.28,-2.0],[x,4.28,2.0],[x,4.10,2.4]],.09,p.edge);
 }
 box(body,'Door cavity',0,1.53,3.91,2.4,2.18,.13,p.black,.04);
 for(const x of [-1.35,1.35])box(body,'Door jamb',x,1.52,4.03,.35,2.36,.55,p.edge,.06);
 box(body,'Entrance lintel',0,2.75,4.07,3.0,.37,.75,p.metal,.07);
 for(let y=.63;y<2.55;y+=.2)box(body,'Security shutter slat',0,y,4.02,2.2,.12,.12,p.edge,.01);
 lightStrip(body,0,2.67,4.47,2.18,.14,.07,p);
 spill(base,0,.49,4.35,3.0,2.6,0x5acbdf);
 for(const x of [-3.65,3.65]){
  slats(body,x,1.65,3.98,.76,1.7,p);
  lightStrip(body,x,3.05,4.02,.68,.12,.06,p,p.warm);
  for(const z of [-1.8,1.8])pipe(body,[[x,.62,z],[x*1.1,1.1,z],[x*1.1,2.5,z]],.13,p.edge);
 }
 for(const side of [-1,1]){
  const x=side*4.39;
  for(const z of [-2.25,0,2.25]){
   box(body,'Recessed side service hatch',x,1.55,z,.08,1.5,1.72,p.dark,.025);
   box(body,'Raised side hatch panel',x+side*.045,1.55,z,.055,1.30,1.52,p.metal,.035);
   for(const dz of [-.56,.56])box(body,'Hatch hinge',x+side*.09,1.55,z+dz,.08,.58,.08,p.edge,.015);
  }
  box(body,'Continuous shoulder identity',x,3.17,0,.075,.33,5.35,p.team,.02);
  for(const z of [-1.65,1.65])pipe(body,[[x,.52,z],[x+side*.27,1.0,z],[x+side*.27,2.44,z]],.11,p.edge);
 }
 for(const x of [-1.1,1.1])vent(body,x,4.23,-1.95,.5,p);
 for(const [x,z] of [[-4.4,4.4],[4.5,3.6],[-4.4,-4.3]])barrel(base,x,.45,z,p);
 for(const [x,z] of [[4.5,-3.7],[4.5,-4.6]])crate(base,x,.45,z,p);
 beam(body,'Flag mast',[-4.3,.45,2.1],[-4.3,5.1,2.1],.055,p.edge);
 plate(body,'Folded identification pennant',[[0,0],[1.05,-.1],[.82,-.43],[1.1,-.86],[0,-.78]],.025,p.team,-4.3,4.85,2.1,0);
}

function refinery(base,body,p){
 foundation(base,21.8,16.3,p);
 // Source silhouette: twin tapered stacks, low sloped process hall, front
 // circular ore bowl. The +X docking column is kept clear for harvesters.
 const arc=(radius,rise)=>Array.from({length:25},(_,i)=>{const a=i*Math.PI/24;return [Math.cos(a)*radius,2.7+Math.sin(a)*rise];});
 plate(body,'Barrel vaulted process hall',[[-5.2,.5],[5.2,.5],...arc(5.2,2.1)],7.4,p.metal,-3.5,0,-.2,.04);
 for(const z of [-3.5,-.15,3.35]){
  const frame=[...arc(5.36,2.24),...arc(5.16,2.06).reverse()];
  plate(body,'Cast arched process rib',frame,z===3.35?.40:.22,z===3.35?p.team:p.edge,-3.5,0,z,.025);
  for(const side of [-1,1])box(body,'Process arch footing',-3.5+side*5.26,1.57,z,.26,2.16,.42,p.edge,.035);
 }
 for(const x of [-7.2,-2.3]){
  cyl(body,'Stack foundation',x,.95,-5.45,1.85,1.02,p.edge,32);
  cyl(body,'Tapered smelter stack',x,4.5,-5.45,1.63,6.4,p.metal,32,1.11,true);
  cyl(body,'Stack identification band',x,7.07,-5.45,1.18,.61,p.team,32,1.14);
  cyl(body,'Stack cast rim',x,7.51,-5.45,1.22,.25,p.edge,32);
  cyl(body,'Open exhaust well',x,7.66,-5.45,1.05,.045,p.black,32);
  for(const y of [1.82,3.65,5.52])cyl(body,'Stack reinforcing collar',x,y,-5.45,1.68-(y-1.4)*.08,.12,p.edge,32);
  box(body,'Stack maintenance riser',x+.72,4.25,-4.56,.13,5.5,.13,p.edge,.015);
  for(let y=1.65;y<6.8;y+=.42)box(body,'Riser step',x+.72,y,-4.45,.56,.075,.16,p.edge,.01);
  lightStrip(body,x,1.13,-3.87,.92,.20,.065,p,p.warm);
 }
 for(const x of [-6.1,-3.35,-.6])vent(body,x,2.79+2.1*Math.sqrt(1-((x+3.5)/5.2)**2),-.25,.74,p);
 box(body,'Control kiosk',-7.6,1.50,5.08,4.3,2.1,3.8,p.metal,.12);
 box(body,'Kiosk roof color',-7.6,2.61,5.08,4.1,.13,3.52,p.team,.04);
 for(const x of [-8.75,-7.55,-6.35])lightStrip(body,x,2.11,7.03,.81,.4,.065,p);
 // Recessed hot processing pan; receiver is separate from the drive-through lane.
 cyl(base,'Circular ore receiver',2.15,.80,3.4,2.42,.57,p.edge,40);
 cyl(base,'Deep receiver recess',2.15,1.10,3.4,2.17,.03,p.black,40);
 cyl(base,'Molten process core',2.15,1.125,3.4,1.91,.035,p.furnace,40);
 cyl(base,'Ore metering spindle',2.15,1.46,3.4,.39,.70,p.metal,20);
 const oreRotor=group(base,'Ore processing carousel');oreRotor.position.set(2.15,1.2,3.4);
 for(let i=0;i<12;i++){const a=i*Math.PI/6;box(oreRotor,'Metered ore lumps',Math.cos(a)*1.32,0,Math.sin(a)*1.32,.34,.24,.3,p.safety,.025);}
 spill(base,2.15,1.15,3.4,6.5,6.5,0xffab38);
 for(const x of [-4.8,-4.25,-3.7])pipe(body,[[x,4.98,2.5],[x,4.58,3.48],[x,1.25,3.63],[x+1.25,.8,4.1]],.095,p.edge);
 box(base,'Unloading approach',8.1,.49,0,5.7,.12,6.3,p.metal,.045);
 for(const z of [-2.9,2.9]){
  box(base,'Docking guide rail',8.0,.61,z,5.65,.14,.20,p.edge,.025);
  for(const x of [5.6,7.4,9.2])box(base,'Light | docking guide',x,.70,z,1.1,.045,.10,p.cyan,.01);
 }
 lightStrip(body,.35,3.42,3.69,2.05,.19,.07,p,p.warm);
 spill(base,.4,.54,4.7,3.5,4.7,0xffba5e);
 for(const z of [-6.5,-5.45,-4.4])barrel(base,4.30,.46,z,p);
 for(const x of [-7.7,-1.0]){
  box(body,'Forward processing cabinet',x,1.67,4.18,2.15,2.35,1.04,p.edge,.07);
  box(body,'Cabinet armored face',x,1.68,4.75,1.93,2.02,.13,p.metal,.04);
  slats(body,x,1.45,4.84,1.53,.90,p);
  lightStrip(body,x,2.41,4.85,1.55,.18,.05,p,p.warm);
 }
 for(let x=-9.8;x<5.1;x+=1.1){
  beam(base,'Operator deck rail',[x,.5,7.55],[x,1.2,7.55],.035,p.edge);
  if(x<4)beam(base,'Operator deck handrail',[x,1.2,7.55],[x+1.1,1.2,7.55],.038,p.metal);
 }
 box(body,'Process service band',-3.5,2.83,3.68,8.9,.18,.22,p.edge,.03);
 return oreRotor;
}

function radar(base,body,p){
 foundation(base,10.8,10.8,p);
 cyl(body,'Octagonal communications bunker',0,1.42,0,4.57,1.95,p.metal,8,3.38);
 cyl(body,'Recessed bunker roof',0,2.46,0,3.42,.2,p.edge,32);
 cyl(body,'Faction identity collar',0,2.72,0,3.28,.38,p.team,32);
 cyl(body,'Turntable top',0,2.97,0,3.15,.13,p.metal,32);
 cyl(body,'Antenna pedestal',0,4.0,0,1.82,2.1,p.metal,8,1.26);
 for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const g=group(body,'Structural antenna buttress');g.rotation.y=a;
  plate(g,'Swept pedestal support',[[-.28,2.97],[.28,2.97],[.23,5.1],[-.12,5.1]],1.3,p.edge,0,0,1.33,.04);
  beam(g,'Ground diagonal support',[-.3,.55,4.5],[-.3,2.65,3.15],.17,p.edge);
  beam(g,'Ground diagonal support',[.3,.55,4.5],[.3,2.65,3.15],.17,p.edge);
 }
 box(body,'Front access chamber',0,1.27,4.17,2.18,1.72,1.31,p.edge,.1);
 slats(body,0,1.22,4.85,1.69,1.48,p);
 lightStrip(body,0,2.19,4.82,1.81,.12,.07,p);
 spill(base,0,.5,4.6,3.5,2.4,0x4ce4ff);
 const azimuth=group(body,'Radar azimuth bearing');azimuth.position.y=5.34;
 cyl(azimuth,'Elevation pivot',0,.14,0,1.25,.36,p.edge,24);
 for(const x of [-.86,.86])beam(azimuth,'Elevation yoke',[x,.15,-.65],[x,3.25,-.65],.13,p.edge,12);
 const axle=cyl(azimuth,'Elevation trunnion',0,3.1,-.62,.25,2.3,p.metal,24);axle.rotation.z=Math.PI/2;
 const dish=group(azimuth,'Main parabolic reflector');dish.position.set(0,3.31,0);dish.rotation.set(-.38,.55,0);
 const points=Array.from({length:22},(_,i)=>{const r=i/21*3.75;return new T.Vector2(r,.073*r*r);});
 const geo=new T.LatheGeometry(points,64);geo.rotateX(Math.PI/2);
 const dishMat=p.ivory.clone();dishMat.side=T.DoubleSide;mesh(dish,'Ceramic reflector',geo,dishMat);
 const rim=new T.TorusGeometry(3.75,.115,8,64);mesh(dish,'Rolled dish rim',rim,p.edge,0,0,1.027);
 for(let i=0;i<3;i++){
  const a=i*Math.PI*2/3-Math.PI/2;
  beam(dish,'Feed support spar',[Math.cos(a)*3.55,Math.sin(a)*3.55,.96],[0,0,2.53],.057,p.edge);
 }
 const feed=cyl(dish,'Feed horn',0,0,2.5,.27,.47,p.edge,20);feed.rotation.x=Math.PI/2;
 lightStrip(dish,0,0,2.77,.24,.16,.05,p);
 const small=group(body,'Auxiliary satellite dish');small.position.set(4.0,5.15,1.35);small.rotation.set(-.30,.55,0);
 const sg=geo.clone();sg.scale(.35,.35,.35);mesh(small,'Auxiliary reflector',sg,dishMat);
 mesh(small,'Auxiliary rolled rim',new T.TorusGeometry(1.3125,.065,8,40),p.edge,0,0,.36);
 beam(body,'Auxiliary mast',[4.0,1.5,1.35],[4.0,5.1,1.35],.10,p.edge,12);
 beam(small,'Auxiliary feed',[0,-1.22,.33],[0,0,1.0],.045,p.edge);
 for(const x of [-3.1,3.1])lightStrip(body,x,1.25,2.93,.7,.15,.06,p,p.warm);
 return azimuth;
}

function repair(base,body,p){
 foundation(base,16.2,16.2,p);
 box(base,'Recessed maintenance well',0,.5,0,5.8,.025,11.3,p.black,.03);
 for(const x of [-2.25,2.25]){
  box(base,'Vehicle lift runway',x,.66,0,1.16,.34,12.7,p.edge,.04);
  for(let z=-5.85;z<=5.85;z+=.6)box(base,'Runway grating',x,.85,z,1.08,.035,.18,p.metal,0);
  box(base,'Light | illuminated runway edge',x+Math.sign(x)*.73,.56,0,.07,.06,10.6,p.cyan,.01);
 }
 for(const side of [-1,1]){
  const x=side*5.72;
  box(body,'Service power cabinet',x,1.25,.15,2.15,1.52,11.3,p.metal,.10);
  box(body,'Cabinet shoulder identity',x,2.07,.15,1.8,.16,8.9,p.team,.04);
  for(const z of [-3.9,-1.5,1.1,3.8]){slats(body,x,1.23,z+.98,1.62,1.01,p,5);box(body,'Service socket',x-side*1.13,1.5,z,.055,.4,.68,p.dark,.03);}
  plate(body,'Swept gantry pylon',[[-.67,.6],[.67,.6],[.67,3.7],[.25,6.8],[-.56,6.8]],1.50,p.edge,x,0,-3.8,.07);
  box(body,'Gantry identity cap',x,6.73,-3.8,1.25,.33,1.54,p.team,.05);
  vent(body,x,2.15,4.42,.67,p);
  lightStrip(body,x-side*.98,3.6,-3.00,.15,1.03,.08,p);
  pipe(body,[[x,2.2,-2.4],[x-side*.9,2.65,-1.2],[x-side*1.8,2.65,-.8]],.11,p.edge);
 }
 box(body,'Bridge upper flange',0,6.9,-3.8,12.5,.30,1.76,p.metal,.07);
 box(body,'Bridge trussed web',0,6.36,-3.8,11.9,.74,.5,p.edge,.045);
 for(const x of [-4,-2,0,2,4])beam(body,'Bridge diagonal',[x-.8,6.1,-4.1],[x+.8,6.65,-4.1],.055,p.metal);
 box(body,'Overhead hoist trolley',0,5.97,-3.8,2.05,.40,1.9,p.edge,.075);
 for(const x of [-.32,.32])beam(body,'Hoist cable',[x,5.75,-3.8],[x,3.30,-3.8],.026,p.edge);
 box(body,'Hoist hook block',0,3.13,-3.8,.93,.48,.62,p.safety,.065);
 for(const x of [-3.0,3.0]){
  box(body,'Overhead task light',x,5.88,-3.13,1.45,.16,.4,p.white,.025);
  spill(base,x*.6,.89,-2.0,4.7,6.8,0xffd293);
 }
 box(body,'Rear workshop',0,1.73,-6.65,7.4,2.46,1.85,p.metal,.09);
 lightStrip(body,0,2.7,-5.66,5.6,.23,.08,p);
 for(const x of [-3.45,3.45])for(let z=-5.8;z<6.3;z+=1.1)box(base,'Safety walkway dash',x,.51,z,.22,.045,.50,p.safety,.01);
 for(const x of [-6.9,6.9]){barrel(base,x,.46,6.8,p);crate(base,x,.46,5.5,p);}
}

export function createBuildingArt(kind){
 const model=new T.Group(),hull=new T.Group();model.add(hull);hull.name='Hull';
 const p=palette(),base=group(hull,'Foundation'),body=group(hull,'Superstructure');
 let azimuth=null,rotor=null;
 if(kind==='barracks')barracks(base,body,p);if(kind==='refinery')rotor=refinery(base,body,p);
 if(kind==='radar')azimuth=radar(base,body,p);if(kind==='repair')repair(base,body,p);
 return {model,hull,materials:[p.team],extraParts:[base,body,...(azimuth?[azimuth]:[]),...(rotor?[rotor]:[])],
  config:{scale:20,...CONFIG[kind]},base,body,azimuth,rotor};
}
export function constructionProgress(u,time){
 if(Number.isFinite(u._bakeProgress))return u._bakeProgress;
 if(u.kind==='radar'||u.kind==='repair')return window.OUTech.industrialProgress(u,time);
 time=u._industrialDeath??time;
 const prefix={barracks:'_barrack',refinery:'_refinery',power:'_power'}[u.kind];
 if(prefix){
  if(u[prefix+'Selling']){const duration=Math.max(.01,u[prefix+'SellFinalizeAt']-u[prefix+'SellT0']);return Math.max(0,1-(time-u[prefix+'SellT0'])/duration);}
  const start=u[prefix+'BuildT0']??u._placedAt??0,end=window.PO?.buildings?.constructionEnd(u)??start;
  return Math.max(0,Math.min(1,(time-start)/Math.max(.01,end-start)));
 }
 return Math.max(0,Math.min(1,(time-(u._placedAt??0))/(u.kind==='repair'?1.6:1.8)));
}
export function poseBuildingArt(a,u,time){
 const progress=constructionProgress(u,time),smooth=t=>t*t*(3-2*t);
 a.base.position.y=-.8*(1-smooth(Math.min(1,progress*3)));
 a.body.position.y=-a.config.height*(1-smooth(Math.max(0,(progress-.15)/.85)));
 if(u._industrialDeath!=null){const t=Math.min(1,(time-u._industrialDeath)/.8);a.body.position.y-=a.config.height*smooth(t);a.base.position.y-=t*.65;}
 if(a.azimuth)a.azimuth.rotation.y=(u._industrialDeath??time)*.17;
 if(a.rotor){const age=(u._industrialDeath??time)-(u._activeT0??-100);a.rotor.rotation.y=age>=0&&age<1.4?age/1.4*Math.PI*2:0;}
 a.model.updateMatrixWorld(true);
}
export function addFactoryLighting(hull){
 const p=palette(),g=group(hull,'Factory work lights');
 for(const z of [-2.7,2.7]){
  const o=lightStrip(g,9.78,2.75,z,.17,1.20,.065,p);o.rotation.y=Math.PI/2;
  box(g,'Light | factory runway',10.0,.35,z,1.9,.05,.10,p.cyan,.01);
 }
 box(g,'Light | dispatch floodlight',9.81,4.03,0,.08,.2,3.8,p.warm,.02);
 spill(g,10.25,.26,0,5.5,6.4,0xffbd65);
 return g;
}

export function addYardLighting(hull){
 const g=group(hull,'Yard practical light spill');
 spill(g,2.65,.43,4.55,4.9,5.8,0xffbc58);
 spill(g,-3.7,.43,3.0,4.9,4.1,0xd0f1ed);
 // A slight halo on the dispatch glass, aligned to the actual front wall.
 spill(g,2.65,3.92,2.74,2.75,1.35,0x34cce6,true);
 return g;
}
