"""Developer tool: turn the Blender renders into keyed game frames.

python compose.py <render folder> <output folder>

Faction paint becomes pure magenta over its own shading and everything else is
kept free of that key. prerender_palette_worker.js swaps the magenta share for
the team colour and leaves the rest, so fire in front of paint stays orange.
Factory exits also receive the vehicle photographed by vehicles.cjs.
"""
import json, math, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

SUNLIT = 157.  # value of open ground in the shadow pass
TEXEL = 1472 / 52  # texels per metre, shared by every building
FRAMES = 43
smooth = lambda t: (lambda k: k * k * (3 - 2 * k))(np.clip(t, 0, 1))

def keyed(path):
    rgba = np.asarray(Image.open(path.with_suffix('.png')).convert('RGBA')).astype('float32')
    mask = np.asarray(Image.open(f"{path.with_suffix('')}-team.png")).astype('float32')[..., None] / 255
    rgb = rgba[..., :3].copy()
    rgb[..., 1] = np.maximum(rgb[..., 1], np.minimum(rgb[..., 0], rgb[..., 2]))
    value = rgb @ np.array([.3, .59, .11], 'float32')
    # Bright edges keep some white, so enamel still catches light in any colour.
    white = value * .16 + np.maximum(0, value - 190) * .75
    paint = np.stack([np.minimum(255, value * 1.12), white, np.minimum(255, value * 1.12)], -1)
    rgb += mask * (paint - rgb)
    alpha = rgba[..., 3:]
    return np.concatenate([np.where(alpha > 0, rgb, 0), alpha], -1)

def shade(path):
    ground = np.asarray(Image.open(path).convert('RGB')).astype('float32').max(-1)
    alpha = np.clip((1 - np.minimum(1, ground / SUNLIT) - .14) / .8, 0, 1) * 255
    half = Image.fromarray(alpha.astype('uint8'))
    return half.resize((half.width * 2, half.height * 2), Image.BILINEAR)

def save(rgba, path): Image.fromarray(np.clip(np.round(rgba), 0, 255).astype('uint8'), 'RGBA').save(path, compress_level=1)
def save_shadow(alpha, path): Image.merge('RGBA', [Image.new('L', alpha.size)] * 3 + [alpha]).save(path, compress_level=1)

def frame(job):
    source, i, out, shadow = job
    save(keyed(source.parent / f'{source.name}-{i}'), out / f'{i}-color.png')
    if shadow: save_shadow(shade(shadow), out / f'{i}-shadow.png')

# ---------------------------------------------------------------- factory exit
U = np.array([1, 1, 0]) / math.sqrt(2)
D = np.array([1, -1, math.sqrt(2 / 3)]); D = D / np.linalg.norm(D)
Y = np.cross(D, U)
DOOR_X, DOOR_TOP = 7.978, 4.977
def deck(x):
    """Height of the hall floor and exit ramp below the vehicle's wheels."""
    height = lambda q: np.interp(q, [8.34, 10.93, 11.25], [.5, .12, 0])
    return float((height(x - 2.2) + height(x) + height(x + 2.2)) / 3)
def place(image, size, x, lift):
    """Scale a vehicle photo to building texels and put its origin at (x, 0)."""
    n = round(image.width / 2); image = image.resize((n, n), Image.LANCZOS)
    page = Image.new(image.mode, (size, size))
    page.paste(image, (round(size / 2 + x * U[0] * TEXEL - n / 2), round(size / 2 - (x * Y[0] + lift * Y[2]) * TEXEL - n / 2)))
    return np.asarray(page).astype('float32')
