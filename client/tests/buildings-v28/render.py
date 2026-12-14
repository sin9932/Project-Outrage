"""Developer tool: render the V28 base buildings from their Blender sources.

blender -b --factory-startup --disable-autoexec <source.blend> --python render.py -- \
    <kind> <normal|damaged> <output folder> [normal.blend] [--only name,name] [--limit n]

Camera contract (shared with tank3d.js): orthographic, azimuth 45, elevation 30,
footprint centre at the image centre, 20 world units per metre, two texels per
screen pixel at zoom 1. Each colour frame is saved with the studio view transform
plus a mask of the faction paint; compose.py turns that paint into the magenta
key used by prerender_palette_worker.js. Finished frames are skipped, so an
interrupted bake can simply be started again.
"""
import bpy, json, math, sys, time
import OpenImageIO as oiio
from pathlib import Path
from mathutils import Quaternion, Vector
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
kind, state, out = argv[0], argv[1], Path(argv[2])
normal_blend = next((a for a in argv[3:] if a.endswith('.blend')), None)
only = argv[argv.index('--only') + 1].split(',') if '--only' in argv else None
limit = int(argv[argv.index('--limit') + 1]) if '--limit' in argv else None
out.mkdir(parents=True, exist_ok=True)
damaged = state == 'damaged'

SPAN = dict(power=31, barracks=26, refinery=43, radar=36, factory=52)[kind]
RES = math.ceil(SPAN * 20 / math.sqrt(2) * 2 / 16) * 16
BUILD = 48
S = bpy.context.scene
hull = bpy.data.objects['Hull']
smooth = lambda k: (lambda t: t * t * (3 - 2 * t))(max(0., min(1., k)))

# ------------------------------------------------------------ studio and camera
D = Vector((1, -1, math.sqrt(2 / 3))).normalized()
cam = S.camera
cam.location = D * 90
cam.rotation_euler = (-D).to_track_quat('-Z', 'Y').to_euler()
cam.data.ortho_scale = SPAN
cam.data.clip_end = 300
S.render.resolution_x = S.render.resolution_y = RES
S.render.resolution_percentage = 100
S.render.film_transparent = True
S.render.use_persistent_data = True
S.render.use_sequencer = False
S.render.use_compositing = False
S.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
for device in prefs.devices: device.use = device.type == 'OPTIX'
S.cycles.device = 'GPU'
S.cycles.samples = 96
S.cycles.use_adaptive_sampling = False
S.cycles.use_denoising = True
S.cycles.denoiser = 'OPENIMAGEDENOISE'
S.cycles.denoising_use_gpu = True
S.cycles.denoising_prefilter = 'FAST'
S.cycles.seed = 7
S.cycles.use_animated_seed = False

# Only render the part of the square frame that a pose can reach.
LEFT, BOTTOM, WIDTH, HEIGHT = dict(power=(.24, .36, .52, .56), barracks=(.21, .34, .58, .44), refinery=(.21, .35, .55, .52),
                                   radar=(.28, .39, .46, .50), factory=(.23, .36, .53, .47))[kind]
def frame(whole):
    S.render.use_border = not whole; S.render.use_crop_to_border = False
    S.render.border_min_x, S.render.border_min_y = LEFT, BOTTOM
    S.render.border_max_x, S.render.border_max_y = LEFT + WIDTH, BOTTOM + HEIGHT
frame(False)

# The floor hides everything that is still below ground during assembly.
floor = bpy.data.objects['Contact shadow']
floor.location.z = .018
floor.is_shadow_catcher = False
floor.is_holdout = True

# ------------------------------------------------------------ faction paint
layer = S.view_layers[0]
layer.use_pass_position = True
pass_team = layer.aovs.add(); pass_team.name = 'team'; pass_team.type = 'VALUE'
for m in bpy.data.materials:
    if not m.use_nodes: continue
    nodes, links = m.node_tree.nodes, m.node_tree.links
    if not m.name.startswith('TeamColor'): continue
    aov = nodes.new('ShaderNodeOutputAOV'); aov.aov_name = 'team'; aov.inputs['Value'].default_value = 1
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    socket = shader.inputs['Base Color']
    # Keep the painted wear and value, drop the hue: the key supplies it.
    grey = nodes.new('ShaderNodeHueSaturation'); grey.inputs['Saturation'].default_value = 0
    grey.inputs['Value'].default_value = 1.15
    if socket.links:
        links.new(socket.links[0].from_socket, grey.inputs['Color'])
    else:
        grey.inputs['Color'].default_value = socket.default_value
    links.new(grey.outputs[0], socket)

