from pathlib import Path
from PIL import Image,ImageChops
import json,os
root=Path(r'C:\Users\User\AppData\Local\Temp\outrage-sprite-v20')
out=Path(r'F:\repos\project_outrage\branch\industrial-art-detail\client\asset\prerendered\v20')
out.mkdir(parents=True,exist_ok=True)
if not os.environ.get('PACK_FILTER'):
 for p in out.glob('*.png'):p.unlink()
src=json.loads((root/'source.json').read_text())
manifest=json.loads((out/'manifest.json').read_text(encoding='utf-8')) if os.environ.get('PACK_FILTER') else {'version':20,'density':2,'sequences':{}}
for spec in src['sequences']:
 if os.environ.get('PACK_FILTER') and os.environ['PACK_FILTER'] not in spec['key']:continue
 key=spec['key'];frames=[{} for _ in range(spec['count'])];pages=[]
 sparse='build' not in spec['seq'].lower()
 for part in ['color','shadow']:
  items=[]
  def item(im,bbox):
   data={'ox':bbox[0],'oy':bbox[1],'w':bbox[2]-bbox[0],'h':bbox[3]-bbox[1]}
   items.append((im.crop(bbox),data));return data
  base=Image.open(root/key/f'0-{part}.png').convert('RGBA')
  base_data=item(base,base.getbbox() or (0,0,1,1)) if sparse else None
  for i in range(spec['count']):
   im=Image.open(root/key/f'{i}-{part}.png').convert('RGBA')
   if not sparse:frames[i][part]=item(im,im.getbbox() or (0,0,1,1));continue
   delta=ImageChops.difference(im,base);r,g,b,a=delta.split();mask=ImageChops.lighter(ImageChops.lighter(r,g),ImageChops.lighter(b,a))
   patches=[];tile=128
   for y in range(0,im.height,tile):
    x=0
    while x<im.width:
     if not mask.crop((x,y,min(x+tile,im.width),min(y+tile,im.height))).getbbox():x+=tile;continue
     start=x;x+=tile
     while x<im.width and mask.crop((x,y,min(x+tile,im.width),min(y+tile,im.height))).getbbox():x+=tile
     patches.append(item(im,(start,y,min(x,im.width),min(y+tile,im.height))))
   frames[i][part]={'base':base_data,'patches':patches}
  W=max(1024,max(im.width+2 for im,d in items));H=max(1024,max(im.height+2 for im,d in items))
  page=Image.new('RGBA',(W,H));x=y=rowh=pagei=0;usedw=usedh=1
  def save():
   name=f'{key}-{part}-{pagei}.png';page.crop((0,0,usedw,usedh)).save(out/name,compress_level=3);pages.append(name)
  for im,data in items:
   w,h=im.size
   if x+w+2>W:x=0;y+=rowh+2;rowh=0
   if y+h+2>H:
    save();pagei+=1;page=Image.new('RGBA',(W,H));x=y=rowh=0;usedw=usedh=1
   page.paste(im,(x,y));usedw=max(usedw,x+w+2);usedh=max(usedh,y+h+2)
   data.update(page=f'{key}-{part}-{pagei}.png',x=x,y=y)
   x+=w+2;rowh=max(rowh,h)
  save()
 manifest['sequences'][key]={**spec,'frames':frames,'pages':pages,'sparse':sparse}
 print('PACKED',key,len(pages),flush=True)
legacy=json.loads((out.parent/'v19/manifest.json').read_text(encoding='utf-8'))
for key,spec in legacy['sequences'].items():
 if not key.startswith('engineer-'):continue
 spec['pages']=['../v19/'+p for p in spec['pages']]
 for frame in spec['frames']:
  for part in ['color','shadow']:frame[part]['page']='../v19/'+frame[part]['page']
 manifest['sequences'][key]=spec
(out/'manifest.json').write_text(json.dumps(manifest,separators=(',',':')),encoding='utf-8')
print('PACK_COMPLETE',len(manifest['sequences']),sum(p.stat().st_size for p in out.glob('*.png')),flush=True)
