# Realism v11 — final gameplay validation

Final acceptance: PASS, 114 checks across the normal game gallery, destruction and performance fixtures. All three reports contain zero script/shader errors and zero failed asset requests.

## Reproduction
Run `client/tests/realism.browser.cjs` with `OUTRAGE_PLAYWRIGHT` pointing to Playwright, `OUTRAGE_URL=http://127.0.0.1:8776/index.html?debug=1`, and `OUTRAGE_REALISM_MODE=gallery|collapse|perf|all`. The first argument selects the evidence prefix, `docs/realism-v11` here. Chrome uses 1800 × 1040, a cold HTTP cache, and the real default map. These final captures load the normal destruction assets; bake-export mode is disabled.

## Appearance and destruction
- Gallery: 20 checks. Eight building families, ground shadows, vehicle scale lineup, blue/red faction colors, powered and low-power work lighting.
- Destruction: 88 checks. Eight actual building deaths, separate falling/rotating fragments, retained settled rubble, and no duplicate legacy sprite or 3D death ghosts.
- Unfinished factory destruction freezes the incomplete assembly. Unexplored enemy destruction remains hidden by fog.
- Forty further deaths exercise eviction beyond the 32-record cap. Geometry/texture counts remain 2402/34 → 2402/34.
- The final HQ retains original mapped metal at death; all eight fracture batches reuse intact material definitions. HQ/turret authoring vertex AO is restored from Blender's extra color layer. Fracture coordinates preserve surface weathering.
- Visual review rejected standing initial bakes, solid cuboid interiors, excessive HQ launch impulses, and a bright material pop at death. Final captures show hollow wall/roof sections, collapsed structure, matching exterior materials and moving shadows. Some broken supports remain upright as part of the simulated ruin.

## Performance
Last capture: 2026-09-17T02:56:00.459Z. No simultaneous Blender bake or other test browser ran during this sample. The fixture commands 60 vehicles to move and attack, then triggers four concurrent building collapses. All 60 move, and real weapon damage is applied.

| Phase | Median render ms | p95 render ms | p95 frame interval ms | p95 atlas ms |
| --- | ---: | ---: | ---: | ---: |
| idle | 9.6 | 11.7 | 17.2 | 5.9 |
| move | 11.2 | 14.2 | 19.4 | 6.4 |
| combat | 13.6 | 17.5 | 21.2 | 6.1 |
| collapses | 17.6 | 23.5 | 26.4 | 10.6 |

The idle factory and settled buildings/rubble reuse bounded cached rasterizations. Fragment motion runs in batched GPU vertex shaders rather than individual CPU rigid bodies. Repeated destruction does not increase loaded geometry/texture resources. The simultaneous-collapse sample still has frames above the 16.7 ms budget; this is not a claim of locked 60 FPS. CPU render timing and headless frame intervals are measurements, not guaranteed display FPS.

## Other completed regressions and limits
IFV eight-direction/passenger weapon behavior, MCV deploy/pack, factory production/exit and harvester docking/unloading passed their existing game fixtures. Separate material fixtures passed reflection/coordinate checks and two forced WebGL context-loss recovery cycles.

The breakup uses precomputed Bullet trajectories on flat ground. It does not recalculate structural stress or collisions with nearby units, and moving mechanisms can switch to their canonical completed starting pose. HDR reflections use a static environment. Passing invariants does not establish photographic equivalence to the supplied reference renders.

Evidence: `realism-v11-gallery.json`, `realism-v11-collapse.json`, `realism-v11-perf.json`, their PNG captures/contact sheets, `destruction-v11-diagnostics.json`, `realism-v11-behavior-regressions.json`, and `realism-v11-factory-cache-regression.json`.