# ------------------------------------------------------------ parts
def family(ob):
    names = []
    while ob: names.append(ob.name); ob = ob.parent
    return names
effects = [o for o in bpy.data.objects if any(n.startswith(('FX_Plume', 'Rogue', 'Spill_')) for n in family(o))]
arcs = [o for o in bpy.data.objects if any(n.startswith('Discharge') for n in family(o))]
lamps = [o for o in bpy.data.objects if o.type == 'LIGHT' and not o.name.startswith('Softbox')]
softboxes = [o for o in bpy.data.objects if o.type == 'LIGHT' and o.name.startswith('Softbox')]
if damaged:
    # Flames, loose ore and stray arcs are composed in 2D over a still plate.
    for o in effects + arcs: o.hide_render = True
    for o in lamps:
        # Steady fire light: a flicker would repaint the whole building per frame.
        ad = o.data.animation_data
        if ad and ad.action and not o.name.startswith('Firelight'):
            o.hide_render = True
        elif ad and ad.action:
            levels = []
            for f in range(49, 169, 4): S.frame_set(f); levels.append(o.data.energy)
            o.data.animation_data_clear(); o.data.energy = float(np.mean(levels))
emitters = []
for m in bpy.data.materials:
    if m.use_nodes and m.name.startswith(('Lamp', 'Arc |', 'Ore |')):
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED' and n.inputs['Emission Strength'].default_value > 0:
                emitters.append((n.inputs['Emission Strength'], n.inputs['Emission Strength'].default_value, m.name))
def power(on):
    for socket, value, _ in emitters: socket.default_value = value if on else value * .03
    for o in lamps:
        if not o.name.startswith('Firelight'): o.hide_viewport = False; o.hide_render = not on or damaged and o.name not in ('Buried heat', 'Spill light')
    if not damaged:
        for o in arcs: o.hide_render = not on

# ------------------------------------------------------------ construction
def top(root):
    # Highest point of everything that travels with this group.
    S.frame_set(49); bpy.context.view_layer.update()
    h = 0
    for o in [root, *root.children_recursive]:
        if o.type == 'MESH':
            h = max(h, max((o.matrix_world @ Vector(c)).z for c in o.bound_box))
    return h
rest = {}
schedule = {}
roots = [o for o in hull.children if o.type == 'EMPTY']
if kind == 'radar':
    # The radar ships without an assembly clip. Same order as the rest of the set.
    plan = dict(Footing=(0, .62), Airlock=(.22, .86), AzimuthBearing=(.34, .98), DataLink=(.52, 1.2), Rotor=(.66, 1.5))
    for n, (a, b) in plan.items(): schedule[n] = (a, b, top(bpy.data.objects[n]) + .1)
else:
    actions = list(bpy.data.actions)
    if damaged:
        # The wreck keeps the group names of the intact model: reuse its timing.
        with bpy.data.libraries.load(normal_blend) as (src, dst): dst.actions = list(src.actions)
        actions = list(dst.actions)
    for action in actions:
        name = action.name.split('Action')[0]
        if name not in bpy.data.objects or action.frame_range[0] > 1: continue
        curves = [c for layer_ in action.layers for strip in layer_.strips for bag in strip.channelbags for c in bag.fcurves if c.data_path == 'location' and c.array_index == 2]
        if not curves: continue
        low, high = curves[0].evaluate(1), curves[0].evaluate(49)
        if high - low < .05: continue
        moving = [f for f in range(1, 50) if low + 1e-3 < curves[0].evaluate(f) < high - 1e-3]
        # Every part starts fully below ground, also where the clip left a roof edge out.
        depth = max(high - low, top(bpy.data.objects[name]) + .1) if bpy.data.objects[name].parent == hull else high - low
        schedule[name] = ((moving[0] - 2) / 30, moving[-1] / 30, depth)
for o in roots:
    # Wreckage has no authored move: let it follow the finished shell.
    if o.name not in schedule and not o.name.startswith('Spill_') and any(c.type == 'MESH' for c in o.children_recursive):
        schedule[o.name] = (.62, 1.5, top(o) + .1)
