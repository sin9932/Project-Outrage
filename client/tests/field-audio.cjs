'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const widgets={}, saved={}, calls=[], banks=[], listeners={};
let ctx;
const fake = {
  localStorage:{setItem(k,v){saved[k]=String(v);}, getItem:k=>saved[k]},
  async fetch(url) {
    const path=__dirname+'/../'+url.split('?')[0];
    assert(fs.statSync(path).size > 80000);
    banks.push(url);
    return {ok:true,arrayBuffer:async()=>fs.readFileSync(path)};
  },
  AudioContext:class {
    constructor(){ctx=this;this.currentTime=0;}
    createDynamicsCompressor(){return {connect(){},threshold:{},ratio:{}};}
    createGain(){return {connect(){},gain:{setTargetAtTime(){}}};}
    createBufferSource(){
      return {playbackRate:{value:1},connect(){},
        start(t,offset,duration){calls.push({offset,duration,rate:this.playbackRate.value,node:this});},
        stop(){this.stopped=true;this.onended();}};
    }
    async decodeAudioData(data){return data;}
    async resume(){this.state='running';}
  }
};
const document={getElementById(id){return widgets[id]??={addEventListener(type,fn){this[type]=fn;}};},
  addEventListener(t,fn){listeners[t]=fn;}};
for (const script of ['field_cues','field_audio'])
  vm.runInNewContext(fs.readFileSync(__dirname+'/../js/'+script+'.js','utf8'),{window:fake,document,console});
