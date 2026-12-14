// Preserve the existing texture, particle order and resolution in one GPU draw.
// Canvas rendering remains available when WebGL2 fails or its context is lost.
(function(g){
class SmokeBatch{
 constructor(source){
  this.canvas=document.createElement('canvas');
  const gl=this.gl=this.canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false});
  if(!gl)throw Error('WebGL2 unavailable');
  this.usable=true;this.canvas.addEventListener('webglcontextlost',()=>{this.usable=false;});
  const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
  const p=this.program=gl.createProgram();
  gl.attachShader(p,shader(gl.VERTEX_SHADER,`#version 300 es
  precision highp float;
  layout(location=0)in vec2 corner;
  layout(location=1)in vec4 particle;
  uniform vec2 viewportSize;
  out vec2 uv;out float opacity;
  void main(){vec2 p=particle.xy+corner*particle.z;gl_Position=vec4(p.x/viewportSize.x*2.-1.,1.-p.y/viewportSize.y*2.,0.,1.);uv=corner*.5+.5;opacity=particle.w;}`));
  gl.attachShader(p,shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;
  uniform sampler2D image;in vec2 uv;in float opacity;out vec4 color;
  void main(){color=texture(image,uv)*opacity;}`));
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);
  const vao=this.vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,16,0);gl.vertexAttribDivisor(1,1);
  gl.activeTexture(gl.TEXTURE0);this.texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(p,'image'),0);this.viewport=gl.getUniformLocation(p,'viewportSize');
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);this.data=new Float32Array(4096);this.count=0;
 }
 begin(){this.count=0;}
 add(x,y,r,a){const i=this.count++*4;if(i+4>this.data.length){const d=new Float32Array(this.data.length*2);d.set(this.data);this.data=d;}this.data[i]=x;this.data[i+1]=y;this.data[i+2]=r;this.data[i+3]=a;}
 render(w,h,scale){
  const gl=this.gl;if(!this.usable||gl.isContextLost()){this.usable=false;return null;}if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.program);gl.bindVertexArray(this.vao);
  gl.uniform2f(this.viewport,w/scale,h/scale);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.data.subarray(0,this.count*4),gl.DYNAMIC_DRAW);
  gl.drawArraysInstanced(gl.TRIANGLES,0,6,this.count);if(gl.isContextLost()){this.usable=false;return null;}return this.canvas;
 }
}
g.OUSmokeBatch=SmokeBatch;
})(globalThis);
