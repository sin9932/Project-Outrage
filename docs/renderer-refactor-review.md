# Renderer refactoring and stress tests — 2026-09-18

## Outcome
Validated improvements are active in the existing engineer-sprites-v10 worktree. Vehicle models, textures, continuous simulation headings and combat rules remain unchanged. This work does NOT achieve sustained 60 FPS in 200–500-unit combat.

The proposed whole-entity GPU compositor was implemented behind an opt-in switch, tested and rejected: its upload/Canvas-compatibility overhead outweighed the removed copies. It is not imported by the active game. This result rejects this prototype, not GPU rendering in general.

## Retained implementation
- terrain_frame_cache.js owns the static terrain raster separately from fog, ground marks, lighting, trees and entities. It invalidates on map identity, exact viewport/camera, terrain state and visible ore/gem frame changes.
- While the camera changes continuously the terrain pass draws directly, avoiding an additional offscreen rebuild/copy each frame.
- unit_overlay_cache.js shares identical selection rings and health strips within an 8 MiB bound. Existing painter order and click/hit-test logic remain in render.js. Duplicate inlined drawing was removed from the active renderer.
- Track age cohorts are combined by spatial tile before final world projection. Stamping and lifetime remain simulation-owned. Fade alpha is quantized to 1/255 during raster combination.
- Vehicle sprite working set increased from 64 to 128 MiB; projected soldier shadow cache from 192 to 512 masks. This spends additional bounded memory to reduce recreation.
- Asset/module versions were advanced for the changed entry paths. No model or animation asset was rebaked or replaced.

Approximate additional retained cache capacity above the previous version: vehicle +64 MiB, shadow masks +80 MiB, overlay <=8 MiB, terrain about 5.5 MiB at 1600×900, merged ground tiles <=64 MiB. These are explicit cache ceilings, not a measurement of total browser RAM/VRAM.

## Testing method
Chrome on the user's RTX 5080 PC; 1600×900 viewport. Same test entry and fixtures, with real mouse movement/attack orders and real game rendering/navigation/damage. Baseline requests are routed to the preserved source in docs/before-gpu-compositor-20260918/client/js without overwriting the active files.
- 72-unit comparison: perf-final-real.json from the prior optimization versus perf-refactor-final.json now. Includes construction, two move commands, diagnostic marks-off stage, 42 additional opponents and base zoom.
- Large-battle comparison: deterministic initial random seed, 200 or 500 mixed units, real move command, then half switch to the opposing side and a real attack click is issued. Units can die. Counts in labels are initial fixture counts, NOT a constant surviving population or a guarantee that every unit stays on screen.
- Camera-pan stage follows each battle.
- Simulated time, collision outcomes and surviving populations diverge across runs; measurements are indicative controlled scenario results, not frame-identical deterministic replay. Do not treat small differences as conclusive.

## Latest measured results (average FPS)
| Scenario | Previous | Current |
|---|---:|---:|
| 72-unit warm movement | 38.5 | 49.7 |
| 72-unit fixture plus opponents, combat | 27.4 | 36.4 |
| 200-unit movement | 19.4 | 25.3 |
| 200-unit initial battle | 10.6 | 14.6 |
| 500-unit movement | 14.1 | 20.7 |
| 500-unit initial battle | 8.1 | 9.9 |

Use battle-after-final-200.json for the latest 200-unit results and battle-after-500.json for 500 units. Intermediate 72-unit movement reached 67.4 FPS; the final repeat was 49.7 FPS. The report deliberately uses the final result rather than the best run.

Frame pacing remains insufficient: final 72-unit warm movement p95 41.7 ms, combat p95 50.1 ms; 200-unit combat p95 116.6 ms; 500-unit combat p95 175 ms. The target is 16.7 ms per frame.

Camera pan: 200-unit fixture 16.0 -> 14.9 FPS (p95 unchanged at 91.7 ms); 500-unit fixture 7.2 -> 10.3 FPS, but p95 166.8 -> 200 ms. Different survivors make these noisy comparisons; camera motion cannot be claimed uniformly improved.

## Regression checks
- retained-render.browser.cjs PASS: terrain reuse and invalidation on camera pan, zoom, resource changes and browser resize; real mouse tank picking; overlay cache hits and budget.
- Same real render environment and simulation time, cached versus direct terrain: mean absolute RGB error 0.00178/255, zero pixels differing by more than 8 levels. The small difference is raster composition rounding.
- ground-effects.browser.cjs PASS: radar enters idle at frame 5 at 1.8 seconds, map exterior remains dark, all four vehicle types stamp tracks and stop stamping when stopped, four destruction explosions/scorches, destroyed-building scorch, no scorch on sale, correct expiry/reset, all three soldier sprite/shadow paths, zero page/HTTP errors.
- Screenshots inspected: 200-unit combat, 500-unit movement, final 72-unit movement/combat and existing ground-effect captures.
- Changed JavaScript syntax and git diff --check passed. Existing line-ending warnings were not treated as product failures.
- No active GPU-compositor import remains. All owned test browsers close on completion. No git push/commit was performed.

## Files and rejected experiment
Production: client/js/{terrain_frame_cache,unit_overlay_cache,ground_marks,ground_shadows,vehicle_sprite_cache,render,tank3d,tank_bootstrap}.js and client/index.html.
Tests: client/tests/{play-profile,large-battle.browser,retained-render.browser,ground-effects.browser}.cjs.
Reports, CPU profiles and screenshots are under docs. The prior active source is preserved in docs/before-gpu-compositor-20260918/.
GPU experiment sources/results are retained under docs/gpu-compositor-experiment/ and perf-gpu-*.json for investigation; early GPU-direct runs had a culling defect and cannot be used as successful rendering benchmarks. The corrected cached variant remained slower than the production baseline.

## Remaining work
The current Canvas/WebGL bridge still incurs image preparation/composition and first-use stalls. A direct GPU renderer needs a different treatment of overlays, texture residency and draw ordering than the rejected compatibility adapter. Large-scene simulation versus render costs should be measured separately before choosing the next architectural change. This report does not claim that another unmeasured rewrite will automatically reach 60 FPS.
