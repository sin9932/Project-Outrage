#!/usr/bin/env python3
"""Bake contact/crevice AO from renderer source snapshots with Blender BVHTree.

Run: blender --background --factory-startup --python tools/blender/bake_architecture_ao.py -- hq ...
Input: test-results/destruction-source/KIND.json, authoring world metres, Y up.
Output: client/asset/material/ao/KIND.ao.bin plus reproducible diagnostics JSON.
AO01 binary: 16-byte header <4sIff (magic, records, position scale, normal scale).
Each 20-byte record <iiihhhBB: quantized XYZ, quantized normal XYZ, visibility U8,
padding. Coordinates/normals are keyed BEFORE float32 BVH conversion. Exposed
hemispheres remain white. No random or painted cavity values are substituted.
"""
import argparse, hashlib, json, math, statistics, struct, sys, time
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

KINDS = ['hq', 'factory', 'barracks', 'refinery', 'radar', 'repair', 'power', 'turret']
PS, NS = 10000.0, 1000.0
HEADER = struct.Struct('<4sIff')
RECORD = struct.Struct('<iiihhhBB')

def quant(x, scale):
    return math.floor(float(x) * scale + .5)

def key(position, normal):
    return tuple(quant(x, PS) for x in position) + tuple(quant(x, NS) for x in normal)

def clip_ground(points):
    # The source HQ includes folded mechanics under its base. These must neither
    # darken exposed walls nor obstruct rays cast over the physical ground.
    out = []
    for a, b in zip(points, points[1:] + points[:1]):
        ai, bi = a[1] >= 0.0, b[1] >= 0.0
        if ai:
            out.append(a)
        if ai != bi:
            u = -a[1] / (b[1] - a[1])
            out.append(tuple(a[j] + u * (b[j] - a[j]) for j in range(3)))
    return out

