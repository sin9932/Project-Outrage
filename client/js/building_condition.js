// One presentation rule for the HUD, legacy sprites, prerenders and 3D poses.
// ConditionYellow starts the damaged artwork. ConditionRed changes the bar only.
(function(g){
 'use strict';
 if(g.OUBuildingCondition)return;
 const yellow=.5,red=.25;
 const damaged=b=>b.hp>0&&b.hpMax>0&&b.hp<=b.hpMax*yellow;
 const band=b=>!damaged(b)?'green':b.hp<=b.hpMax*red?'red':'yellow';
 g.OUBuildingCondition=Object.freeze({damaged,band});
})(globalThis);
