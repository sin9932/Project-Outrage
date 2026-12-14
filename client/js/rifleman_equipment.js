import {curvedPlate,paddedPouch,rifleGloves} from './rifleman_surfaces.js?v=26';
import * as T from 'three';
// Concept-specific dimensions; human joint axes remain +Y up / +Z forward.
// Armor is a closed curved shell, not a scaled sphere or flat front card.
export function buildRiflemanBody(a){
 const r=a.rig;
 const mat=(name,color,rough=.7,metal=0)=>{const m=new T.MeshStandardMaterial({color,roughness:rough,metalness:metal});m.name=name;m.userData.organic=true;return m;};
 const steel=mat('Rifleman | satin grey armor',0xc4c3ac,.51,.22),rim=mat('Rifleman | worn bright edges',0xbfc2af,.45,.32),dark=mat('Rifleman | charcoal fabric and glove',0x34382f,.94);
 const leather=mat('Rifleman | brown leather harness',0x966b42,.86),flap=mat('Rifleman | worn pouch flaps',0xaf8252,.80),team=mat('TeamColor | segmented pauldrons',0xffffff,.57,.15);
 const gaiter=mat('Rifleman | khaki boot bands',0xaaa38c,.90),pocketCloth=mat('Rifleman | reinforced trouser pockets',0x515248,.94);
 const gunmetal=mat('AK47 | blued steel',0x333d3e,.4,.60),wood=mat('AK47 | walnut',0x965c33,.64),sight=mat('AK47 | steel edges',0x89938a,.4,.60);
 const remove=[],mapped=new Map();
 a.model.traverse(o=>{
  if(/Hardhat|Vest opening|Pocket welt|Tailored open|Folded shirt collar|Watch|Wristwatch|Boot lace|Rolled sleeve cuff|^Belt/.test(o.name))remove.push(o);
  if(!o.isMesh)return;
  const original=o.material;
  if(!mapped.has(original)){
   const m=original.clone();
   if(/cotton workwear/.test(m.name))m.color.setHex(0x76776a);
   if(/shirt|protective vest/.test(m.name))m.color.setHex(0x909385);
   if(/leather boots/.test(m.name))m.color.setHex(0x34382e);
   mapped.set(original,m);
  }
  o.material=mapped.get(original);
  if(/Trouser thigh|Trouser calf/.test(o.name))o.geometry.scale(1.18,1,1.13);
  if(/Upper sleeve|Shirt shoulder/.test(o.name))o.geometry.scale(1.20,1.081,1.15);
  if(/Forearm sleeve|Soft elbow/.test(o.name))o.geometry.scale(1.15,1.11,1.12);
  if(/boot upper|boot toe|Rubber sole/.test(o.name))o.scale.multiply(new T.Vector3(1.14,1,1.12));
  if(/Human palm|finger|thumb/i.test(o.name))o.material=dark;
  if(/Upper sleeve/.test(o.name))o.geometry.scale(1,1.15,1);
  if(/Forearm sleeve/.test(o.name))o.geometry.scale(1,1.19,1);
  if(/Trouser thigh|Upper sleeve|Forearm sleeve/.test(o.name)){
   const g=o.geometry,p=g.attributes.position,colors=[];
   for(let j=0;j<p.count;j++){const y=p.getY(j),angle=Math.atan2(p.getX(j),p.getZ(j)),fold=Math.sin(y*37+Math.sin(angle*3)*.6),amount=1+.026*fold;p.setX(j,p.getX(j)*amount);p.setZ(j,p.getZ(j)*amount);const shade=.92+.075*fold;colors.push(shade,shade,shade);}
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();o.material.vertexColors=true;
  }
  if(o.name==='Trouser calf'){const g=o.geometry,pos=g.attributes.position,old=g.index.array,keep=[];for(let j=0;j<old.length;j+=3)if((pos.getY(old[j])+pos.getY(old[j+1])+pos.getY(old[j+2]))/3>-.205)keep.push(old[j],old[j+1],old[j+2]);g.setIndex(keep);}
 });
 remove.forEach(o=>o.removeFromParent());r.bag.clear();r.head.clear();
 r.head.scale.set(.94,.88,.94);r.head.position.y=.86;
 r.armLengths=[.46,.44];
 for(let i=0;i<2;i++){r.arms[i].position.x=(i?1:-1)*.392;r.elbows[i].position.y=-.46;r.hands[i].position.y=-.44;}
 const add=(p,n,g,m,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.name=n;o.position.set(x,y,z);p.add(o);return o;};
 const box=(p,n,x,y,z,w,h,d,m)=>add(p,n,new T.BoxGeometry(w,h,d),m,x,y,z);
 const ell=(p,n,x,y,z,w,h,d,m)=>{const o=add(p,n,new T.SphereGeometry(1,24,16),m,x,y,z);o.scale.set(w,h,d);return o;};
 const panel=(p,n,pts,depth,m,x=0,y=0,z=0,bevel=.014)=>{const sh=new T.Shape();pts.forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));sh.closePath();return add(p,n,new T.ExtrudeGeometry(sh,{depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,steps:1,curveSegments:6}),m,x,y,z);};
 const line=(p,n,pts,radius,m)=>add(p,n,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v))),24,radius,8,false),m);
 const ribbon=(p,n,pts,w,m)=>{const pos=[],idx=[];for(const v of pts)pos.push(v[0]-w/2,v[1],v[2],v[0]+w/2,v[1],v[2]);for(let i=0;i<pts.length-1;i++){let k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();const mm=m.clone();mm.side=T.DoubleSide;return add(p,n,g,mm);};
 const shell=(p,n,rows,start,end,m,side=1,thick=.018,power=1)=>{
  const pos=[],uv=[],idx=[],N=40,R=rows.length;
  for(let layer=0;layer<2;layer++)for(let j=0;j<R;j++)for(let i=0;i<=N;i++){
   const angle=start+(end-start)*i/N,[y,rx,rz]=rows[j],t=layer?thick:0;
   pos.push(side*Math.sign(Math.sin(angle))*Math.pow(Math.abs(Math.sin(angle)),power)*Math.max(.001,rx-t),y,Math.sign(Math.cos(angle))*Math.pow(Math.abs(Math.cos(angle)),power)*Math.max(.001,rz-t));uv.push(i/N,j/(R-1));
  }
  const layerSize=R*(N+1),quad=(a,b,c,d)=>idx.push(a,b,c,b,d,c);
  for(let j=0;j<R-1;j++)for(let i=0;i<N;i++){const k=j*(N+1)+i;quad(k,k+1,k+N+1,k+N+2);quad(k+layerSize+1,k+layerSize,k+layerSize+N+2,k+layerSize+N+1);}
  for(let i=0;i<N;i++){quad(i+1,i,i+1+layerSize,i+layerSize);const k=(R-1)*(N+1)+i;quad(k,k+1,k+layerSize,k+layerSize+1);}
  for(let j=0;j<R-1;j++){let k=j*(N+1);quad(k,k+N+1,k+layerSize,k+layerSize+N+1);k+=N;quad(k+N+1,k,k+layerSize+N+1,k+layerSize);}
  if((side<0)!==(rows[rows.length-1][0]<rows[0][0]))for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return add(p,n,g,m);
 };
 const convexPlate=curvedPlate;
 // Coherent surface breakup, leather pores and metal wear at close review scale.
 const makeMap=(brown=false)=>{const cv=document.createElement('canvas');cv.width=cv.height=512;const c=cv.getContext('2d');c.fillStyle=brown?'#d1bd9b':'#d8d8ce';c.fillRect(0,0,512,512);let seed=brown?1947:22517;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<6500;i++){let v=160+rand()*85;c.fillStyle='rgba('+v+','+v+','+v+','+(brown?.28:.18)+')';c.fillRect(rand()*512,rand()*512,1+rand()*3,1+rand()*3);}
  for(let i=0;i<90;i++){c.strokeStyle=i%3?'rgba(55,56,48,.22)':'rgba(255,255,238,.55)';c.lineWidth=.5+rand();const x=rand()*512,y=rand()*512;c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*26,y+rand()*6);c.stroke();}
  const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(2,2);return t;};
 const metalMap=makeMap(),leatherMap=makeMap(true);team.flatShading=false;
 for(const m of [steel,team]){m.map=metalMap;m.bumpMap=metalMap;m.bumpScale=.002;}
 for(const m of [leather,flap]){m.map=leatherMap;m.bumpMap=leatherMap;m.bumpScale=.003;}
 // The carrier wraps around the ribs; front and rear plates follow its convexity.
 shell(r.torso,'Wraparound brown armored carrier',[[.015,.251,.177],[.16,.281,.211],[.38,.333,.215],[.57,.334,.186],[.65,.270,.155]],0,Math.PI*2,leather,1,.026);
 const front=[[-.245,.08],[-.29,.16],[-.30,.43],[-.23,.54],[.23,.54],[.30,.43],[.29,.16],[.245,.08]].map(([x,y])=>[x*.86,.31+(y-.31)*.91]);
 convexPlate(r.torso,'Contoured breastplate edge',front,.018,rim,0,0,.170,.055);
 convexPlate(r.torso,'Contoured grey breastplate',front.map(([x,y])=>[x*.92,.31+(y-.31)*.88]),.023,steel,0,0,.182,.055);
 const back=[[-.21,.06],[-.263,.14],[-.275,.45],[-.22,.57],[.22,.57],[.275,.45],[.263,.14],[.21,.06]].map(([x,y])=>[x*.86,.31+(y-.31)*.91]);
 convexPlate(r.torso,'Back plate bevel',back,.023,rim,0,0,-.224,.039,true);
 convexPlate(r.torso,'Rounded back armor',back.map(([x,y])=>[x*.92,.30+(y-.30)*.90]),.030,steel,0,0,-.250,.030,true);
 shell(r.torso,'Wide leather belt',[[-.075,.272,.186],[-.012,.272,.186]],0,Math.PI*2,leather,1,.012);
 box(r.torso,'Belt buckle',0,-.039,.194,.083,.056,.024,rim);
 for(const side of [-1,1]){
  ribbon(r.torso,'Flat leather shoulder harness',[[side*.278,.06,.22],[side*.29,.39,.238],[side*.265,.64,.161],[side*.25,.672,.04],[side*.235,.63,-.185],[side*.23,.37,-.267],[side*.22,.06,-.24]],.064,flap);
  const buckle=box(r.torso,'Silver carrier harness buckle',side*.252,.493,.276,.09,.063,.025,rim);buckle.rotation.z=side*.18;
  line(r.torso,'Horizontal chest retention strap',[[0,.492,.291],[side*.14,.49,.283],[side*.235,.48,.263]],.014,rim);
 }
 box(r.torso,'Small brass carrier fastening',.139,.168,.267,.028,.062,.015,flap);
 panel(r.torso,'Rear central canvas utility pouch',[[-.083,-.16],[-.088,.035],[.088,.035],[.083,-.16]],.045,flap,0,-.017,-.31,.015);
 box(r.torso,'Canvas pouch top flap',0,-.015,-.322,.173,.045,.013,leather);
 // Six large pouches encircle the waist; front/back get paired flap pouches.
 for(const angle of [-.47,.47,Math.PI-.47,Math.PI+.47,-Math.PI/2,Math.PI/2]){
  const pouch=new T.Group();pouch.position.set(Math.sin(angle)*.262,-.042,Math.cos(angle)*.194);pouch.rotation.y=angle;r.torso.add(pouch);
  paddedPouch(pouch,leather);
  panel(pouch,'Overlapping ammunition pouch flap',[[-.082,.033],[-.082,-.026],[0,-.06],[.082,-.026],[.082,.033]],.012,flap,0,0,.089,.004);
  ell(pouch,'Pouch brass snap',0,-.027,.109,.010,.010,.005,rim);
  line(pouch,'Pouch stitched perimeter',[[-.068,-.15,.087],[-.068,.025,.087],[.068,.025,.087],[.068,-.15,.087]],.0025,flap);
 }
 for(let i=0;i<2;i++){
  const side=i?1:-1;
  // Broad sloping trapezoid plates anchored to the carrier, not barrel-shaped sleeves.
  const pad=new T.Group();pad.name='Pauldron hinge '+i;pad.position.set(side*.358,.58,0);r.torso.add(pad);(r.shoulderArmor||(r.shoulderArmor=[])).push(pad);a.extraParts.push(pad);
  shell(pad,'Sloping upper pauldron',[[.11,.024,.110],[.065,.112,.164],[-.035,.170,.171],[-.095,.195,.165],[-.145,.181,.143]],-.02,Math.PI+.02,team,side,.018,.86);
  shell(pad,'Overlapping lower pauldron',[[-.150,.183,.145],[-.18,.181,.143],[-.215,.167,.132],[-.275,.129,.107]],-.02,Math.PI+.02,team,side,.016,.86);
  shell(pad,'Dark flexible pauldron underlayer',[[-.255,.128,.106],[-.305,.105,.09]],0,Math.PI,dark,side,.012,.65);
  line(pad,'Engraved pauldron division',[[side*.018,-.147,.145],[side*.13,-.147,.119],[side*.181,-.147,.015]],.002,dark);
  ell(pad,'Small pauldron rivet',side*.06,-.18,.140,.005,.005,.005,rim);
  shell(r.elbows[i],'Curved silver forearm guard',[[-.035,.112,.111],[-.11,.114,.116],[-.25,.095,.094],[-.37,.079,.081]],-1.32,1.32,steel,1,.019);
  shell(r.elbows[i],'Forearm dark wrist cuff',[[-.40,.079,.08],[-.435,.076,.075]],0,Math.PI*2,dark,1,.013);
  const pocket=panel(r.legs[i],'Padded thigh cargo pocket',[[-.065,-.43],[-.09,-.14],[.08,-.14],[.07,-.43]],.016,pocketCloth,side*.137,0,0,.024);pocket.rotation.y=side*Math.PI/2;
  shell(r.knees[i],'Knee fastening wrap',[[.025,.112,.112],[-.065,.111,.112]],0,Math.PI*2,leather,1,.01);
  convexPlate(r.knees[i],'Curved armored kneecap',[[-.088,-.087],[-.104,.018],[-.068,.073],[.066,.07],[.102,.022],[.084,-.092],[0,-.113]],.025,steel,0,0,.084,.025);
  shell(r.knees[i],'Tall leather combat boot shaft',[[-.565,.093,.091],[-.47,.108,.106],[-.32,.112,.114],[-.20,.106,.108]],0,Math.PI*2,dark,1,.014);
  shell(r.knees[i],'Khaki boot upper band',[[-.28,.118,.120],[-.16,.114,.120]],0,Math.PI*2,gaiter,1,.013);
  line(r.feet[i],'Boot toe seam',[[-.10,-.035,.17],[-.06,-.016,.21],[.06,-.016,.21],[.10,-.035,.17]],.003,leather);
  for(let j=0;j<4;j++)line(r.knees[i],'Boot front lacing',[[-.033,-.30-j*.036,.113],[.033,-.316-j*.036,.113]],.003,leather);
 }
 shell(r.torso,'Dark high fabric collar',[[.64,.137,.125],[.70,.125,.112],[.75,.104,.097]],0,Math.PI*2,dark,1,.016);
 // A flared combat helmet with sculpted brow and neck, not a sphere perched on top.
 const helmet=shell(r.head,'Sculpted steel helmet',[[.035,.220,.223],[.125,.222,.216],[.22,.178,.179],[.286,.100,.103],[.307,.006,.008]],0,Math.PI*2,steel,1,.014,.88);
 const hp=helmet.geometry.attributes.position;
 for(let i=0;i<hp.count;i++){const y=hp.getY(i),x=hp.getX(i),z=hp.getZ(i);if(y<.08){const side=Math.abs(x)/.22;hp.setY(i,y-.08*side-.027*Math.max(0,-z/.22));}}hp.needsUpdate=true;helmet.geometry.computeVertexNormals();
 ribbon(r.head,'Broad helmet central reinforcing strip',[[0,.060,.239],[0,.125,.233],[0,.22,.196],[0,.286,.120],[0,.324,.008],[0,.286,-.12],[0,.22,-.196],[0,.125,-.233],[0,.00,-.240]],.030,rim);
 for(const side of [-1,1])line(r.head,'Helmet panel seam',[[side*.102,.058,.202],[side*.10,.18,.177],[side*.083,.266,.115],[side*.06,.298,-.005],[side*.083,.25,-.136],[side*.10,.08,-.209]],.0025,dark);
 const band=shell(r.head,'Flared helmet lower band',[[.052,.229,.232],[.108,.227,.232]],0,Math.PI*2,steel,1,.015);const bp=band.geometry.attributes.position;for(let i=0;i<bp.count;i++)bp.setY(i,bp.getY(i)-.08*Math.abs(bp.getX(i))/.229-.027*Math.max(0,-bp.getZ(i)/.232));bp.needsUpdate=true;band.geometry.computeVertexNormals();
 line(r.head,'Helmet front brow lip',[[-.18,.003,.139],[-.13,.048,.202],[0,.062,.231],[.13,.048,.202],[.18,.003,.139]],.008,rim);
 for(const side of [-1,1]){
  const cheek=panel(r.head,'Fitted helmet temple guard',[[-.145,.058],[-.145,-.026],[-.10,-.087],[.08,-.085],[.145,-.01],[.13,.06]],.015,steel,side*.179,-.006,0,.010);cheek.rotation.y=side*Math.PI/2;
  line(r.head,'Helmet chin strap',[[side*.188,-.01,.018],[side*.135,-.153,.091],[0,-.196,.10]],.010,dark);
  ell(r.head,'Helmet temple rivet',side*.198,.065,.082,.007,.007,.007,rim);
 }
 // Closed fabric hood: all facial skin is covered beneath the sealed goggles.
 const hood=mat('Rifleman | balaclava woven charcoal',0x292c28,.98),rubber=mat('Rifleman | goggles rubber seal',0x1b201e,.83);
 const mask=ell(r.head,'Balaclava full head hood',0,-.03,0,.164,.220,.176,hood);
 const mv=mask.geometry.attributes.position;
 for(let i=0;i<mv.count;i++){const y=mv.getY(i),z=mv.getZ(i);if(z>0){const nose=Math.exp(-(((y+.12)/.22)**2))*.10;mv.setZ(i,z+nose);}}mv.needsUpdate=true;mask.geometry.computeVertexNormals();
 shell(r.head,'Balaclava neck skirt',[[-.255,.109,.095],[-.19,.130,.117],[-.14,.143,.139]],0,Math.PI*2,hood,1,.008);
 line(r.head,'Balaclava shaped nose seam',[[-.09,-.09,.155],[0,-.055,.200],[.09,-.09,.155]],.0025,dark);
 for(const side of [-1,1])line(r.head,'Balaclava cheek stitch',[[side*.15,.005,.085],[side*.134,-.10,.111],[side*.07,-.19,.104]],.002,hood);
 const glass=mat('Rifleman | smoky amber goggles',0xb0b09a,.17,.22);
 shell(r.head,'Goggle elastic wraparound strap',[[-.019,.173,.180],[.037,.173,.180]],.7,Math.PI*2-.7,rubber,1,.008);
 const outline=[[-.153,.049],[-.17,.02],[-.148,-.037],[-.044,-.04],[0,-.021],[.044,-.04],[.148,-.037],[.17,.02],[.153,.049]];
 const gasket=panel(r.head,'Sealed goggles full rubber gasket',outline,.027,rubber,0,.006,.150,.012);
 const frame=panel(r.head,'Goggle continuous rigid rim',outline.map(([x,y])=>[x*.95,y*.88]),.019,dark,0,.008,.180,.006);
 for(const side of [-1,1]){
  const lens=panel(r.head,'Recessed protective goggle lens',[[-.062,.032],[-.069,-.015],[-.046,-.031],[.057,-.029],[.064,.032]],.005,glass,side*.081,.012,.198,.006);lens.rotation.y=side*.20;
  ell(r.head,'Goggle side strap buckle',side*.165,.016,.121,.018,.031,.012,dark);
 }
 // Compression seams and soft flap edges keep the thigh equipment visibly textile.
 for(let i=0;i<2;i++){
  const side=i?1:-1,p=new T.Group();p.position.set(side*.157,0,0);p.rotation.y=side*Math.PI/2;r.legs[i].add(p);
  line(p,'Cargo pocket stitched flap',[[-.066,-.16,.022],[0,-.18,.026],[.063,-.16,.022]],.0025,flap);
  line(p,'Cargo pocket fabric crease',[[-.056,-.38,.022],[.02,-.35,.028],[.057,-.34,.022]],.0025,dark);
 }
 rifleGloves(a,dark);
 // Normalize armor UVs so brushed wear follows every plate instead of one flat texel.
 a.model.traverse(o=>{
  if(!o.isMesh||!o.geometry||!/(plate|armor|guard|pauldron|helmet|pouch)/i.test(o.name))return;
  const g=o.geometry;if(!g.attributes.uv)return;g.computeBoundingBox();const b=g.boundingBox,sz=b.getSize(new T.Vector3()),pos=g.attributes.position,uv=g.attributes.uv;
  if(g.type==='ExtrudeGeometry')for(let i=0;i<pos.count;i++)uv.setXY(i,(pos.getX(i)-b.min.x)/Math.max(.001,sz.x),(pos.getY(i)-b.min.y)/Math.max(.001,sz.y));
 });
 // All helmet trim shares the same dome compression, so seams stay attached.
 a.model.traverse(o=>{if(o.isMesh&&/helmet/i.test(o.name)){const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,.035+(p.getY(i)-.035)*.86);p.needsUpdate=true;o.geometry.computeVertexNormals();}});
 // Broad material value gradients, restrained edge abrasion and small scratches.
 const finish=(brown)=>{
  const cv=document.createElement('canvas');cv.width=cv.height=512;const c=cv.getContext('2d'),g=c.createLinearGradient(0,0,512,512);
  g.addColorStop(0,brown?'#806344':'#a5aa98');g.addColorStop(.20,brown?'#c7a176':'#eeebd5');g.addColorStop(.55,brown?'#ab825a':'#d0d2ba');g.addColorStop(1,brown?'#816044':'#a8ad99');c.fillStyle=g;c.fillRect(0,0,512,512);
  let seed=923;const rnd=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<11000;i++){const v=rnd()*110+100;c.fillStyle='rgba('+v+','+v+','+v+',.13)';c.fillRect(rnd()*512,rnd()*512,1+rnd()*2,1+rnd()*2);}
  c.strokeStyle=brown?'rgba(38,26,16,.35)':'rgba(40,45,37,.28)';c.lineWidth=7;c.strokeRect(8,8,496,496);
  c.strokeStyle=brown?'rgba(237,202,154,.45)':'rgba(251,246,219,.65)';c.lineWidth=2;c.strokeRect(15,15,482,482);
  for(let i=0;i<95;i++){const edge=rnd()<.7,x=edge?(rnd()<.5?rnd()*35:477+rnd()*35):rnd()*512,y=rnd()*512;c.strokeStyle=i%3?'rgba(33,35,29,.32)':'rgba(252,245,214,.65)';c.lineWidth=.6+rnd();c.beginPath();c.moveTo(x,y);c.lineTo(x+2+rnd()*13,y+1+rnd()*5);c.stroke();}
  const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;return t;
 };
 const plateFinish=finish(false),pouchFinish=finish(true);
 a.model.traverse(o=>{if(!o.isMesh)return;if(/breastplate|back armor|Back plate|forearm guard|kneecap/.test(o.name)){o.material=o.material.clone();o.material.map=plateFinish;o.material.bumpMap=plateFinish;o.material.bumpScale=.0015;}if(/ammunition pouch/.test(o.name)){o.material=o.material.clone();o.material.map=pouchFinish;o.material.bumpMap=pouchFinish;o.material.bumpScale=.002;}});
 return {r,steel,rim,dark,leather,flap,team,gunmetal,wood,sight,add,box,ell,panel,line,shell};
}
