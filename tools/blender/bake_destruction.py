"""Bake actual Bullet building fracture. Run with Blender --background --python ... -- --kind hq.
Source is renderer-exported completed geometry in Y-up metres. Runtime replays baked rigid
transforms, with no scale/sink animation. Intact rest coordinates remain available to PBR.
"""
import argparse, array, json, math, os, random, sys, time
from pathlib import Path
import bpy, bmesh
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools/destruction'))
from normalize_vertex_colors import normalize_vertex_colors
C = Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
CI = C.inverted()
SEEDS = {'hq':1701,'factory':1702,'barracks':1703,'refinery':1704,
         'radar':1705,'repair':1706,'power':1707,'turret':1708}
BUDGET = {'hq':90,'factory':78,'barracks':56,'refinery':76,
          'radar':68,'repair':64,'power':68,'turret':32}
EPS = .000025

def log(*args):
    print('[destruction]', *args, flush=True)

def bounds(bm):
    pts = [v.co for v in bm.verts]
    return (Vector(tuple(min(p[i] for p in pts) for i in range(3))),
            Vector(tuple(max(p[i] for p in pts) for i in range(3))))

def source_material(spec):
    m = bpy.data.materials.new(spec.get('name','Surface'))
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    col = spec.get('color',[.3,.3,.3])
    if isinstance(col,int):
        col = [((col >> k)&255)/255 for k in (16,8,0)]
    bs.inputs['Base Color'].default_value = (*col[:3],1)
    bs.inputs['Metallic'].default_value = spec.get('metalness',.45)
    bs.inputs['Roughness'].default_value = spec.get('roughness',.55)
    bs.inputs['Emission Color'].default_value = (*spec.get('emissive',[0,0,0])[:3],1)
    bs.inputs['Emission Strength'].default_value = spec.get('emissiveIntensity',0)
    m.diffuse_color = (*col[:3],1)
    return m

def source_bmesh(src, mats):
    ps = src.get('positions',src.get('position',[]))
    ids = src.get('indices') or list(range(len(ps)//3))
    coords = [C.to_3x3() @ Vector(ps[i:i+3]) for i in range(0,len(ps),3)]
    faces = [ids[i:i+3] for i in range(0,len(ids)-2,3)]
    mesh = bpy.data.meshes.new(src.get('name','Part'))
    mesh.from_pydata(coords,[],faces)
    mesh.update()
    rest = mesh.attributes.new('_REST_POSITION','FLOAT_VECTOR','POINT')
    rest.data.foreach_set('vector',ps)
    normals = src.get('normals') or src.get('normal')
    if normals:
        nr = mesh.attributes.new('_source_normal','FLOAT_VECTOR','CORNER')
        vals = []
        for loop in mesh.loops:
            j = loop.vertex_index*3
            vals.extend(C.to_3x3() @ Vector(normals[j:j+3]))
        nr.data.foreach_set('vector',vals)
    colors = src.get('colors') or src.get('color')
    if isinstance(colors,list) and len(colors) >= len(coords)*3:
        stride = len(colors)//len(coords)
        ca = mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='CORNER')
        vals = []
        for loop in mesh.loops:
            j = loop.vertex_index*stride
            vals.extend((*colors[j:j+3], colors[j+3] if stride==4 else 1))
        ca.data.foreach_set('color',vals)
    uvs = src.get('uvs') or src.get('uv')
    if uvs:
        uv = mesh.uv_layers.new(name='UVMap')
        uv.data.foreach_set('uv',[q for loop in mesh.loops for q in uvs[loop.vertex_index*2:loop.vertex_index*2+2]])
    mi = src.get('material',src.get('materialIndex',0))
    for p in mesh.polygons:
        p.material_index = mi
        p.use_smooth = bool(normals)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    # Weld geometry for watertight caps; loop normals/UV retain hard seams.
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=EPS)
    bm.normal_update()
    return bm

