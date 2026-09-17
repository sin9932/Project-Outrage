import * as T from 'three';
// Render-only human rig. Y-up, Z-forward; world height and gait in one contract.
export const ENGINEER_ART=Object.freeze({scale:20,renderSpan:8,modelScale:1.18,thigh:.61,shin:.57,stride:.95});
export function createEngineer(){
 const model=new T.Group(),hull=new T.Group();model.add(hull);hull.scale.set(1.30,ENGINEER_ART.modelScale,1.25);
 const mat=(name,color,roughness=.85)=>{const m=new T.MeshStandardMaterial({color,roughness,metalness:0});m.name=name;m.userData.organic=true;return m;};
 const cloth=mat('Engineer | cotton workwear',0x777d7e),seam=mat('Engineer | cloth seams',0x41494b),vest=mat('Engineer | light grey protective vest',0xb0b6b4);
 const skin=mat('Skin | warm face',0xc99b78,.75),lips=mat('Skin | lips and ear folds',0x87564a,.84),hair=mat('Engineer | eyebrows and hair',0x35261d);
 const white=mat('Engineer | eye white',0xdfd6c3,.4),iris=mat('Engineer | iris',0x314349,.4),black=mat('Engineer | pupils',0x101416,.4);
 const boots=mat('Engineer | leather boots',0x242828),rubber=mat('Engineer | boot sole',0x161a1e),helmet=mat('Engineer | yellow hardhat',0xe1ac2c,.5),stripe=mat('Engineer | reflective tape',0xd8d5bd,.55);
 const weave=document.createElement('canvas');weave.width=weave.height=128;const wc=weave.getContext('2d'),pixels=wc.createImageData(128,128);
 let seed=731;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){const i=(y*128+x)*4,v=176+Math.floor(random()*28)+(x%3===0?-15:0)+(y%3===0?-12:0);pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;pixels.data[i+3]=255;}
 wc.putImageData(pixels,0,0);const texture=new T.CanvasTexture(weave);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(3,3);texture.colorSpace=T.SRGBColorSpace;
 for(const m of [cloth,vest]){m.map=texture;m.bumpMap=texture;m.bumpScale=.004;}
 const pores=texture.clone();pores.repeat.set(1,1);skin.bumpMap=pores;skin.bumpScale=.0007;
 const metal=mat('Engineer | tool clasps',0xabb0ae,.35);metal.metalness=.65;
 const team=mat('TeamColor | engineer toolbox',0xffffff,.6);
 const joint=(p,n,x,y,z)=>{const g=new T.Group();g.name=n;g.position.set(x,y,z);p.add(g);return g;};
 const sphere=(p,n,x,y,z,a,b,c,m)=>{const o=new T.Mesh(new T.SphereGeometry(1,24,16),m);o.name=n;o.position.set(x,y,z);o.scale.set(a,b,c);p.add(o);return o;};
 const box=(p,n,x,y,z,a,b,c,m)=>{const o=new T.Mesh(new T.BoxGeometry(a,b,c),m);o.name=n;o.position.set(x,y,z);p.add(o);return o;};
 const tube=(p,n,points,r,m)=>{const o=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a))),16,r,6,false),m);o.name=n;p.add(o);return o;};
 // Ring-built volumes give chin, jaw, cheeks, chest, waist and clothing continuous contours.
 const rings=(p,n,rows,m)=>{
  const positions=[],uv=[],idx=[],count=32;
  for(let j=0;j<rows.length;j++){const [y,w,front,back]=rows[j];for(let i=0;i<count;i++){const a=i/count*Math.PI*2,c=Math.cos(a);positions.push(Math.sin(a)*w,y,c*(c>=0?front:back));uv.push(i/count,j/(rows.length-1));}}
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<count;i++){const a=j*count+i,b=j*count+(i+1)%count;idx.push(a,b,a+count,b,b+count,a+count);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const o=new T.Mesh(g,m);o.name=n;p.add(o);return o;
 };
 const pelvis=joint(hull,'EngineerPelvis',0,1.27,0);
 rings(pelvis,'Tailored trousers seat',[[-.12,.20,.13,.14],[0,.245,.15,.16],[.14,.235,.135,.14],[.20,.20,.12,.12]],cloth);
 const torso=joint(pelvis,'EngineerTorso',0,.13,0);
 rings(torso,'Shirt torso',[[0,.22,.13,.13],[.16,.245,.145,.14],[.38,.295,.16,.145],[.57,.335,.16,.14],[.64,.285,.14,.13],[.70,.105,.095,.09]],cloth);
 rings(torso,'Fitted protective vest',[[.035,.228,.14,.135],[.20,.255,.154,.15],[.40,.30,.166,.15],[.56,.325,.162,.145]],vest);
 for(const side of [-1,1]){


  box(torso,'Sewn pocket',side*.15,.22,.170,.125,.145,.016,vest);
  tube(torso,'Shoulder seam',[[side*.13,.65,.07],[side*.27,.61,.11],[side*.33,.54,.1]],.006,seam);
 }
 box(torso,'Protective chest inset',0,.37,.172,.37,.22,.026,vest);
 box(torso,'Chest inset upper seam',0,.475,.189,.35,.012,.012,seam);
 box(torso,'Rear protective panel',0,.33,-.157,.40,.39,.025,vest);
 for(const side of [-1,1]){
  box(torso,'Black harness strap',side*.187,.35,.191,.039,.45,.018,seam);
  box(torso,'Harness clasp',side*.187,.18,.207,.054,.078,.018,metal);
  tube(torso,'Broad shoulder reinforcement',[[side*.19,.15,.215],[side*.21,.48,.213],[side*.25,.62,.13],[side*.24,.63,-.11],[side*.19,.15,-.195]],.024,stripe);
 }
 box(torso,'Belt',0,-.015,.02,.45,.065,.29,boots);box(torso,'Belt buckle',0,-.015,.175,.07,.055,.016,metal);
 sphere(torso,'Neck',0,.73,.012,.088,.105,.082,skin);
 const head=joint(torso,'EngineerHead',0,.94,.005);
 const faceRows=[[-.20,.035,.07,.065],[-.175,.083,.116,.093],[-.12,.126,.145,.128],[-.055,.157,.161,.146],[.03,.165,.156,.155],[.105,.16,.145,.151],[.17,.13,.115,.125],[.205,.012,.014,.025]];
 const fp=[],fc=[],fi=[],N=64,R=64;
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
   fp.push(x,y,z);
   const blush=co>0?(gauss(x,y,-.115,-.052,.047,.05)+gauss(x,y,.115,-.052,.047,.05))*.06:0;
   const beard=co>0&&y<-.055?Math.min(.075,(-.055-y)*.5):0;
   fc.push(1-beard,1-blush-beard,1-blush*.75-beard);
  }
 }
 for(let j=0;j<R;j++)for(let i=0;i<N;i++){const a=j*N+i,b=j*N+(i+1)%N;fi.push(a,b,a+N,b,b+N,a+N);}
 const faceGeo=new T.BufferGeometry();faceGeo.setAttribute('position',new T.Float32BufferAttribute(fp,3));faceGeo.setAttribute('color',new T.Float32BufferAttribute(fc,3));faceGeo.setIndex(fi);faceGeo.computeVertexNormals();
 const faceMat=skin.clone();faceMat.vertexColors=true;const face=new T.Mesh(faceGeo,faceMat);face.name='Continuous sculpted human face';head.add(face);
 for(const side of [-1,1]){
  sphere(head,'Ear',side*.169,-.026,-.006,.025,.052,.022,skin);
  sphere(head,'Ear fold',side*.183,-.024,.006,.006,.027,.009,lips);
  sphere(head,'Eye white',side*.068,.032,.133,.029,.010,.009,white);
  sphere(head,'Iris',side*.068,.032,.143,.010,.010,.003,iris);
  sphere(head,'Pupil',side*.068,.032,.146,.0045,.006,.002,black);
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
  for(let j=0;j<3;j++)tube(knee,'Fabric knee crease',[[-.07,-.06-j*.036,.078],[0,-.075-j*.036,.105],[.07,-.08-j*.036,.079]],.005,seam);
  const foot=joint(knee,'EngineerAnkle'+side,0,-ENGINEER_ART.shin,0);feet.push(foot);
  sphere(foot,'Leather boot upper',0,-.012,.035,.101,.10,.168,boots);
  sphere(foot,'Rounded boot toe',0,-.057,.126,.104,.056,.10,boots);
  sphere(foot,'Rubber sole',0,-.084,.054,.108,.025,.193,rubber);
  for(let j=0;j<4;j++)tube(foot,'Boot lace',[[-.048,.057-j*.009,.034+j*.025],[.048,.057-j*.009,.043+j*.025]],.004,stripe);
  const arm=joint(torso,'EngineerShoulder'+side,side*.337,.57,0);arms.push(arm);
  sphere(arm,'Cotton shoulder',side*.001,-.037,0,.100,.100,.103,cloth);
  rings(arm,'Upper sleeve',[[-.37,.082,.08,.085],[-.24,.097,.094,.091],[-.06,.108,.106,.102],[.03,.063,.073,.069]],cloth);
  const elbow=joint(arm,'EngineerElbow'+side,0,-.37,0);elbows.push(elbow);
  sphere(elbow,'Sleeve elbow',0,0,-.008,.084,.085,.085,cloth);
  rings(elbow,'Forearm sleeve',[[-.31,.064,.061,.061],[-.19,.078,.073,.075],[0,.085,.081,.081]],cloth);
  const hand=joint(elbow,'EngineerWrist'+side,0,-.333,0);hands.push(hand);
  sphere(hand,'Human palm',0,-.058,.008,.061,.089,.036,skin);
  for(let j=0;j<4;j++){const finger=joint(hand,'Finger'+j,(j-1.5)*.027,-.107,.004);sphere(finger,'Finger phalanx',0,-.036,.013,.012,.045,.016,skin);}
  const thumb=sphere(hand,'Thumb',side*.061,-.052,.028,.022,.052,.021,skin);thumb.rotation.z=side*.48;
 }
 const bags=[];
 for(const side of [-1,1]){
  const hand=hands[side<0?0:1],bag=joint(hand,'EngineerToolbox'+side,side*.065,-.24,.01);bags.push(bag);
  box(bag,'Toolbox case',side*.035,-.105,0,.29,.33,.56,team);
  box(bag,'Toolbox top frame',side*.035,.070,0,.32,.04,.59,team);
  if(side>0)box(bag,'Closed toolbox lid',side*.035,.085,0,.30,.035,.57,team);
  else {
   box(bag,'Open toolbox dark interior',side*.035,.094,0,.235,.012,.49,rubber);
   for(const z of [-.12,.13]){
    const tool=joint(bag,'Visible wrench',-.03,.17,z);tool.rotation.z=.25+z;
    box(tool,'Steel wrench shaft',0,0,0,.035,.23,.025,metal);
    const jaw=new T.Mesh(new T.TorusGeometry(.055,.016,6,14,Math.PI*1.45),metal);jaw.position.y=.145;jaw.rotation.z=-.7;tool.add(jaw);
   }
  }
  tube(bag,'Toolbox carry handle',[[side*.035,.085,-.10],[side*.035,.18,-.10],[side*.035,.18,.10],[side*.035,.085,.10]],.018,boots);
  for(const z of [-.18,.18])box(bag,'Toolbox clasp',side*.187,.047,z,.02,.080,.045,metal);
 }
 const bag=bags[1];
 const rig={pelvis,torso,head,legs,knees,feet,arms,elbows,hands,bag,bags};
 return {model,hull,legs,arms,rig,extraParts:[pelvis,torso,head,...legs,...knees,...feet,...arms,...elbows,...hands,...bags],materials:[team]};
}
function solveLeg(hip,knee,foot,y,z,heel){
 const a=ENGINEER_ART.thigh,b=ENGINEER_ART.shin,d=Math.min(a+b-.001,Math.hypot(y,z));
 const bend=Math.acos(Math.max(-1,Math.min(1,(a*a+d*d-b*b)/(2*a*d))));
 hip.rotation.x=Math.atan2(-z,-y)-bend;
 knee.rotation.x=Math.PI-Math.acos(Math.max(-1,Math.min(1,(a*a+b*b-d*d)/(2*a*b))));
 foot.rotation.x=-hip.rotation.x-knee.rotation.x+heel;
}
export function poseEngineer(asset,u,time,cache,motion){
 let prev=cache.get(u.id);
 if(!prev||prev.unit!==u||time<prev.seen)prev={unit:u,x:u.x,y:u.y,phase:0,blend:0,seen:time,yaw:Math.PI/2-motion.fromDir(u.faceDir??u.dir??6)};
 const dt=Math.max(0,Math.min(.1,time-prev.seen)),distance=Math.hypot(u.x-prev.x,u.y-prev.y);
 if(dt>0){const moving=distance>.001&&distance<200;if(moving)prev.phase+=distance/(ENGINEER_ART.scale*ENGINEER_ART.modelScale*ENGINEER_ART.stride)*Math.PI*2;prev.blend+=(Number(moving)-prev.blend)*(1-Math.exp(-dt*18));}
 const {rig:r}=asset,blend=prev.blend,phase=prev.phase,bob=.017*Math.cos(phase*2)*blend;
 r.pelvis.position.y=1.27+bob;r.pelvis.rotation.z=Math.sin(phase)*.035*blend;r.pelvis.rotation.y=Math.sin(phase)*.045*blend;
 r.torso.rotation.y=-Math.sin(phase)*.065*blend;r.torso.rotation.x=.035*blend;r.torso.scale.y=1+Math.sin(time*2.4)*.003*(1-blend);
 r.head.rotation.y=Math.sin(time*.7)*.05*(1-blend);r.head.rotation.z=-r.pelvis.rotation.z*.6;
 for(let i=0;i<2;i++){
  const q=(phase+i*Math.PI)%(Math.PI*2),swing=q<Math.PI;
  const z=(swing?-.23+.46*(.5-.5*Math.cos(q)):.23-.46*(q-Math.PI)/Math.PI)*blend;
  const lift=(swing?Math.sin(q)*.15:0)*blend;
  solveLeg(r.legs[i],r.knees[i],r.feet[i],-1.16-bob+lift,z,swing?Math.sin(q)*-.10*blend:0);
  r.arms[i].rotation.x=Math.sin(phase+i*Math.PI)*(i===0?.12:.09)*blend;
  r.arms[i].rotation.z=(i===0?-.045:.055);
  r.elbows[i].rotation.x=-.15-Math.max(0,Math.sin(phase+i*Math.PI))*.20*blend;
 }
 for(let i=0;i<2;i++)r.bags[i].rotation.x=-r.arms[i].rotation.x-r.elbows[i].rotation.x*.3;
 const target=Math.PI/2-motion.fromDir(u.faceDir??u.dir??6),delta=Math.atan2(Math.sin(target-prev.yaw),Math.cos(target-prev.yaw));
 prev.yaw+=delta*Math.min(1,dt*14);asset.model.rotation.y=prev.yaw;
 prev.x=u.x;prev.y=u.y;prev.seen=time;cache.set(u.id,prev);asset.model.updateMatrixWorld(true);
}
