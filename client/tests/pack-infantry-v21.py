from pathlib import Path
from PIL import Image
import json
root=Path(r'C:\Users\User\AppData\Local\Temp\outrage-sprite-v21')
out=Path(r'F:\repos\project_outrage\branch\industrial-art-detail\client\asset\prerendered\v21')
out.mkdir(parents=True,exist_ok=True)
src=json.loads((root/'source.json').read_text())
manifest={'version':21,'sequences':{}}
for spec in src['sequences']:
 key=spec['key']; frames=[{} for _ in range(spec['count'])];pages=[]
 for part in ['color','shadow']:
  page=Image.new('RGBA',(2048,2048));x=y=rowh=0;pagei=0;usedh=1;usedw=1
  def save():
   name=f'{key}-{part}-{pagei}.png'
   page.crop((0,0,usedw,usedh)).save(out/name,compress_level=3)
   pages.append(name)
  for i in range(spec['count']):
   im=Image.open(root/key/f'{i}-{part}.png').convert('RGBA')
   bbox=im.getbbox() or (0,0,1,1); crop=im.crop(bbox);w,h=crop.size
   if x+w+2>2048:x=0;y+=rowh+2;rowh=0
   if y+h+2>2048:
    save();pagei+=1;page=Image.new('RGBA',(2048,2048));x=y=rowh=0;usedh=1;usedw=1
   page.paste(crop,(x,y));usedh=max(usedh,y+h+2);usedw=max(usedw,x+w+2)
   frames[i][part]={'page':f'{key}-{part}-{pagei}.png','x':x,'y':y,'w':w,'h':h,'ox':bbox[0],'oy':bbox[1]}
   x+=w+2;rowh=max(rowh,h)
  save()
 manifest['sequences'][key]={**spec,'frames':frames,'pages':pages}
 print('PACKED',key,flush=True)
legacy=json.loads((out.parent/'v20/manifest.json').read_text(encoding='utf-8'))
for key,spec in legacy['sequences'].items():
 if '-proneDie-' in key or '-rollDie-' in key or key in manifest['sequences']:continue
 spec['pages']=['../v20/'+p for p in spec['pages']]
 for frame in spec['frames']:
  for part in ['color','shadow']:
   item=frame[part]
   for piece in ([item['base']]+item['patches'] if 'base' in item else [item]):piece['page']='../v20/'+piece['page']
 manifest['sequences'][key]=spec
(out/'manifest.json').write_text(json.dumps(manifest,separators=(',',':')),encoding='utf-8')
print('PACK_COMPLETE',len(manifest['sequences']),sum(p.stat().st_size for p in out.glob('*.png')),flush=True)
