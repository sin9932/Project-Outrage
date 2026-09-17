import * as THREE from 'three';
import {surfaceMaps} from './industrial_materials.js?v=11';
export {initializeIndustrialMaterials,restoreIndustrialEnvironment,prepareIndustrialGeometry,stampIndustrialCoordinates,industrialMaterialStats} from './industrial_materials.js?v=11';

function profile(material){
 const n=material.name||'',inner=/fracture interior/i.test(n);
 if(/concrete|cement|foundation|plinth|masonry/i.test(n))return {kind:'concrete',type:2,rough:.9,metal:.02,scale:.27,normal:.7,wear:inner?0:.018};
 if(/rubber|tire|tyre|cloth|fabric|uniform|workwear|leather/i.test(n))return {kind:'rubber',type:3,rough:.9,metal:0,scale:1.8,normal:.34,wear:0};
 if(/ceramic|ivory/i.test(n))return {kind:'concrete',type:2,rough:.66,metal:.05,scale:.8,normal:.15,wear:0};
 if(/TeamColor|Safety|paint|ochre|hardhat/i.test(n))return {kind:'metal',type:1,rough:.57,metal:.08,scale:.32,normal:.28,wear:inner?0:.044};
 if(/Composite/i.test(n))return {kind:'concrete',type:2,rough:.76,metal:.1,scale:.34,normal:.4,wear:inner?0:.018};
 if(/silver|Armor|Roof/i.test(n)&&!/machined/i.test(n))return {kind:'metal',type:0,rough:.37,metal:.64,scale:.28,normal:.44,wear:inner?.008:.035};
 if(/bare|alum|brushed|hydraulic|machined|chrome|steel|pipe/i.test(n))return {kind:'metal',type:0,rough:.29,metal:.9,scale:.28,normal:.44,wear:inner?.008:.035};
 if(/black wells|service recess/i.test(n))return {kind:'metal',type:1,rough:.68,metal:.4,scale:.55,normal:.35,wear:.016};
 return {kind:'metal',type:0,rough:.44,metal:.72,scale:.32,normal:.38,wear:inner?.008:.028};
}
const vertexCommon=`
attribute vec3 industrialCoord;
attribute vec3 industrialBasisNormal;
attribute vec3 industrialEdge;
attribute float industrialAO;
varying float industrialOcclusion;
varying vec3 industrialPosition;
varying vec3 industrialNormal;
varying vec3 industrialEdges;`;
const fragmentCommon=`
varying float industrialOcclusion;
varying vec3 industrialPosition;
varying vec3 industrialNormal;
varying vec3 industrialEdges;
uniform sampler2D industrialAlbedo;
uniform sampler2D industrialArm;
uniform sampler2D industrialWeather;
uniform sampler2D industrialNormalMap;
uniform float industrialScale;
uniform float industrialType;
uniform float industrialNormalStrength;
uniform float industrialWearWidth;
uniform float industrialWeatherStrength;
vec4 industrialTri(sampler2D tex,vec3 p,vec3 w){
 return texture2D(tex,p.yz)*w.x+texture2D(tex,p.xz)*w.y+texture2D(tex,p.xy)*w.z;
}
// Cotangent frames are derived from the actual view position. This supports
// arbitrary rigid-body rotations, normal-mapped triplanar seams, and instancing.
vec3 industrialPerturb(vec3 surf,vec3 texNormal,vec2 uv){
 vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);
 vec2 st0=dFdx(uv),st1=dFdy(uv);
 vec3 q1perp=cross(q1,surf),q0perp=cross(surf,q0);
 vec3 T=q1perp*st0.x+q0perp*st1.x,B=q1perp*st0.y+q0perp*st1.y;
 float frame=max(max(dot(T,T),dot(B,B)),1e-12);
 vec3 m=texNormal*2.0-1.0;m.xy*=industrialNormalStrength;
 return normalize((T*m.x+B*m.y)*inversesqrt(frame)+surf*m.z);
}`;
export function applyIndustrialFinish(material){
 if(!material?.isMeshStandardMaterial||material.userData.industrialFinish)return;
 material.userData.industrialFinish=true;
 if(material.userData.organic)return;
 if(/^(Engineer\s*\|\s*face\b|Skin\b)/i.test(material.name||'')){material.userData.industrialSurface='skin';material.roughness=.83;material.metalness=0;return;}
 if(/glass|lamp|light|lens/i.test(material.name||''))return;
 const p=profile(material);
 material.userData.industrialSurface=p.kind;material.userData.industrialProfile=p.type;
 if(!/TeamColor|Safety|paint|ochre|hardhat|copper|brass/i.test(material.name||'')){
  const l=material.color.r*.2126+material.color.g*.7152+material.color.b*.0722;
  material.color.setRGB(l,l,l);
 }
 if(p.kind==='concrete'&&!/fracture interior/i.test(material.name||'')){
  const floor=/concrete deck|foundation|plinth|Architecture.*concrete/i.test(material.name||'')?.25:.13;
  material.color.r=Math.max(material.color.r,floor);material.color.g=Math.max(material.color.g,floor);material.color.b=Math.max(material.color.b,floor);
 }
 material.roughness=p.rough;material.metalness=p.metal;
 material.envMapIntensity=p.type===0?1.05:p.type===1?.72:.42;
 const previous=material.onBeforeCompile;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  const maps=surfaceMaps(p.kind);
  if(!maps)throw Error('Industrial PBR maps must be initialized before material compilation');
  Object.assign(shader.uniforms,{
   industrialAlbedo:{value:maps.color},industrialArm:{value:maps.arm},industrialNormalMap:{value:maps.normal},
   industrialWeather:{value:surfaceMaps('concrete').color},
   industrialScale:{value:p.scale},industrialType:{value:p.type},
   industrialNormalStrength:{value:p.normal},industrialWearWidth:{value:p.wear},
   industrialWeatherStrength:{value:/fracture interior/i.test(material.name||'')?.12:1}
  });
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+vertexCommon)
   .replace('#include <begin_vertex>','#include <begin_vertex>\nindustrialPosition=industrialCoord;industrialNormal=industrialBasisNormal;industrialEdges=industrialEdge;industrialOcclusion=industrialAO;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+fragmentCommon);
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
#include <color_fragment>
vec3 industrialP=industrialPosition*industrialScale;
vec3 industrialW=pow(abs(normalize(industrialNormal)),vec3(5.0));industrialW/=max(dot(industrialW,vec3(1.0)),.0001);
vec3 industrialBase=industrialTri(industrialAlbedo,industrialP,industrialW).rgb;
vec3 industrialARM=industrialTri(industrialArm,industrialP,industrialW).rgb;
float industrialLuma=dot(industrialBase,vec3(.2126,.7152,.0722));
// Isolate dark red corrosion from the scan's widespread ochre paint.
float industrialRust=smoothstep(1.3,3.2,industrialBase.r/(industrialBase.g+.025))*(1.0-smoothstep(.20,.36,industrialLuma));
vec3 industrialRunoff=industrialTri(industrialWeather,industrialPosition*vec3(.28,.035,.28)+vec3(.37,.19,1.12),industrialW).rgb;
float industrialSoil=1.0-smoothstep(.16,.40,dot(industrialRunoff,vec3(.2126,.7152,.0722)));
float industrialFoot=1.0-smoothstep(.15,1.3,industrialPosition.y);
float industrialGrime=(industrialSoil*(.28+.12*(1.0-industrialW.y))+.10*industrialFoot*industrialSoil)*industrialWeatherStrength;
float industrialDistance=min(industrialEdges.x,min(industrialEdges.y,industrialEdges.z));
float industrialPixel=max(fwidth(industrialDistance),.001);
float industrialEdgeMask=1.0-smoothstep(industrialWearWidth*.2-industrialPixel,industrialWearWidth+industrialPixel,industrialDistance);
float industrialChips=industrialEdgeMask*(1.0-smoothstep(.18,.33,industrialLuma))*step(.0001,industrialWearWidth);
float industrialDamage=industrialRust*(industrialType<.5?.40:.18)*industrialWeatherStrength;
if(industrialType>2.5){
 diffuseColor.rgb*=.72+industrialLuma*2.0;
}else if(industrialType>1.5){
 // Real aggregate, pores, spalling and stains. Keep the concrete's neutral tint.
 diffuseColor.rgb*=clamp(.4+industrialLuma*2.1,.44,1.4);
}else{
 // The scan supplies irregular corrosion and machining marks. The underlying
 // faction paint remains broad and legible instead of becoming a multicolor scan.
 diffuseColor.rgb*=clamp(.28+industrialLuma*1.95,.34,1.14);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.085,.035),industrialDamage);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.365,.37),industrialChips*(industrialType>.5?.72:.38));
}
diffuseColor.rgb*=1.0-industrialGrime;
// Geometric AO affects indirect illumination, never intrinsic paint/albedo.
`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
#include <roughnessmap_fragment>
float industrialRoughVariation=(industrialARM.g-.5)*.34;
roughnessFactor=clamp(roughnessFactor+industrialRoughVariation+industrialDamage*.55+industrialGrime*.25-industrialChips*.12,.22,.99);
`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
#include <metalnessmap_fragment>
metalnessFactor=clamp(metalnessFactor-industrialDamage*.7-industrialGrime*.3+industrialChips*(industrialType<1.5?.42:0.0),0.0,.97);
`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
#include <normal_fragment_maps>
vec3 industrialNX=industrialPerturb(normal,texture2D(industrialNormalMap,industrialP.yz).rgb,industrialP.yz);
vec3 industrialNY=industrialPerturb(normal,texture2D(industrialNormalMap,industrialP.xz).rgb,industrialP.xz);
vec3 industrialNZ=industrialPerturb(normal,texture2D(industrialNormalMap,industrialP.xy).rgb,industrialP.xy);
normal=normalize(industrialNX*industrialW.x+industrialNY*industrialW.y+industrialNZ*industrialW.z);
`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
#include <aomap_fragment>
reflectedLight.indirectDiffuse*=mix(.55,1.0,industrialARM.r)*mix(.3,1.0,industrialOcclusion);
reflectedLight.indirectSpecular*=mix(.78,1.0,industrialARM.r)*mix(.6,1.0,industrialOcclusion)*(1.0-industrialGrime*.4);
`);
 };
 material.customProgramCacheKey=()=> 'industrial-photo-pbr-v11.2-'+p.kind+'-'+p.type;
}
