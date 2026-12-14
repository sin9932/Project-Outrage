// Screen rectangle of one posed model inside its square atlas cell, as
// fractions of the cell. Uses each mesh's bounding box, so it always covers
// every pixel the pose can paint; the camera must look at the cell centre.
export class CellBounds {
  constructor(){this.reset();}
  reset(){this.x0=this.y0=Infinity;this.x1=this.y1=-Infinity;return this;}
  add(geometry,matrix,right,up){
    if(!geometry.boundingBox)geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox,m=matrix.elements;
    const px=(min.x+max.x)/2,py=(min.y+max.y)/2,pz=(min.z+max.z)/2,ex=(max.x-min.x)/2,ey=(max.y-min.y)/2,ez=(max.z-min.z)/2;
    const along=d=>{
      const a=d.x*m[0]+d.y*m[1]+d.z*m[2],b=d.x*m[4]+d.y*m[5]+d.z*m[6],c=d.x*m[8]+d.y*m[9]+d.z*m[10];
      return [a*px+b*py+c*pz+d.x*m[12]+d.y*m[13]+d.z*m[14],Math.abs(a)*ex+Math.abs(b)*ey+Math.abs(c)*ez];
    };
    const [x,w]=along(right),[y,h]=along(up);
    this.x0=Math.min(this.x0,x-w);this.x1=Math.max(this.x1,x+w);
    this.y0=Math.min(this.y0,y-h);this.y1=Math.max(this.y1,y+h);
  }
  // y grows downwards in the cell. An empty pose keeps one central point.
  fraction(span){
    if(!(this.x1>=this.x0))return {left:.5,top:.5,right:.5,bottom:.5};
    const f=v=>Math.max(0,Math.min(1,v));
    return {left:f(.5+this.x0/span),right:f(.5+this.x1/span),top:f(.5-this.y1/span),bottom:f(.5-this.y0/span)};
  }
}
