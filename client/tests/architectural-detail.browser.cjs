const {chromium}=require(process.env.OUTRAGE_PLAYWRIGHT),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const p=await browser.newPage();await p.goto(process.env.OUTRAGE_URL||'http://127.0.0.1:8776/index.html?debug=1');
const report=await p.evaluate(async()=>{
 const T=await import('three'),{createPowerPlant}=await import('/js/power_art.js?v=11'),{createBuildingArt}=await import('/js/building_art.js?v=11'),{addArchitecturalDetail}=await import('/js/architectural_detail.js?v=11');
 const output={};for(const kind of ['power','barracks','refinery','radar','repair']){
  const a=kind==='power'?createPowerPlant():createBuildingArt(kind);
  const added=addArchitecturalDetail(kind,a.hull);a.model.updateMatrixWorld(true);
  let meshes=0,triangles=0,finite=true;const names=new Set(),bounds=new T.Box3();
  a.model.traverse(o=>{if(!o.isMesh)return;meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;
   names.add(o.material.name);const attr=o.geometry.attributes.position.array;for(const n of attr)if(!Number.isFinite(n))finite=false;
   if(!o.material.userData.noShadow)bounds.expandByObject(o);
  });
  const base=new T.Box3().setFromObject(a.base);
  output[kind]={meshes,triangles,finite,bounds:bounds.getSize(new T.Vector3()).toArray(),base:base.getSize(new T.Vector3()).toArray(),materials:[...names]};
  if(added){const b=new T.Box3().setFromObject(added);output[kind].added={min:b.min.toArray(),max:b.max.toArray()};}
 }
 return output;
});
for(const x of Object.values(report)){assert(x.finite);assert(x.meshes<700);assert(x.triangles<75000);assert(x.materials.every(Boolean));}
assert(report.power.bounds[1]>10.2&&report.power.bounds[1]<10.5);assert(report.power.base[0]>=10.8&&report.power.base[0]<11);
assert(report.power.base[2]>=10.8&&report.power.base[2]<11);assert(report.refinery.added.max[0]<5.3,'Keep docking lane clear');
assert(report.barracks.added.min[0]>-5.4&&report.barracks.added.max[0]<5.4,'Keep barracks access inside 2x2 footprint');
fs.writeFileSync(process.argv[2]||'docs/architectural-detail-v11.json',JSON.stringify(report,null,2));console.log('ARCHITECTURAL_DETAIL_PASS',JSON.stringify(report));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
