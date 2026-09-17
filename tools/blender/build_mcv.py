"""Project Outrage MCV and deployable construction yard. Blender 5.1; meters, +Z up, -Y forward.
Run: blender --background --factory-startup --python build_mcv.py -- OUTPUT
Rigid articulated reconstruction from the supplied MCV and construction yard references.
"""
import bpy, math, json, sys, os
from mathutils import Vector, Matrix
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from industrial_palette import SILVER, FRAME, RECESS, COMPOSITE, TRIM, DECK

OUT = Path(sys.argv[sys.argv.index('--') + 1])
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.fps = 30
parts = {}

def material(name, color, metal=0.0, rough=.45):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    return m

armor = material('Armor | silver', (.38,.38,.38), .45,.52)
edge = material('Armor | machined edges', FRAME, .68,.32)
panel = material('Armor | recessed panels', RECESS, .55,.40)
rubber = material('Tracks | charcoal rubber', (.018,.023,.025), .12,.62)
steel = material('Tracks | dark steel', (.075,.085,.083), .68,.43)
team = material('TeamColor | orchid', (.95,.25,.025), .25,.34)
teamdark = material('TeamColor | recessed orchid', (.45,.07,.008), .25,.43)
black = material('Recess | near black', (.007,.01,.011), .12,.64)
lens = material('Lamp | orchid glass', (.65,.07,.46), .22,.2)
lp = lens.node_tree.nodes.get('Principled BSDF')
lp.inputs['Emission Color'].default_value = (.35,.01,.18,1)
lp.inputs['Emission Strength'].default_value = .3

def tag(obj, name, mat, group):
    obj.name = name
    if mat: obj.data.materials.append(mat)
    if group: parts.setdefault(group, []).append(obj)
    return obj

def bevel(obj, width=.035, seg=1):
    if width and width >= .02:
        b=obj.modifiers.new('Machined bevels','BEVEL'); b.width=width; b.segments=seg
        b.affect='EDGES'; b.harden_normals=True
        n=obj.modifiers.new('Face weighted normals','WEIGHTED_NORMAL'); n.keep_sharp=True; n.weight=50
    return obj

