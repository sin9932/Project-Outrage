from pathlib import Path
from PIL import Image,ImageDraw
import json,math
root=Path(r'C:\Users\User\AppData\Local\Temp\outrage-sprite-v21')
out=Path('client/asset/prerendered/v21/review');out.mkdir(exist_ok=True)
source=json.loads((root/'source.json').read_text())
groups={}
for s in source['sequences']:groups.setdefault((s['kind'],s['seq']),[]).append(s)
labels=['E','NE','N','NW','W','SW','S','SE']
for (kind,clip),specs in groups.items():
 specs.sort(key=lambda x:x['dir']);count=specs[0]['count'];duration=specs[0]['duration']
 step=2 if duration/count<.02 else 1
 frames=[]
 for i in range(0,count,step):
  canvas=Image.new('RGB',(1024,512),(51,59,63));d=ImageDraw.Draw(canvas)
  for spec in specs:
   x=spec['dir']%4*256;y=spec['dir']//4*256
   for yy in range(y+120,y+255,24):d.line((x,yy,x+255,yy),fill=(60,68,71))
   d.line((x+128,y+116,x+128,y+240),fill=(66,74,77))
   for part in ['shadow','color']:
    im=Image.open(root/spec['key']/f'{i}-{part}.png').convert('RGBA').resize((256,256),Image.Resampling.LANCZOS)
    canvas.paste(im,(x,y+60),im)
   d.text((x+12,y+10),f'{kind} / {clip} / {labels[spec["dir"]]}',fill=(220,230,235))
  frames.append(canvas)
 ms=max(20,round(duration/count*step*1000/10)*10)
 times=[ms]*len(frames)
 if clip in ['die','down','up']:times[-1]=650
 frames[0].save(out/f'{kind}-{clip}.gif',save_all=True,append_images=frames[1:],duration=times,loop=0,optimize=False)
 print('GIF',kind,clip,flush=True)
# Stable-scale frames, full viewport rather than independent cropped bounding boxes.
for kind,clip,drs in [('infantry','run',[0,7]),('infantry','fire',[0,7]),('infantry','crawl',[0,7]),('infantry','die',[0,7]),('engineer','run',[0,7])]:
 specs=groups[(kind,clip)];canvas=Image.new('RGB',(1440,480),(51,59,63));d=ImageDraw.Draw(canvas)
 for row,dr in enumerate(drs):
  spec=next(s for s in specs if s['dir']==dr)
  for j in range(6):
   i=round(j*(spec['count']-1)/5);im=Image.open(root/spec['key']/f'{i}-color.png').convert('RGBA').resize((240,240),Image.Resampling.LANCZOS)
   canvas.paste(im,(j*240,row*240+45),im);d.text((j*240+8,row*240+8),f'{clip} {labels[dr]} {i}',fill='white')
 canvas.save(f'docs/{kind}-v21-final-{clip}.png')
cards=''.join(f'<section><h2>{kind} · {clip}</h2><img src="../asset/prerendered/v21/review/{kind}-{clip}.gif"></section>' for kind,clip in groups)
Path('client/tests/infantry-v21-review.html').write_text('''<!doctype html><meta charset="utf-8"><title>보병·엔지니어 모션 검수</title><style>body{background:#171e24;color:#e5edf3;font:16px system-ui;margin:32px auto;max-width:1100px}h1{font-size:26px}h2{font-size:18px}section{margin:24px 0;padding:16px;background:#263039;border-radius:12px}img{width:100%;height:auto}a{color:#8bceff}</style><h1>보병 3D · 엔지니어 달리기</h1><p>8방향 반복 재생. 게임에서는 진영색이 적용됩니다. 두 유닛 모두 통상 사망 모션을 사용합니다.</p><p><a href="../index.html">게임으로 돌아가기</a></p>'''+cards,encoding='utf-8')
