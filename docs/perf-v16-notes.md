# Render performance v16
Base: 9912105. Branch: codex/render-performance.
Active renderer: render.js -> tank3d.beginFrame -> instanced color/architecture-shadow/ground-shadow atlas -> Canvas2D composition.

Measured on user's PC in automated Chrome, 1600x1000. 90 animation-frame samples per scenario, same synthetic setup, AI disabled:
- Initial default scene (1 building, 1 unit): median 8.4ms before, 8.3ms after. Severe startup stall itself was not reproduced in this small scene.
- Populated scene (8 buildings, 14 units including 12 engineers), zoom .65: median frame 33.4ms -> 16.7ms, p95 41.8ms -> 33.4ms; mean synchronous 3D work 29.21ms -> 13.60ms.
- Disabling 3D updates in the populated scene: median ~8.3ms, identifying substantial rendering overhead.
- Baseline per-frame atlas pages reached 8, with 674 ground-shadow draw calls. Existing gpuDrawCalls only reported the last page; now it correctly sums all refreshed pages, so old/new color-call numbers are not directly comparable.

Changes:
1. Per-entity retained color/shadow cells; buildings update at 15 samples per simulation second, engineers/MCV at 24. Turrets retain full-rate aiming updates. Camera/world positioning and game simulation remain at existing update rate.
2. Pack animated entities into shared 8/24/64-span atlas groups rather than one render/readback per exact asset span. Preserve each entity's projection size. Static cache groups retain original resolution/key contract.
3. Cache identity includes object identity, animation time, resolution, tint, power, damage threshold, headings, posture, construction/sale/work state. Remove entries when units die/leave input. Each live entity retains at most one color/shadow pair.
4. Reuse samples without freezing fan/light/damage loops. No geometry or effects removed.

Verification:
- DAMAGE_VISUAL_PASS (8 types, exact repair restoration, no shader errors).
- DAMAGE_LIFECYCLE_PASS (radar/repair sales, explosion removal, crane clearance/cargo).
- ENGINEER_V15_RUNTIME_PASS (mouse selection, run, hit/prone/crawl, recovery).
- Cache regression validates exact repeat pixels, cache hits, damage/power/zoom invalidation and dead-entry cleanup.
Performance figures describe this measured scene, not a guarantee for arbitrary army sizes or all live browser sessions. Some slow frames remain (p95 33.4ms).

Reproduce: node client/tests/perf-v16.browser.cjs
Set PERF_REPORT=before only when running the baseline commit. CPU profiles stay local, summary JSONs are tracked.