def dispatch(job):
    source, i, out, shadow, vehicles, kind, meta = job
    building = keyed(source.parent / f'dispatch-{i}'); size = building.shape[0]
    x = meta['x'][i]; base = deck(x)
    photo = Image.open(vehicles / f'{kind}-{i}-color.png').convert('RGBA')
    car = place(photo.convert('RGBa'), size, x, base)
    cast = Image.open(vehicles / f'{kind}-{i}-shadow.png').convert('RGBA').getchannel('A')
    alpha = car[..., 3:] / 255
    rgb = np.where(alpha > 0, car[..., :3] / np.maximum(alpha, 1e-3), 0)
    # Only real paint keeps the key, exactly as the live vehicles are tinted.
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]; low = np.minimum(r, b)
    rgb[..., 1] = np.where((low - g > 8) & (r > g * 1.18) & (b > g * 1.18), g, np.maximum(g, low))
    where = np.load(source.parent / f'dispatch-{FRAMES - 1}-position.npy')
    depth = where @ D; solid = building[..., 3] > 25
    py, px = np.mgrid[0:size, 0:size]
    u = (px + .5 - size / 2) / TEXEL; v = (size / 2 - py - .5) / TEXEL
    origin = u[..., None] * U + v[..., None] * Y
    length, height, width = meta['size']
    low_, high_ = np.array([x - 3.1, -width / 2, base]), np.array([x - 3.1 + length, width / 2, base + height])
    a, c = (low_ - origin) / D, (high_ - origin) / D
    enter, leave = np.minimum(a, c).max(-1), np.maximum(a, c).min(-1)
    front = np.where(leave >= enter, leave, float(D @ [x, 0, base + height / 2]))
    hidden = solid & (depth > front + .06)
    # A shutter that is still rising hides whatever stands behind it.
    opened = min(1, i / (FRAMES - 1) * 1.75 / .35)
    at_door = (DOOR_X - origin[..., 0]) / D[0]
    hidden |= (opened < 1) & (at_door > front) & (origin[..., 2] + at_door * D[2] > DOOR_TOP * .98 * opened) & (np.abs(origin[..., 1] + at_door * D[1]) < 3.6)
    cover = np.asarray(Image.fromarray((hidden * 255).astype('uint8')).resize((size * 2, size * 2), Image.BILINEAR).resize((size, size), Image.BOX)).astype('float32')[..., None] / 255
    shown = alpha * (1 - cover)
    # Dim inside the hall, contact shade on the floor and ramp.
    reach = u * math.sqrt(2)
    rgb *= (.4 + .6 * smooth((reach - 5.6) / 3.6))[..., None]
    floor = solid & (where[..., 2] < .72) & (np.abs(where[..., 1]) < 3.5) & (where[..., 0] > 0)
    under = place(cast, size, x, base) / 255 * floor
    building[..., :3] *= (1 - .42 * under)[..., None]
    back = building[..., 3:] / 255; total = shown + back * (1 - shown)
    color = (rgb * shown + building[..., :3] * back * (1 - shown)) / np.maximum(total, 1e-3)
    save(np.concatenate([np.where(total > 0, color, 0), total * 255], -1), out / f'{i}-color.png')
    ground = np.maximum(np.asarray(shade(shadow)).astype('float32'), place(cast, size, x, 0))
    save_shadow(Image.fromarray(ground.astype('uint8')), out / f'{i}-shadow.png')

def main(raw, out):
    cars = json.loads((raw / 'vehicles/vehicles.json').read_text())['vehicles']
    plain, exits = [], []
    for folder in sorted(p for p in raw.iterdir() if (p / 'source.json').exists()):
        meta = json.loads((folder / 'source.json').read_text()); kind, broken = meta['kind'], meta['state'] == 'damaged'
        still = folder / ('plate-0-shadow.png' if broken else 'idle-0-shadow.png')
        for name, spec in meta['jobs'].items():
            if name == 'dispatch':
                for car, track in cars.items():
                    target = out / f"{kind}-{'damaged-' if broken else ''}dispatch-{car}"; target.mkdir(parents=True, exist_ok=True)
                    exits += [(folder / name, i, target, still, raw / 'vehicles', car, track) for i in range(spec['count'])]
                continue
            key = name if not broken else {'plate': 'damaged', 'offlinePlate': 'damagedOffline', 'build': 'damagedBuild'}.get(name, 'damaged-' + name)
            target = out / f'{kind}-{key}'; target.mkdir(parents=True, exist_ok=True)
            for i in range(spec['count']):
                own = folder / f'{name}-{i}-shadow.png'
                plain.append((folder / name, i, target, own if own.exists() else still if i == 0 else None))
    with ProcessPoolExecutor(4) as pool:
        list(pool.map(frame, plain, chunksize=8)); print('KEYED', len(plain), flush=True)
        list(pool.map(dispatch, exits, chunksize=4)); print('EXITS', len(exits), flush=True)
if __name__ == '__main__': main(Path(sys.argv[1]), Path(sys.argv[2]))
