// Real grid accounting and HUD with a small, measurable sidebar.
'use strict';
const assert = require('node:assert/strict');
const g = require('./game-fixture.cjs');
const {state,economy}=g;
state.t=20;
state.player.money=1000;
g.addBuilding(0,'hq',3,3);
const plant=g.addBuilding(0,'power',8,4);
g.addBuilding(0,'barracks',10,8);
const rival=g.addBuilding(1,'power',30,30);
document.getElementById=()=>null;
require('../js/ou_ui.js');
const on={}, motion={matches:false};
global.matchMedia=()=>motion;
const bar={
  addEventListener(k,f){on[k]=f;},
  setAttribute(k,v){this[k]=v;},
  getBoundingClientRect:()=>({left:700,top:280,bottom:608})
};
const fill={style:{},classList:{toggle(k,v){this[k]=v;}}}, need={style:{}};
const tip={offsetHeight:32,offsetWidth:190,style:{}};
const ui=OUUI.create({uiPowerBar:bar, uiPowerFill:fill, uiPowerNeed:need, uiPTip:tip});
function frame(n=1){
  economy.recomputePower();
  for(let i=0;i<n;i++)ui.updatePowerBar({state,dt:1/60});
  return parseFloat(fill.style.height);
}
const initial=frame(), full=frame(90);
assert(initial>0 && initial<full);
on.mouseenter({clientY:innerHeight-1});
assert.equal(tip.style.display,'block');
assert(parseFloat(tip.style.left)+tip.offsetWidth<=700);
assert(parseFloat(tip.style.top)+tip.offsetHeight<=innerHeight);
assert.match(tip.textContent,/170.*10.*\+160/);
const initialPulse=state.player.powerPulse;
g.applyDamage(rival,rival.hpMax/2,null,0);
assert.equal(frame(),full);
assert.equal(state.enemy.powerProd,75);
assert.equal(state.player.powerPulse,initialPulse);
g.applyDamage(plant,plant.hpMax/2,null,1);
const samples=Array.from({length:60},()=>frame()), half=samples[59];
assert.equal(state.player.powerProd,95);
assert.match(tip.textContent,/95.*10.*\+85/); // stationary pointer
assert(samples[0]>half && half<full);
assert(samples.some((h,i)=>h>samples[i-1]) && samples.some((h,i)=>h<samples[i-1]));
assert.equal(frame(60),half);
const pulse=state.player.powerPulse;
plant.repairOn=true;
const repair=Array.from({length:30},()=>{economy.tickRepairs(1/60);return frame();});
assert.equal(state.player.powerPulse,pulse+30);
assert(repair.some((h,i)=>h<repair[i-1]) && repair.some((h,i)=>h>repair[i-1]));
economy.tickRepairs(15);
assert(frame()<full);
assert.equal(frame(90),full);
assert.equal(bar['aria-label'],tip.textContent);
OULocale.L.setLang('en');
frame();
assert.match(tip.textContent,/Output.*Usage.*Reserve/);
motion.matches=true;
plant.hp=plant.hpMax/15;
g.addBuilding(0,'factory',15,12);
assert.equal(frame(),frame(90));
assert.equal(fill.classList.overload,true);
assert.match(tip.textContent,/Deficit 5/);
assert(parseFloat(need.style.height)>parseFloat(fill.style.height));
on.mouseleave();
assert.equal(tip.style.display,'none');
on.focus();
assert.equal(tip.style.display,'block');
on.blur();
assert.equal(tip.style.display,'none');
console.log('Power grid, live tooltip, easing, damage and repair feedback passed');
