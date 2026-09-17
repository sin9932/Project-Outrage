const fs=require('fs'),path=require('path'),{chromium}=require(process.env.OUTRAGE_PLAYWRIGHT||'playwright');
(async()=>{const out=process.argv[2]||'docs/material-v11-context',browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']}),page=await browser.newPage({viewport:{width:960,height:720}}),errors=[];
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto((process.env.OUTRAGE_URL||'http://127.0.0.1:8776/index.html').replace(/index.html.*$/,'tests/material-pbr.html'));
await page.waitForFunction(()=>window.materialFixture?.ready,null,{timeout:90000});const cycles=[];
for(let i=0;i<2;i++)cycles.push(await page.evaluate(()=>materialFixture.restoreCycle()));
const report={cycles,errors,pass:!errors.length&&cycles.every(c=>c.newEnvironment&&c.scanObjectsPreserved&&c.ready&&c.meanPixelError<.1&&c.maxPixelError<8)&&cycles[1].restores===2&&cycles[1].afterTextures===cycles[0].afterTextures};
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out+'.json',JSON.stringify(report,null,2));await page.screenshot({path:out+'.png'});console.log(JSON.stringify(report));await browser.close();if(!report.pass)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});