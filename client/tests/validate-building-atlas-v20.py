from pathlib import Path
from PIL import Image,ImageChops
import json
r=Path(r'F:\repos\project_outrage\branch\industrial-art-detail\client\asset\prerendered\v20')
raw=Path(r'C:\Users\User\AppData\Local\Temp\outrage-sprite-v20')
m=json.loads((r/'manifest.json').read_text(encoding='utf-8'));cache={};checked=0
def atlas(p):
 if p not in cache:cache[p]=Image.open(r/p).convert('RGBA')
 return cache[p]
def draw(out,p):
 out.paste(atlas(p['page']).crop((p['x'],p['y'],p['x']+p['w'],p['y']+p['h'])),(p['ox'],p['oy']))
for key,s in m['sequences'].items():
 if s['kind']=='engineer':continue
 density=s['res']/(s['span']*20/2**.5);assert 2<=density<2.08,(key,density)
 for i in set([0,s['count']//2,s['count']-1]):
  for part in ['color','shadow']:
   actual=Image.new('RGBA',(s['res'],s['res']));f=s['frames'][i][part]
   if 'base' in f:
    draw(actual,f['base'])
    for p in f['patches']:draw(actual,p)
   else:draw(actual,f)
   expected=Image.open(raw/key/f'{i}-{part}.png').convert('RGBA')
   diff=ImageChops.difference(expected,actual);visible=ImageChops.lighter(expected.getchannel('A'),actual.getchannel('A'))
   assert diff.getchannel('A').getbbox() is None,(key,i,part,'alpha')
   assert all(ImageChops.multiply(diff.getchannel(c),visible).getbbox() is None for c in ['R','G','B']),(key,i,part,'color')
   checked+=1
 cache.clear()
print('UNIFORM_DENSITY_AND_LOSSLESS_PATCH_PASS',checked,flush=True)
pins=set()
for k,s in m['sequences'].items():
 if s['kind']=='engineer' or s['seq'] not in ['idle','build']:continue
 for part in ['color','shadow']:
  f=s['frames'][0][part]
  for p in ([f['base']]+f['patches'] if 'base' in f else [f]):pins.add((p['page'],part))
total=sum(Image.open(r/p).width*Image.open(r/p).height*4*(2 if part=='color' else 1) for p,part in pins)
print('STARTUP_PINNED_MB',round(total/1024**2,1),flush=True)