def architectural_skin(bm, src, mats):
    """Turn solid modelling placeholders into actual wall/roof material, preserving exterior."""
    lo,hi=bounds(bm);d=hi-lo
    mi=src.get('material',src.get('materialIndex',0))
    name=mats[mi].name.lower()
    if min(d)<.7 or 'concrete' in name: return False
    if any(e.is_boundary for e in bm.edges): return False
    volume=abs(bm.calc_volume(signed=True))
    if volume<1 or volume/max(d.x*d.y*d.z,.0001)<.36: return False
    oldfaces=set(bm.faces);oldverts=set(bm.verts)
    thickness=min(.22,max(.075,min(d)*.065))
    try:
        bmesh.ops.solidify(bm,geom=list(bm.faces),thickness=-thickness)
    except RuntimeError:
        return False
    normal_layer=bm.loops.layers.float_vector.get('_source_normal')
    for f in bm.faces:
        if f in oldfaces: continue
        f.material_index=len(mats)-2
        f.smooth=False
        if normal_layer:
            for loop in f.loops: loop[normal_layer]=(0,0,0)
    rest=bm.verts.layers.float_vector.get('_REST_POSITION')
    if rest:
        for v in bm.verts:
            if v not in oldverts: v[rest]=CI.to_3x3()@v.co
    bm.normal_update()
    return True

def boundary_loops(edges):
    pending=set(edges);loops=[]
    while pending:
        e=next(iter(pending));first=e.verts[0];v=first
        verts=[];walk=[];closed=False
        for _ in range(len(edges)+1):
            verts.append(v);walk.append(e);pending.discard(e)
            v=e.other_vert(v)
            if v==first: closed=True;break
            choices=[x for x in v.link_edges if x in pending]
            if not choices: break
            e=choices[0]
        if closed and len(verts)>2: loops.append((verts,walk))
    return loops

def cap_cut(bm, edges, normal, material):
    """Bridge nested loops, preserving hollow rooms rather than filling the entire opening."""
    loops=boundary_loops(edges)
    if not loops: return []
    u=normal.cross(Vector((0,0,1)))
    if u.length<.1: u=normal.cross(Vector((0,1,0)))
    u.normalize();v=normal.cross(u).normalized()
    def project(verts): return [(x.co.dot(u),x.co.dot(v)) for x in verts]
    polys=[project(a) for a,b in loops]
    def area(poly):
        return abs(sum(p[0]*q[1]-q[0]*p[1] for p,q in zip(poly,poly[1:]+poly[:1])))*.5
    def inside(point,poly):
        x,y=point;hit=False
        for a,b in zip(poly,poly[1:]+poly[:1]):
            if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]: hit=not hit
        return hit
    areas=[area(p) for p in polys];used=set();faces=[]
    for inner in sorted(range(len(loops)),key=lambda i:areas[i]):
        if inner in used: continue
        point=polys[inner][0]
        candidates=[j for j in range(len(loops)) if j not in used and areas[j]>areas[inner]+EPS and inside(point,polys[j])]
        if not candidates: continue
        outer=min(candidates,key=lambda j:areas[j])
        try:
            new=bmesh.ops.bridge_loops(bm,edges=loops[inner][1]+loops[outer][1],use_pairs=True)['faces']
            faces.extend(new);used.update((inner,outer))
        except RuntimeError:
            pass
    for i,(_,loopedges) in enumerate(loops):
        if i in used: continue
        try: faces.extend(bmesh.ops.holes_fill(bm,edges=loopedges,sides=0)['faces'])
        except RuntimeError: pass
    for f in faces:
        f.material_index=material;f.smooth=False
        for layer in bm.loops.layers.float_color.values():
            for loop in f.loops: loop[layer]=(1,1,1,1)
        for layer in bm.loops.layers.color.values():
            for loop in f.loops: loop[layer]=(1,1,1,1)
    return faces

