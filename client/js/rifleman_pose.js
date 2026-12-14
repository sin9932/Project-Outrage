import * as T from 'three';
// Hull metres, +Y up, +Z muzzle. Contacts describe the visual asset only.
export const RIFLE_CONTACTS=Object.freeze({butt:[0,-.032,-.54],sight:[0,.112,.10],eye:[-.065,.012,.198],standingPocket:[-.215,.638,.075],pronePocket:[-.215,.605,.055],gunScale:.90});
const point=(a,o,v)=>a.hull.worldToLocal(o.localToWorld(new T.Vector3(...v)));
export function shoulderRifle(a,phase,prone=false,weight=1){
 const r=a.rig,c=RIFLE_CONTACTS,kick=Math.exp(-(((phase*3%1)+1)%1)*14)*.012*weight;
 if(prone)r.torso.position.y-=kick;else r.torso.position.z-=kick;
 a.model.updateMatrixWorld(true);
 const pocket=point(a,r.torso,prone?c.pronePocket:c.standingPocket);
 // Butt and shoulder recoil together; the gun never slides away from the body.
 const q=new T.Quaternion().setFromEuler(new T.Euler(-kick*.16,0,0));
 const offset=new T.Vector3(...c.butt).multiplyScalar(c.gunScale).applyQuaternion(q);
 const position=pocket.sub(offset);r.weapon.position.lerp(position,weight);r.weapon.quaternion.slerp(q,weight);
 a.model.updateMatrixWorld(true);
 const headQ=a.hull.getWorldQuaternion(new T.Quaternion()).multiply(new T.Quaternion().setFromEuler(new T.Euler(.035,.025,.10)));
 const eyeTarget=point(a,r.weapon,[0,.112,prone?-.12:-.31]);
 const eyeOffset=new T.Vector3(...c.eye).multiply(r.head.scale).applyQuaternion(a.hull.getWorldQuaternion(new T.Quaternion()).invert().multiply(headQ));
 const desiredHead=eyeTarget.sub(eyeOffset);
 const localHead=r.head.parent.worldToLocal(a.hull.localToWorld(desiredHead));
 r.head.position.lerp(localHead,weight);
 r.head.quaternion.slerp(r.head.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(headQ),weight);
 a.model.updateMatrixWorld(true);
}
export function rifleContactMetrics(a,prone=false){
 const r=a.rig,c=RIFLE_CONTACTS,stock=point(a,r.weapon,c.butt),pocket=point(a,r.torso,prone?c.pronePocket:c.standingPocket),eye=point(a,r.head,c.eye),sight=point(a,r.weapon,c.sight);
 return {stockGap:stock.distanceTo(pocket),eyeLineError:Math.hypot(eye.x-sight.x,eye.y-sight.y),eyeBehindSight:eye.z<sight.z,elbows:r.elbows.map(o=>point(a,o,[0,0,0]).toArray()),headLocal:r.head.position.toArray()};
}
