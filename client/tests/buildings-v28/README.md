# Base building sheets (V28)

Power plant, refinery, barracks, vehicle factory and radar. Construction yard, repair
depot and turret keep their earlier artwork.

Sources: `client/asset/model/buildings/normal` and `.../damaged`. Both hold the same file
names, so they must stay in separate folders. Output: `client/asset/prerendered/buildings-v28`.

Contract
- 1 tile = 5.5 m = 110 world units, 20 units per metre; orthographic, azimuth 45, elevation 30.
- Two texels per screen pixel at zoom 1. Frame = `span * 20 / sqrt(2)` pixels, pivot in the centre.
- `paint: "share"`: magenta is the faction-paint part of a pixel, mixed with whatever lies
  over it. `prerender_palette_worker.js` tints only that part.
- `burns`: the artwork includes fire, so the game adds no embers of its own.
- `radar-idle` frame 0 continues the last `radar-build` frame. The supplied radar has no
  construction clip; `render.py` assembles it like the other buildings.
- The refinery ramp height used for units on the dock is `OUHarvester.ramp`.

Rebuild (`raw`, `keyed` are scratch folders)
1. `blender -b --factory-startup --disable-autoexec <model>.blend --python render.py -- <kind> normal|damaged raw/<kind>-n|d [absolute path of the normal .blend]`
2. `node vehicles.cjs raw/vehicles` photographs the vehicles that leave the factory.
3. `python compose.py raw keyed` keys paint, shadows and vehicle exits.
4. `node fire.cjs keyed` adds the supplied fire and sparks to damaged frames.
5. `python pack.py keyed` writes the sheets and `manifest.json`.

Steps 2 and 4 need Playwright (`OUTRAGE_PLAYWRIGHT` may name its folder).
