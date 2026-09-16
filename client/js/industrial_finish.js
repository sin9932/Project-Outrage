import * as THREE from 'three';

// Renderer-owned surface finish. Local coordinates keep wear attached to each
// articulated mesh, independently of its position in the instanced atlas.
// No simulation fields, team masks, silhouette or animation pivots are changed.
export function applyIndustrialFinish(material) {
  if (!material.isMeshStandardMaterial || material.userData.industrialFinish) return;
  material.userData.industrialFinish = true;
  if(!/TeamColor|Safety|safety|glass|lamp|light|lens/i.test(material.name)){
    const l=material.color.r*.2126+material.color.g*.7152+material.color.b*.0722;material.color.setRGB(l,l,l);
  }
  const glass = /glass|lamp|light|lens/i.test(material.name);
  if (glass) return;
  const rubber = /rubber|tire/i.test(material.name);
  material.roughness = Math.max(material.roughness, rubber ? .83 : .57);
  material.metalness = Math.min(material.metalness, rubber ? .06 : .66);
  const panelSurface=/Armor.*silver|Armor.*warm|Composite|Roof|IFV.*armor|Depot.*silver/.test(material.name);
  if(panelSurface)material.defines={...material.defines,INDUSTRIAL_PANEL_SURFACE:1};
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <common>',
      '#include <common>\nvarying vec3 industrialPosition;\nvarying vec3 industrialNormal;');
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nindustrialPosition = position; industrialNormal = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
#include <common>
varying vec3 industrialPosition;
varying vec3 industrialNormal;
float industrialHash(vec3 p) {
  p = fract(p * .1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float industrialNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(industrialHash(i),industrialHash(i+vec3(1,0,0)),f.x),
                 mix(industrialHash(i+vec3(0,1,0)),industrialHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(industrialHash(i+vec3(0,0,1)),industrialHash(i+vec3(1,0,1)),f.x),
                 mix(industrialHash(i+vec3(0,1,1)),industrialHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
#include <color_fragment>
// Low-frequency casting variation survives game-scale downsampling.
// Fine grain fades at distance to avoid sparkling during movement.
float finishPatch=industrialNoise(industrialPosition*2.4);
float finishFootprint=length(fwidth(industrialPosition))*24.0;
float finishGrain=mix(industrialNoise(industrialPosition*24.0),.5,clamp(finishFootprint,0.0,1.0));
diffuseColor.rgb *= .87 + .19*finishPatch + .07*(finishGrain-.5);
#ifdef INDUSTRIAL_PANEL_SURFACE
// Metric panel joints and flush fasteners on broad metal surfaces.
// Derivative filtering fades fine work when it would become subpixel noise.
vec3 axisWeight=abs(normalize(industrialNormal));
vec2 panelPlane=axisWeight.y>axisWeight.x&&axisWeight.y>axisWeight.z?industrialPosition.xz:
                (axisWeight.x>axisWeight.z?industrialPosition.yz:industrialPosition.xy);
vec2 panelCell=fract(panelPlane*.64);
float panelPixel=max(length(fwidth(panelPlane))*.64,.0005);
float panelDetail=1.0-smoothstep(.035,.13,panelPixel);
float jointDistance=min(min(panelCell.x,1.0-panelCell.x),min(panelCell.y,1.0-panelCell.y));
float joint=1.0-smoothstep(.003-panelPixel,.003+panelPixel,jointDistance);
float lip=(1.0-smoothstep(.012-panelPixel,.012+panelPixel,jointDistance))*(1.0-joint);
vec2 boltPoint=min(panelCell,1.0-panelCell)-vec2(.058);
float boltRadius=length(boltPoint);
float bolt=1.0-smoothstep(.009-panelPixel,.009+panelPixel,boltRadius);
float boltRim=(1.0-smoothstep(.015-panelPixel,.015+panelPixel,boltRadius))-bolt;
diffuseColor.rgb *= 1.0-panelDetail*(.38*joint+.30*boltRim);
diffuseColor.rgb += panelDetail*(.035*lip+.045*bolt);
#endif

`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+.12*(finishPatch-.5),.38,1.0);');
  };
  material.customProgramCacheKey = () => 'industrial-finish-v1';
}

// Purpose-built maintenance depot: recessed lift bed, rails, service cabinets,
// bolted gantry, hoist and workshop fittings. All dimensions remain within the
// existing 15 m square foundation, with the entrance on the original side.
export function buildServiceDepot(hull) {
  const metal = new THREE.MeshStandardMaterial({color:0x78848e,metalness:.5,roughness:.67});
  metal.name='Depot | cast silver';
  const dark = new THREE.MeshStandardMaterial({color:0x273440,metalness:.45,roughness:.76});
  dark.name='Depot | recessed frame';
  const black = new THREE.MeshStandardMaterial({color:0x10171c,metalness:.2,roughness:.88});
  black.name='Depot | service wells';
  const team = new THREE.MeshStandardMaterial({color:0xffffff,metalness:.25,roughness:.66});
  team.name='TeamColor | depot';
  const amber = new THREE.MeshStandardMaterial({color:0xbda052,metalness:.15,roughness:.75});
  amber.name='Depot | safety';
  const box=(name,x,y,z,w,h,d,mat=metal)=>{
    const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    o.name=name;o.position.set(x,y,z);hull.add(o);return o;
  };
  const cyl=(name,x,y,z,r,h,mat=metal)=>{
    const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,12),mat);
    o.name=name;o.position.set(x,y,z);hull.add(o);return o;
  };
  box('Foundation',0,.15,0,15,.3,15,dark);
  box('Maintenance platform',0,.36,0,14.2,.16,14.2,metal);
  box('Recessed inspection pit',0,.46,0,4.2,.05,10.8,black);
  for(const x of [-2.6,2.6]) {
    box('Lift track',x,.57,0,1.05,.25,11.6,dark);
    for(let z=-5.3;z<=5.3;z+=.55)box('Tread plate',x,.71,z,.94,.04,.13,metal);
  }
  for(const x of [-5.5,5.5]) {
    box('Service cabinet',x,1.38,0,1.8,1.8,10.8,dark);
    box('Cabinet cap',x,2.32,0,1.92,.12,10.95,metal);
    box('Faction identification',x,2.40,0,1.72,.035,6,team);
    for(const z of [-3.8,-1.25,1.25,3.8]) {
      const side=x<0?1:-1;
      box('Service panel',x+side*.925,1.35,z,.06,1.42,2.22,metal);
      box('Panel inset',x+side*.965,1.3,z,.025,1.13,1.95,dark);
      for(let y=.96;y<1.8;y+=.18)box('Cooling louvre',x+side*.99,y,z,.035,.06,1.65,black);
      box('Latch',x+side*1.01,1.75,z+.81,.05,.17,.12,amber);
    }
    box('Gantry pillar',x,3.36,-4,1,5,1,dark);
    for(const dx of [-.46,.46])box('Pillar flange',x+dx,3.36,-4,.12,5,1.15,metal);
    box('Pillar footing',x,.67,-4,1.5,.3,1.5,metal);
    for(const dx of [-.56,.56])for(const dz of [-.56,.56])cyl('Anchor bolt',x+dx,.86,-4+dz,.085,.12,dark);
  }
  box('Gantry web',0,5.65,-4,12,.66,.48,dark);
  for(const y of [5.27,6.03])box('Gantry flange',0,y,-4,12.2,.13,1.3,metal);
  box('Gantry stripe',0,5.65,-4.27,10,.22,.03,team);
  box('Hoist trolley',0,5.06,-4,1.35,.38,1.6,dark);
  for(const x of [-.28,.28])cyl('Hoist cable',x,3.9,-4,.035,2.1,dark);
  box('Hook block',0,2.82,-4,.86,.48,.55,amber);
  box('Hydraulic lift crossbar',0,.9,1,5.4,.25,.55,metal);
  for(const x of [-3.6,3.6])for(let z=-5.5;z<6;z+=1.2)
    box('Safety edge marker',x,.465,z,.22,.025,.62,amber);
  for(const x of [-5.5,5.5]) {
    cyl('Vent base',x,2.51,3.7,.65,.25,dark);
    cyl('Vent well',x,2.65,3.7,.53,.025,black);
    for(let a=0;a<6;a++){
      const blade=box('Vent blade',x,2.69,3.7,.85,.04,.12,metal);
      blade.rotation.y=a*Math.PI/3;
    }
    cyl('Vent hub',x,2.73,3.7,.13,.12,metal);
  }
  return team;
}