def build_source(data):
    vertices, faces, samples = [], [], {}
    excluded = 0
    for mesh in data['meshes']:
        p, n = mesh['positions'], mesh.get('normals', [])
        indices = mesh.get('indices') or list(range(len(p) // 3))
        for i in set(indices):
            pos = tuple(p[3*i:3*i+3])
            normal = tuple(n[3*i:3*i+3]) if len(n) >= 3*i+3 else (0., 1., 0.)
            if pos[1] < -.002:
                continue
            samples.setdefault(key(pos, normal), (pos, normal))
        for i in range(0, len(indices)-2, 3):
            points = [tuple(p[3*j:3*j+3]) for j in indices[i:i+3]]
            points = clip_ground(points)
            if len(points) < 3:
                excluded += 1
                continue
            start = len(vertices)
            vertices.extend(points)
            faces.extend((start, start+j, start+j+1) for j in range(1, len(points)-1))
    return vertices, faces, samples, excluded

def hemisphere(count):
    # Equal-weight cosine hemisphere integral using a deterministic golden-angle
    # sequence; changing geometry never changes the sampling noise realization.
    golden = math.pi * (3.0 - math.sqrt(5.0))
    return [(math.sqrt((i+.5)/count)*math.cos(i*golden),
             math.sqrt((i+.5)/count)*math.sin(i*golden),
             math.sqrt(1.0-(i+.5)/count)) for i in range(count)]

def sample_visibility(bvh, pos, normal, directions, radius, bias):
    p, n = Vector(pos), Vector(normal)
    if n.length_squared < 1e-12:
        return 1.0
    n.normalize()
    tangent = n.cross(Vector((0., 1., 0.)) if abs(n.y) < .95 else Vector((1., 0., 0.))).normalized()
    bitangent = n.cross(tangent).normalized()
    origin = p + n*bias
    blocked = 0.0
    for x, y, z in directions:
        direction = tangent*x + bitangent*y + n*z
        hit, _, _, distance = bvh.ray_cast(origin, direction, radius)
        if hit is None:
            distance = radius
        # Infinite receiving floor is only relevant to above-ground points;
        # otherwise an underside at the ground would become a black exterior.
        if origin.y > bias*.25 and direction.y < -1e-6:
            floor_distance = -origin.y / direction.y
            if floor_distance > bias*.25:
                distance = min(distance, floor_distance)
        if distance < radius:
            blocked += max(0., 1.0-distance/radius) ** 1.35
    return max(0., min(1., 1.0-blocked/len(directions)))

def bake(kind, root, args):
    started = time.perf_counter()
    source = root / 'test-results' / 'destruction-source' / (kind+'.json')
    raw = source.read_bytes()
    data = json.loads(raw)
    vertices, faces, samples, excluded = build_source(data)
    if not faces:
        raise RuntimeError('No source triangles for '+kind)
    bvh = BVHTree.FromPolygons(vertices, faces, all_triangles=True, epsilon=0.0)
    directions = hemisphere(args.samples)
    output = bytearray(HEADER.pack(b'AO01', len(samples), PS, NS))
    values = []
    for lookup, (pos, normal) in samples.items():
        ao = sample_visibility(bvh, pos, normal, directions, args.radius, args.bias)
        values.append(ao)
        output.extend(RECORD.pack(*lookup, round(255*ao), 0))
    directory = root / 'client' / 'asset' / 'material' / 'ao'
    directory.mkdir(parents=True, exist_ok=True)
    (directory / (kind+'.ao.bin')).write_bytes(output)
    ordered = sorted(values)
    meta = {
        'version': 1, 'kind': kind, 'format': 'AO01', 'axes': 'Y_UP', 'units': 'metres',
        'sourceSHA256': hashlib.sha256(raw).hexdigest(), 'samplesPerVertex': args.samples,
        'radiusMetres': args.radius, 'biasMetres': args.bias,
        'integration': 'cosine hemisphere, golden-angle deterministic; finite distance falloff exponent 1.35',
        'ground': 'analytic Y=0 receiver; source triangles clipped at Y=0',
        'positionQuantization': 1/PS, 'normalQuantization': 1/NS,
        'records': len(samples), 'triangles': len(faces), 'belowGroundTrianglesExcluded': excluded,
        'visibility': {'minimum': min(values), 'mean': statistics.mean(values),
            'p10': ordered[int(.10*(len(ordered)-1))], 'median': statistics.median(values),
            'p90': ordered[int(.90*(len(ordered)-1))], 'maximum': max(values),
            'exposedFraction': sum(v >= .98 for v in values)/len(values),
            'occludedFraction': sum(v < .7 for v in values)/len(values)},
        'binaryBytes': len(output), 'bakeSeconds': round(time.perf_counter()-started, 3)
    }
    (directory / (kind+'.json')).write_text(json.dumps(meta, indent=2)+'\n', encoding='utf-8')
    print(json.dumps(meta), flush=True)


def verify_integrator():
    """Physical boundary cases catch flipped hemispheres and self-occlusion."""
    plane = [(-10.,0.,-10.),(10.,0.,-10.),(10.,0.,10.),(-10.,0.,10.)]
    faces = [(0,1,2),(0,2,3)]
    open_floor = BVHTree.FromPolygons(plane, faces, all_triangles=True)
    rays=hemisphere(96)
    exposed=sample_visibility(open_floor,(0.,0.,0.),(0.,1.,0.),rays,2.,.006)
    elevated=sample_visibility(open_floor,(0.,1.,0.),(0.,1.,0.),rays,2.,.006)
    ceiling=BVHTree.FromPolygons([(x,.1,z) for x,_,z in plane], faces, all_triangles=True)
    covered=sample_visibility(ceiling,(0.,0.,0.),(0.,1.,0.),rays,2.,.006)
    downward=sample_visibility(open_floor,(0.,.1,0.),(0.,-1.,0.),rays,2.,.006)
    assert exposed==1.0, ('Self-occlusion on upward flat surface',exposed)
    assert elevated==1.0, ('Wrong hemisphere faces ground',elevated)
    assert 0.0<covered<.3, ('Close canopy does not occlude',covered)
    assert 0.0<downward<.3, ('Ground receiver does not occlude',downward)
    clipped=clip_ground([(-1.,-1.,0.),(1.,-1.,0.),(0.,1.,0.)])
    assert len(clipped)==3 and min(v[1] for v in clipped)>=0.0
    print(json.dumps({'integratorSelfTest':'PASS','exposed':exposed,'elevated':elevated,
      'closeCanopy':covered,'groundReceiver':downward}),flush=True)

def main():
    argv = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('kinds', nargs='*', default=KINDS)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--samples', type=int, default=48)
    parser.add_argument('--self-test', action='store_true')
    parser.add_argument('--radius', type=float, default=2.0)
    parser.add_argument('--bias', type=float, default=.006)
    args = parser.parse_args(argv)
    if args.self_test:
        verify_integrator()
        return
    if not 16 <= args.samples <= 256 or args.radius <= 0 or args.bias <= 0:
        parser.error('Use 16..256 samples, positive radius and bias.')
    for kind in args.kinds:
        if kind not in KINDS:
            parser.error('Unknown building '+kind)
        bake(kind, args.root, args)
if __name__ == '__main__':
    main()