def clip(bm, point, normal, clear_inner, cut_index):
    out = bm.copy()
    ans = bmesh.ops.bisect_plane(out,geom=list(out.verts)+list(out.edges)+list(out.faces),
          dist=EPS,plane_co=point,plane_no=normal,clear_inner=clear_inner,
          clear_outer=not clear_inner)
    if not out.faces:
        out.free()
        return None,0
    boundary = [e for e in ans['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
    caps = cap_cut(out,boundary,normal,cut_index) if boundary else []
    bmesh.ops.delete(out,geom=[v for v in out.verts if not v.link_faces],context='VERTS')
    bmesh.ops.recalc_face_normals(out,faces=list(out.faces))
    out.normal_update()
    return out,len(caps)

def region_bounds(parts):
    pairs = [bounds(p['bm']) for p in parts]
    return (Vector(tuple(min(v[0][i] for v in pairs) for i in range(3))),
            Vector(tuple(max(v[1][i] for v in pairs) for i in range(3))))

def split_region(region, rng, cut_metal, cut_concrete):
    lo, hi = region_bounds(region)
    spans = hi-lo
    # Disfavor paper thin height layers. Jagged oblique cuts produce solid shell chunks.
    axis = max(range(3),key=lambda i:spans[i] * (1.07 if i==2 else 1))
    normal = Vector(tuple(1.0 if i==axis else rng.uniform(-.15,.15) for i in range(3))).normalized()
    point = (lo+hi)*.5
    point[axis] += spans[axis]*rng.uniform(-.13,.13)
    left,right=[],[]
    caps=0
    for part in region:
        bm = part['bm']
        distances = [(v.co-point).dot(normal) for v in bm.verts]
        if max(distances) <= EPS:
            left.append(part)
        elif min(distances) >= -EPS:
            right.append(part)
        else:
            cut_idx = cut_concrete if part['concrete'] else cut_metal
            a,n1 = clip(bm,point,normal,False,cut_idx)
            b,n2 = clip(bm,point,normal,True,cut_idx)
            if a: left.append(dict(part,bm=a))
            if b: right.append(dict(part,bm=b))
            caps += n1+n2
            bm.free()
    return left,right,caps

def make_object(name, parts, mats):
    # One mesh per body; bmesh layers copy through join, including UV/rest/color.
    objs=[]
    for pi,part in enumerate(parts):
        mesh=bpy.data.meshes.new(name+'_surface')
        bm=part['bm']
        bm.to_mesh(mesh)
        for m in mats: mesh.materials.append(m)
        normals=mesh.attributes.get('_source_normal')
        if normals:
            custom=[]
            for p in mesh.polygons:
                for li in p.loop_indices:
                    n=Vector(normals.data[li].vector)
                    custom.append(n.normalized() if n.length>.1 and p.use_smooth else p.normal)
            try: mesh.normals_split_custom_set(custom)
            except Exception: pass
            mesh.attributes.remove(normals)
        obj=bpy.data.objects.new(name+('_'+str(pi) if pi else ''),mesh)
        bpy.context.collection.objects.link(obj)
        objs.append(obj)
        bm.free()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1: bpy.ops.object.join()
    obj=objs[0];obj.name=name
    bpy.context.view_layer.update()
    pts=[v.co for v in obj.data.vertices]
    center=sum(pts,Vector())/max(1,len(pts))
    for v in obj.data.vertices: v.co-=center
    obj.location=center
    obj.data.update()
    # Attributes added by clipping already interpolate coordinates; restore exact rest if missing.
    attr=obj.data.attributes.get('_REST_POSITION')
    if attr is None:
        attr=obj.data.attributes.new('_REST_POSITION','FLOAT_VECTOR','POINT')
        attr.data.foreach_set('vector',[q for v in obj.data.vertices for q in CI.to_3x3()@(v.co+center)])
    return obj

def rigid(obj, active=True, density=1600):
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.rigidbody.object_add()
    rb=obj.rigid_body
    rb.type='ACTIVE' if active else 'PASSIVE'
    rb.collision_shape='CONVEX_HULL' if active else 'MESH'
    rb.use_margin=True
    rb.collision_margin=.001
    rb.friction=.82
    rb.restitution=.02
    rb.linear_damping=.28
    rb.angular_damping=.32
    rb.use_deactivation=True
    rb.deactivate_linear_velocity=.055
    rb.deactivate_angular_velocity=.065
    bm=bmesh.new();bm.from_mesh(obj.data)
    try: volume=abs(bm.calc_volume(signed=True))
    except Exception: volume=0
    bm.free()
    rb.mass=max(800,min(8000,density*max(volume,.008)))
    obj.select_set(False)
    return rb

def collision_proxy(obj):
    """Clean slightly inset hull: fracture gaps prevent coplanar Bullet contact impulses."""
    bm=bmesh.new();bm.from_mesh(obj.data)
    bmesh.ops.delete(bm,geom=list(bm.faces),context='FACES_ONLY')
    bmesh.ops.convex_hull(bm,input=list(bm.verts),use_existing_faces=False)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    for v in bm.verts: v.co*=.985
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    mesh=bpy.data.meshes.new(obj.name+'_collision')
    bm.to_mesh(mesh);bm.free()
    obj.data=mesh

def export_glb(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    options=dict(filepath=str(path),export_format='GLB',use_selection=True,
        export_animations=False,export_yup=True,export_normals=True,
        export_texcoords=True,export_materials='EXPORT',export_attributes=True,
        export_extras=True)
    bpy.ops.export_scene.gltf(**options)
    normalize_vertex_colors(path)

def to_yup_transform(matrix):
    m=CI@matrix@C
    p,q,_=m.decompose()
    return [*p,q.x,q.y,q.z,q.w]

def bake(kind, input_path, outdir, frames=271, fps=30, breach_speed=2.8):
    began=time.time()
    max_frames=frames+360 if kind=='hq' else frames
    breach_speed*=1.5 if kind=='hq' else 1.0
    rng=random.Random(SEEDS.get(kind,1733))
    spec=json.loads(input_path.read_text(encoding='utf-8-sig'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene
    sc.render.fps=fps;sc.frame_start=1;sc.frame_end=max_frames
    sc.gravity=(0,0,-9.81)
    mats=[source_material(s) for s in spec['materials']]
    cut_metal=len(mats)
    mats.append(source_material({'name':'Fracture Interior Metal','color':[.105,.098,.087],'metalness':.62,'roughness':.84}))
    cut_concrete=len(mats)
    mats.append(source_material({'name':'Fracture Interior Concrete','color':[.22,.205,.178],'metalness':0,'roughness':1}))
    active,static=[],[]
    for n,src in enumerate(spec['meshes']):
        ps=src.get('positions',src.get('position',[]))
        if len(ps)<9: continue
        mi=src.get('material',src.get('materialIndex',0))
        matname=mats[mi].name.lower()
        name=src.get('name','mesh_'+str(n))
        if src.get('noShadow') or src.get('hidden'): continue
        bm=source_bmesh(src,mats)
        if bm.faces: architectural_skin(bm,src,mats)
        if not bm.faces: bm.free();continue
        lo,hi=bounds(bm)
        if hi.z <= 0:
            bm.free();continue
        if lo.z < 0:
            clipped,_=clip(bm,Vector((0,0,0)),Vector((0,0,1)),True,cut_metal)
            bm.free();bm=clipped
            if bm is None: continue
            lo,hi=bounds(bm)
        concrete=any(s in matname for s in ('concrete','foundation','asphalt'))
        p={'bm':bm,'name':name,'concrete':concrete,'mat':mi}
        # Only actual ground slabs are permanent; elevated floors and walls fracture.
        foundation_height=.95 if kind=='hq' else .48
        if kind=='hq' and lo.z < foundation_height < hi.z:
            # Footings embedded in the folded deck belong to its static foundation.
            # Split at the contact plane; a convex active hull must not enclose
            # permanent slab triangles, which would launch it on the first step.
            point=Vector((0,0,foundation_height));normal=Vector((0,0,1))
            material=cut_concrete if concrete else cut_metal
            bottom,_=clip(bm,point,normal,False,material)
            top,_=clip(bm,point,normal,True,material)
            bm.free()
            if bottom: static.append(dict(p,bm=bottom))
            if top: active.append(dict(p,bm=top))
        else:
            (static if hi.z<foundation_height and (kind=='hq' or lo.z<.22) else active).append(p)
    assert active,'No active completed geometry'
    lo,hi=region_bounds(active)
    regions=[active];caps=0
    target=BUDGET.get(kind,64)
    while len(regions)<target:
        def score(parts):
            a,b=region_bounds(parts);d=b-a
            return max(d.x,.08)*max(d.y,.08)*max(d.z,.15)
        ix=max(range(len(regions)),key=lambda i:score(regions[i]))
        region=regions.pop(ix)
        left,right,count=split_region(region,rng,cut_metal,cut_concrete)
        caps+=count
        if not left or not right:
            regions.append(left or right)
            break
        regions.extend((left,right))
    log(kind,'fractured',len(regions),'bodies, capped',caps,'surfaces')
    bodies=[make_object('piece_%03d'%i,parts,mats) for i,parts in enumerate(regions)]
    statics=[make_object('foundation_static',static,mats)] if static else []
    for o in statics:
        rb=rigid(o,False)
        # HQ footings are split at the common deck plane: its convex contact
        # envelope is now disjoint from every dynamic hull and avoids expensive
        # contacts against buried foundation triangle soup.
        rb.collision_shape='CONVEX_HULL' if kind=='hq' else 'MESH'
    bpy.ops.mesh.primitive_cube_add(size=2,location=(0,0,-.30))
    ground=bpy.context.object;ground.name='_collision_ground';ground.scale=(90,90,.30)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    rigid(ground,False)
    records=[]
    render_meshes=[o.data for o in bodies]
    for o in bodies: collision_proxy(o)
    for i,o in enumerate(bodies):
        rb=rigid(o)
        pos=o.location.copy()
        relative=(pos.z-lo.z)/max(hi.z-lo.z,.1)
        release=8
        rb.kinematic=True;rb.keyframe_insert(data_path='kinematic',frame=1)
        rb.keyframe_insert(data_path='kinematic',frame=release-1)
        rb.kinematic=False;rb.keyframe_insert(data_path='kinematic',frame=release)
        o.rotation_mode='QUATERNION'
        o.keyframe_insert(data_path='location',frame=1)
        o.keyframe_insert(data_path='rotation_quaternion',frame=1)
        o.keyframe_insert(data_path='location',frame=release-2)
        o.keyframe_insert(data_path='rotation_quaternion',frame=release-2)
        # Local support failure starts motion, then Bullet exclusively owns transforms.
        direction=Vector((pos.x,pos.y,0))
        if direction.length<.2: direction=Vector((rng.uniform(-1,1),rng.uniform(-1,1),0))
        direction.normalize()
        o.location=pos+direction*((breach_speed/fps) if relative<.57 else 0.0)
        axis=Vector((direction.y,-direction.x,0))
        from mathutils import Quaternion
        o.rotation_quaternion=Quaternion(axis,0.0)
        o.keyframe_insert(data_path='location',frame=release-1)
        o.keyframe_insert(data_path='rotation_quaternion',frame=release-1)
        action=o.animation_data.action
        try: curves=action.fcurves
        except AttributeError: curves=action.layers[0].strips[0].channelbag(o.animation_data.action_slot).fcurves
        for curve in curves:
            if curve.data_path in ('location','rotation_quaternion'):
                for key in curve.keyframe_points: key.interpolation='LINEAR'
        records.append({'name':o.name,'mass':round(rb.mass,3),'releaseFrame':release-1,
                        'initialPosition':list(CI.to_3x3()@pos),'vertexCount':len(render_meshes[i].vertices),
                        'radius':max(v.co.length for v in render_meshes[i].vertices)})
        world=sc.rigidbody_world
    world.substeps_per_frame=24;world.solver_iterations=80;world.use_split_impulse=True
    world.point_cache.frame_start=1;world.point_cache.frame_end=max_frames
    outdir.mkdir(parents=True,exist_ok=True)
    world.enabled=False;sc.frame_set(0);world.enabled=True
    sc.frame_set(1);bpy.context.view_layer.update()
    intact_matrices=[o.matrix_world.copy() for o in bodies+statics]
    poses=array.array('f');history=[];bounds_history=[]
    locals_by_body=[[v.co.copy() for v in mesh.vertices] for mesh in render_meshes]
    # Evaluate every frame in order: jumping to the final frame skips Bullet simulation.
    for frame in range(1,max_frames+1):
        sc.frame_set(frame)
        deps=bpy.context.evaluated_depsgraph_get()
        transforms=[o.evaluated_get(deps).matrix_world.copy() for o in bodies]
        frameposes=[to_yup_transform(m) for m in transforms]
        history.append(frameposes)
        poses.extend(x for a in frameposes for x in a)
        if frame%30==0 or frame in (1,frames):
            log(kind,'frame',frame,'/',frames)
        # Full vertex checks only every third frame; envelopes and contacts use actual mesh.
        if frame%3==1 or frame==frames:
            pts=[m@v for m,verts in zip(transforms,locals_by_body) for v in verts]
            bounds_history.append((frame,min(p.z for p in pts),max(p.z for p in pts),
                                   max(math.hypot(p.x,p.y) for p in pts)))
        if kind=='hq' and frame>=frames and (frame-frames)%30==0:
            speeds=[(Vector(a[:3])-Vector(b[:3])).length/(15/fps)
                    for a,b in zip(history[-1],history[-16])]
            turns=[2*math.acos(min(1,abs(sum(x*y for x,y in zip(a[3:],b[3:])))))/(15/fps)
                   for a,b in zip(history[-1],history[-16])]
            if max(speeds)<.10 and max(turns)<.12: break
    frames=len(history)
    with open(outdir/(kind+'.motion.bin'),'wb') as f: poses.tofile(f)
    for o,mesh in zip(bodies,render_meshes): o.data=mesh
    for o,m in zip(bodies+statics,intact_matrices):
        bpy.context.view_layer.objects.active=o
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True)
        bpy.ops.rigidbody.object_remove()
        o.animation_data_clear();o.matrix_world=m
    export_glb(outdir/(kind+'.glb'),bodies+statics)
    last=history[-1];prev=history[-16]
    settled_speeds=[(Vector(a[:3])-Vector(b[:3])).length/(15/fps) for a,b in zip(last,prev)]
    falls=[records[i]['initialPosition'][1]-last[i][1] for i in range(len(bodies))]
    qa={'engine':'Blender '+bpy.app.version_string+' / Bullet rigid body',
        'realPhysics':True,'gravity':[0,-9.81,0],'substepsPerFrame':24,'solverIterations':80,'collisionProxyInset':.015,
        'restitution':.02,'friction':.82,'fractureCutFaces':caps,'blastInitialization':'bounded horizontal velocity over one frame then dynamic Bullet',
        'blastSpeedMetresPerSecond':breach_speed,'blastDurationSeconds':1/fps, 'hollowArchitecturalShells':True,
        'groundPenetrationMetres':round(max(0,-min(v[1] for v in bounds_history)),5),
        'maxHeightMetres':round(max(v[2] for v in bounds_history),4),
        'initialHeightMetres':round(hi.z,4),
        'finalHeightMetres':round(bounds_history[-1][2],4),
        'settledBodyFraction':round(sum(v<.10 for v in settled_speeds)/len(bodies),4),
        'finalMaxLinearSpeed':round(max(settled_speeds),5),
        'bodiesFallenOverHalfMetre':sum(v>.5 for v in falls),
        'meanVerticalDropMetres':round(sum(falls)/len(falls),4),
        'bakeWallSeconds':round(time.time()-began,2)}
    result={'version':1,'kind':kind,'axes':'Y_UP','units':'metres','fps':fps,
        'frames':frames,'duration':(frames-1)/fps,'pieceCount':len(bodies),
        'geometry':kind+'.glb','motion':kind+'.motion.bin',
        'layout':'frame-major Float32 little-endian; piece order; x y z qx qy qz qw',
        'restAttribute':'_rest_position','staticNodes':[o.name for o in statics],
        'pieces':records,'diagnostics':qa}
    (outdir/(kind+'.json')).write_text(json.dumps(result,indent=2),encoding='utf-8')
    log(kind,'DONE',json.dumps(qa))
    return result

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--kind',required=True)
    ap.add_argument('--input',default=None)
    ap.add_argument('--input-dir',default=str(ROOT/'test-results/destruction-source'))
    ap.add_argument('--out-dir',default=str(ROOT/'client/asset/destruction'))
    ap.add_argument('--frames',type=int,default=None)
    ap.add_argument('--speed',type=float,default=2.8)
    args=ap.parse_args(sys.argv[sys.argv.index('--')+1:])
    kinds=list(SEEDS) if args.kind=='all' else args.kind.split(',')
    for kind in kinds:
        inp=Path(args.input) if args.input else Path(args.input_dir)/(kind+'.json')
        frames=args.frames or (541 if kind in ('hq','refinery') else 361 if kind in ('factory','power') else 271)
        bake(kind,inp,Path(args.out_dir),frames,breach_speed=args.speed)

if __name__=='__main__':
    main()
