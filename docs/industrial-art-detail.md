# Industrial art detail pass

Branch: codex/industrial-art-detail, based on b31968b.
Preview: http://127.0.0.1:8776/index.html

## What changed
- Shared render-only finish for all real-time 3D assets: restrained roughness,
  casting variation, filtered panel joints and flush fasteners on broad armor.
  Directional lighting now has stronger separation from ambient fill.
- Rigid-part vertex contact occlusion baked into the tank, harvester, MCV/yard
  and sentry GLBs. Factory retains its existing higher-resolution AO atlas.
  No geometry positions, dimensions, attachment points, materials, animation
  channels, hierarchy or simulation values were changed by the bake.
- Maintenance depot rebuilt with an inspection pit, tread rails, service
  cabinets, louvres, anchor bolts, flanged gantry, cable hoist and roof fans.
- IFV circle/dispatch marker replaced by six-wheel vehicle geometry with sloped
  armor, turret, launch tubes, engine grilles, rear ramp and rotating wheels.
- Engineer circle replaced by a hardhat/workwear/toolbox model. Its walk phase
  reads actual displacement and lives exclusively in renderer-owned state.
- Crowd batching keeps the baked vertex occlusion. Atlas material clones
  explicitly reinstall the surface shader and compose it with assembly clipping.

## Existing artwork
Power, refinery, barracks, radar, infantry and sniper keep their existing
detailed bitmap art and animation. No invented high-resolution detail is claimed
for these unchanged sprites. Ground, effects, interface and audio are unchanged.
This pass improves the real-time assets and removes missing-art placeholders;
it is not a claim that every asset now equals the supplied Red Alert 2 reference.
Broad mechanical silhouettes and the new human model can receive further
individual art direction beyond this shared surface treatment.

## Validation
- Actual Chrome gameplay: no JS or shader errors.
- Construction yard occupied-tile coverage: 1.008 x 0.997.
- Factory occupied-tile coverage: 0.995 x 0.991; original 4 x 3 footprint.
- MCV exit and roof-open poses captured by the existing architecture scenario.
- IFV emits actual colored vehicle pixels; rendering does not change simulation pose.
- Engineer walks through the real simulation in the art integration scenario.
- 63 visible objects at crowd detail: 50 GPU draw calls in the last atlas page.
  Headless local run: median frame interval 33.3 ms, p95 41.7 ms.
  This is a measured run, not a 60-fps guarantee.
- Existing GLB binary geometry and animation data checked byte-for-byte.
- Review images and machine-readable results accompany this document.

## Rebuild contact shading
After rebuilding the original Blender assets, run:
`blender --background --factory-startup --python tools/blender/bake_contact_vertices.py -- client/asset/model`
Already-baked files are skipped. The bake groups occlusion by rigid glTF mesh,
so moving sibling parts do not leave fixed shadows behind.

## Browser verification
Set OUTRAGE_PLAYWRIGHT to the installed Playwright module path and OUTRAGE_URL
to the preview URL with ?debug=1.
Run `node client/tests/architecture.browser.cjs docs/industrial-geometry`
and `node client/tests/industrial-art.browser.cjs docs/industrial-final`.
Run `python tools/verify_art_assets.py` before committing a regenerated bake.
