# Realism v11: rendering and destruction contract

The upgrade covers every building in BUILD: hq, factory, barracks, refinery, radar, repair, power, and turret. The shared finish also covers the existing 3D vehicles and engineer. Simulation dimensions, occupancy, aiming, muzzle sockets, production, and movement remain authoritative.

## Materials and architecture

Metal, paint, concrete, and rubber use separate physical material profiles, shared photographic/procedural PBR maps, and a fixed outdoor HDR environment. Geometry-derived exposed edges drive chips. The scanned maps provide surface relief, roughness, corrosion, and runoff. Neutral structural metal surrounds broad faction identification panels. See materials-v11.md for source licenses and material validation.

A complete-building world coordinate and normal basis is stamped before rigid mesh merging. The MCV stamps the same deployed-yard coordinates before returning to its packed pose. Physical fragments retain those original coordinates, so folding or falling carries the finish with the surface. Fracture batches clone the corresponding intact material by name, preserving its original per-panel maps as well as the shared PBR finish. Blender-generated white primary vertex-color layers are normalized so authoring AO survives export.

Eight buildings have offline hemisphere-sampled vertex ambient occlusion. The runtime preserves this through merges and combines existing grayscale vertex AO without multiplying it into the base color twice. A directional depth pass casts real shadows on roofs, walls, and foundations; the existing projected geometry pass places shadows on 2D terrain. Both color and shadow passes use the same fracture transforms. Static completed buildings and settled debris reuse bounded cached rasterizations.

## Destruction data and replay

`tools/export-destruction-source.cjs` captures completed original geometry before draw-call merging. `tools/blender/bake_destruction.py` prepares hollow architectural skins where the modelling envelope was solid, cuts separate fragments and exposed interiors, then bakes Bullet rigid-body motion against a flat ground plane and other fragments. The exterior authoring positions remain unchanged. The initial blast and support release are authored initial conditions; no prescribed final rubble pose is used.

Each building has a JSON manifest, material-separated GLB, and frame-major Float32 motion file. Positions are Y-up metres; simulation/render scale is 20 world units per metre. Each frame stores x/y/z and quaternion x/y/z/w for every piece. `_REST_POSITION` holds original intact surface coordinates, while fragment geometry is centred around its body origin. The manifest owns frame rate, duration, piece names, radii, and static foundation nodes.

Runtime replay batches fragments by material. A floating-point motion texture and per-instance frame drive vertex and normal rotation in the surface, depth-shadow, and ground-shadow shaders. A maximum of 32 rubble records is retained. Finished motion remains visible for 17 seconds, then fades over 3 seconds. New matches and reverse time clear obsolete records; settled-cache eviction retains current-frame leader images so duplicate instances do not disappear.

## Practical limits

This is precomputed rigid-body destruction, not runtime structural stress simulation. It does not calculate new collisions with nearby units or terrain changes. Completed structures use a canonical completed pose; a currently turning antenna, firing turret, working crane, or open factory can differ from that starting pose. Incomplete construction keeps its existing partial-assembly death effect and freezes its assembly clock at death, avoiding a fully built structure appearing out of nowhere.

HDR reflections use the packaged outdoor environment, not live ray-traced reflections of neighbouring buildings. WebGL context restoration rebuilds the GPU-only reflection map and invalidates cached lighting. The nine CPU-backed surface maps are reused.

## Verification

See realism-v11-qa.md and its gallery, collapse, and performance evidence for final acceptance. Existing IFV, MCV, factory, and harvester regression results are recorded in realism-v11-behavior-regressions.json and realism-v11-factory-cache-regression.json. Material fixtures verify reflection changes, coordinate continuity, and two forced context-loss recovery cycles.
