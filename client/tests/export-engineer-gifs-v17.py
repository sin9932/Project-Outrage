from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,json,zipfile,math
r=Path(r'C:\Users\User\AppData\Local\Temp\outrage-sprite-v17')
out=Path(r'F:\repos\project_outrage\branch\industrial-art-detail\docs\engineer-motion-gifs-v17')
out.mkdir(exist_ok=True)
specs={s['key']:s for s in json.loads((r/'source.json').read_text())['sequences']}
labels=['E','NE','N','NW','W','SW','S','SE']
def tint(im):
 a=np.array(im.convert('RGBA'));v=a[:,:,:3].astype(float);lo=np.minimum(v[:,:,0],v[:,:,2]);ch=lo-v[:,:,1]
 mask=(ch>8)&(v[:,:,0]>v[:,:,1]*1.18)&(v[:,:,2]>v[:,:,1]*1.18)
 rgb=np.array([79,142,239])/255
 v[mask]=np.minimum(255,v[:,:,1][mask,None]+ch[mask,None]*rgb)
 a[:,:,:3]=v.astype('uint8');return Image.fromarray(a)
def frame(seq,d,i):
 s=specs[f'engineer-{seq}-{d}'];im=tint(Image.open(r/s['key']/f'{i}-color.png'))
 bg=Image.new('RGBA',(360,340),(49,58,61,255));draw=ImageDraw.Draw(bg)
 for x in range(-340,700,80):draw.line((x,340,x+340,0),fill=(59,69,72),width=1)
 for x in range(-340,700,80):draw.line((x,0,x+340,340),fill=(59,69,72),width=1)
 f=i/s['count'];dx=dy=0
 if seq in ['run','crawl']:
  angle=d*math.pi/4;travel=(f-.5)*(108 if seq=='run' else 60)
  dx=round(math.cos(angle)*travel);dy=round(-math.sin(angle)*travel*.65)
 shadow=Image.open(r/s['key']/f'{i}-shadow.png').convert('RGBA');alpha=shadow.getchannel('A').point(lambda x:int(x*.32));shadow.putalpha(alpha)
 bg.alpha_composite(shadow,(20+dx,20+dy));bg.alpha_composite(im,(20+dx,20+dy))
 draw=ImageDraw.Draw(bg);draw.text((12,10),f'{seq.upper()} / {labels[d]}',fill='white')
 return bg.convert('RGB')
def save(frames,path,durations):
 frames[0].save(path,save_all=True,append_images=frames[1:],duration=durations,loop=0,optimize=True,disposal=2)
for seq in ['ready','run','idle1','idle2','down','prone','crawl','up','die','proneDie']:
 s=specs[f'engineer-{seq}-0'];n=s['count'];duration=round(s['duration']*1000/n/10)*10
 durations=[max(20,duration)]*n
 if seq in ['down','up','die','proneDie']:durations[-1]+=800
 grids=[Image.new('RGB',(1440,680)) for _ in range(n)]
 for d in range(8):
  frames=[frame(seq,d,i) for i in range(n)]
  for i,im in enumerate(frames):grids[i].paste(im,((d%4)*360,(d//4)*340))
  save(frames,out/f'{seq}-{labels[d]}.gif',durations)
 save(grids,out/f'{seq}-8-directions.gif',durations)
 print('GIF',seq,flush=True)
with zipfile.ZipFile(out/'engineer-motions-v17.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in out.glob('*.gif'):z.write(p,p.name)
print('GIF_COMPLETE',sum(p.stat().st_size for p in out.glob('*.gif')),flush=True)
