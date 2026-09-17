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
  const panelSurface=/Architecture.*satin|Armor.*silver|Armor.*warm|Composite|Roof|IFV.*armor|Depot.*silver/.test(material.name);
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
