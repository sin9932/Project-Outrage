// Real game economy / tech and UI controller. The DOM below records UI output.
'use strict';
const assert = require('node:assert/strict');
const g = require('./game-fixture.cjs');
const {state, economy, buildings, TEAM} = g;
const alerts = [], sounds = [];
OUFieldAudio.say = k => alerts.push(k);
OUFieldAudio.play = k => sounds.push(k);
const node = () => ({
  style:{setProperty(k,v){this[k]=v;}}, children:[], attrs:{}, flags:new Set(), textContent:'',
  get classList(){return {toggle:(k,on)=>on ? this.flags.add(k) : this.flags.delete(k)};},
  appendChild(el){this.children.push(el);},
  setAttribute(k,v){this.attrs[k]=v;},
  querySelector(k){return this[k] ??= node();}
});
const ids = 'bPow bBar bRef bRad bFac bRepair bTur pInf pEng pSnp pTnk pMCV pHar pIFV'.split(' ');
const els = Object.fromEntries(ids.map(id=>[id,{...node(),parentElement:node()}]));
const tabs = ['main','def','inf','veh'].map(cat=>({...node(), dataset:{cat}}));
document.getElementById = id=>els[id];
document.createElement = node;
require('../js/ou_ui.js');
const ui = OUUI.create({tabBtns:tabs});
let prodCat = 'main';
const update = ()=>ui.updateSidebarButtons({state,buildings,TEAM,prodCat,setProdCat:cat=>{prodCat=cat;}});
const add = (kind,x,y,team=0)=>g.addBuilding(team,kind,x,y);
state.t=30;
update();
add('hq',32,32,1);
update();
assert.equal(alerts.length,0);
assert(tabs.every(t=>t.disabled));
add('hq',3,3);
update();
assert(!els.bPow.disabled && els.bRef.disabled);
assert.deepEqual(alerts,['options']);
const lane = state.buildLane.main;
lane.fifo.push('power');
economy.tickBuildLanes(.05);
const q = lane.queue;
function expectClock(btn,pct,paused=false){
  update();
  const clock = btn.children[0];
  assert(!clock.hidden);
  assert.equal(clock.textContent,Math.floor(pct)+'%');
  assert.equal(clock.style['--revealed'],pct/100+'turn');
  assert.equal(clock.flags.has('paused'),paused);
}
for(const pct of [0,12.5,25,50,75,99]){
  q.t=q.tNeed*pct/100;
  expectClock(els.bPow,pct);
}
q.paused=true;
economy.tickBuildLanes(.4);
expectClock(els.bPow,99,true);
q.paused=false;
for(let i=0;i<180 && !lane.ready;i++) economy.tickBuildLanes(1/60);
update();
assert(els.bPow.children[0].hidden && els.bPow.flags.has('ready'));
assert.deepEqual(sounds,['complete']);
assert.deepEqual(alerts,['options','complete']);
lane.ready=null;
add('power',9,3);
update();
assert(!els.bPow.flags.has('ready'));
assert(!els.bRef.disabled && !els.bBar.disabled);
assert.equal(alerts.length,3,'two newly available recipes, one line');
const barracks=add('barracks',10,8);
update();
assert(!tabs[2].disabled && els.pSnp.disabled);
prodCat='inf';
barracks.buildQ=[{kind:'infantry',t:1,tNeed:4}];
expectClock(els.pInf,25);
barracks.buildQ[0].paused=true;
expectClock(els.pInf,25,true);
barracks.buildQ=[];
update();
assert(els.pInf.children[0].hidden);
barracks.buildQ=[{kind:'infantry',t:3,tNeed:4}];
expectClock(els.pInf,75);
assert.equal(els.pInf.children.length,1);
barracks.buildQ[0].t=4;
update();
assert(els.pInf.children[0].hidden);
assert.equal(els.bRepair.parentElement.style.order,'1');
assert.equal(els.bFac.parentElement.style.order,'');
const factory=add('factory',16,12);
update();
assert.equal(els.bRepair.parentElement.style.order,'');
assert.equal(els.pMCV.parentElement.style.order,'1');
assert.equal(els.pIFV.parentElement.style.order,'');
const repair=add('repair',22,12);
factory._placedAt=repair._placedAt=state.t;
update();
assert(els.pMCV.disabled);
const before=alerts.length;
state.t+=10;
update();
assert(!els.pMCV.disabled);
assert.equal(els.pMCV.parentElement.style.order,'');
for(let i=0;i<64;i++)update();
assert.equal(alerts.length,before+1);
barracks.alive=false;
update();
assert.equal(prodCat,'main');
assert(tabs[2].disabled && els.pInf.disabled);
assert.equal(alerts.length,before+1,'losing an option is silent');
console.log('Production clocks, holds, release, unit cancellation, tech unlocks and category fallback passed');

// The offline cover must give way to the real radar, including both kinds of
// enemy blips. Defer the independent sprite requests in this headless fixture.
globalThis.fetch=()=>new Promise(()=>{});
require('../js/render.js');
const frame=node();
let red=0;
const radar={
  mmCanvas:{width:130,height:100,parentElement:frame},
  mmCtx:{clearRect(){},fillRect(){if(this.fillStyle===state.colors.enemy) red++;}},
  TEAM, WORLD_W:110, WORLD_H:110, MAP_W:1, MAP_H:1, TILE:110, state,
  explored:[[1]],ore:[0],idx:()=>0,inMap:()=>true,tileOfX:()=>0,tileOfY:()=>0,
  units:[{x:55,y:55,team:TEAM.ENEMY,alive:true}], buildings,
  hasRadarAlive:()=>false,isUnderPower:()=>false
};
OURender.drawMini(radar);
assert(frame.flags.has('offline'));
assert.equal(red,0);
radar.hasRadarAlive=()=>true;
OURender.drawMini(radar);
assert(!frame.flags.has('offline'));
assert.equal(red,2);
let warning;
document.createElement = () => ({getContext:()=>({
  createImageData:(w,h)=>({width:w,data:new Uint8ClampedArray(w*h*4)}),
  putImageData(){}
})});
Object.assign(radar.mmCtx,{save(){},restore(){},drawImage(){},fillText(text){warning=text;}});
radar.isUnderPower=()=>true;
OURender.drawMini(radar);
assert.equal(warning,'LOW POWER');
assert(!frame.flags.has('offline'));
radar.hasRadarAlive=()=>false;
OURender.drawMini(radar);
assert(frame.flags.has('offline'));
console.log('Radar cover, online enemy unit and structure blips passed');
