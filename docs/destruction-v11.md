# Building fracture baking contract

The eight baked families are HQ, factory, barracks, refinery, radar, repair, power and turret. This is a visual rigid-body destruction bake, not an engineering structural-stress simulation.

## Rebuild

From the repository root, with the development preview running, capture completed pre-batch geometry using `node tools/export-destruction-source.cjs`. Intermediate manifests belong in ignored `test-results/destruction-source/`.

Run `python tools/destruction/bake.py --kind all`, then `python tools/destruction/verify_bakes.py`. The wrapper accepts `--blender` or `BLENDER_BIN`, captures both output streams, enables Blender's Python exit code, and records actual subprocess status. Python needs NumPy for independent verification; there is no additional game dependency.

## Geometry and physics

- Original outer geometry, material names, UVs, vertex color and original coordinates are retained. The exporter normalizes Blender's extra white vertex layer, preserving authoring AO as COLOR_0; runtime reuses the intact material maps by name. Below-ground hidden deployment geometry is clipped before fracture.
- Closed, solid architectural placeholders become hollow skins, 0.075–0.22 m thick where applicable. Nested cut boundaries are bridged as wall cross-sections, preserving the room cavity.
- Oblique BSP cuts generate 32–90 rigid fragments. Small fittings stay attached to their local architectural section. Fresh metal/concrete cut faces have separate materials.
- Foundations stay passive. The HQ's scaled folding deck uses a 0.95 m cutoff, splitting embedded footings at that plane to prevent initial interpenetration. The HQ uses a convex passive contact hull only after every dynamic footing is cut clear above this plane; other families retain triangle-mesh foundations and their original low-foundation criterion.
- Bullet simulates gravity (9.81 m/s²), piece-to-piece and foundation/terrain contact, friction 0.82 and restitution 0.02, with 24 substeps/frame and 80 solver iterations.
- Effective masses are conditioned to 800–8,000 kg for this stylized metre-scale model set. Clean convex collision hulls are inset 1.5%; visible meshes are unchanged. Contacts therefore have a documented small approximation.
- A bounded 2.8 m/s horizontal blast initial condition (4.2 m/s for the larger HQ) is imparted to lower fragments over one 30 Hz frame. All pieces become dynamic at frame 8. Subsequent falling, turning, collisions and settling are sampled from Bullet; there are no authored end poses or shrinking/sinking curves.
- Refinery has an 18 s clip; HQ runs for at least 18 s and records up to 30 s until both translation and rotation settle. Factory and power have 12 s clips. Barracks, radar, repair and turret have 9 s clips. Runtime may retain the last settled frame for its rubble lifetime.

## Runtime data

Each family exports `{kind}.glb`, `{kind}.motion.bin` and `{kind}.json` under `client/asset/destruction/`. Coordinates are Y-up metres. The render parent supplies the common 20 world-units/metre scale; the HQ's model scale is already included in source geometry.

The binary contains little-endian Float32 samples in frame-major, piece-major order: `x y z qx qy qz qw`. Piece names, release frame, mass, initial position and conservative radius are in the manifest. `foundation_static` retains its static node transform. Centered fragments have identity rest rotation. `_REST_POSITION` stores canonical intact positions for stable material/AO reconstruction.

## Verification

`docs/destruction-v11-diagnostics.json` records independent rest-coordinate reconstruction, normalized finite quaternions, binary lengths, weighted height loss, angular rest motion and contact tolerances for every family. Browser acceptance additionally checks actual silhouettes, thin exposed wall/roof sections, shadows, repeated-destruction memory and game behavior. Floating-point geometry checks do not replace that visual review.
