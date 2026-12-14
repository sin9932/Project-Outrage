import {uploadInstances} from './instance_upload.js?v=1';
import {growCanvas,memoryCanvas} from './canvas_surface.js?v=1';
import {castsShadow} from './vehicle_batches.js?v=1';
import {drawSpriteSlot} from './prerendered_sprites.js?v=run1-ff1-sp3-hud1-yard29';
import * as THREE from 'three';
import {installBakedCollapseShader} from './baked_destruction.js?v=11';

// Directional silhouette projection, matching key light (-4,8,3).
// All masks are composited once BEFORE entities; overlapping parts cannot
// repeatedly darken the ground or paint shadows over another unit.
export class GroundShadows {
  constructor(){
    // Mesh world transforms are identity; append writes projected instances.
    this.scene=new THREE.Scene();this.scene.matrixWorldAutoUpdate=false;this.batches=new Map();this.pages=[];
    this.slots=new Map();this.layer=document.createElement('canvas');
    this.projection=new THREE.Matrix4().set(1,.5,0,0, 0,0,0,.025, 0,-.375,1,0, 0,0,0,1);
    this.matrix=new THREE.Matrix4();this.projected=new THREE.Matrix4();this.drawCalls=0;
  }
  fromSprite(slot,flat=false){
    // Project the actual current alpha silhouette toward the building key-light shadow.
    // Canonical resolution keeps masks independent of zoom; all shadows share one layer.
    if(!this.spriteSources)this.spriteSources=new WeakMap();
    if(!this.spriteMasks)this.spriteMasks=new Map();
    let id=this.spriteSources.get(slot.canvas);if(!id){id=++this.spriteSerial||1;this.spriteSerial=id;this.spriteSources.set(slot.canvas,id);}
    const key=[id,slot.x,slot.y,slot.w,slot.h,slot.ox,slot.oy,slot.res,flat].join('|');
    let mask=this.spriteMasks.get(key);
    if(mask){this.spriteMasks.delete(key);this.spriteMasks.set(key,mask);}
    else{
      const source=this.maskSource??=memoryCanvas(256,256);
      const s=source.getContext('2d');s.globalCompositeOperation='source-over';s.clearRect(0,0,256,256);drawSpriteSlot(s,{...slot,size:128},{x:128,y:192});
      s.globalCompositeOperation='source-in';s.fillStyle='#000';s.fillRect(0,0,256,256);
      mask=memoryCanvas(256,256);const c=mask.getContext('2d');
      c.filter='blur(0.6px)';c.translate(128,128);
      if(flat)c.transform(1,0,-.16,.55,1.5,1.5);else c.transform(1,-.12,-.75,-.18,0,0);
      c.drawImage(source,-128,-192);this.spriteMasks.set(key,mask);
      while(this.spriteMasks.size>512)this.spriteMasks.delete(this.spriteMasks.keys().next().value);
    }
    return {canvas:mask,x:0,y:0,res:256,size:slot.size*2,silhouette:true,sequence:slot.sequence,index:slot.index,opacity:slot.opacity??1};
  }
  beginFrame(){this.slots.clear();this.drawCalls=0;}
  beginPage(){for(const b of this.batches.values()){b.mesh.count=0;b.mesh.visible=false;}}
  append(src,offset,capacity,frame=0){
    if(!castsShadow(src.material))return null;
    let b=this.batches.get(src.uuid);
    if(!b||b.capacity<capacity){
      if(b){this.scene.remove(b.mesh);b.mesh.geometry.dispose();b.mesh.material.dispose();b.mesh.dispose();}
      const geometry=src.geometry.clone(),height=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
      geometry.setAttribute('shadowHeightRow',height);
      const collapseKind=src.material?.userData?.collapseKind;
      const collapseFrame=collapseKind?new THREE.InstancedBufferAttribute(new Float32Array(capacity),1):null;
      if(collapseFrame)geometry.setAttribute('collapseFrame',collapseFrame);
      const material=new THREE.MeshBasicMaterial({color:0x000000,side:THREE.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false});
      material.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 shadowHeightRow; varying float shadowSourceHeight;');
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshadowSourceHeight=dot(shadowHeightRow,vec4(transformed,1.0));');
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float shadowSourceHeight;');
        shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(shadowSourceHeight<0.01)discard;');
      };
      material.customProgramCacheKey=()=> 'ground-silhouette-v2';
      // The shader helper chains this callback and inserts the baked transform
      // before the height test, so a fallen piece casts its current silhouette.
      if(collapseKind)installBakedCollapseShader(material,collapseKind,{normals:false});
      const mesh=new THREE.InstancedMesh(geometry,material,capacity);mesh.frustumCulled=false;mesh.count=0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(mesh);
      b={mesh,height,collapseFrame,capacity};this.batches.set(src.uuid,b);
    }
    if(src.skinSnapshot){b.mesh.geometry.attributes.position.array.set(src.geometry.attributes.position.array);b.mesh.geometry.attributes.position.needsUpdate=true;}
    const n=b.mesh.count++,m=src.matrixWorld.elements;
    b.height.setXYZW(n,m[1],m[5],m[9],m[13]);
    if(b.collapseFrame)b.collapseFrame.setX(n,frame);
    this.projected.multiplyMatrices(this.projection,src.matrixWorld);
    this.matrix.multiplyMatrices(offset,this.projected);b.mesh.setMatrixAt(n,this.matrix);b.mesh.visible=true;return this.projected;
  }
  capture(renderer,camera,page,width,height){
    for(const b of this.batches.values())if(b.mesh.count)uploadInstances(b.mesh.count,b.mesh.instanceMatrix,b.height,b.collapseFrame);
    const sw=Math.ceil(width/2),sh=Math.ceil(height/2);
    renderer.setViewport(0,0,sw,sh);renderer.clear();renderer.render(this.scene,camera);this.drawCalls+=renderer.info.render.calls;
    let canvas=this.pages[page];if(!canvas)canvas=this.pages[page]=document.createElement('canvas');
    growCanvas(canvas,width,height);
    const c=canvas.getContext('2d');c.clearRect(0,0,width,height);c.drawImage(renderer.domElement,0,renderer.domElement.height-sh,sw,sh,0,0,width,height);
    renderer.setViewport(0,0,width,height);renderer.clear();return canvas;
  }
  draw(ctx,entities,project,time){
    const layer=this.layer;
    if(layer.width!==ctx.canvas.width||layer.height!==ctx.canvas.height){layer.width=ctx.canvas.width;layer.height=ctx.canvas.height;}
    const c=layer.getContext('2d');c.clearRect(0,0,layer.width,layer.height);
    let count=0;
    for(const u of entities){
      const slot=this.slots.get(u.id);if(!slot)continue;
      const p=project(u.x,u.y),{canvas,x,y,res,size}=slot;
      c.globalAlpha=u._collapseAt!=null?(window.OUTank3D?.destructionOpacity?.(u,time)??1):u._industrialDeath!=null?Math.max(0,1-(time-u._industrialDeath)/.8):u._factoryDeath!=null||u._sentryDeath!=null?Math.max(0,1-(time-(u._factoryDeath??u._sentryDeath))/(u.kind==='factory'?window.OUFactory:window.OUSentry).deathSeconds):1;
      c.globalAlpha*=slot.opacity??1;
      if(u.kind==='sniper'&&u.cloaked)c.globalAlpha*=.45;
      if(u._engineerDeath!=null)c.globalAlpha*=Math.min(1,Math.max(0,(4.5-(time-u._engineerDeath))/.8));
      drawSpriteSlot(c,slot,p);count++;
    }
    c.globalAlpha=1;ctx.save();ctx.globalAlpha*=.32;ctx.drawImage(layer,0,0);ctx.restore();return count;
  }
}
