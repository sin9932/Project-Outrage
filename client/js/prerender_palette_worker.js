// Palette work runs off the render thread. Pages are shared by every entity.
const sources=new Map();
async function source(url){
 let p=sources.get(url);
 if(!p){p=fetch(url).then(r=>{if(!r.ok)throw Error(r.status+' '+url);return r.blob();});sources.set(url,p);}
 return createImageBitmap(await p);
}
self.onmessage=async({data:{id,url,color,share}})=>{
 try{
  let image=await source(url);
  if(color){
   const canvas=new OffscreenCanvas(image.width,image.height),c=canvas.getContext('2d',{willReadFrequently:true});
   c.drawImage(image,0,0);image.close();
   const pixels=c.getImageData(0,0,canvas.width,canvas.height),d=pixels.data;
   const swatch=new OffscreenCanvas(1,1).getContext('2d');swatch.fillStyle=color;swatch.fillRect(0,0,1,1);
   const rgb=swatch.getImageData(0,0,1,1).data;
   for(let i=0;i<d.length;i+=4){
    const r=d[i],g=d[i+1],b=d[i+2],chroma=Math.min(r,b)-g;
    if(share){
     // Magenta is a share of the pixel: tint that much, keep what lies over it.
     if(chroma>0){
      d[i]=Math.min(255,r-chroma+chroma*rgb[0]/255);
      d[i+1]=Math.min(255,g+chroma*rgb[1]/255);
      d[i+2]=Math.min(255,b-chroma+chroma*rgb[2]/255);
     }
    }else if(chroma>8&&r>g*1.18&&b>g*1.18){
     d[i]=Math.min(255,g+chroma*rgb[0]/255);
     d[i+1]=Math.min(255,g+chroma*rgb[1]/255);
     d[i+2]=Math.min(255,g+chroma*rgb[2]/255);
    }
   }
   c.putImageData(pixels,0,0);image=canvas.transferToImageBitmap();
  }
  self.postMessage({id,image},[image]);
 }catch(e){self.postMessage({id,error:String(e)});}
};
