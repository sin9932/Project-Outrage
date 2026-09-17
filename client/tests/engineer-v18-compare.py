from pathlib import Path
from PIL import Image
import numpy as np,json
r=Path(r'C:\Users\User\AppData\Local\Temp\engineer-reference-review-v18')
repo=Path(r'F:\repos\project_outrage\branch\industrial-art-detail')
ref=Image.open(repo/'client/asset/engineer-reference-v18/reference.gif')
results=json.loads((r/'review.json').read_text())
specs={'ready':(0,1),'run':(8,6),'crawl':(86,6),'prone':(86,6),'down':(212,2),'up':(228,2),'idle1':(56,0),'idle2':(71,0),'die':(134,0),'proneDie':(161,0)}
checked=0;fail=[]
for item in results:
 start,stride=specs[item['seq']]
 for i,f in enumerate(item['frames']):
  expected=start+((item['dir']+6)%8)*stride+i
  if f['sourceIndex']!=expected:fail.append({'sequence':item['seq'],'dir':item['dir'],'local':i,'expected':expected,'actual':f['sourceIndex']})
  ref.seek(expected);original=Image.new('RGBA',(80,80));original.paste(ref.convert('RGBA'),(2,0))
  actual=Image.open(r/f"{item['seq']}-{item['dir']}"/f'{i}-red.png').convert('RGBA')
  a=np.array(original);b=np.array(actual);visible=(a[:,:,3]>0)|(b[:,:,3]>0)
  if not np.array_equal(a[visible],b[visible]):fail.append({'pixelMismatch':[item['seq'],item['dir'],i]})
  checked+=1
report={'checked':checked,'mismatches':fail,'comparison':'all RGBA channels on visible pixels; expected sequence index independently calculated'}
(repo/'docs/engineer-v18-reference-compare.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
if fail:raise RuntimeError('Reference frame mismatch')
