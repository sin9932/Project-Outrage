const {chromium}=require('C:/Users/User/AppData/Local/Temp/outrage-3d-tools/node_modules/playwright'),fs=require('fs');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{const p=await browser.newPage();await p.goto('http://127.0.0.1:8776/index.html?debug=1');await p.waitForFunction(()=>OUTank3D.mcvReady,null,{timeout:120000});
const refs=JSON.parse(fs.readFileSync('docs/engineer-v15-reference-frames.json','utf8'));
const data=await p.evaluate(async refs=>{
const T=await import('three'),E=await import('./js/engineer_art.js?v=15'),a=E.createEngineer(),scene=new T.Scene(),renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(300,330);renderer.setClearColor('#424242');renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;a.materials[0].color.set('#b62322');scene.add(a.model,new T.HemisphereLight(0xffffff,0x4f5966,2));const light=new T.DirectionalLight(0xffeddb,3);light.position.set(-3,6,4);scene.add(light);
const camera=new T.OrthographicCamera(-1.65,1.65,1.815,-1.815,.1,50);camera.position.set(10,9.165,10);camera.lookAt(0,1,0);
const sheet=document.createElement('canvas');sheet.width=1800;sheet.height=700;const c=sheet.getContext('2d');c.fillStyle='#424242';c.fillRect(0,0,1800,700);const frames=[],cache=new Map(),u={id:1,kind:'engineer',alive:true,x:0,y:0,dir:0};E.poseEngineer(a,u,0,cache,OUTankMotion);
for(let i=0;i<6;i++){const img=new Image();img.src='data:image/png;base64,'+refs[i];await img.decode();c.imageSmoothingEnabled=false;c.drawImage(img,19,9,38,38,i*300,30,300,300);
u.x=.01+i*20*1.18*2.5/6;E.poseEngineer(a,u,.1+i*.1,cache,OUTankMotion);renderer.render(scene,camera);c.drawImage(renderer.domElement,i*300,365);c.fillStyle='white';c.font='16px sans-serif';c.fillText('Reference '+(38+i),i*300+8,20);c.fillText('Reworked '+i,i*300+8,355);
frames.push(renderer.domElement.toDataURL());}
renderer.dispose();return {sheet:sheet.toDataURL(),frames};
},refs);
fs.writeFileSync('docs/engineer-v15-reference-comparison.png',Buffer.from(data.sheet.split(',')[1],'base64'));fs.writeFileSync('docs/engineer-v15-run-frames.json',JSON.stringify(data.frames));console.log('COMPARISON_RENDERED');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
