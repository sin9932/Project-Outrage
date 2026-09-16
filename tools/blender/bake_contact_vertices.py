"""Bake rigid-part contact occlusion into GLB vertex colors, without re-export.
Run with Blender --background --python this.py -- ASSET_ROOT.
Preserves binary geometry, skin/animation channels, UVs, pivots and dimensions.
Only triangles in the same rigid glTF mesh occlude one another, so articulated
parts cannot leave baked ghost shadows when they rotate or deploy.
"""
import json, struct, math, sys
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def bake(path):
    raw=path.read_bytes()
    jl=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+jl])
    if doc.get('extras',{}).get('industrialContactVersion')==1:
        print('ALREADY_BAKED',path.name,flush=True);return
    start=20+jl
    bl=struct.unpack_from('<I',raw,start)[0]
    binary=bytearray(raw[start+8:start+8+bl])
    def read(idx):
        ac=doc['accessors'][idx];bv=doc['bufferViews'][ac['bufferView']]
        count={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[ac['type']]
        fmt={5126:'f',5125:'I',5123:'H',5121:'B'}[ac['componentType']]
        size=struct.calcsize('<'+fmt*count);step=bv.get('byteStride',size)
        off=bv.get('byteOffset',0)+ac.get('byteOffset',0)
        return [struct.unpack_from('<'+fmt*count,binary,off+i*step) for i in range(ac['count'])]
    total=0;low=1.0
    for mesh in doc['meshes']:
        verts=[];faces=[];records=[]
        for prim in mesh['primitives']:
            if prim.get('mode',4)!=4 or 'NORMAL' not in prim['attributes']:continue
            ps=read(prim['attributes']['POSITION']);ns=read(prim['attributes']['NORMAL'])
            ids=[i[0] for i in read(prim['indices'])] if 'indices' in prim else list(range(len(ps)))
            base=len(verts);verts.extend(ps)
            faces.extend(tuple(base+i for i in ids[k:k+3]) for k in range(0,len(ids),3))
            records.append((prim,ps,ns))
        if not faces:continue
        tree=BVHTree.FromPolygons(verts,faces,all_triangles=True)
        size=max(max(p[a] for p in verts)-min(p[a] for p in verts) for a in range(3))
        radius=min(1.2,max(.22,size*.13));epsilon=max(.0008,radius*.002)
        cache={}
        for prim,ps,ns in records:
            colors=bytearray()
            for xyz,normal in zip(ps,ns):
                key=xyz+normal
                value=cache.get(key)
                if value is None:
                    p=Vector(xyz);n=Vector(normal).normalized()
                    t=n.cross(Vector((0,0,1)) if abs(n.z)<.9 else Vector((1,0,0))).normalized()
                    b=n.cross(t);occ=0.0
                    for k in range(10):
                        z=math.sqrt((k+.5)/10);r=math.sqrt(1-z*z);a=k*2.39996323
                        d=n*z+(t*math.cos(a)+b*math.sin(a))*r
                        hit,hn,idx,dist=tree.ray_cast(p+n*epsilon,d,radius)
                        if hit is not None:occ+=(1-dist/radius)
                    value=max(.42,1-.075*occ);cache[key]=value
                low=min(low,value);v=round(value*255);colors.extend((v,v,v,255))
            while len(binary)%4:binary.append(0)
            vi=len(doc['bufferViews'])
            doc['bufferViews'].append({'buffer':0,'byteOffset':len(binary),'byteLength':len(colors),'target':34962})
            ai=len(doc['accessors'])
            doc['accessors'].append({'bufferView':vi,'componentType':5121,'normalized':True,'count':len(ps),'type':'VEC4'})
            binary.extend(colors);prim['attributes']['COLOR_0']=ai;total+=len(ps)
    doc.setdefault('extras',{})['industrialContactVersion']=1
    doc['buffers'][0]['byteLength']=len(binary)
    while len(binary)%4:binary.append(0)
    js=json.dumps(doc,separators=(',',':')).encode()
    js+=b' '*((-len(js))%4)
    result=struct.pack('<III',0x46546c67,2,28+len(js)+len(binary))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(binary),0x004e4942)+binary
    path.write_bytes(result)
    print('CONTACT_BAKED',path.name,total,'vertices','darkest',round(low,3),'bytes',len(result),flush=True)

root=Path(sys.argv[sys.argv.index('--')+1])
for path in sorted(root.rglob('*.glb')):
    # Factory already carries a higher-resolution baked UV occlusion atlas.
    if path.parent.name!='factory':bake(path)
