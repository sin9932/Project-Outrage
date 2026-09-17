const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),fs=require('fs'),path=require('path');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await browser.newPage();
 await p.goto('http://127.0.0.1:8776/index.html?debug=1&bake=1');
 await p.waitForFunction(()=>window.OUTank3D?.mcvReady||window.OUTank3D?.assetError,null,{timeout:180000});
 const err=await p.evaluate(()=>OUTank3D.assetError);if(err)throw Error(err);
 const dir='test-results/destruction-source';fs.mkdirSync(dir,{recursive:true});
 for(const kind of (process.argv.slice(2).length?process.argv.slice(2):['hq','factory','barracks','refinery','radar','repair','turret'])){
  const source=await p.evaluate(kind=>OUTank3D.exportDestructionSource(kind),kind);
  fs.writeFileSync(path.join(dir,kind+'.json'),JSON.stringify(source));
  console.log(kind,source.meshes.length,'meshes',source.materials.length,'materials',JSON.stringify(source.bounds));
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