S.frame_set(49)
for n in schedule: rest[n] = bpy.data.objects[n].location.copy()
# From here on construct() places the groups; their own clip would undo it.
for n in schedule:
    if n != 'Rotor': bpy.data.objects[n].animation_data_clear(); bpy.data.objects[n].location = rest[n]
print('SCHEDULE', {k: tuple(round(x, 2) for x in v) for k, v in schedule.items()}, flush=True)
light_rest = {o.name: o.data.energy for o in lamps}
def construct(p):
    """p: 0..1 of the 1.6 second assembly."""
    S.frame_set(49)
    for n, (a, b, depth) in schedule.items():
        k = smooth((1.6 * p - a) / (b - a)); o = bpy.data.objects[n]
        o.location = rest[n] - Vector((0, 0, depth * (1 - k)))
        if kind == 'radar' and n == 'Rotor': o.scale = [.3 + .7 * smooth((1.6 * p - .9) / .6)] * 3
    if damaged:
        for o in lamps:
            if o.name.startswith('Firelight'): o.data.energy = light_rest[o.name] * smooth((p - .84) / .16)
    bpy.context.view_layer.update()

# ------------------------------------------------------------ output
sun = bpy.data.objects.new('Key shadow', bpy.data.lights.new('Key shadow', 'SUN'))
S.collection.objects.link(sun); sun.data.energy = 3; sun.data.angle = math.radians(1.2); sun.hide_render = True
# ground_shadows.js projects height h to (+.5h, -.375h) on the ground plane.
sun.rotation_euler = Vector((.5, .375, -1)).to_track_quat('-Z', 'Y').to_euler()
white = bpy.data.materials.new('Shadow ground'); white.use_nodes = True
solid = [o for o in bpy.data.objects if o.type == 'MESH' and o is not floor]
view = S.view_settings.view_transform, S.view_settings.look, S.view_settings.exposure
sky = S.world.node_tree.nodes['Background'].inputs['Strength']; sky_level = sky.default_value
def save(path, multilayer=False):
    fmt = S.render.image_settings
    if hasattr(fmt, 'media_type'): fmt.media_type = 'MULTI_LAYER_IMAGE' if multilayer else 'IMAGE'
    fmt.file_format = 'OPEN_EXR_MULTILAYER' if multilayer else 'PNG'
    fmt.color_mode = 'RGBA'; fmt.color_depth = '16' if multilayer else '8'
    bpy.data.images['Render Result'].save_render(str(path), scene=S)
def channels(path, names):
    source = oiio.ImageInput.open(str(path)); have = source.spec().channelnames
    data = source.read_image('float'); source.close()
    return np.stack([data[..., next(i for i, h in enumerate(have) if h.endswith(n))] for n in names], -1)
def color(path, positions=False):
    bpy.ops.render.render()
    raw = path.with_suffix('.exr'); save(raw, True)
    mask = np.round(np.clip(channels(raw, ['team.X']), 0, 1) * 255).astype('uint8')
    writer = oiio.ImageOutput.create(f'{path}-team.png'); writer.open(f'{path}-team.png', oiio.ImageSpec(RES, RES, 1, 'uint8'))
    writer.write_image(mask); writer.close()
    # Where the open factory stands, so a departing vehicle can be hidden behind it.
    if positions: np.save(f'{path}-position.npy', channels(raw, ['Position.X', 'Position.Y', 'Position.Z']).astype('float32'))
    raw.unlink(); save(path.with_suffix('.png'))
def shadow(path):
    hidden = {o: o.hide_render for o in lamps + softboxes}
    for o in hidden: o.hide_render = True
    was = {o: o.visible_camera for o in solid}
    for o in solid: o.visible_camera = False
    sun.hide_render = False; sky.default_value = 0
    floor.is_holdout = False; mats = list(floor.data.materials); floor.data.materials.clear(); floor.data.materials.append(white)
    S.view_settings.view_transform, S.view_settings.look, S.view_settings.exposure = 'Raw', 'None', 0
    samples = S.cycles.samples; S.cycles.samples = 24; S.cycles.use_denoising = False; bounces = S.cycles.max_bounces; S.cycles.max_bounces = 0
    S.render.resolution_percentage = 50; frame(True)
    bpy.ops.render.render(); save(path.with_suffix('.png'))
    S.render.resolution_percentage = 100; frame(False)
    S.cycles.samples = samples; S.cycles.use_denoising = True; S.cycles.max_bounces = bounces
    S.view_settings.view_transform, S.view_settings.look, S.view_settings.exposure = view
    floor.data.materials.clear(); [floor.data.materials.append(m) for m in mats]; floor.is_holdout = True
    sky.default_value = sky_level; sun.hide_render = True
    for o in solid: o.visible_camera = was[o]
    for o in hidden: o.hide_render = hidden[o]

