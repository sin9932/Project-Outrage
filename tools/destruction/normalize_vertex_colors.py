"""Preserve authoring vertex AO as COLOR_0 after Blender exports its default white layer."""
import json, struct
from pathlib import Path

def normalize_vertex_colors(path):
    path=Path(path);data=path.read_bytes()
    magic,version,total=struct.unpack_from('<III',data)
    assert magic==0x46546c67 and version==2 and total==len(data)
    chunks=[];offset=12
    while offset<len(data):
        length,kind=struct.unpack_from('<II',data,offset)
        chunks.append((kind,data[offset+8:offset+8+length]));offset+=8+length
    spec=json.loads(chunks[0][1]);blob=next(b for t,b in chunks if t==0x004e4942)
    changed=0
    for mesh in spec['meshes']:
        for primitive in mesh['primitives']:
            attrs=primitive['attributes']
            if 'COLOR_1' not in attrs: continue
            # Blender creates a white primary layer when no material color node
            # is connected, placing the requested authoring layer second.
            if 'COLOR_0' in attrs:
                a=spec['accessors'][attrs['COLOR_0']];v=spec['bufferViews'][a['bufferView']]
                width={'VEC3':3,'VEC4':4}[a['type']]
                fmt,size,white={5126:('f',4,1.0),5123:('H',2,65535),5121:('B',1,255)}[a['componentType']]
                start=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',width*size)
                for i in range(a['count']):
                    value=struct.unpack_from('<'+fmt*width,blob,start+i*stride)
                    assert all(abs(x-white)<1e-6 for x in value),(path,'primary color is not the generated white layer')
            attrs['COLOR_0']=attrs.pop('COLOR_1');changed+=1
    if changed:
        raw=json.dumps(spec,separators=(',',':')).encode();raw+=b' '*((-len(raw))%4)
        chunks[0]=(chunks[0][0],raw)
        body=b''.join(struct.pack('<II',len(b),t)+b for t,b in chunks)
        path.write_bytes(struct.pack('<III',magic,version,12+len(body))+body)
    return changed

if __name__=='__main__':
    root=Path(__file__).resolve().parents[2]
    for path in (root/'client/asset/destruction').glob('*.glb'):
        print(path.name,normalize_vertex_colors(path),'vertex-color primitives corrected')
