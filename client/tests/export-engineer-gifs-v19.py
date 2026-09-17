from pathlib import Path
from PIL import Image,ImageDraw
import json
from functools import lru_cache
@lru_cache(maxsize=65536)
def tint_pixel(p):
 r,g,b,a=p;c=min(r,b)-g
 if c>8 and r>g*1.18 and b>g*1.18:return (min(255,round(g+c*80/255)),min(255,round(g+c*155/255)),min(255,round(g+c*200/255)),a)
 return p
def tint(im):
 out=Image.new('RGBA',im.size);out.putdata([tint_pixel(p) for p in im.getdata()]);return out

root=Path(r'C:\Users\User\AppData\Local\Temp\outrage-sprite-v19')
out=Path(r'F:\repos\project_outrage\branch\industrial-art-detail\docs\engineer-motion-gifs-v19')
out.mkdir(exist_ok=True)
manifest=json.loads((root/'source.json').read_text())
dirs=['E','NE','N','NW','W','SW','S','SE']
for name,direction in [('run',0),('crawl',0),('down',0),('up',0),('die',4),('idle1',5),('idle2',6),('proneDie',7)]:
 spec=next(s for s in manifest['sequences'] if s['seq']==name and s['dir']==direction)
 frames=[];durations=[]
 n=spec['count'];total=round(spec['duration']*100)
 for i in range(n):
  im=tint(Image.open(root/spec['key']/f'{i}-color.png').convert('RGBA'))
  frame=Image.new('RGB',(320,340),(47,51,56));frame.paste(im,(0,20),im)
  ImageDraw.Draw(frame).text((10,9),f'3D RIG  |  {name}  |  {dirs[direction]}',fill=(235,235,230))
  frames.append(frame)
  durations.append(max(10,(round((i+1)*total/n)-round(i*total/n))*10))
 if name not in ['run','crawl']:durations[-1]+=800
 frames[0].save(out/f'{name}.gif',save_all=True,append_images=frames[1:],duration=durations,loop=0,optimize=True)
 print(name,(out/f'{name}.gif').stat().st_size,flush=True)
for name in ['run','crawl']:
 frames=[]
 for i in range(24):
  frame=Image.new('RGB',(640,360),(47,51,56));draw=ImageDraw.Draw(frame)
  for d in range(8):
   im=tint(Image.open(root/f'engineer-{name}-{d}'/f'{i}-color.png').convert('RGBA')).resize((160,160),Image.Resampling.LANCZOS)
   x=d%4*160;y=d//4*180;frame.paste(im,(x,y+15),im);draw.text((x+6,y+4),dirs[d],fill='white')
  frames.append(frame)
 frames[0].save(out/f'{name}-8directions.gif',save_all=True,append_images=frames[1:],duration=[20,30]*12,loop=0,optimize=True)
print('GIFS_COMPLETE',flush=True)