vm.runInNewContext(fs.readFileSync(__dirname+'/../js/structure_fx.js','utf8'),{globalThis:fake,Image:class{}});
const audio=fake.OUFieldAudio, {effects,lines,voices}=fake.OUFieldCues;
const observe=(f=[],e=[],vis=true,screen=true,units=[])=>audio.observe(f,e,(x,y)=>({x,y}),()=>vis,()=>screen,units,0);
const change=(widget,v)=>{widget.value=v;widget.input();};
const last=()=>calls.at(-1);
const finish=()=>{
  ctx.currentTime+=last().duration;
  last().node.onended();
  const n=calls.length;
  ctx.currentTime+=.26;observe();
  assert.equal(calls.length,n,'gap between messages');
  ctx.currentTime+=.26;observe();
};
const count=cue=>calls.filter(c=>c.offset===cue[0]&&c.duration===cue[1]).length;
audio.say('online');
assert.equal(banks.length,0);
audio.start();audio.start();audio.say('online');
setImmediate(()=>{
  assert.equal(banks.length,4);
  assert.equal(calls.length,1);
  audio.say('lost');audio.say('base');audio.say('base');
  assert.equal(calls.length,1,'control channel is monophonic');
  finish();assert.equal(last().offset,lines.base[0],'base alert comes first');
  finish();assert.equal(last().offset,lines.lost[0]);
  finish();assert.equal(calls.length,3);
  const hidden={fx:'tank'},outside={fx:'ifv'},fx={fx:'sniper',delay:.12};
  observe([hidden],[],false);observe([outside],[],true,false);observe([hidden,outside,fx]);
  assert.equal(calls.length,3);
  fx.delay=0;observe([fx]);observe([fx]);assert.equal(calls.length,4);
  for(let i=0;i<120;i++)observe([{fx:'tank'}],[{structure:true},{structure:false}]);
  assert.equal(calls.length,7,'one of each simultaneous combat cue');
  ctx.currentTime=20;observe([hidden,outside,fx]);assert.equal(calls.length,7);
  for(const silent of [false,true,true]){
    ctx.currentTime+=.1;
    observe([{fx:'infantry',silent}]);
  }
  assert.equal(count(effects.infantry),1,'one recording, including reduced FX');
  for(const kind of ['infantry','engineer','sniper','tank','harvester','ifv','launcher','mcv']){
    const sets=voices[kind];
    assert(sets.select.length>=3 && sets.move.length>=4);
    assert.equal(sets.death?.length||0,['infantry','engineer','sniper'].includes(kind)?3:0);
    for (const intent of Object.keys(sets)){
      const variants=new Set();
      for(let i=0;i<sets[intent].length;i++){
        const prior=calls.length;
        ctx.currentTime+=1;
        audio.radio(kind,intent);audio.radio(kind,intent);
        assert.equal(calls.length,prior+1,'one acknowledgement for the whole selection');
        variants.add(last().offset);
        finish();
      }
      assert.equal(variants.size,sets[intent].length);
    }
  }
  ctx.currentTime+=3;
  audio.radio('tank','move');
  const lead=last();
  ctx.currentTime+=.2;
  audio.radio('infantry','select');
  audio.say('hold');
  audio.say('options');audio.say('options');
  assert.equal(last(),lead);
  assert(!lead.node.stopped,'a click must not cut off speech');
  finish();
  assert.equal(last().offset,lines.options[0]);
  audio.radio('tank','move');
  finish();
  assert.equal(count(lines.options),1);
  assert.equal(count(lines.hold),0);
  audio.say('lost');
  finish();audio.say('lost');
  assert.equal(count(lines.lost),2,'suppress loss spam in a battle');
  audio.radio('tank','select');
  audio.say('base');
  ctx.currentTime+=9;
  finish();
  assert.equal(count(lines.base),1,'a stale warning expires');
  // Startup and new tech can coincide with commands from two different tabs.
  const begin=calls.length;
  const spoken=()=>calls.slice(begin).map(c=>Object.keys(lines).find(k=>lines[k][0]===c.offset));
  audio.say('online');audio.say('options');
  for(let i=0;i<8;i++){
    audio.say('building','main');
    audio.say('training','barracks');
  }
  assert.deepEqual(spoken(),['online']);
  finish();
  assert.equal(last().offset,lines.building[0]);
  audio.say('building','main');
  finish();finish();finish();
  assert.deepEqual(spoken(),['online','building','training','options']);
  // A fresh start inside the former five-second cooldown still plays.
  audio.say('training','barracks');
  assert.equal(last().offset,lines.training[0]);
  const training=last();
  ctx.currentTime+=training.duration;training.node.onended();
  ctx.currentTime+=.42;audio.say('building','def');observe();
  assert.equal(last(),training,'leave half a second between operator lines');
  ctx.currentTime+=.10;observe();
  assert.equal(last().offset,lines.building[0]);
  finish();
  // One canceled producer must not remove a different producer's request.
  audio.radio('tank','move');
  audio.say('building','main');audio.say('building','factory');
  audio.say('training','barracks');
  audio.say('hold','main');audio.say('cancel','barracks');
  finish();finish();
  assert.equal(last().offset,lines.building[0]);
  assert.equal(count(lines.training),2);
  ctx.currentTime+=6;
  audio.radio('tank','move');
  audio.say('building','main');audio.say('complete');
  finish();finish();
  assert.deepEqual(spoken().slice(-2),['building','complete'],'completion cannot overtake the start');
  finish();
  // Both clauses belong to one take, even if another report is waiting.
  audio.say('building');
  const startBusy=calls.length;
  for(let i=0;i<12;i++) audio.say('cantOrder');
  finish();
  assert.equal(calls.length,startBusy+1);
  assert.equal(count(lines.cantOrder),1);
  assert.equal(last().rate,1);
  assert(last().duration>2 && last().duration<2.8);
  const busy=last();
  audio.say('options');
  audio.say('cantOrder');
  assert.equal(last(),busy);
  finish();
  assert.equal(last().offset,lines.options[0]);
  finish();
  assert.equal(calls.length,startBusy+2,'no second clip or duplicate warning');
  audio.say('cannotBuild');audio.say('cannotBuild');
  assert.equal(count(lines.cannotBuild),1);
  finish();
  ctx.currentTime+=5;
  audio.say('building');
  audio.say('cannotBuild');
  audio.clearRejection();
  finish();
  assert.equal(count(lines.cannotBuild),1,'cancelled placement drops the pending warning');
  ctx.currentTime+=5;
  audio.say('building');
  audio.say('cantOrder');
  audio.say('complete');
  finish();
  assert.equal(last().offset,lines.complete[0]);
  finish();
  assert.equal(count(lines.cantOrder),1,'no obsolete refusal after completion');
  const edge=fake.OUStructureFX.create({x:220,y:220,tw:3,th:3},110);
  const emit=vis=>audio.observe([], [edge],(x,y)=>({x,y}),vis,()=>true,[],0);
  const prev=count(effects.structure);
  emit((x,y)=>x===110 && y===110);
  assert.equal(count(effects.structure),prev+1,'an exposed corner is audible');
  ctx.currentTime+=.9;emit(()=>true);
  assert.equal(count(effects.structure),prev+1,'the center becoming visible cannot replay audio');
  audio.observe([], [{...edge}], (x,y)=>({x,y}), ()=>false, ()=>true, [],0);
  assert.equal(count(effects.structure),prev+1,'an entirely hidden structure stays silent');
  // Audio survives rendering gaps, including structure FX culled at the centre.
  ctx.currentTime+=1;
  assert(audio.at('collapse',edge,110));
  audio.observe([],[],(x,y)=>({x,y}),(x,y)=>x===110&&y===110,()=>true,[],0);
  assert.equal(count(effects.collapse),1);
  assert(audio.at('structure',edge,110));
  audio.observe([],[{...edge,silent:true}],(x,y)=>({x,y}),()=>true,()=>true,[],0);
  assert.equal(count(effects.structure),prev+2);
  ctx.currentTime+=1;
  audio.at('collapse',edge,110);
  observe([],[],false);
  observe();
  assert.equal(count(effects.collapse),1,'unseen hits stay silent');
  audio.at('shellHit',edge);
  audio.at('missileHit',edge);
  observe();
  assert.equal(count(effects.shellHit),1);
  assert.equal(count(effects.missileHit),1);
  assert.notEqual(effects.sale[0],effects.vehicleSale[0]);
  const building={};
  audio.say('building');
  const acknowledgement=last();
  audio.say('cannotBuild');
  audio.assemble(building);
  const placed=last();
  assert.equal(placed.offset,effects.place[0]);
  assert(Math.abs(placed.duration-(3.514-.01671))<.001);
  assert.equal(placed.rate,3);
  assert(Math.abs(placed.duration/placed.rate-1.166)<.001);
  for(const key of ['complete','deploy','lock','sale','vehicleSale']){
    assert.equal(effects[key][4]??1,1,key+' retains its original speed');
  }
  ctx.currentTime+=.5;
  audio.assemble(building);
  assert.equal(count(effects.place),1);
  audio.stopAssembly(building);
  assert(placed.node.stopped);
  acknowledgement.node.onended();
  ctx.currentTime+=.5;observe();
  assert.equal(count(lines.cannotBuild),1,'a successful placement clears the pending warning');
  const bay={alive:true,kind:'repair',bay:{uid:2,phase:'work',active:true}};
  const target={id:2,alive:true,x:1,y:2};
  audio.weld(bay,target);observe();
  const buzz=last();assert.equal(buzz.offset,effects.weldBay[0]);
  ctx.currentTime+=.3;audio.weld(bay,target);observe();
  assert.equal(last(),buzz);
  bay.bay.active=false;observe();assert(buzz.node.stopped);
  const ifv={alive:true,kind:'ifv',passKind:'engineer',repairTarget:2,order:{type:'idle'},x:2,y:2};
  audio.weld(ifv,target);observe();const crackle=last();assert.equal(crackle.offset,effects.weldIFV[0]);
  target.alive=false;observe();assert(crackle.node.stopped);
  ctx.currentTime+=1;
  const pose={kind:'sniper',firePose:{},x:42,y:66};
  audio.cycle(pose);observe();ctx.currentTime+=1;audio.cycle(pose);observe();
  assert.equal(count(effects.cycle),1);
  audio.at('crush',pose);observe([],[],false);observe();
  assert.equal(count(effects.crush),0);
  audio.at('crush',pose);observe();
  assert.equal(count(effects.crush),1);
  const before=calls.length;
  audio.at('death',{kind:'engineer'});observe([],[],false);observe();
  const moving={alive:true,kind:'tank',vx:36,vy:0,team:0,x:3,y:4};
  for (const type of ['board','harvest','repairenter','idle']){
    ctx.currentTime+=.3;
    observe([],[],true,true,[{...moving,order:{type}}]);
  }
  assert.equal(calls.length,before);
  ctx.currentTime+=.3;observe([],[],true,true,[{...moving,order:{type:'move',manual:true}}]);
  const engine=last();assert(engine.node.loop);ctx.currentTime+=.3;observe();assert(engine.node.stopped);
  audio.pause(true);
  const atPause=calls.length;
  audio.say('ready');audio.play('infantry');audio.radio('ifv','select');
  assert.equal(calls.length,atPause);
  ctx.currentTime+=1;audio.play('click');assert.equal(calls.length,atPause+1);
  audio.pause(false);audio.power(true);ctx.currentTime+=18;audio.power(true);
  assert.equal(count(lines.power),1);finish();
  change(widgets.pmControl,0);change(widgets.pmEffects,0);change(widgets.pmUnits,0);
  const muted=calls.length;
  audio.say('base');audio.play('click');audio.radio('tank','move');
  assert.equal(calls.length,muted);
  assert.equal(saved['ou.audio.units'],'0');
  change(widgets.pmControl,.8);audio.say('win');assert.equal(last().offset,lines.win[0]);
  audio.say('lost');audio.play('confirm');assert.equal(calls.length,muted+1);
  console.log('Audio banks, speech priority, single-take refusals, placement speed, fog, pause, volume, welding and end state passed');
});
