> Historical v9 report. Current building designs, lighting and vehicle sizes are documented in [industrial-v10.md](industrial-v10.md).

# Yard v9: completed architecture, reverse assembly and vehicle response

The construction yard now uses the supplied reference's composition: a low open apron, a large barrel-roof hall on the right, a low circular crane platform on the left, two rear cooling drums and swept fins. The former tall perimeter structure and elevated workshop were removed. Non-faction structure is neutral satin metal; the hall's main identification color is one broad eave band.

The completed shape is authored in tools/blender/yard_vault.py. Its 16 curved roof sections attach to the walls through two folding hinges per side. The triangular gable panels fold behind their collars. Ground sleds extend before the walls rise; nested mast cylinders and the lattice boom extend afterward. Packing samples the same Deploy animation backward. No per-part scale animation, visibility switch or endpoint model replacement is used. Existing mobile/deployed root scale interpolation remains.

The 5 x 5 yard footprint and 1.98 deployed scale are unchanged. Measured foundation coverage is 100.8% x 99.72% of the reserved area. Packed MCV dimensions are 6.984 x 2.968 x 2.360 metres (length, width, height at mobile scale .8); tank length is 6.210 metres. The new MCV is about 12.5% longer than the tank. Factory release clearance uses mobile scale.

IFV identity color now covers its roof shoulders, upper side armor and missile pods. The occupied gun dome has a colored collar; the engineer tool head also carries the same team material. Wheels, belly, visors and the main neutral armor remain distinct materials. All four weapon configurations use the existing passenger simulation.

Building explosion lifetime changed from .45 to 1.15 seconds. A bounded warm glow replaces the large white additive flash. Twelve flame plumes transition toward smoke and eight embers fade earlier. Flame color stages are rasterized once into reusable 128-pixel textures; the renderer no longer creates particle gradients every frame. HQ sprite intensity is reduced and its original .05-second frame duration restored. Debris uses small irregular metal shards instead of large tan rectangles. Visibility filtering and effect lifetime remain simulation-owned.

Vehicle translation no longer uses exponential speed interpolation. The first translating step uses the current movement speed; the final step is capped to the exact destination. Existing terrain, damage and veterancy modifiers still determine that speed. Hull steering and turret traversal occur concurrently; turret alignment no longer blocks departure, and an active combat target retains its turret aim.

Movement reference inspected on 2026-09-16:
- [CnCNet Yuri's Revenge rules](https://github.com/CnCNet/cncnet-yr-client-package/blob/master/package/spawner.xdp): MTNK uses Speed 7, ROT 5, Accelerates=false; FV uses Speed 10, ROT 5, Accelerates=false. Both use the drive locomotor. AMCV does not explicitly disable acceleration in this file.
- [YRpp engine type declarations](https://github.com/Phobos-developers/YRpp/blob/master/TechnoTypeClass.h) separate Speed, ROT, Accelerates and AccelerationFactor.
- The maintained rules inform the movement model; this change is not a recreation of every proprietary RA2 locomotor detail. Per the request, instant cruise applies to tank, IFV, harvester and MCV. Existing game speed values are preserved.

Actual Chrome game checks:
- vehicle-cruise.browser.cjs: all four vehicle types started at their configured speed, the turret did not delay tank/IFV departure, and no position drift remained after arrival.
- armor-navigation.browser.cjs: 32 direction cases, mixed formation, retargeting, opposing traffic and blocked-route recovery passed with no position jumps or sliding turns.
- ifv-behavior.browser.cjs: eight full-circle headings and missile / infantry dome / sniper / engineer modes passed.
- explosion-redesign.browser.cjs: two simultaneous bursts retained 12 plumes each after .70 seconds, contained no streak particles and expired normally.
- mcv.browser.cjs: deploy/repack pose equivalence, HP/selection preservation, blocked sites, factory production/exit, death/sale behavior and real pointer deployment passed.
- hq-work.browser.cjs: queued crane jobs, ownership and cancellation passed. Work start/end pixels exactly match idle, and the middle visibly changes.
- scale-shadows.browser.cjs: all seven checked 3D families retained ground shadows and bounded composite alpha.
- architecture.browser.cjs: yard/factory footprint coverage passed; final yard and packed vehicle inspected in game.

Evidence: yard-v9-unselected.png, yard-v9-work-24.png, yard-v9-roundtrip-mobile.png, yard-v9-mcv-exit-1.png and the corresponding JSON reports. Failed early cruise fixtures were corrected to wait for match start and use separate lanes, so a removed previous test vehicle cannot reserve the next case's destination.

The 60-vehicle playtest issues real movement/attack commands and destroys three structures. art-v9-performance.json records render-call timings, not end-to-end FPS. The run verifies advancing simulation time and actual target HP loss. Occasional OS/browser stalls remain possible; these measurements are not a universal frame-rate guarantee.

Profiling isolated synchronous canvas readback during animated cloud inversion and first-use evacuation movement-sheet recoloring. Cloud inversion now uses the canvas invert filter without readback; infantry idle, attack, death and all eight movement palettes are prepared for both selected factions during loading. Existing palette caches are reused. This shifts first-use palette work and allocation into startup. A Chrome pixel comparison found at most one 8-bit channel level difference from the old inversion and unchanged alpha (128).

The same 60-vehicle scenario before these optimizations (art-v9-performance-gradient.json) had explosion render median / p95 / max of 9.5 / 17.1 / 66.1 ms. The final run recorded 9.5 / 13.7 / 14.8 ms, and combat recorded 6.5 / 9.0 / 13.4 ms. These are one run per build with normal nondeterministic combat, not a statistical FPS claim. No page errors occurred; the target lost HP during both combat and explosion phases.
