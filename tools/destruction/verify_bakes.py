"""Check serialized fracture geometry, rest coordinates, trajectories and settled-state evidence."""
import argparse,json,math,struct
from pathlib import Path
import numpy as np
KINDS=('hq','factory','barracks','refinery','radar','repair','power','turret')
def gltf(path):
    raw=path.read_bytes()
    assert raw[:4]==b'glTF'
    size=struct.unpack_from('<I',raw,12)[0]
    spec=json.loads(raw[20:20+size]);blob=raw[28+size:]
    def accessor(i):
        a=spec['accessors'][i];v=spec['bufferViews'][a['bufferView']]
        width={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        dtype={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']]
        return np.frombuffer(blob,dtype=dtype,count=a['count']*width,
             offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'],width)
    return spec,accessor
def verify(folder,kind):
    path=folder/(kind+'.json');j=json.loads(path.read_text())
    p=np.fromfile(folder/j['motion'],dtype='<f4')
    assert len(p)==j['frames']*j['pieceCount']*7,(kind,'motion length')
    a=p.reshape(j['frames'],j['pieceCount'],7)
    assert np.isfinite(a).all(),(kind,'nonfinite motion')
    qnorm=np.linalg.norm(a[:,:,3:],axis=2)
    assert abs(qnorm-1).max()<.0002,(kind,'nonunit quaternion')
    assert j['frames']>=181 and j['duration']>=6
    g,read=gltf(folder/j['geometry'])
    names={n['name']:n for n in g['nodes']}
    rest_error=0;vertices=0;triangles=0
    for piece in j['pieces']:
        node=names[piece['name']]
        assert 'rotation' not in node or np.allclose(node['rotation'],[0,0,0,1])
        assert 'scale' not in node or np.allclose(node['scale'],[1,1,1])
        translation=np.array(node.get('translation',[0,0,0]))
        assert np.allclose(translation,piece['initialPosition'],atol=.0001)
        for pr in g['meshes'][node['mesh']]['primitives']:
            attrs=pr['attributes']
            assert 'COLOR_1' not in attrs,(kind,'authoring vertex AO must be the primary color')
            if kind in ('hq','turret'): assert 'COLOR_0' in attrs,(kind,'missing authoring vertex AO')
            assert '_REST_POSITION' in attrs and 'NORMAL' in attrs
            pos=read(attrs['POSITION']);rest=read(attrs['_REST_POSITION'])
            assert np.isfinite(pos).all() and np.isfinite(rest).all()
            rest_error=max(rest_error,float(abs(pos+translation-rest).max()))
            vertices+=len(pos)
            triangles+=len(read(pr['indices']))//3 if 'indices' in pr else len(pos)//3
    assert rest_error<.0003,(kind,'intact reconstruction',rest_error)
    dt=15/j['fps'];speed=np.linalg.norm(a[-1,:,:3]-a[-16,:,:3],axis=1)/dt
    dots=abs((a[-1,:,3:]*a[-16,:,3:]).sum(axis=1)).clip(0,1)
    angular=2*np.arccos(dots)/dt
    masses=np.array([b['mass'] for b in j['pieces']])
    drop=a[0,:,1]-a[-1,:,1]
    initial_height=j['diagnostics']['initialHeightMetres']
    upper=a[0,:,1]>initial_height*.55
    report={'kind':kind,'pieces':j['pieceCount'],'frames':j['frames'],
      'duration':j['duration'],'vertices':vertices,'triangles':triangles,
      'geometryBytes':(folder/j['geometry']).stat().st_size,
      'motionBytes':(folder/j['motion']).stat().st_size,
      'intactReconstructionMaxErrorMetres':round(rest_error,8),
      'quaternionMaxNormError':float(abs(qnorm-1).max()),
      'weightedVerticalDropMetres':round(float(np.average(drop,weights=masses)),4),
      'upperMassDropFraction':round(float((drop[upper]>.5).mean()),4) if upper.any() else 1,
      'finalMaxAngularSpeed':round(float(angular.max()),4),
      'settledTranslationFraction':round(float((speed<.1).mean()),4),
      'physics':j['diagnostics']}
    return report
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--folder',type=Path,default=Path('client/asset/destruction'))
    ap.add_argument('--report',type=Path,default=Path('docs/destruction-v11-diagnostics.json'))
    args=ap.parse_args()
    reports=[verify(args.folder,k) for k in KINDS]
    args.report.parent.mkdir(parents=True,exist_ok=True)
    args.report.write_text(json.dumps({'schema':1,'buildings':reports},indent=2))
    for r in reports:
        print(r['kind'],r['pieces'],'pieces',r['weightedVerticalDropMetres'],'m weighted drop',
              r['settledTranslationFraction'],'settled',r['physics']['groundPenetrationMetres'],'m contact')
if __name__=='__main__':main()
