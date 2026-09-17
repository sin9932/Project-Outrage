# Industrial refit v10

Current implementation for the supplied construction yard and radar references. The v9 report is historical.

## Design and source

- Construction yard: thicker and taller silver barrel shell, raised crown with four cyan glazed panels, cast trapezoid dispatch display, larger crane platform and collars, stronger lattice boom, tall twin cooling drums, swept rear fins, recessed side doors and portal task lights. The front apron has warm work illumination and recessed guide lights. The completed geometry is authored first and rebased into the existing connected mechanical rig in `tools/blender/yard_refit.py`.
- Barracks: the existing barrack sprite supplies the low bunker proportions, four bent longitudinal armor ribs, front shutter, exposed pipes, vents and flag. New side equipment hatches and two broad roof identification fields give it depth without covering every edge in faction paint.
- Refinery: the existing refinery sprite supplies the twin tapered stacks, curved process hall, front control kiosk and hot circular ore receiver. The ore carousel follows the actual unloading timestamp. A wider clear +X docking lane accommodates the enlarged harvester.
- Radar: the supplied reflector image supplies the large parabolic dish, three feed spars, side auxiliary reflector, tapered pedestal, circular bearing and octagonal bunker. Dish/yoke clearance was corrected during screenshot review.
- Repair depot: drive-through maintenance well, raised grated runways, service cabinets, swept gantry, hoist, rear workshop, runway LEDs and warm overhead work pools.
- Factory: portal lamps, illuminated dispatch runway and a local warm apron pool complement the existing factory geometry.

Barracks and refinery source atlases were inspected in `client/asset/sprite/const/normal/barrack/` and `client/asset/sprite/const/normal/refinery/`. Reference identifiers supplied in the conversation: `58d03637-7e68-49e0-8934-d48ee46c4bb2.png` and `8bd39f25-95ef-4e38-b130-52d45657d7b8.png`.

Neutral silver, cast gray, dark service recesses and concrete cover the main structures. Faction paint stays on continuous shoulder fields, collars or the main eave band; ochre identifies mechanical/safety equipment. Panel joints, fasteners, roughness variation, bevels, recesses and ground shadows supply detail.

## Lighting and renderer

`architecture_kit.js` provides reusable geometry and protected emissive lenses. Local light pools are bounded additive textured surfaces attached to the building. They do not add a point light or a fullscreen bloom pass per building. Power shortage dims the lights to 14%; both emissive output and local spill follow that factor. Static raster cache keys include the light state and faction color.

Finished barracks, idle refineries and repair depots reuse the current pose raster and shadow. Radar azimuth and active refinery machinery remain live. Construction, sale and destruction follow authoritative timestamps, with renderer-only ground clipping and death ghosts. Mixed indexed/non-indexed geometries are normalized before rigid batching. Light-pool planes neither cast opaque shadows nor intercept picking.

## Scale and attachment contract

Infantry and engineers keep their existing size. Tank, IFV and harvester visual scale is 1.22. Mobile MCV scale changes from .8 to .976, also +22%. The deployed HQ remains 1.98 and reserves the same 5 x 5 tiles. Factory remains 4 x 3.

Measured mobile MCV dimensions are 8.520 x 4.080 x 3.694 metres (length, width, height). Its width is comparable to the tank's 4.142 metres. The HQ foundation covers 100.8% x 99.72% of its reserved area.

Tank muzzle coordinates, harvester sockets and wheel rotations follow model scale. IFV dimensions and analytic firing sockets now share `ifv_config.js`: missiles leave the two launcher ports at their actual height; occupied gun/sniper effects leave the barrel, including recoil and the sniper barrel extension. Rendering does not change movement, target, cargo or passenger state. Factory release clearance already consumes mobile MCV scale.

## Verification

All following checks completed on the connected Windows device using Chrome and the actual local game:

- `tank-motion.cjs`: pose reads do not mutate units; steering/aim contract passes.
- `industrial-refit.browser.cjs`: six building screenshots, infantry/vehicle lineup, asset readiness and scale checks; no renderer/asset errors.
- `industrial-lifecycle.browser.cjs`: actual construction completion, footprint occupancy, mouse selection of all four buildings, sale/refund, death ghost expiry, light dimming and exact restoration through the static cache.
- `scale-shadows.browser.cjs`: twelve 3D families have nonempty ground shadows; overlapping projected parts do not exceed alpha 82. Deploy and reverse scale samples match.
- `architecture.browser.cjs`: foundation coverage, full HQ footprint, factory dimensions and MCV exit/hatch captures.
- `tank3d.browser.cjs`: pointer selection, movement, independent turret, real damage and muzzle/model error below .000005 world units.
- `harvester-docking.browser.cjs`: two queued unloads credit exactly 80; carousel animates; cancellation preserves cargo and destruction releases the dock.
- `mcv.browser.cjs`: deploy/repack, reverse joint equivalence, HP, production, clearance, sale/death, enemy deployment and pointer commands pass.
- `hq-work.browser.cjs`: actual completion queue, crane work, read-only rendering and pixel-identical idle/work endpoints pass.
- `ifv-behavior.browser.cjs`: eight movement headings, four passenger/weapon modes and real missile/gun/sniper damage pass. Model sockets match analytic sockets at eight headings and three recoil ages, with maximum error below 4e-14 world units.
- `art-playtest.browser.cjs`: 60 tanks/IFVs, the five new/refined building families, movement, combat and three overlapping building explosions. No page errors; actual target HP decreases.

### Performance sample

Measured in headless Chrome at 1600 x 1000 on the connected PC. Frame interval includes simulation, rendering and scheduling; these figures are not a guarantee of display FPS.

| Phase | Frame median ms | Frame p95 ms | Frame max ms | Render median ms |
| --- | ---: | ---: | ---: | ---: |
| idle | 10.8 | 21.4 | 26.9 | 6.1 |
| move | 11.8 | 14.2 | 17.1 | 7.0 |
| combat | 13.7 | 19.0 | 37.1 | 11.0 |
| explosions | 15.1 | 21.2 | 44.1 | 12.3 |

The 3D atlas median during explosions was 3.9 ms. The remaining largest sampled costs were the main Canvas2D terrain/composition path and image copies. Settled-building caching avoids repeatedly rendering the new architecture. Brief scheduling spikes remain visible in the maximum interval.

## Review and reproduce

Open http://127.0.0.1:8776/index.html and use Ctrl+F5 after an existing session. The server serves the `client` directory. Debug fixtures use `?debug=1`.

Source: `building_art.js`, `architecture_kit.js`, `yard_vault.py`, `yard_refit.py`, `build_mcv.py`. Rebuild the HQ with Blender using `build_mcv.py -- client/asset/model/mcv --asset-only`, then run `bake_contact_vertices.py -- client/asset/model/mcv`. The generated model and contract are included.

Screenshots: [yard](industrial-v10-hq.png), [barracks](industrial-v10-barracks.png), [refinery](industrial-v10-refinery.png), [radar](industrial-v10-radar.png), [repair](industrial-v10-repair.png), [factory](industrial-v10-factory.png), [scale lineup](industrial-v10-scale.png), [real unloading](industrial-v10-regression/refinery-unloading.png). Machine-readable reports use the `industrial-v10` prefix; shared scale and IFV checks remain in `scale-shadows-validation.json` and `ifv-behavior.json`.
