import * as T from 'three';
import {applyEngineerClip,engineerClip,MOTION} from './engineer_motion.js?v=21';
// Render-only human rig. Y-up, Z-forward; world height and gait in one contract.
export const ENGINEER_ART=Object.freeze({scale:20,renderSpan:8,modelScale:1.34,thigh:.61,shin:.57,stride:2.5});
export function createEngineer(){return createHumanRig();}
export function createHumanRig(){
 const model=new T.Group(),hull=new T.Group();model.add(hull);hull.scale.setScalar(ENGINEER_ART.modelScale);
 const mat=(name,color,roughness=.85)=>{const m=new T.MeshStandardMaterial({color,roughness,metalness:0});m.name=name;m.userData.organic=true;return m;};
 const cloth=mat('Engineer | cotton workwear',0x827956),seam=mat('Engineer | cloth seams',0x41494b),vest=mat('Engineer | light grey protective vest',0xd6d2bd);
 const shirt=mat('Engineer | rolled ivory work shirt',0xd5d3c1);
 const skin=mat('Skin | warm face',0xb78863,.75),lips=mat('Skin | lips and ear folds',0x87564a,.84),hair=mat('Engineer | eyebrows and hair',0x35261d);
 const white=mat('Engineer | eye white',0xdfd6c3,.4),iris=mat('Engineer | iris',0x314349,.4),black=mat('Engineer | pupils',0x101416,.4);
 const boots=mat('Engineer | leather boots',0x242828),rubber=mat('Engineer | boot sole',0x161a1e),helmet=mat('Engineer | yellow hardhat',0xe1ac2c,.5),stripe=mat('Engineer | reflective tape',0xd8d5bd,.55);
 const weave=document.createElement('canvas');weave.width=weave.height=128;const wc=weave.getContext('2d'),pixels=wc.createImageData(128,128);
 let seed=731;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){const i=(y*128+x)*4,v=176+Math.floor(random()*28)+(x%3===0?-15:0)+(y%3===0?-12:0);pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;pixels.data[i+3]=255;}
 wc.putImageData(pixels,0,0);const texture=new T.CanvasTexture(weave);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(3,3);texture.colorSpace=T.SRGBColorSpace;
 for(const m of [cloth,vest,shirt]){m.map=texture;m.bumpMap=texture;m.bumpScale=.004;}
 const pores=texture.clone();pores.repeat.set(1,1);skin.bumpMap=pores;skin.bumpScale=.0007;
 const metal=mat('Engineer | tool clasps',0xabb0ae,.35);metal.metalness=.65;
 const team=mat('TeamColor | engineer vest and briefcase',0xffffff,.82);
 const joint=(p,n,x,y,z)=>{const g=new T.Group();g.name=n;g.position.set(x,y,z);p.add(g);return g;};
 const sphere=(p,n,x,y,z,a,b,c,m)=>{const o=new T.Mesh(new T.SphereGeometry(1,24,16),m);o.name=n;o.position.set(x,y,z);o.scale.set(a,b,c);p.add(o);return o;};
 const box=(p,n,x,y,z,a,b,c,m)=>{const o=new T.Mesh(new T.BoxGeometry(a,b,c),m);o.name=n;o.position.set(x,y,z);p.add(o);return o;};
 const tube=(p,n,points,r,m)=>{const o=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a))),16,r,6,false),m);o.name=n;p.add(o);return o;};
 // Ring-built volumes give chin, jaw, cheeks, chest, waist and clothing continuous contours.
 const rings=(p,n,rows,m)=>{
  const positions=[],uv=[],idx=[],count=40,dense=[];
  const interp=(a,b,c,d,t)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
  for(let j=0;j<rows.length-1;j++)for(let k=0;k<6;k++){const t=k/6;dense.push(rows[j].map((v,i)=>i===0?v+(rows[j+1][i]-v)*t:interp(rows[Math.max(0,j-1)][i],v,rows[j+1][i],rows[Math.min(rows.length-1,j+2)][i],t)));}
  dense.push(rows[rows.length-1]);
  for(let j=0;j<dense.length;j++){
   const [y,w,front,back]=dense[j],v=j/(dense.length-1);
   for(let i=0;i<count;i++){
    const a=i/count*Math.PI*2,c=Math.cos(a);
    const fold=m===cloth||m===vest||m===shirt||m===team?(.003*Math.sin(y*52+a*3)+.0035*Math.sin(y*31-a*2))*Math.sin(v*Math.PI):0;
    positions.push(Math.sin(a)*(w+fold),y,c*((c>=0?front:back)+fold));uv.push(i/count,v);
   }
  }
  for(let j=0;j<dense.length-1;j++)for(let i=0;i<count;i++){const a=j*count+i,b=j*count+(i+1)%count;idx.push(a,b,a+count,b,b+count,a+count);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const o=new T.Mesh(g,m);o.name=n;p.add(o);return o;
 };
 const pelvis=joint(hull,'EngineerPelvis',0,1.27,0);
 rings(pelvis,'Tailored trousers seat',[[-.12,.20,.13,.14],[0,.245,.15,.16],[.14,.235,.135,.14],[.20,.20,.12,.12]],cloth);
 const torso=joint(pelvis,'EngineerTorso',0,.13,0);
 rings(torso,'Shirt torso',[[0,.22,.13,.13],[.16,.245,.145,.14],[.38,.295,.188,.16],[.57,.335,.18,.155],[.64,.285,.14,.13],[.70,.105,.095,.09]],shirt);
 const coat=rings(torso,'Tailored open work vest',[[.035,.225,.15,.145],[.20,.254,.172,.167],[.40,.30,.197,.177],[.56,.309,.181,.164],[.64,.255,.15,.15]],team);
 const cp=coat.geometry.attributes.position,ci=coat.geometry.index.array,kept=[];
 for(let i=0;i<ci.length;i+=3){const x=(cp.getX(ci[i])+cp.getX(ci[i+1])+cp.getX(ci[i+2]))/3,y=(cp.getY(ci[i])+cp.getY(ci[i+1])+cp.getY(ci[i+2]))/3,z=(cp.getZ(ci[i])+cp.getZ(ci[i+1])+cp.getZ(ci[i+2]))/3;if(!(z>0&&Math.abs(x)<Math.max(.018,(y-.27)*.49)))kept.push(ci[i],ci[i+1],ci[i+2]);}
 coat.geometry.setIndex(kept);
 // Open ivory shirt placket and tailored vest seams, without rigid harness rails.

 for(const side of [-1,1]){
  tube(torso,'Vest opening piping',[[side*.025,.10,.166],[side*.025,.30,.207],[side*.16,.60,.16]],.007,seam);

  tube(torso,'Pocket welt',[[side*.105,.22,.182],[side*.23,.23,.154]],.008,seam);
 }
 box(torso,'Belt',0,-.015,.02,.45,.065,.29,boots);box(torso,'Belt buckle',0,-.015,.175,.07,.055,.016,metal);
 rings(torso,'Folded shirt collar',[[.64,.13,.108,.105],[.70,.112,.094,.095],[.74,.108,.092,.092]],shirt);
 sphere(torso,'Neck',0,.73,.012,.088,.105,.082,skin);
 const head=joint(torso,'EngineerHead',0,.94,.005);head.scale.set(.88,.91,.92);
 const faceRows=[[-.20,.035,.07,.065],[-.175,.096,.119,.10],[-.12,.138,.145,.128],[-.055,.157,.161,.146],[.03,.165,.156,.155],[.105,.16,.145,.151],[.17,.13,.115,.125],[.205,.012,.014,.025]];
 const fp=[],fc=[],fuv=[],fi=[],N=64,R=64;
 const cubic=(a,b,c,d,t)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
 const gauss=(x,y,cx,cy,sx,sy)=>Math.exp(-(((x-cx)/sx)**2+((y-cy)/sy)**2));
 for(let j=0;j<=R;j++){
  const y=-.2+j/R*.405;let k=0;while(k<faceRows.length-2&&y>faceRows[k+1][0])k++;
  const a=faceRows[k],b=faceRows[k+1],t=(y-a[0])/(b[0]-a[0]),at=n=>Math.max(.005,cubic(faceRows[Math.max(0,k-1)][n],a[n],b[n],faceRows[Math.min(faceRows.length-1,k+2)][n],t)),w=at(1),front=at(2),back=at(3);
  for(let i=0;i<N;i++){
   const angle=i/N*Math.PI*2,co=Math.cos(angle),x=Math.sin(angle)*w;let z=co*(co>=0?front:back);
   if(co>0){
    z+=.029*gauss(x,y,0,.0,.023,.069)+.049*gauss(x,y,0,-.049,.033,.026);
    z+=.009*(gauss(x,y,-.11,-.045,.047,.047)+gauss(x,y,.11,-.045,.047,.047));
    z+=.013*gauss(x,y,0,-.151,.071,.027);
    z-=.014*(gauss(x,y,-.068,.033,.042,.024)+gauss(x,y,.068,.033,.042,.024));
    z+=.007*(gauss(x,y,-.067,.072,.05,.017)+gauss(x,y,.067,.072,.05,.017));
   }
   fp.push(x,y,z);fuv.push(i/N,j/R);
   const blush=co>0?(gauss(x,y,-.115,-.052,.047,.05)+gauss(x,y,.115,-.052,.047,.05))*.06:0;
   const beard=co>0&&y<-.055?Math.min(.075,(-.055-y)*.5):0;
   fc.push(1-beard,1-blush-beard,1-blush*.75-beard);
  }
 }
 for(let j=0;j<R;j++)for(let i=0;i<N;i++){const a=j*N+i,b=j*N+(i+1)%N;fi.push(a,b,a+N,b,b+N,a+N);}
 const faceGeo=new T.BufferGeometry();faceGeo.setAttribute('position',new T.Float32BufferAttribute(fp,3));faceGeo.setAttribute('color',new T.Float32BufferAttribute(fc,3));faceGeo.setAttribute('uv',new T.Float32BufferAttribute(fuv,2));faceGeo.setIndex(fi);faceGeo.computeVertexNormals();
 const faceMat=skin.clone();faceMat.vertexColors=true;const face=new T.Mesh(faceGeo,faceMat);face.name='Continuous sculpted human face';head.add(face);
 for(const side of [-1,1]){
  sphere(head,'Ear',side*.169,-.026,-.006,.025,.052,.022,skin);
  sphere(head,'Ear fold',side*.183,-.024,.006,.004,.022,.008,lips);
  sphere(head,'Eye white',side*.068,.032,.133,.029,.010,.009,white);
  sphere(head,'Iris',side*.068,.032,.143,.010,.010,.003,iris);
  sphere(head,'Pupil',side*.068,.032,.146,.0045,.006,.002,black);
  tube(head,'Upper eyelid',[[side*.068-.027,.033,.134],[side*.068,.043,.140],[side*.068+.027,.033,.134]],.0028,skin);
  tube(head,'Lower eyelid',[[side*.068-.026,.030,.134],[side*.068,.023,.138],[side*.068+.026,.030,.134]],.0022,skin);
  const brow=sphere(head,'Eyebrow',side*.067,.071,.139,.034,.004,.004,hair);brow.rotation.z=side*.08;
  sphere(head,'Nostril',side*.018,-.063,.196,.005,.0025,.003,lips);
 }
 tube(head,'Upper lip',[[-.036,-.099,.150],[-.018,-.097,.158],[0,-.10,.160],[.018,-.097,.158],[.036,-.099,.150]],.0028,lips);
 tube(head,'Lower lip',[[-.031,-.105,.15],[0,-.11,.160],[.031,-.105,.15]],.003,skin);
 const cap=new T.Mesh(new T.SphereGeometry(1,32,20,0,Math.PI*2,0,Math.PI/2),helmet);cap.name='Hardhat dome';cap.position.set(0,.158,-.008);cap.scale.set(.202,.19,.195);head.add(cap);
 sphere(head,'Hardhat brim',0,.151,.023,.237,.015,.243,helmet);
 tube(head,'Hardhat raised rib',[[0,.18,.185],[0,.29,.08],[0,.302,-.025],[0,.26,-.15]],.012,helmet);
 const legs=[],knees=[],feet=[],arms=[],elbows=[],hands=[];
 for(const side of [-1,1]){
  const hip=joint(pelvis,'EngineerHip'+side,side*.155,-.015,0);legs.push(hip);
  rings(hip,'Trouser thigh',[[-.61,.097,.09,.10],[-.47,.108,.104,.105],[-.24,.137,.127,.128],[0,.147,.133,.14]],cloth);
  const knee=joint(hip,'EngineerKnee'+side,0,-ENGINEER_ART.thigh,0);knees.push(knee);
  sphere(knee,'Trouser knee fold',0,.005,0,.099,.060,.092,cloth);
  rings(knee,'Trouser calf',[[-.55,.081,.07,.079],[-.42,.097,.086,.109],[-.2,.105,.095,.119],[0,.101,.094,.101]],cloth);
  for(let j=0;j<2;j++)tube(knee,'Fabric knee crease',[[-.07,-.06-j*.036,.078],[0,-.075-j*.036,.105],[.07,-.08-j*.036,.079]],.0025,seam);
  const foot=joint(knee,'EngineerAnkle'+side,0,-ENGINEER_ART.shin,0);feet.push(foot);
  sphere(foot,'Leather boot upper',0,-.012,.035,.101,.10,.168,boots);
  sphere(foot,'Rounded boot toe',0,-.057,.126,.104,.056,.10,boots);
  sphere(foot,'Rubber sole',0,-.084,.054,.108,.025,.193,rubber);
  for(let j=0;j<4;j++)tube(foot,'Boot lace',[[-.048,.057-j*.009,.034+j*.025],[.048,.057-j*.009,.043+j*.025]],.004,stripe);
  sphere(torso,'Shirt shoulder underlap',side*.326,.564,0,.095,.082,.092,shirt);
  const arm=joint(torso,'EngineerShoulder'+side,side*.337,.57,0);arms.push(arm);

  rings(arm,'Upper sleeve',[[-.39,.079,.078,.081],[-.31,.083,.077,.092],[-.20,.098,.093,.108],[-.07,.11,.103,.111],[.02,.092,.085,.086],[.09,.025,.03,.025]],shirt);
  const elbow=joint(arm,'EngineerElbow'+side,0,-.37,0);elbows.push(elbow);
  sphere(elbow,'Soft elbow crease',0,0,-.008,.079,.078,.082,shirt);
  rings(elbow,'Forearm sleeve',[[-.31,.064,.061,.061],[-.19,.078,.073,.075],[0,.085,.081,.081]],shirt);
  rings(elbow,'Rolled sleeve cuff',[[-.33,.074,.071,.071],[-.30,.085,.077,.080],[-.27,.080,.074,.076]],shirt);
  const hand=joint(elbow,'EngineerWrist'+side,0,-.333,0);hands.push(hand);
  sphere(hand,'Human palm',0,-.050,.008,.055,.063,.036,skin);
  for(let j=0;j<4;j++){const finger=joint(hand,'Finger'+j,(j-1.5)*.027,-.107,.004);sphere(finger,'Curled finger',0,-.019,.016,.014,.024,.024,skin);}
  if(side<0){
   sphere(hand,'Watch leather band',0,.013,0,.068,.020,.043,boots);
   box(hand,'Wristwatch silver bezel',0,.013,.045,.053,.046,.016,metal);
   box(hand,'Wristwatch dark dial',0,.013,.055,.038,.032,.006,black);
  }
  const thumb=sphere(hand,'Thumb',side*.061,-.052,.028,.022,.052,.021,skin);thumb.rotation.z=side*.48;
 }
 const bag=joint(hands[1],'EngineerBriefcase',.025,-.185,0),bags=[bag];
 // Thin, rounded leather document case, held by its handle in the right hand.
 const shape=new T.Shape(),w=.30,h=.38,r=.025;
 shape.moveTo(-w+r,0);shape.lineTo(w-r,0);shape.quadraticCurveTo(w,0,w,-r);shape.lineTo(w,-h+r);shape.quadraticCurveTo(w,-h,w-r,-h);shape.lineTo(-w+r,-h);shape.quadraticCurveTo(-w,-h,-w,-h+r);shape.lineTo(-w,-r);shape.quadraticCurveTo(-w,0,-w+r,0);
 const geo=new T.ExtrudeGeometry(shape,{depth:.115,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.012,bevelThickness:.012,curveSegments:8});
 geo.rotateY(Math.PI/2);geo.translate(-.06,0,0);
 const caseMesh=new T.Mesh(geo,team);caseMesh.name='Rounded document briefcase';bag.add(caseMesh);
 tube(bag,'Leather carry handle',[[0,0,-.09],[0,.085,-.09],[0,.105,.09],[0,0,.09]],.017,boots);
 for(const z of [-.16,.16])box(bag,'Brass case latch',.068,-.018,z,.015,.039,.042,metal);
 tube(bag,'Case stitched edge',[[.073,-.05,-.20],[.073,-.26,-.20],[.073,-.26,.20],[.073,-.05,.20]],.0028,seam);
 const rig={pelvis,torso,head,legs,knees,feet,arms,elbows,hands,bag,bags};
 return {model,hull,legs,arms,rig,extraParts:[pelvis,torso,head,...legs,...knees,...feet,...arms,...elbows,...hands,...bags],materials:[team]};
}

