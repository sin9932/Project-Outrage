// Browsers accelerate a limited number of canvases (Firefox: about 200, and
// none smaller than 128x128); later ones silently run in memory. Copying WebGL
// output or a screen-sized layer through such a canvas costs 8-27 ms a time.
// So: few long-lived working canvases, and pictures that are drawn once and
// then only read do not occupy an accelerated surface.
const SMALLEST=128;

// A working surface. It only grows, because resizing reallocates it.
export function growCanvas(canvas,width,height){
 const w=Math.max(SMALLEST,width),h=Math.max(SMALLEST,height);
 if(canvas.width<w||canvas.height<h){canvas.width=Math.max(canvas.width,w);canvas.height=Math.max(canvas.height,h);}
 return canvas;
}
// A finished picture. The browser uploads it once when it is first drawn.
export function memoryCanvas(width,height){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 canvas.getContext('2d',{willReadFrequently:true});return canvas;
}
