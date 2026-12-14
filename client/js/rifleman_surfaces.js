import * as T from 'three';
// Dense rounded boxes avoid triangle fans and pinched normals on broad plates.
function roundedBox(w,h,d,r,n=16){
 const g=new T.BoxGeometry(w,h,d,n,n,4),p=g.attributes.position,c=new T.Vector3(),v=new T.Vector3(),q=new T.Vector3();
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);c.set(Math.max(-w/2+r,Math.min(w/2-r,v.x)),Math.max(-h/2+r,Math.min(h/2-r,v.y)),Math.max(-d/2+r,Math.min(d/2-r,v.z)));q.copy(v).sub(c);if(q.lengthSq())q.normalize().multiplyScalar(r);v.copy(c).add(q);p.setXYZ(i,v.x,v.y,v.z);}
 g.computeVertexNormals();return g;
}
export function curvedPlate(parent,name,pts,d,material,x,y,z,curve=.05,back=false){
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),lo=Math.min(...ys),hi=Math.max(...ys),left=Math.min(...xs),right=Math.max(...xs),w=right-left,h=hi-lo,cx=(left+right)/2,cy=(lo+hi)/2,sign=back?-1:1;
 const g=roundedBox(w,h,d,Math.min(.011,d*.4),24),p=g.attributes.position;
 for(let i=0;i<p.count;i++){const yy=p.getY(i)+cy,xx=p.getX(i);const cuts=[];for(let j=0;j<pts.length;j++){const a=pts[j],b=pts[(j+1)%pts.length];if(yy>=Math.min(a[1],b[1])&&yy<=Math.max(a[1],b[1])&&Math.abs(b[1]-a[1])>1e-8)cuts.push(a[0]+(b[0]-a[0])*(yy-a[1])/(b[1]-a[1]));}const l=cuts.length?Math.min(...cuts):left,r=cuts.length?Math.max(...cuts):right;const nx=l+(xx/w+.5)*(r-l);p.setXYZ(i,nx,yy,sign*(p.getZ(i)+d/2+curve*(1-(xx/(w/2))**2)+.008*(1-((yy-cy)/(h/2))**2)));}
 g.computeVertexNormals();const o=new T.Mesh(g,material);o.name=name;o.position.set(x,y,z);parent.add(o);return o;
}
export function paddedPouch(parent,material){
 const g=roundedBox(.164,.213,.097,.016,16),p=g.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);p.setXYZ(i,x*(1+.025*Math.sin(y*28)),y,z+.002*Math.sin(x*80+y*15)*Math.max(0,-y/.11));}g.computeVertexNormals();
 const o=new T.Mesh(g,material);o.name='Tailored rectangular leather ammunition pouch';o.position.set(0,-.065,.042);parent.add(o);return o;
}
export function rifleGloves(a,material){
 const tube=(p,n,pts,r)=>{const o=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v))),20,r,8,false),material);o.name=n;p.add(o);};
 const ell=(p,x,y,z,sx,sy,sz)=>{const o=new T.Mesh(new T.SphereGeometry(1,24,16),material);o.name='Shaped glove palm';o.position.set(x,y,z);o.scale.set(sx,sy,sz);p.add(o);};
 for(let i=0;i<2;i++){const h=a.rig.hands[i];h.clear();if(i===1)h.add(a.rig.bag);if(i===0){
 ell(h,.013,-.064,0,.034,.066,.031);for(let j=0;j<4;j++){const y=-.03-j*.028;tube(h,'Trigger hand curled glove finger',[[.012,y,.024],[-.022,y,.037],[-.064,y,.022],[-.070,y,-.003]],.010);}
 tube(h,'Trigger hand opposed thumb',[[.021,-.008,-.019],[-.001,-.002,-.032],[-.047,-.020,-.019]],.014);
 }else{ell(h,0,-.050,-.010,.046,.065,.023);for(let j=0;j<4;j++){const y=-.017-j*.026;tube(h,'Support hand wrapped glove finger',[[-.027,y,-.021],[-.053,y,.002],[-.054,y,.037],[-.027,y,.060]],.009);}
 tube(h,'Support hand opposed thumb',[[.035,-.012,-.006],[.052,-.032,.014],[.043,-.054,.029]],.013);}
 }
}