export function sampleEngineerMotion(u,time,cache,motion,timing=MOTION){
 let prev=cache.get(u.id);
 if(!prev||prev.unit!==u||time<prev.seen)prev={unit:u,x:u.x,y:u.y,phase:0,blend:0,seen:time,idleSince:time};
 const dt=Math.max(0,time-prev.seen),distance=Math.hypot(u.x-prev.x,u.y-prev.y);
 const posture=globalThis.OUInfantryMotion?.poseAt(u,time)||{state:'ready',blend:0};
 if(dt>0){
  const moving=distance>.005&&distance<Math.max(200,dt*500);
  if(moving){
   const nominal=(u.speed||272)*(posture.blend>.5?.38:1),duration=posture.blend>.5?timing.crawlSeconds:timing.runSeconds;
   prev.phase+=distance/(nominal*duration)*Math.PI*2;prev.idleSince=time;
  }
  prev.blend=moving?1:0;
 }
 return {prev,posture,move:prev.blend,phase:prev.phase};
}
export function poseEngineer(asset,u,time,cache,motion){
 const state=sampleEngineerMotion(u,time,cache,motion);
 const clip=globalThis.OUTank3D?.baking&&u._artClip?u._artClip:engineerClip(u,time,state);
 asset.model.rotation.y=Math.PI/2-motion.fromDir(u.faceDir??u.dir??6);
 applyEngineerClip(asset,clip);
 const p=state.prev;p.x=u.x;p.y=u.y;p.seen=time;cache.set(u.id,p);
}
