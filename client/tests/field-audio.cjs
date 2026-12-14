'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const widgets={}, saved={}, calls=[], banks=[];
let ctx;
const fake = {
  localStorage:{setItem(k,v){saved[k]=String(v);},getItem:k=>saved[k]},
  async fetch(url){
    const path=__dirname+'/../'+url.split('?')[0];
    assert(fs.statSync(path).size > 80000);
    banks.push(url);
    return {ok:true,arrayBuffer:async()=>fs.readFileSync(path)};
  },
  AudioContext:class {
    constructor(){ctx=this;this.currentTime=0;}
    createDynamicsCompressor(){return {connect(){},threshold:{},ratio:{}};}
    createGain(){return {connect(){},gain:{}};}
    createBufferSource(){
      return {connect(){}, start(t,offset,duration){calls.push({offset,duration,node:this});}, stop(){this.onended();}};
    }
    async decodeAudioData(data){return data;}
    async suspend(){this.state='suspended';}
    async resume(){this.state='running';}
  }
};
const document={getElementById(id){
  return widgets[id]??={addEventListener(type,fn){this[type]=fn;}};
}};
vm.runInNewContext(fs.readFileSync(__dirname+'/../js/field_audio.js','utf8'), {window:fake,document,console});
const audio=fake.OUFieldAudio;
const observe=(f,e=[],vis=true,screen=true)=>audio.observe(f,e,(x,y)=>({x,y}),()=>vis,()=>screen);
const change=(widget,v)=>{widget.value=v;widget.input();};
audio.say('online');
assert.equal(banks.length,0);
audio.start();
audio.start();
audio.say('online');
setImmediate(()=>{
  assert.equal(banks.length,2);
  assert.equal(calls.length,1);
  audio.say('lost');
  audio.say('base');
  audio.say('base');
  assert.equal(calls.length,1,'control channel is monophonic');
  calls.at(-1).node.onended();
  assert.equal(calls.at(-1).offset,5.9214,'base alert precedes lower priority');
  calls.at(-1).node.onended();
  assert.equal(calls.at(-1).offset,9.6568);
  calls.at(-1).node.onended();
  assert.equal(calls.length,3);
  const hidden={fx:'tank'}, outside={fx:'ifv'}, fx={fx:'sniper',delay:.12};
  observe([hidden],[],false);
  observe([outside],[],true,false);
  observe([hidden,outside,fx]);
  assert.equal(calls.length,3);
  fx.delay=0; observe([fx]); observe([fx]);
  assert.equal(calls.length,4);
  for(let i=0;i<120;i++)observe([{fx:'tank'}],[{structure:true},{structure:false}]);
  assert.equal(calls.length,7,'one of each simultaneous combat cue');
  ctx.currentTime=20;
  observe([hidden,outside,fx]);
  assert.equal(calls.length,7);
  audio.pause(true);audio.say('ready');audio.play('click');
  assert.equal(ctx.state,'suspended');
  assert.equal(calls.length,7);
  audio.pause(false);
  audio.power(true);
  ctx.currentTime=35;
  audio.power(true);
  assert.equal(calls.length,8);
  calls.at(-1).node.onended();
  change(widgets.pmControl,0);change(widgets.pmEffects,0);
  audio.say('base');audio.play('click');
  assert.equal(calls.length,8);
  assert.equal(saved['ou.audio.control'],'0');
  change(widgets.pmControl,.8);audio.say('win');
  assert.equal(calls.length,9);
  audio.say('lost');audio.play('confirm');
  assert.equal(calls.length,9);
  console.log('audio gesture, priority, limits, fog, pause, power, volume and victory passed');
});
