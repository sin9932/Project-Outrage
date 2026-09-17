from pathlib import Path
from PIL import Image,ImageDraw
import json,zipfile
raw=Path(r'C:\Users\User\AppData\Local\Temp\engineer-reference-review-v18')
repo=Path(r'F:\repos\project_outrage\branch\industrial-art-detail')
out=repo/'docs/engineer-motion-gifs-v18';out.mkdir(exist_ok=True)
items=json.loads((raw/'review.json').read_text())
names=['E','NE','N','NW','W','SW','S','SE']
def tile(seq,d,i):
 bg=Image.new('RGBA',(240,260),(51,61,65,255));dr=ImageDraw.Draw(bg)
 dr.line((0,122,240,122),fill=(75,87,89));dr.text((10,9),seq.upper()+' / '+(names[d] if seq in ['ready','run','crawl','down','up','prone'] else 'SOURCE SEQUENCE'),fill='white')
 im=Image.open(raw/f'{seq}-{d}'/f'{i}-blue.png').convert('RGBA').resize((240,240),Image.Resampling.NEAREST)
 bg.alpha_composite(im,(0,2));return bg.convert('RGB')
for seq in ['ready','run','idle1','idle2','down','prone','crawl','up','die','proneDie']:
 group=[x for x in items if x['seq']==seq];n=len(group[0]['frames']);count=len(group);images=[]
 for i in range(n):
  im=Image.new('RGB',(960,520) if count==8 else (240,260))
  for item in group:im.paste(tile(seq,item['dir'],i),((item['dir']%4)*240,(item['dir']//4)*260))
  images.append(im)
 durations=[100]*n
 if seq in ['die','proneDie','down','up']:durations[-1]+=700
 suffix='-8-directions' if count==8 else ''
 images[0].save(out/f'{seq}{suffix}.gif',save_all=True,append_images=images[1:],duration=durations,loop=0,disposal=2,optimize=True)
 print('GIF',seq,flush=True)
ref=Image.open(repo/'client/asset/engineer-reference-v18/reference.gif');ims=[]
for i in range(15):
 ref.seek(134+i);left=Image.new('RGBA',(80,80));left.paste(ref.convert('RGBA'),(2,0))
 right=Image.open(raw/'die-0'/f'{i}-red.png').convert('RGBA');bg=Image.new('RGBA',(640,340),(55,65,69,255));d=ImageDraw.Draw(bg)
 d.text((12,8),'REFERENCE GIF',fill='white');d.text((332,8),'GAME RENDERER',fill='white')
 bg.alpha_composite(left.resize((320,320),Image.Resampling.NEAREST),(0,20));bg.alpha_composite(right.resize((320,320),Image.Resampling.NEAREST),(320,20));ims.append(bg.convert('RGB'))
ims[0].save(out/'death-reference-comparison.gif',save_all=True,append_images=ims[1:],duration=[100]*14+[800],loop=0,disposal=2)
with zipfile.ZipFile(out/'engineer-motions-v18.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in out.glob('*.gif'):z.write(p,p.name)
print('GIF_COMPLETE',sum(p.stat().st_size for p in out.glob('*.gif')))