def box(name, loc, scale, mat=armor, group='Hull', rad=.03, rotation=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o=bpy.context.object; o.dimensions=scale
    if rotation: o.rotation_euler=rotation
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return bevel(tag(o,name,mat,group),rad)

def cylinder(name, loc, radius, depth, mat=armor, group='Hull', axis='Z', vertices=24, rad=.015):
    rot={'X':(0,math.pi/2,0),'Y':(math.pi/2,0,0),'Z':(0,0,0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=loc,rotation=rot)
    o=bpy.context.object
    for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
    return bevel(tag(o,name,mat,group),rad)

def mesh(name, verts, faces, mat, group, rad=0):
    data=bpy.data.meshes.new(name); data.from_pydata(verts,[],faces); data.update()
    o=bpy.data.objects.new(name,data); scene.collection.objects.link(o)
    return bevel(tag(o,name,mat,group),rad)

def rect_ring(wx, front, rear, cut, z):
    return [(-wx+cut,front,z),(wx-cut,front,z),(wx,front+cut,z),(wx,rear-cut,z),
            (wx-cut,rear,z),(-wx+cut,rear,z),(-wx,rear-cut,z),(-wx,front+cut,z)]

def loft(name,rings,mat,group,rad=.035):
    n=len(rings[0]); verts=[v for ring in rings for v in ring]
    faces=[tuple(reversed(range(n))),tuple(range((len(rings)-1)*n,len(rings)*n))]
    for layer in range(len(rings)-1):
        for j in range(n): faces.append((layer*n+j,layer*n+(j+1)%n,(layer+1)*n+(j+1)%n,(layer+1)*n+j))
    return mesh(name,verts,faces,mat,group,rad)


import numpy as np
concrete=material('Composite | blue graphite',COMPOSITE,.46,.42)
trim=material('Trim | titanium ceramic',TRIM,.5,.34)
roofmat=material('Foundation | concrete deck',(.22,.22,.215),.06,.90)
dirt=material('Foundation | protected composite',(.075,.1,.13),.2,.65)
yellow=material('Safety | amber',(.63,.40,.045),.12,.55)
light=material('Interior | lamps',(.65,.78,.77),.1,.3)
team.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.46,.025,.32,1)
team.diffuse_color=(.46,.025,.32,1)
# Packed raster albedo survives glTF export; no Blender-only procedural shader.
def weather(mat,seed):
 rng=np.random.default_rng(seed); n=256
 yy,xx=np.mgrid[0:n,0:n]/n
 noise=np.zeros((n,n))
 # Isotropic filtered noise avoids the artificial crosshatch of sine products.
 fy=np.fft.fftfreq(n)[:,None];fx=np.fft.fftfreq(n)[None,:]
 for scale,amp in [(18,.015),(7,.008),(2,.005)]:
  field=np.fft.ifft2(np.fft.fft2(rng.standard_normal((n,n)))*np.exp(-(fx*fx+fy*fy)*scale*scale*20)).real
  noise+=field/(field.std()+1e-6)*amp
 noise+=rng.uniform(-.004,.004,(n,n))
 base=np.array(mat.diffuse_color[:3]);rgba=np.ones((n,n,4),dtype=np.float32)
 rgba[:,:,:3]=np.clip(base[None,None,:]*(.88+noise[:,:,None]*2),0,1)
 # Store sRGB pixels: glTF color maps are decoded as sRGB by the game renderer.
 rgba[:,:,:3]=np.where(rgba[:,:,:3]<=.0031308,12.92*rgba[:,:,:3],1.055*np.power(rgba[:,:,:3],1/2.4)-.055)
 im=bpy.data.images.new(mat.name+' albedo',width=n,height=n)
 im.colorspace_settings.name='sRGB';im.pixels.foreach_set(rgba.ravel());im.pack()
 tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=im
 mat.node_tree.links.new(tex.outputs['Color'],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
for i,m in enumerate([armor,edge,panel,concrete,trim,roofmat,dirt]):weather(m,71+i)
# A rigid mechanical rig. Geometry is authored in LOCAL coordinates of its joint.
# Hidden nested cassettes intentionally overlap internally; there is no sprite
# disassembly, visibility switching, object scaling or endpoint model replacement.
glass=material('Cab | smoked glass',(.018,.032,.052),.48,.2)
lamps=material('Headlights | ivory',(.75,.73,.55),.2,.3)
rig={}; nodes={}
def joint(name,parent='Hull',closed=(0,0,0),opened=None,rotation=(0,0,0),turn=None,start=0,end=90):
    if opened is None: opened=closed
    if turn is None: turn=rotation
    rig[name]=dict(parent=parent,closed=closed,opened=opened,rotation=rotation,turn=turn,start=start,end=end)
    o=bpy.data.objects.new(name,None);scene.collection.objects.link(o);nodes[name]=o
    if parent:o.parent=nodes[parent]
    return o
joint('Hull',None)
def beam(name,a,b,r,mat,group):
    a,b=Vector(a),Vector(b);o=cylinder(name,(a+b)/2,r,(b-a).length,mat,group,vertices=8,rad=0)
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler();return o

def hollow(name,r,inside,h,mat,group,n=16):
    verts=[]
    for z,rr in [(0,r),(h,r),(0,inside),(h,inside)]:
        verts.extend((rr*math.cos(i*math.tau/n),rr*math.sin(i*math.tau/n),z) for i in range(n))
    faces=[]
    for i in range(n):
        j=(i+1)%n
        faces.extend([(i,j,n+j,n+i),(2*n+j,2*n+i,3*n+i,3*n+j),(i,2*n+i,2*n+j,j),(n+i,n+j,3*n+j,3*n+i)])
    return mesh(name,verts,faces,mat,group,.02)

def fan(x,y,z,r,group,axis='Z'):
    cylinder('Cooling fan bezel',(x,y,z),r,.14,edge,group,axis,24,0)
    ofs=Vector((0,0,.085) if axis=='Z' else (0,-.085,0))
    pos=Vector((x,y,z))+ofs
    cylinder('Cooling fan dark well',pos,r*.84,.04,black,group,axis,24,0)
    for i in range(5):
        a=i*math.tau/5
        if axis=='Z':
            box('Fan blade',(x+math.cos(a)*r*.35,y+math.sin(a)*r*.35,z+.13),(r*.72,.12,.035),steel,group,0,rotation=(0,0,a+.2))
        else:
            box('Vent slat',(x,y-.13,z+(i-2)*r*.27),(r*1.5,.06,.05),steel,group,0)
    cylinder('Fan bearing',pos+ofs,r*.14,.09,edge,group,axis,12,0)

def panel_details(x,y,z,w,h,group,front=False):
    # Raised edging and recessed service covers remain on their parent panel.
    if front:
        box('Recessed equipment cover',(x,y-.018,z),(w,.06,h),panel,group,.035)
        for side in (-1,1):box('Cover frame',(x+side*w*.49,y-.064,z),(.045,.035,h),edge,group,0)
        for row in (-.3,0,.3):box('Cooling slot',(x,y-.073,z+row*h),(w*.72,.03,.05),black,group,0)
    else:
        box('Service deck inset',(x,y,z),(w,h,.018),roofmat,group,.02)
        for side in (-1,1):box('Deck seam',(x+side*w*.49,y,z+.029),(.035,h,.018),steel,group,0)

# CLOSED VEHICLE: uninterrupted armored cab, capsule load and four axles.
joint('Chassis',closed=(0,0,.81),opened=(0,0,.07),start=11,end=31)
box('Ladder chassis',(0,0,0),(2.90,8.38,.44),steel,'Chassis',.08)
box('Running floor',(0,0,.28),(3.12,8.16,.12),panel,'Chassis',.025)
for s in (-1,1):
    for j,y in enumerate((-3.10,-1.56,1.52,3.05)):
        name=f'Wheel_{"L" if s<0 else "R"}_{j}'
        joint(name,closed=(s*1.49,y,.68),opened=(s*1.05,y,.40),start=12,end=35)
        cylinder('Tire',(0,0,0),.65,.46,rubber,name,'X',28,.025)
        cylinder('Rim',(s*.245,0,0),.39,.065,edge,name,'X',24,0)
        cylinder('Faction hub',(s*.288,0,0),.27,.055,edge,name,'X',20,0)
        cylinder('Wheel bearing',(s*.33,0,0),.11,.07,steel,name,'X',12,0)
        for k in range(6):
            a=k*math.tau/6;cylinder('Lug',(s*.325,math.sin(a)*.19,math.cos(a)*.19),.025,.045,edge,name,'X',6,0)
        for k in range(20):
            a=k*math.tau/20;box('Tire tread',(0,.63*math.sin(a),.63*math.cos(a)),(.46,.12,.04),rubber,name,0,rotation=(-a,0,0))
joint('Cab',closed=(0,-2.1,1.25),opened=(0,-3.0,.34),turn=(math.pi/2,0,0),start=3,end=33)
loft('Cab armored body',[rect_ring(1.53,-2.14,.02,.20,.04),rect_ring(1.39,-1.92,-.04,.27,1.40),rect_ring(1.28,-1.73,-.16,.30,1.53)],team,'Cab',.075)
box('Cab steel belt',(0,-1.05,.15),(3.13,2.37,.35),panel,'Cab',.09)
box('Windshield',(0,-1.98,.97),(2.50,.05,.62),glass,'Cab',.05,rotation=(math.radians(-9),0,0))
box('Cab bumper',(0,-2.31,-.22),(3.25,.26,.24),edge,'Cab',.07)
box('Radiator recess',(0,-2.235,.20),(1.55,.045,.38),black,'Cab',.02)
for z in (.05,.16,.27,.38):box('Grille bar',(0,-2.27,z),(1.43,.045,.035),edge,'Cab',0)
for s in (-1,1):
    box('Side window',(s*1.415,-.90,.97),(.045,1.18,.58),glass,'Cab',.05)
    box('Door handle',(s*1.54,-.46,.61),(.06,.28,.06),edge,'Cab',.01)
    box('Headlight',(s*1.19,-2.24,.24),(.36,.06,.24),lamps,'Cab',.03)
    beam('Mirror arm',(s*1.40,-1.50,1.13),(s*1.76,-1.43,1.1),.025,steel,'Cab')
    box('Mirror',(s*1.76,-1.43,1.1),(.1,.22,.28),steel,'Cab',.03)
    cylinder('Exhaust',(s*1.23,.12,.78),.085,1.9,steel,'Cab',vertices=12,rad=0)
    box('Wheel arch',(s*1.46,-1.02,-.23),(.45,2.50,.22),armor,'Cab',.06)
joint('Engine',closed=(0,-1.0,1.55),opened=(0,-1.0,.76),start=15,end=32)
box('Engine cassette',(0,0,0),(2.92,1.12,1.02),armor,'Engine',.09)
for s in (-1,1):
    box('Power pack inset',(s*1.475,0,0),(.045,.80,.62),black,'Engine',.02)
    for k in range(4):box('Power pack louvre',(s*1.50,0,(k-1.5)*.15),(.06,.74,.035),edge,'Engine',0)
# The foundation uses low-contrast graphite throughout: seams remain mechanical
# joints without outlining every floor cassette as a bright white grid.
# Six overlapping floor leaves slide along permanent telescopic chassis rails.
# Narrow plates are genuinely narrow when packed; none changes scale.
for s in (-1,1):
    parent='Hull'
    for k in range(3):
        n=f'Deck_{s}_{k}'
        joint(n,parent,closed=(s*(.06 if k else .10),0,.11 if k else .44),opened=(s*(1.78 if k else 2.22),0,-.04 if k else .29),start=3+k*3,end=28+k*4)
        box('Nested armored floor',(0,0,0),(2.32,8.18,.13),roofmat,n,.025)
        for y in (-3.48,3.48):box('Sliding box rail',(-s*.35,y,-.13),(2.6,.26,.22),steel,n,.025)
        for y in (-2.6,0,2.6):panel_details(0,y,.08,1.93,2.22,n)
        for y in (-3.75,3.75):
            for x in (-.82,.82):cylinder('Floor tie down',(x,y,.10),.07,.04,edge,n,vertices=8,rad=0)
        parent=n
    # Front and rear extensions stay nested under each side's last floor leaf.
    for stage in range(3):
      for sy in (-1,1):
        n=f'Apron_{s}_{stage}_{sy}'
        joint(n,f'Deck_{s}_{stage}',closed=(0,sy*1.62,-.08),opened=(0,sy*5.425,-.08),start=17,end=43)
        box('Apron cassette',(0,0,0),(2.32,3.0,.13),roofmat,n,.025)
        for x in (-.85,.85):box('Apron guide',(x,-sy*1.55,-.1),(.16,3.4,.16),steel,n,.01)
        for i in (-.65,.65):panel_details(0,i,.08,1.95,1.15,n)
    # Four front/rear stabilizers are attached to the outer deck; they do not fly.
    for sy in (-1,1):
        n=f'Jack_{s}_{sy}'
        joint(n,parent,closed=(s*.85,sy*3.6,.24),opened=(s*.85,sy*3.6,.01),start=15,end=32)
        cylinder('Hydraulic foot',(0,0,0),.37,.14,steel,n,vertices=12,rad=.02)
        cylinder('Chrome jack',(0,0,.26),.095,.50,edge,n,vertices=12,rad=0)
        cylinder('Jack housing',(0,0,.48),.17,.35,armor,n,vertices=12,rad=.015)

joint('CoreDeck',closed=(0,0,.44),opened=(0,0,.25),start=4,end=30)
box('Central ground slab',(0,0,0),(2.72,8.20,.24),roofmat,'CoreDeck',.035)
for sy in (-1,1):
    n=f'CenterApron_{sy}'
    joint(n,closed=(0,sy*1.65,.45),opened=(0,sy*5.425,.24),start=10,end=40)
    box('Central apron slab',(0,0,0),(2.72,3.0,.16),roofmat,n,.025)
from types import SimpleNamespace
from yard_vault import build_yard,connect_roof_hinges
helpers=SimpleNamespace(joint=joint,box=box,cylinder=cylinder,beam=beam,mesh=mesh,fan=fan,loft=loft,
    rect_ring=rect_ring,material=material,weather=weather,rig=rig,nodes=nodes,parts=parts,
    remove_object=lambda obj:bpy.data.objects.remove(obj,do_unlink=True),
    materials=SimpleNamespace(armor=armor,edge=edge,panel=panel,steel=steel,black=black,team=team,yellow=yellow,light=light))
facilities=build_yard(helpers)
connect_roof_hinges(helpers)
from yard_work import build_work_equipment,work_pose
work_facilities=build_work_equipment(helpers)
from yard_refit import refit_yard
facilities.update(refit_yard(helpers))
from yard_motion import fraction
for d in rig.values():d['motion']='glide'
# Bake each joint as a rigid transform. No animated scale or mesh visibility.
for group,objs in list(parts.items()):
    for o in objs:
        uv=o.data.uv_layers.active or o.data.uv_layers.new(name='UVMap')
        for poly in o.data.polygons:
            axes=[a for a in range(3) if a!=max(range(3),key=lambda a:abs(poly.normal[a]))]
            for li in poly.loop_indices:
                v=o.data.vertices[o.data.loops[li].vertex_index].co+o.location
                uv.data[li].uv=(v[axes[0]]*.28,v[axes[1]]*.28)
        bpy.context.view_layer.objects.active=o
        for mod in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.join();o=bpy.context.object
    o.parent=nodes[group]  # keep local geometry, do not preserve world pose
    o.name=group+'_geometry'
for name,d in rig.items():
    o=nodes[name]
    for f in range(91):
        t=max(0,min(1,(f-d['start'])/max(1,d['end']-d['start'])));t=fraction(t,d['motion'])
        o.location=Vector(d['closed']).lerp(Vector(d['opened']),t)
        o.rotation_euler=tuple(a+(b-a)*t for a,b in zip(d['rotation'],d['turn']))
        if name!='Hull':
            o.keyframe_insert(data_path='location',frame=f);o.keyframe_insert(data_path='rotation_euler',frame=f)
    if name!='Hull':
        a=o.animation_data.action;a.name='Deploy_'+name;o.animation_data.action=None
        tr=o.animation_data.nla_tracks.new();tr.name='Deploy';tr.strips.new('Deploy',0,a)
# Full-pose Work tracks make switching from/to Deploy deterministic; no
# renderer-driven mutation, scale animation or endpoint replacement is needed.
work_poses=[work_pose(f,rig) for f in range(97)]
for name,d in rig.items():
    if name=='Hull':continue
    o=nodes[name]
    for f in range(97):
        override=work_poses[f].get(name,{})
        o.location=override.get('location',d['opened'])
        o.rotation_euler=override.get('rotation',d['turn'])
        o.keyframe_insert(data_path='location',frame=f)
        o.keyframe_insert(data_path='rotation_euler',frame=f)
    a=o.animation_data.action;a.name='Work_'+name;o.animation_data.action=None
    tr=o.animation_data.nla_tracks.new();tr.name='Work';tr.strips.new('Work',0,a)
scene.frame_start=0;scene.frame_end=96;scene.frame_set(0)
bpy.ops.object.select_all(action='SELECT');bpy.context.view_layer.objects.active=nodes['Hull']
bpy.ops.export_scene.gltf(filepath=str(OUT/'mcv.glb'),export_format='GLB',use_selection=True,export_yup=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_apply=True)
from yard_clip_contract import normalize_yard_clips
normalize_yard_clips(OUT/'mcv.glb')
(OUT/'contract.json').write_text(json.dumps({'revision':10,'motion':'connected wall and roof hinges with overlapping eased mechanical phases','workClip':'Work','workSeconds':3.2,'workFacilities':work_facilities,'facilities':facilities,'plinthHeightMetres':.40,'design':'asymmetric ground-level barrel hall, lattice crane and open rail apron','clip':'Deploy','authoringSeconds':3,'runtimeSeconds':.8,'worldUnitsPerMetre':20,'modelScale':1.98,'mobileScale':.976,'packedRearMetres':5,'footprint':[5,5],'groundBoundsMetres':[-6.94,-6.925,6.94,6.925],'heading':'+Z','up':'+Y','constantScale':True,'settledYard':'cached exact Deploy endpoint','rig':rig,'assembly':'completed architecture authored first; reverse nested roof petals, wall leaves, mast and ground cassettes'},indent=2))
if '--asset-only' in sys.argv:raise SystemExit(0)
# The editable .blend opens on Deploy. Export above includes both named NLA
# clips; muting Work here only selects the authoring/review view.
for o in nodes.values():
    if o.animation_data:
        for tr in o.animation_data.nla_tracks:tr.mute=tr.name=='Work'
scene.frame_end=90;scene.frame_set(0)
def aim(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
for name,loc,power,size in [('Key',(-8,-12,23),5500,12),('Fill',(12,-3,17),1800,10),('Rim',(0,10,20),2200,10)]:
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,3))
d=bpy.data.cameras.new('Review');cam=bpy.data.objects.new('Review',d);scene.collection.objects.link(cam);cam.location=(25,-25,23.3);aim(cam,(0,0,3));d.type='ORTHO';d.ortho_scale=24;scene.camera=cam
scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=True
scene.render.resolution_x=900;scene.render.resolution_y=900;scene.render.resolution_percentage=100;scene.world.color=(.25,.25,.25);scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'mcv.blend'))
if '--review' in sys.argv:
    for f in (0,15,30,45,60,75,90):
        scene.frame_set(f);scene.render.filepath=str(OUT/f'mechanical-{f:02}.png');bpy.ops.render.render(write_still=True)
    # Inspect the packed vehicle from all playable headings, not only HQ's view.
    scene.frame_set(0);cam.location=(15,-15,13);aim(cam,(0,0,1.4));cam.data.ortho_scale=12
    for heading in range(8):
        nodes['Hull'].rotation_euler.z=heading*math.pi/4
        scene.render.filepath=str(OUT/f'packed-{heading:02}.png');bpy.ops.render.render(write_still=True)
    nodes['Hull'].rotation_euler.z=0

print('MCV_MECHANICAL_COMPLETE',flush=True)