# ------------------------------------------------------------ sequences
# name, frames, seconds, pose(i), shadow frames ("first" or "all")
def at(seconds):
    f = 49 + seconds * 30; S.frame_set(int(f), subframe=f % 1)
jobs = []
def job(name, count, seconds, pose, shadows='first'): jobs.append((name, count, seconds, pose, shadows))
IDLE = dict(power=(40, 2), refinery=(60, 4), barracks=(24, 2), factory=(8, 1 / 3), radar=(96, 8))[kind]
def lit(pose, on=True):
    def run(i): power(on); pose(i)
    return run
if damaged:
    job('plate', 1, 1, lit(lambda i: at(0)))
    job('offlinePlate', 1, 1, lit(lambda i: at(0), False))
else:
    n, seconds = IDLE
    job('idle', n, seconds, lit(lambda i: at(i / n * seconds)), 'all' if kind == 'radar' else 'first')
    job('offline', 1, 1, lit(lambda i: at(0), False))
job('build', BUILD, 1.6, lit(lambda i: construct(i / (BUILD - 1))), 'all')
if kind == 'refinery' and not damaged:
    rotor = bpy.data.objects['OreRotor']
    def crush(i):
        # One extra grinder revolution over hotter ore while a load comes in.
        p = i / 31; power(True); at(p * 1.4); heat = math.sin(math.pi * p) ** .7
        for socket, value, name in emitters:
            if name.startswith('Ore'): socket.default_value = value * (1 + .5 * heat)
        for o in lamps: o.data.energy *= 1 + 1.3 * heat
        rotor.rotation_mode = 'QUATERNION'
        rotor.rotation_quaternion = rotor.rotation_quaternion @ Quaternion((0, 0, 1), -2 * math.pi * smooth(p))
        bpy.context.view_layer.update()
    job('active', 32, 1.4, crush)
if kind == 'factory':
    door, left, right = (bpy.data.objects[n] for n in ('Door', 'RoofL', 'RoofR'))
    for o in (door, left, right): o.animation_data_clear(); o.rotation_mode = 'XYZ'
    def open_(door_, roof=0):
        # Same scale and swing as OUFactory.door / OUFactory.roof.
        door.scale = (1, 1, 1 - .98 * door_)
        left.rotation_euler = (1.22 * roof, 0, 0); right.rotation_euler = (-1.22 * roof, 0, 0)
        bpy.context.view_layer.update()
    still = (lambda t: at(0)) if damaged else (lambda t: at(t % 4))
    def dispatch(i): t = i / 42 * 1.75; power(True); still(t); open_(min(1, t / .35))
    def close(i): power(True); still(i / 9 * .35); open_(1 - i / 9)
    def air(i):
        t = i / 63 * 2.6; power(True); still(t); open_(0, t / .6 if t < .6 else 1 if t < 2 else max(0, 1 - (t - 2) / .6))
    job('dispatch', 43, 1.75, dispatch); job('close', 10, .35, close); job('air', 64, 2.6, air)

report = {}
for name, count, seconds, pose, shadows in jobs:
    report[name] = dict(count=count, seconds=seconds, shadow=count if shadows == 'all' else 1)
    if only and name not in only: continue
    start = time.time()
    if kind == 'factory': open_(0)
    if name != 'build': construct(1)
    for i in range(count if limit is None else min(limit, count)):
        if not (out / f'{name}-{i}.png').exists():
            pose(i); color(out / f'{name}-{i}', name == 'dispatch' and i == count - 1)
        if (shadows == 'all' or i == 0) and not (out / f'{name}-{i}-shadow.png').exists():
            pose(i); shadow(out / f'{name}-{i}-shadow')
    print('RENDERED', kind, state, name, count, round(time.time() - start, 1), 's', flush=True)
(out / 'source.json').write_text(json.dumps(dict(kind=kind, state=state, span=SPAN, res=RES, jobs=report), indent=1))
