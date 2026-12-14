import {buildRiflemanBody} from './rifleman_equipment.js?v=22';
import * as T from 'three';
import {createHumanRig,ENGINEER_ART,sampleEngineerMotion} from './engineer_art.js?v=22';
import {applyInfantryClip,infantryClip,infantryFacing,INFANTRY_GAIT} from './rifleman_motion.js?v=22';
export const INFANTRY_ART=Object.freeze({...ENGINEER_ART,renderSpan:8,modelScale:1.34});
// Shared human anatomy, separate equipment and motion. +Y up, +Z muzzle forward.
// All dimensions below are hull metres. Runtime team tint is shoulder armor only.
export function createInfantry(){
 const a=createHumanRig(),r=a.rig;a.hull.scale.setScalar(INFANTRY_ART.modelScale);
 const {steel,rim,dark,leather,flap,team,gunmetal,wood,sight,add,box,ell,panel,line}=buildRiflemanBody(a);
 const gun=new T.Group();gun.name='AK47';a.hull.add(gun);r.weapon=gun;
 // Rifle axis +Z; the drum attachment follows the approved concept silhouette.
 box(gun,'AK milled receiver',0,0,0,.072,.10,.34,gunmetal);
 ell(gun,'AK receiver cover',0,.052,-.006,.039,.025,.164,gunmetal);
 box(gun,'AK wooden foregrip',0,-.004,.265,.074,.073,.21,wood);
 const stock=panel(gun,'AK walnut buttstock',[[.15,.015],[.51,.008],[.52,-.12],[.35,-.10],[.24,-.044],[.15,-.04]],.065,wood,-.032,0,0,.008);stock.rotation.y=Math.PI/2;
 box(gun,'Steel buttplate',0,-.032,-.54,.087,.126,.012,gunmetal);
 const barrel=add(gun,'AK barrel',new T.CylinderGeometry(.014,.016,.47,12),gunmetal,0,.025,.595);barrel.rotation.x=Math.PI/2;
 const gas=add(gun,'AK gas tube',new T.CylinderGeometry(.015,.015,.26,12),gunmetal,0,.070,.36);gas.rotation.x=Math.PI/2;
 box(gun,'Front sight post',0,.074,.783,.024,.102,.018,gunmetal);
 const ring=add(gun,'Front sight hood',new T.TorusGeometry(.023,.005,6,12),sight,0,.122,.783);
 box(gun,'Rear sight',0,.091,.10,.040,.025,.050,sight);
 const drum=add(gun,'Concept AK47 drum magazine',new T.CylinderGeometry(.122,.122,.12,40),gunmetal,0,-.12,.058);drum.rotation.z=Math.PI/2;
 for(const side of [-1,1]){const lip=add(gun,'Drum pressed circular rim',new T.TorusGeometry(.108,.004,8,40),sight,side*.062,-.12,.058);lip.rotation.y=Math.PI/2;const boss=add(gun,'Drum center hub',new T.CylinderGeometry(.038,.038,.009,24),gunmetal,side*.066,-.12,.058);boss.rotation.z=Math.PI/2;}
 const grip=box(gun,'AK pistol grip',0,-.133,-.105,.049,.15,.055,wood);grip.rotation.x=-.25;
 line(gun,'Trigger guard',[[-.028,-.045,-.085],[-.028,-.11,-.06],[-.028,-.105,.015],[-.028,-.045,.024]],.004,gunmetal);
 box(gun,'Charging handle',.052,.024,.032,.065,.013,.028,sight);
 line(gun,'Receiver seam',[[.039,.02,-.14],[.039,.02,.14]],.0025,sight);
 const muzzle=new T.Group();muzzle.name='InfantryMuzzle';muzzle.position.set(0,.025,.84);gun.add(muzzle);r.muzzle=muzzle;
 a.extraParts.push(gun);a.materials=[team];return a;
}
export function poseInfantry(asset,u,time,cache,motion){
 const state=sampleEngineerMotion(u,time,cache,motion,INFANTRY_GAIT),clip=globalThis.OUTank3D?.baking&&u._artClip?u._artClip:infantryClip(u,time,state);
 asset.model.rotation.y=Math.PI/2-motion.fromDir(infantryFacing(u));
 applyInfantryClip(asset,clip);Object.assign(state.prev,{x:u.x,y:u.y,seen:time});cache.set(u.id,state.prev);
}
