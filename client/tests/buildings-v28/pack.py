"""Developer tool: pack the composed frames into the sheets the game streams.

python pack.py <keyed frames folder>

Loops keep one base picture plus small replacement patches. Renders carry a
little denoiser grain, so a tile only counts as moving beyond that grain.
"""
import json, math, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'asset/prerendered/buildings-v28'
SPAN = dict(power=31, barracks=26, refinery=43, radar=36, factory=52)
SECONDS = {'power-idle': 2, 'refinery-idle': 4, 'barracks-idle': 2, 'factory-idle': 1 / 3, 'radar-idle': 8, 'refinery-active': 1.4,
           'power-damaged': 4, 'refinery-damaged': 4}
TILE, SHEET = 64, 1024

def seconds(key):
    if key in SECONDS: return SECONDS[key]
    for word, value in (('dispatch', 1.75), ('close', .35), ('air', 2.6)):
        if word in key: return value
    return 2

def pack(folder):
    key = folder.name; kind, _, seq = key.partition('-')
    count = len([p for p in folder.glob('*-color.png') if p.stem.split('-')[0].isdigit()])
    span = SPAN[kind]; res = math.ceil(span * 20 / math.sqrt(2) * 2 / 16) * 16
    frames, pages, sparse = [{} for _ in range(count)], [], 'build' not in seq.lower()
    for part in ('color', 'shadow'):
        items, seen = [], {}
        def item(image, box):
            crop = image.crop(box); same = (crop.size, crop.tobytes())
            data = dict(ox=box[0], oy=box[1], w=crop.width, h=crop.height)
            if same in seen: data['same'] = seen[same]
            else: seen[same] = len(items)
            items.append((crop, data)); return data
        first = last = base = None
        for i in range(count):
            path = folder / f'{i}-{part}.png'
            # A still building casts a still shadow: only moving ones have their own.
            if not path.exists(): frames[i][part] = last; continue
            image = Image.open(path).convert('RGBA')
            if image.size != (res, res): raise ValueError(f'{path} is {image.size}, expected {res}')
            drawn = image.getbbox(); box = drawn or (0, 0, 1, 1)
            if drawn and (box[0] == 0 or box[1] == 0 or box[2] == res or box[3] == res): raise ValueError(f'{path} touches the frame edge')
            if not sparse: last = frames[i][part] = item(image, box); continue
            pixels = np.asarray(image.convert('RGBa')).astype('int16')
            if first is None: first, base = pixels, item(image, box)
            change = np.abs(pixels - first).max(-1); patches = []
            moving = lambda x, y: (lambda t: t.max() > 14 or (t > 6).sum() > 12)(change[y:y + TILE, x:x + TILE])
            for y in range(0, res, TILE):
                x = 0
                while x < res:
                    if not moving(x, y): x += TILE; continue
                    start = x
                    while x < res and moving(x, y): x += TILE
                    patches.append(item(image, (start, y, min(x, res), min(y + TILE, res))))
            last = frames[i][part] = dict(base=base, patches=patches)
        width = max(SHEET, *(c.width + 2 for c, _ in items)); height = max(SHEET, *(c.height + 2 for c, _ in items))
        sheet = Image.new('RGBA', (width, height)); x = y = row = number = used_w = used_h = 0
        def flush():
            name = f'{key}-{part}-{number}.webp'; pages.append(name)
            sheet.crop((0, 0, used_w, used_h)).save(OUT / name, lossless=True, quality=70, method=4)
        for crop, data in items:
            if 'same' in data:
                twin = items[data.pop('same')][1]; data.update(page=twin['page'], x=twin['x'], y=twin['y']); continue
            if x + crop.width + 2 > width: x, y, row = 0, y + row + 2, 0
            if y + crop.height + 2 > height:
                flush(); number += 1; sheet = Image.new('RGBA', (width, height)); x = y = row = used_w = used_h = 0
            sheet.paste(crop, (x, y)); data.update(page=f'../buildings-v28/{key}-{part}-{number}.webp', x=x, y=y)
            used_w, used_h = max(used_w, x + crop.width), max(used_h, y + crop.height)
            x += crop.width + 2; row = max(row, crop.height)
        flush()
    size = sum((OUT / p).stat().st_size for p in pages)
    pixels = 0
    for p in pages:
        with Image.open(OUT / p) as im: pixels += im.width * im.height * 4
    print(f'PACKED {key:34} {count:3} frames {len(pages):3} pages {size / 1e6:6.1f} MB file {pixels / 1e6:6.0f} MB decoded', flush=True)
    return key, dict(kind=kind, seq=seq, key=key, count=count, duration=seconds(key), res=res, span=span, density=2, sparse=sparse, burns='damaged' in seq, frames=frames)

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.webp'): old.unlink()
    with ProcessPoolExecutor(6) as pool:
        sequences = dict(pool.map(pack, sorted(p for p in Path(sys.argv[1]).iterdir() if p.is_dir())))
    # paint "share": magenta is blended into the pixel instead of replacing it.
    (OUT / 'manifest.json').write_text(json.dumps(dict(version=28, density=2, paint='share', sequences=sequences), separators=(',', ':')))
    print('TOTAL', len(sequences), round(sum(p.stat().st_size for p in OUT.iterdir()) / 1e6), 'MB')
