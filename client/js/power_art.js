import * as T from 'three';
import {palette,material,box,cyl,beam,plate,vent,slats,lightStrip,foundation,spill,mesh} from './architecture_kit.js?v=13';

// Original power_idle sprite: three staggered stacks, twin transformer cabinets,
// central generator coupling, low armoured boiler bases. Metres; +Y up, +Z front.
// The entire solid foundation fits the existing two-by-two 110-unit tiles.
function assembly(parent,name){const g=new T.Group();g.name=name;parent.add(g);return g;}
function collar(parent,name,x,y,z,r,height,p,open=false){
 cyl(parent,name,x,y,z,r,height,p.edge,32,r,open);
 cyl(parent,name+' machined lip',x,y+height*.49,z,r+.025,.055,p.metal,32,r+.025,open);
}
function fasteners(parent,name,x,y,z,w,h,mat){
 for(const dx of [-w/2,w/2])for(const dy of [-h/2,h/2]){
  const m=cyl(parent,name,x+dx,y+dy,z,.055,.055,mat,6);m.rotation.x=Math.PI/2;
 }
}
function curvedPipe(parent,name,points,r,mat){
 const pts=points.map(p=>new T.Vector3(...p));
 const curve=new T.CatmullRomCurve3(pts,false,'centripetal');
 return mesh(parent,name,new T.TubeGeometry(curve,16,r,8,false),mat);
}
function stack(parent,index,x,z,height,p){
 const g=assembly(parent,'Stack assembly '+index);
 const y0=3.05,r=index===1?1.07:.96;
 const bottom=height-1.78;
 mesh(g,'Stack '+index+' rolled steel shell',new T.CylinderGeometry(r*.93,r,height-y0,40,18,true),p.metal,x,(y0+height)/2,z);
 cyl(g,'Stack '+index+' soot lined inner throat',x,height-.32,z,r*.87,.56,p.black,32,r*.87,true);
 collar(g,'Stack '+index+' reinforced mouth',x,height,z,r*1.025,.19,p,true);
 const lip=mesh(g,'Stack '+index+' rolled mouth edge',new T.TorusGeometry(r*.974,.055,8,40),p.pipe,x,height+.095,z);lip.rotation.x=Math.PI/2;
 cyl(g,'Stack '+index+' clear exhaust recess',x,height-.61,z,r*.88,.035,p.black,32);
 const coreMat=new T.MeshStandardMaterial({color:0xffad36,emissive:0xff800e,emissiveIntensity:3.5,roughness:.8,metalness:0});
 coreMat.name='Light | generator stack '+index;coreMat.userData.powerCore=index;
 const core=cyl(g,'Generator throat glow '+index,x,height-.46,z,r*.82,.04,coreMat,40);
 core.userData.stackCoreHeight=height-.46;
 const lining=cyl(g,'Generator hot inner wall '+index,x,height-.23,z,r*.86,.42,coreMat,40,r*.86,true);
 lining.material.side=T.DoubleSide;lining.userData.stackCoreHeight=height-.23;

 cyl(g,'Stack '+index+' ownership collar',x,bottom,z,r*.97,.60,p.team,40);
 collar(g,'Stack '+index+' base flange',x,y0+.12,z,r*1.15,.18,p);
 for(const h of [y0+1.18,bottom-.67])collar(g,'Stack '+index+' welded seam',x,h,z,r*1.013,.072,p);
 for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const xx=x+Math.cos(a)*r,zz=z+Math.sin(a)*r;
  box(g,'Stack '+index+' shell butt seam',xx,(y0+height)/2,zz,.025,height-y0-.3,.025,p.edge,0);
 }
 // A maintenance ladder belongs to the stack, with a clear service-side reveal.
 const ladderZ=z-r-.16;
 for(const xx of [x-.21,x+.21])beam(g,'Stack ladder upright',[xx,3.02,ladderZ],[xx,height-.3,ladderZ],.035,p.pipe,8);
 for(let y=3.15;y<height-.25;y+=.39)beam(g,'Stack ladder rung',[x-.23,y,ladderZ],[x+.23,y,ladderZ],.032,p.pipe,8);
 return g;
}
function boiler(parent,index,x,z,w,d,p){
 const g=assembly(parent,'Boiler module '+index);
 const profile=[[-w/2,.55],[w/2,.55],[w/2,2.8],[w*.39,3.18],[-w*.39,3.18],[-w/2,2.8]];
 plate(g,'Boiler '+index+' cast insulated housing',profile,d,p.metal,x,0,z,.055);
 box(g,'Boiler '+index+' insulated upper casing',x,2.70,z+d/2+.025,w-.28,.53,.085,p.team,.02);
 box(g,'Boiler '+index+' bolted access panel',x,1.47,z+d/2+.07,w-.45,1.30,.12,p.edge,.06);
 slats(g,x,1.35,z+d/2+.15,w-.76,.75,p,6);
 fasteners(g,'Boiler access screws',x,1.47,z+d/2+.16,w-.67,1.08,p.pipe);
 lightStrip(g,x,2.78,z+d/2+.16,w*.50,.085,.06,p,p.warm);
 return g;
}
function switchgear(parent,side,p){
 const x=side*3.77,z=3.15,g=assembly(parent,'Switchgear module '+side);
 box(g,'Transformer heavy plinth',x,.67,z,2.18,.34,2.9,p.edge,.06);
 box(g,'Transformer main cabinet',x,1.58,z,1.88,1.70,2.55,p.metal,.11);
 box(g,'Transformer top identification',x,2.47,z,1.61,.105,1.57,p.team,.04);
 box(g,'Transformer front door gasket',x,1.58,z+1.30,1.62,1.37,.07,p.black,.055);
 box(g,'Transformer brushed access door',x,1.58,z+1.345,1.48,1.22,.055,p.metal,.04);
 for(const dx of [-.72,.72])box(g,'Transformer door hinge',x+dx,1.56,z+1.39,.075,.67,.08,p.pipe,.015);
 box(g,'Transformer handle',x+side*.40,1.64,z+1.40,.07,.30,.065,p.edge,.02);
 fasteners(g,'Transformer front captive screw',x,1.58,z+1.405,1.22,1.0,p.edge);
 for(let n=0;n<8;n++)box(g,'Transformer heat sink fin',x+side*.99,1.58,z-1.02+n*.27,.14,1.11,.065,p.edge,.01);
 box(g,'Switchgear safety isolation recess',x,2.52,z-.61,.63,.05,.44,p.black,.015);
 for(const xx of [-.20,0,.20])box(g,'Switchgear breaker switch',x+xx,2.56,z-.60,.10,.055,.24,p.pipe,.01);
 lightStrip(g,x,2.01,z+1.43,.62,.10,.05,p);
 curvedPipe(g,'Transformer power conduit',[[x-side*.65,.89,z-1.0],[x-side*1.05,.85,z-1.30],[x-side*1.22,1.25,z-1.4]],.11,p.edge);
 return g;
}
export function createPowerPlant(){
 const model=new T.Group(),hull=new T.Group();hull.name='Hull';model.add(hull);
 const base=assembly(hull,'Foundation'),body=assembly(hull,'Superstructure'),p=palette();
 p.pipe=material('Metal | brushed pressure pipe',0x858988,.82,.28);
 foundation(base,10.8,10.8,p);
 // Concrete slab top, recessed expansion joints and inset perimeter drainage.
 box(base,'Power station concrete service slab',0,.465,0,10.20,.045,10.20,p.concrete,.035);
 for(const x of [-3.4,0,3.4])box(base,'Slab expansion joint',x,.493,0,.026,.012,10.17,p.dark,0);
 for(const z of [-2.1,2.2])box(base,'Slab expansion joint',0,.495,z,10.17,.012,.026,p.dark,0);
 for(const x of [-4.81,4.81]){
  box(base,'Surface drainage trench',x,.50,0,.22,.025,8.9,p.black,0);
  for(let z=-4.3;z<4.4;z+=.29)box(base,'Drain grating crossbar',x,.52,z,.23,.025,.045,p.edge,0);
 }
 boiler(body,0,-2.86,-1.45,3.31,3.68,p);
 boiler(body,1,0,-2.20,2.58,4.00,p);
 boiler(body,2,2.87,-1.45,3.31,3.68,p);
 stack(body,0,-2.83,-2.12,9.15,p);
 stack(body,1,0,-2.80,10.22,p);
 stack(body,2,2.83,-2.12,8.60,p);
 // The raised central generator bank reads as connected machinery, not a box.
 const turbine=assembly(body,'Turbine assembly');
 for(const x of [-1.19,1.19]){
  plate(turbine,'Turbine bearing support',[[-.35,.55],[.35,.55],[.42,1.91],[.17,2.40],[-.17,2.40],[-.42,1.91]],1.3,p.edge,x,0,.92,.04);
  const ring=cyl(turbine,'Turbine bolted bearing flange',x,1.98,.92,.71,.17,p.pipe,24);ring.rotation.z=Math.PI/2;
 }
 const gen=cyl(turbine,'Central polished generator barrel',0,1.98,.92,.58,2.34,p.metal,32);gen.rotation.z=Math.PI/2;
 for(const x of [-.78,.78]){
  const o=cyl(turbine,'Generator end clamp',x,1.98,.92,.63,.19,p.edge,24);o.rotation.z=Math.PI/2;
 }
 const coupling=cyl(turbine,'Generator identification coupling',0,1.98,.92,.603,.67,p.team,32);coupling.rotation.z=Math.PI/2;
 curvedPipe(turbine,'Turbine left return elbow',[[-1.29,1.98,.92],[-2,1.98,.95],[-2.10,1.14,1.7],[-2.10,.80,2.24]],.19,p.pipe);
 curvedPipe(turbine,'Turbine right return elbow',[[1.29,1.98,.92],[2.0,1.98,.95],[2.10,1.14,1.7],[2.10,.80,2.24]],.19,p.pipe);
 box(body,'Central upper heat exchanger',0,3.23,-.6,2.28,.36,2.20,p.edge,.07);
 slats(body,0,2.50,.24,1.82,.73,p,6);
 vent(body,0,3.48,-.55,.75,p);
 // Front switch-house and three treads retain the original readable entrance.
 const front=assembly(body,'Control entry assembly');
 plate(front,'Low armored switch house',[[-1.45,.51],[1.45,.51],[1.45,1.77],[1.18,2.08],[-1.18,2.08],[-1.45,1.77]],2.02,p.metal,0,0,3.18,.055);
 box(front,'Front switch house identity',0,1.72,4.23,2.27,.31,.07,p.team,.025);
 box(front,'Front service access shadow',0,1.03,4.29,1.72,.93,.08,p.black,.025);
 slats(front,0,1.00,4.36,1.54,.77,p,5);
 for(let n=0;n<3;n++)box(base,'Entrance concrete tread',0,.52+n*.12,4.94-n*.25,1.83,.18,.34,p.concrete,.015);
 lightStrip(front,0,1.95,4.34,1.13,.085,.035,p,p.warm);
 spill(base,0,.53,4.56,2.8,1.55,0xe5c489);
 switchgear(body,-1,p);switchgear(body,1,p);
 for(const side of [-1,1]){
  const x=side*4.45;
  curvedPipe(body,'Boiler high pressure manifold',[[x,2.52,-2.71],[x,2.52,-.92],[x,1.14,-.35],[x,.74,1.20]],.095,p.pipe);
  for(const z of [-2.4,-1.2])box(body,'Pipe stand-off bracket',x,2.44,z,.26,.32,.11,p.edge,.02);
  box(body,'Manifold pressure gauge housing',x,2.24,.18,.30,.33,.11,p.edge,.025);
  lightStrip(body,x,2.24,.25,.15,.15,.025,p,p.white);
 }
 // Exposed inner walls must render from inside the hollow stack. This changes
 // sidedness only, keeping frozen physics/AO geometry and transforms identical.
 body.traverse(o=>{if(!o.isMesh||!o.geometry.parameters?.openEnded)return;
  o.material=o.material.clone();o.material.side=T.DoubleSide;
 });
 model.updateMatrixWorld(true);
 return {model,hull,base,body,materials:[p.team],extraParts:[base,body],config:{scale:20,renderSpan:31,height:10.5}};
}
