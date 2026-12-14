// Headless game logic. Load real client scripts in entry-point order.
// Skip audio, DOM rendering and map I/O. No gameplay functions are substituted.
const fs=require('node:fs'),vm=require('node:vm');
process.chdir(__dirname+'/..');
const empty=()=>{}, node={width:1440,height:900,style:{},addEventListener:empty,getContext:()=>({fillRect:empty,createRadialGradient:()=>({addColorStop:empty})}),getBoundingClientRect:()=>({left:0,top:0,width:1440,height:900})};
globalThis.window=globalThis;
Object.assign(globalThis,{location:{search:'?debug=1'},document:{getElementById:()=>node,addEventListener:empty,createElement:()=>node,querySelector:()=>null,querySelectorAll:()=>[],body:node,documentElement:node},innerWidth:1440,innerHeight:900,Image:class{},Audio:class{addEventListener(){} pause(){} play(){return Promise.resolve()}},addEventListener:empty,requestAnimationFrame:empty});
for(const [,file] of fs.readFileSync('index.html','utf8').matchAll(/src="\.\/js\/([^"?]+\.js)/g)){
 if(['tank_bootstrap.js','ou_ui.js','bgm.js','ou_pregame.js','render.js','map.js','atlas_tp.js','buildings.js','ou_input.js'].includes(file))continue;
 vm.runInThisContext(fs.readFileSync('js/'+file,'utf8'),{filename:file});
}
module.exports=OUTankTest;
