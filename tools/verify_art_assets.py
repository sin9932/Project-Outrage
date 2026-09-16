import json,struct,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[1]
def unpack(raw):
 n=struct.unpack_from('<I',raw,12)[0];d=json.loads(raw[20:20+n]);return d,raw[28+n:]
for p in (root/'client/asset/model').rglob('*.glb'):
 if p.parent.name=='factory':continue
 name=p.relative_to(root).as_posix()
 before,bb=unpack(subprocess.check_output(['git','show','b31968b:'+name],cwd=root))
 after,ab=unpack(p.read_bytes())
 for key in ['nodes','animations','materials','textures','images','scenes','scene']:
  assert before.get(key)==after.get(key),(name,key)
 assert bb[:before['buffers'][0]['byteLength']]==ab[:before['buffers'][0]['byteLength']],name
 assert before['accessors']==after['accessors'][:len(before['accessors'])],name
 for old,new in zip(before['meshes'],after['meshes']):
  for op,np in zip(old['primitives'],new['primitives']):
   assert op.get('indices')==np.get('indices'),name
   for key,value in op['attributes'].items():assert np['attributes'][key]==value
   assert 'COLOR_0' in np['attributes'],name
 print('PRESERVED_GEOMETRY_RIG_ANIMATIONS',name)
