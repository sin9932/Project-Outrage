/* Attachment to building_art.js's existing v20 service deck.
 * Cabinet centres are X ±5.72, top Y 2.15, runway +Z. The linkage is
 * authored in a local +X plane and rotated onto that runway at the root.
 * The same analytic pose drives mesh transforms and the welding endpoints. */
import * as T from 'three';
import {mergeGeometries} from '../vendor/three/addons/utils/BufferGeometryUtils.js';

const {PI,cos,sin,acos,atan2,hypot}=Math;
const C=x=>Math.max(0,Math.min(1,x)),ease=x=>(x=C(x),x*x*(3-2*x)),mix=(a,b,t)=>a+(b-a)*t;
const D=globalThis.OUService;
const A=2.92,B=2.53,tool=1.16,baseY=2.77,baseZ=5.72;
const iron=0x394c63,rail=0x162333,black=0x0d1522,alloy=0x849ab0,silver=0xd4e3eb,
  ceramic=0xeff4f3,orange=0xf28b1f,amber=0xffbf35,rust=0xac4c10,blue=0x53d7fc;
const signs=[-1,1];
const vec=(x,y,z)=>new T.Vector3(x,y,z);
function bevelShape(w,d,c){
  c=Math.min(c,w/2,d/2);w/=2;d/=2;
  const s=new T.Shape();
  s.moveTo(-w+c,-d);s.lineTo(w-c,-d);s.lineTo(w,-d+c);s.lineTo(w,d-c);s.lineTo(w-c,d);
  s.lineTo(-w+c,d);s.lineTo(-w,d-c);s.lineTo(-w,-d+c);s.closePath();return s;
}
function plate(w,h,d,c){
  const e=Math.min(.048,h*.19,c*.34,w*.12,d*.12);
  return new T.ExtrudeGeometry(bevelShape(w-2*e,d-2*e,c),{
    depth:h-2*e,bevelEnabled:true,bevelSegments:1,bevelThickness:e,bevelSize:e,curveSegments:1
  }).rotateX(-PI/2).translate(0,e-h*.5,0);
}
function parts(root,paint){
  const fixed=[];
  function add(g,x,y,z,color,ax=0,ay=0,az=0){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateX(ax).rotateY(ay).rotateZ(az).translate(x,y,z);
    const arr=new Float32Array(g.attributes.position.count*3),v=new T.Color(color);
    for(let i=0;i<arr.length;i+=3)v.toArray(arr,i);
    g.setAttribute('color',new T.BufferAttribute(arr,3));fixed.push(g);
  }
  const box=(x,y,z,w,h,d,color,c=0,ax=0,ay=0,az=0)=>add(c?plate(w,h,d,c):new T.BoxGeometry(w,h,d),x,y,z,color,ax,ay,az);
  const disc=(x,y,z,r,h,color,along='y',n=12)=>add(new T.CylinderGeometry(r,r,h,n),x,y,z,color,along==='z'?PI/2:0,0,along==='x'?PI/2:0);
  const tube=(coords,r,color)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(coords.map(p=>vec(...p))),12,r,6,false),0,0,0,color);
  function finish(){
    const mesh=new T.Mesh(mergeGeometries(fixed),paint);
    mesh.name=root.name+'_metal';root.add(mesh);
    for(const geom of fixed)geom.dispose();
  }
  return {box,disc,tube,finish};
}
function child(parent,name,x=0,y=0,z=0){
  const o=new T.Group();o.name=name;o.position.set(x,y,z);parent.add(o);return o;
}
function arm(root,side,paint){
  const name=side<0?'Far':'Near';
  const sled=child(root,name+'_Rail',0,baseY,side*baseZ);
  const hub=child(sled,name+'_Turntable'),upper=child(hub,name+'_Upper'),fore=child(upper,name+'_Forearm',A),wrist=child(fore,name+'_Torch',B);
  {
    const {box,disc,finish}=parts(sled,paint);
    box(0,-.428,0,2.14,.38,2.08,black,.22);
    box(0,-.276,0,2.08,.32,2.04,orange,.26);
    disc(0,-.116,0,1.01,.31,rail,'y',20);
    disc(0,.04,0,.83,.17,alloy,'y',20);
    finish();
  }
  function pivot(part,x,r){
    const {box,disc}=part;
    disc(x,0,0,r,1.01,black,'z',16);
    for(const e of signs){
      disc(x,0,e*.56,r*.97,.159,orange,'z');
      disc(x,0,e*.667,r*.76,.109,rail,'z');
      disc(x,0,e*.74,r*.53,.104,alloy,'z');
      disc(x,0,e*.814,r*.258,.068,black,'z',6);
      box(x,0,e*.86,r*.36,.083,.057,silver);
    }
  }
  for(const [part,len,r,sg] of [[upper,A,.61,-1],[fore,B,.49,1]]){
    const kit=parts(part,paint),{box,disc,tube}=kit;
    pivot(kit,0,r);
    box(len*.51,0,0,len*.88,r*1.29,r*1.48,iron,.15);
    box(len*.53,sg*r*.24,0,len*.75,r*1.26,r*1.79,orange,.16);
    box(len*.5,sg*r*.9,0,len*.48,.054,.61,amber,.026);
    for(const e of signs){
      const z=e*r*.907;
      box(len*.51,.05*sg,z,len*.545,.27,.052,rust);
      for(let j=0;j<3;j++)box(len*.368+j*.202,.076*sg,z+e*.034,.115,.197,.041,black,0,0,0,.36);
      box(len*.694,.037*sg,z+e*.034,.27,.155,.042,ceramic);
      disc(len*.45,-sg*r*.572,e*.29,.125,len*.59,black,'x');
      disc(len*.76,-sg*r*.572,e*.29,.081,len*.30,silver,'x');
    }
    tube([[.02,sg*.19,-.27],[.3,sg*(r+.23),-.32],[len*.64,sg*(r+.194),-.32],[len-.1,sg*.35,-.2]],.074,black);
    tube([[.02,sg*.19,.27],[.3,sg*(r+.14),.32],[len*.64,sg*(r+.158),.32],[len-.1,sg*.33,.2]],.047,iron);
    kit.finish();
  }
  {
    const kit=parts(wrist,paint),{disc}=kit;
    pivot(kit,0,.323);
    disc(.32,0,0,.24,.53,iron,'x');
    disc(.57,0,0,.22,.14,amber,'x');
    disc(.76,0,0,.143,.32,silver,'x');
    disc(.98,0,0,.107,.255,rust,'x');
    disc(tool-.057,0,0,.078,.115,blue,'x');
    kit.finish();
  }
  return {sled,hub,upper,fore,wrist};
}
export function sampleArm(b,sign){
  const s=b?.bay,scan=s?.scan||0;
  const [width,height,reach]=D.tracks[s?.kind]||D.tracks.tank;
  const phase=scan*1.53+sign*1.22;
  const q=C(((s?.open||0)-(sign===1 ? .105 : 0))/.895),raise=ease(q/.62),reachOut=ease((q-.33)/.67);
  const yaw=sign*PI*.5*ease((q-.18)/.62);
  const x=mix(1.14+sign*.22,.38+reach*sin(phase),ease(q/.9));
  const dist=baseZ-width-.032+.11*cos(phase*2),dy=D.deck+height-baseY+.34*sin(phase*2.42)+.1*cos(phase*5);
  const tipGoal=-.84+.18*cos(phase*2.55);
  const dx=dist-tool*cos(tipGoal),ry=dy-tool*sin(tipGoal),r=hypot(dx,ry);
  const a0=atan2(ry,dx)+acos(Math.min(1,(A*A+r*r-B*B)/(2*A*r)));
  const b0=atan2(ry,dx)-acos(Math.min(1,(B*B+r*r-A*A)/(2*B*r)));
  const a=mix(mix(PI-.245,1.67,raise),a0,reachOut);
  const f=mix(.25,b0,reachOut),t=mix(-.87,tipGoal,reachOut);
  const length=A*cos(a)+B*cos(f)+tool*cos(t);
  return {x,yaw,a,f,t,point:[sin(yaw)*length-sign*baseZ,baseY+A*sin(a)+B*sin(f)+tool*sin(t),x+cos(yaw)*length]};
}
export function createServiceArms(){
  const model=new T.Group(),hull=child(model,'WeldingTools');
  const paint=new T.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.59});
  model.rotation.y=-PI/2;
  paint.name='Safety paint | service robots';
  const arms=signs.map(side=>arm(hull,side,paint));
  const pose=b=>{
    arms.forEach((o,i)=>{
      const {x,yaw,a,f,t}=sampleArm(b,signs[i]);
      o.sled.position.x=x;o.hub.rotation.y=yaw;o.upper.rotation.z=a;
      o.fore.rotation.z=f-a;o.wrist.rotation.z=t-f;
    });
    model.updateMatrixWorld(true);
  };
  pose(null);return {model,hull,pose,materials:[],config:D};
}
// Stateless screen-space particles, driven by repair time, with no per-frame RNG.
// Project from the same tip used by the actual articulated mesh.
export function weldingFx(ctx,b,p,zoom){
  if(!D.welding(b))return;
  const t=b.bay.scan,k=zoom*D.scale;
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(k,k);
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
  for(const side of signs){
    const [x,y,z]=sampleArm(b,side).point;
    const u=(x-z)*.5,v=(x+z)*.25-y*Math.sqrt(3/8);
    const pulse=Math.max(0,sin(t*32+side)+.52*cos(t*73+side*4));
    const burst=sin(t*9.2+side*1.3)>.5 ? .48 : 1;
    const radius=.70+.36*pulse;
    const glow=ctx.createRadialGradient(u,v,0,u,v,radius);
    glow.addColorStop(0,'#f6ffff');glow.addColorStop(.17,'#8beaff');glow.addColorStop(.38,'#309dffc0');glow.addColorStop(1,'#0278ff00');
    ctx.globalAlpha=burst;ctx.fillStyle=glow;ctx.fillRect(u-radius,v-radius,radius*2,radius*2);
    ctx.globalCompositeOperation='source-over';
    for(let i=0;i<21;i++){
      const life=.22+(i%5)*.047,at=t+i*.137+.086*side,cycle=Math.floor(at/life),age=at-cycle*life;
      if(age>t)continue;
      const rand=j=>{let f=sin(i*95.136+side*431+cycle*53.2+j*352.64)*5173;return f-Math.floor(f);};
      const vx=(rand(1)-.5)*17.6,vy=-1.9-rand(2)*9.2;
      const x0=u+vx*age,y0=v+vy*age+22*age*age;
      const tail=Math.min(age,.028+.035*rand(3));
      ctx.globalAlpha=Math.sqrt(burst*(1-age/life));
      ctx.lineWidth=.029+rand(5)*.032;ctx.strokeStyle=i%3===1?'#ff8c15':'#ffda5e';
      ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x0-vx*tail,y0-(vy+44*age)*tail);ctx.stroke();
    }
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=burst;ctx.lineWidth=.045;ctx.strokeStyle='#deffff';
    const extent=.65+pulse*.47;ctx.beginPath();ctx.moveTo(u-extent,v);ctx.lineTo(u+extent,v);ctx.moveTo(u,v-.45);ctx.lineTo(u,v+.45);ctx.stroke();
  }
  ctx.restore();
}
