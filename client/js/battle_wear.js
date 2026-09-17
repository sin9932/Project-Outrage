import * as T from 'three';
const sites={
 hq:[[7,5,5,4.3],[-6,7,4,3.5],[4,11,0,3.4]],
 factory:[[4,5,3,3.4],[-4,6,0,3.8],[8,3,-3,2.4]],
 radar:[[2,2,3,2.4],[0,8,1,3.6],[-2,4,-1,2]],
 power:[[-2.8,6,-2.1,3],[0,8,-2.8,3],[2.8,5,-2.1,3]],
 barracks:[[2.7,3,2.5,2.6],[-2,4,0,2.1],[3,1,-2,1.7]],
 refinery:[[-2,4,3,3.3],[-6,6,-4,3.4],[3,1,3,2.1]],
 repair:[[4,2,2,2.5],[-3,6,-3.8,2.9],[0,6,-4,2]],
 turret:[[0,1,.5,1.1],[.6,.6,0,.9],[-.5,1,-.5,.8]]
};
// Instance attribute keeps healthy neighbours clean even when they share one material.
export function installBattleWear(material,kind){
 if(!sites[kind]||!material.isMeshStandardMaterial||/Light|Lamp|Lens|Glow|Glass/i.test(material.name))return false;
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=(shader,renderer)=>{
  previous.call(material,shader,renderer);
  shader.uniforms.battleSites={value:sites[kind].map(s=>new T.Vector4(...s))};
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
attribute float battleDamage;
varying float battleAmount;
varying vec3 battlePosition;`);
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbattleAmount=battleDamage;battlePosition=industrialCoord;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying float battleAmount;
varying vec3 battlePosition;
uniform vec4 battleSites[3];
float blastHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float blastNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(blastHash(i),blastHash(i+vec3(1,0,0)),f.x),mix(blastHash(i+vec3(0,1,0)),blastHash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(blastHash(i+vec3(0,0,1)),blastHash(i+vec3(1,0,1)),f.x),mix(blastHash(i+vec3(0,1,1)),blastHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
float blastSoot=0.0,blastCrater=0.0,blastRim=0.0,blastHeat=0.0;
float bn=blastNoise(battlePosition*3.7)*.65+blastNoise(battlePosition*13.0)*.35;
for(int i=0;i<3;i++){
 vec3 d=(battlePosition-battleSites[i].xyz)/battleSites[i].w;
 float radius=length(d),ragged=radius+(bn-.5)*.28;
 blastSoot=max(blastSoot,1.0-smoothstep(.45,1.35,ragged));
 blastCrater=max(blastCrater,1.0-smoothstep(.18,.31,ragged));
 blastRim=max(blastRim,(smoothstep(.22,.30,ragged)-smoothstep(.34,.43,ragged))*step(.37,bn));
 blastHeat=max(blastHeat,smoothstep(.35,.5,ragged)-smoothstep(.65,.94,ragged));
 // Tall carbon streaks rise from an impact, irregular rain/rust runs below it.
 vec3 streak=d;streak.y*=.28;
 float plume=(1.0-smoothstep(.18,.6,length(streak.xz)+bn*.14))*step(0.0,d.y)*(1.0-smoothstep(.2,1.9,d.y));
 blastSoot=max(blastSoot,plume*.8);
}
blastSoot*=battleAmount;blastCrater*=battleAmount;blastRim*=battleAmount;blastHeat*=battleAmount;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.14,.058,.018),blastHeat*.65);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.010,.009)*( .6+bn),blastSoot*.9);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.003),blastCrater*.96);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.32,.24),blastRim*.75);
`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.97,blastSoot);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=1.0-blastSoot*.96;');
 };
 material.customProgramCacheKey=()=>key+'|battle-wear-13-'+kind;
 return true;
}
