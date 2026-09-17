"""Fetch CC0 photographic PBR sources; derive compact runtime maps deterministically."""
from pathlib import Path
import io,json,hashlib,urllib.request,zipfile,re
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'client/asset/material/industrial-v11'
OUT.mkdir(parents=True,exist_ok=True)
downloads=[]
def fetch(url):
    req=urllib.request.Request(url,headers={'User-Agent':'PROJECT-OUTRAGE asset preparation'})
    with urllib.request.urlopen(req,timeout=90) as r:return r.read()
def texture(asset,stem,channel):
    url=f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/{asset}/{asset}_{channel}_2k.jpg'
    raw=fetch(url)
    image=Image.open(io.BytesIO(raw)).convert('RGB')
    dest=OUT/f'{stem}-{channel}.webp'
    image.save(dest,'WEBP',quality=93 if channel=='diff' else 97,method=6)
    return {'asset':asset,'source':url,'file':dest.name,'sha256':hashlib.sha256(raw).hexdigest(),'bytes':dest.stat().st_size,'dimensions':image.size}
jobs=[(a,s,c) for a,s in [('rusty_metal_02','metal'),('concrete_layers_02','concrete')] for c in ['diff','arm','nor_gl']]
with ThreadPoolExecutor(max_workers=4) as pool:
    for item in pool.map(lambda j:texture(*j),jobs):
        downloads.append(item);print(item,flush=True)
hdr='https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/overcast_industrial_courtyard_1k.hdr'
raw=fetch(hdr);(OUT/'overcast-industrial-1k.hdr').write_bytes(raw)
downloads.append({'source':hdr,'file':'overcast-industrial-1k.hdr','sha256':hashlib.sha256(raw).hexdigest(),'bytes':len(raw)})
rubberurl='https://ambientcg.com/get?file=Rubber001_1K-JPG.zip'
raw=fetch(rubberurl);z=zipfile.ZipFile(io.BytesIO(raw))
for channel,suffix in [('Color','diff'),('NormalGL','nor_gl'),('Roughness','rough')]:
    name=next(n for n in z.namelist() if n.endswith('_'+channel+'.jpg'))
    im=Image.open(z.open(name)).convert('RGB')
    dest=OUT/f'rubber-{suffix}.webp';im.save(dest,'WEBP',quality=95,method=6)
    downloads.append({'asset':'Rubber001','source':rubberurl,'sourceFile':name,'file':dest.name,'bytes':dest.stat().st_size,'dimensions':im.size})
rubber=Image.open(OUT/'rubber-rough.webp').convert('L')
white=Image.new('L',rubber.size,255);black=Image.new('L',rubber.size,0)
Image.merge('RGB',(white,rubber,black)).save(OUT/'rubber-arm.webp','WEBP',lossless=True,method=6)
(OUT/'rubber-rough.webp').unlink()
downloads=[d for d in downloads if d['file']!='rubber-rough.webp']
downloads.append({'file':'rubber-arm.webp','derived':'AO=1, Rubber001 Roughness, metalness=0'})
core=(ROOT/'client/vendor/three/three.core.js').read_text(encoding='utf-8')
rev=re.search(r"REVISION = '(\d+)'",core).group(1)
loaderurl=f'https://raw.githubusercontent.com/mrdoob/three.js/r{rev}/examples/jsm/loaders/HDRLoader.js'
loader=fetch(loaderurl);(OUT/'HDRLoader.js').write_bytes(loader)
(OUT/'RGBELoader.js').unlink(missing_ok=True)
(OUT/'THREE-LICENSE.txt').write_bytes(fetch(f'https://raw.githubusercontent.com/mrdoob/three.js/r{rev}/LICENSE'))
(OUT/'manifest.json').write_text(json.dumps({'revision':11,'license':'CC0-1.0 except HDRLoader.js (MIT, Three.js authors)','sources':downloads,'loaderSource':loaderurl},indent=2),encoding='utf-8')
print('READY',sum(p.stat().st_size for p in OUT.iterdir()),flush=True)
