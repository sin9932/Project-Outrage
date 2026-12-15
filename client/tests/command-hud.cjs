'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

globalThis.window = globalThis;
require('../js/bgm.js');
const create = OUBGM.create;
let playlist;
OUBGM.create = env => {
  playlist = env.tracks;
  return create(env);
};
const g = require('./game-fixture.cjs');
const condition = OUBuildingCondition;
const b = {hpMax:1000};
for (const [hp, band] of [[1000,'green'], [501,'green'], [500,'yellow'], [251,'yellow'],
                          [250,'red'], [1,'red'], [500,'yellow'], [501,'green']]) {
  b.hp = hp;
  assert.equal(condition.band(b), band);
  assert.equal(condition.damaged(b), band !== 'green');
}
assert(!condition.damaged({...b, hp:0}));

// Use the browser's resolved URL form so playlist lookup must handle spaces.
document.baseURI = 'http://localhost:9000/client/index.html';
globalThis.Audio = class {
  addEventListener() {}
  play() {this.paused = false; return Promise.resolve();}
  pause() {this.paused = true;}
  set src(v) {this.url = new URL(v,document.baseURI).href;}
  get src() {return this.url || '';}
};
const m = create({tracks:playlist});
m.toggleShuffle();
m.userStart();
const change = method => {
  m[method]();
  m.monitor(1);
  m.monitor(1);
};
const song = 'Power (Remix).mp3';
assert.equal(playlist.filter(path => path.endsWith(song)).length, 1);
assert(fs.statSync('asset/music/'+song).size > 1000000);
for (let i=0; i<playlist.length; i++) {
  assert.equal(m.trackName, playlist[i].split('/').pop());
  if (m.trackName === song) {
    m.toggleShuffle();
    m.toggleShuffle();
    change('prev');
    assert.equal(m.trackName, playlist[i-1].split('/').pop());
    change('next');
    assert.equal(m.trackName,song);
  }
  change('next');
}
assert.equal(m.trackName,playlist[0].split('/').pop());

const html=fs.readFileSync('index.html','utf8');
const css=fs.readFileSync('style.css','utf8');
assert.match(css,/\.grid\s*\{[^}]*grid-template-columns:repeat\(2,/);
const panels=[...html.matchAll(/class="grid" id="panel(\w+)"[^>]*>([\s\S]*?)\n<\/div>/g)];
assert.equal(panels.length,4);
for(const panel of panels){
  const slots=[...panel[2].matchAll(/<div class="slot"([^>]*)>(.*?)<\/div>/g)];
  assert.equal(slots.length,12);
  for(const [,attrs,body] of slots){
    if(body)assert.match(body,/^<button/);
    else assert.match(attrs,/aria-hidden="true"/);
  }
}
const labels = [...html.matchAll(/<span class="lbl" lang="en">([A-Za-z ]+)<\/span>/g)];
assert.equal(labels.length,16);
assert.equal(new Set(labels.map(m=>m[1])).size,16);
assert(fs.existsSync('asset/ui/production.webp'));
assert(fs.existsSync('asset/ui/longbow.webp'));
assert(fs.existsSync('asset/ui/wall.webp'));

// Issue attacks through the real command path. At each delayed flash a moving
// target may have taken cover. After that flash the endpoint must remain fixed.
g.setFog(false);
g.addBuilding(0,'hq',3,3);
g.addBuilding(1,'hq',30,28);
g.state.t=10;
const step=(n=1)=>{while(n--){g.state.t+=1/60;g.sim.tickSim(1/60);}};
for (const [i,kind] of ['infantry','sniper'].entries()) {
  const a=g.addUnit(0,kind,g.TILE*10.5,g.TILE*(11.5+i*10));
  const target=g.addUnit(1,'engineer',a.x+190,a.y-190);
  target.hp=target.hpMax=500;
  g.state.selection.clear();
  g.state.selection.add(a.id);
  step();
  g.commands.issueAttack(target.id);
  step();
  const shots=g.combatFx.traces.filter(t=>t.contactId===target.id);
  assert(shots.length && target.hp<500,'hitscan damage must not wait for animation');
  const last=shots.at(-1);
  const lift=()=>last.z1*OUTankConfig.heightToScreen;
  assert.equal(Math.round(lift()),27);
  for(let j=0;j<35 && last.contactId!=null;j++)step();
  assert.equal(last.contactId,null);
  assert(lift()>7 && lift()<9,'contact follows the prone pose');
  const xy=[last.x1,last.y1,last.z1];
  target.x+=3;
  step();
  assert.deepEqual([last.x1,last.y1,last.z1],xy);
  a.alive=target.alive=false;
  step(70);
}
console.log('HUD boundaries, 16 production captions, playlist and moving hitscan contacts passed');
