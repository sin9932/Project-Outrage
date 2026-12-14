# Slowdown investigation — 2026-09-18

Active worktree: F:/repos/project_outrage/branch/engineer-sprites-v10. No commit/push, prior modifications preserved.

## Reproduction
Chrome/Playwright, real local game at port 8784, 1600×900 viewport, NVIDIA RTX 5080 with hardware Canvas/ANGLE D3D11 confirmed via CDP. Start game and deploy MCV using mouse and D. A controlled fixture creates 72 mixed units and eight additional buildings; actual left mouse movement commands are checked (72 accepted), then 42 opposing units are spawned and an actual attack command is issued. Shots are verified (13 before, 15 after). AI is disabled for controlled stress stages. This is a controlled real-engine interaction test, not an unattended ordinary full match. Profiling adds overhead; combat state and deaths diverge with time-step/randomness, so values are measured observations, not universal FPS guarantees.

## Identified causes
1. Repeated high-quality minification of large sprite images. A fixed units/camera comparison gave roughly 31 FPS using high-quality filtering every frame and 85 FPS using low-cost filtering. Removing 3D preparation alone gave only 32 FPS, removing shadows 41 FPS. This isolates significant raster/filter cost beyond JS simulation.
2. Thousands of ground marks individually transformed and drawn each frame: 13.92 ms average CPU submission in warm movement before optimization.
3. Runtime vehicles repeated equivalent 3D poses and shadow capture work. The pose cache now shares render results; changing weapon mode, color, heading, turret, recoil, cargo, damage band or docking state invalidates keys.

## Changes
- Retain ground tracks in bounded raster tiles, with one-second age cohorts for gradual fade. Original simulation-owned sampling/lifetime remains. One-second cohorts can finish fading up to one second earlier; raster tile capacity is bounded to 256 × 256² RGBA tiles (64 MiB).
- Bounded 64 MiB shared vehicle color/shadow cache at display resolution. 128 yaw bins and 8 wheel phase bins apply only to displayed poses; aiming/navigation physics remain continuous.
- Bounded 64 MiB prefiltered immutable sprite cache: high-quality reduction once, then near-1:1 reuse. Sparse building patch composition remains at native pixels before filtering, preserving the fan seam fix.
- Both shadows and colors import the same prerendered sprite module version.
- No assets deleted, no effects disabled in the final build.

## Measured comparison
Reports: perf-before-real.json and perf-final-real.json.

| Scenario | Before FPS | After FPS | Before/after p95 frame ms |
|---|---:|---:|---:|
| Initial base | 115.8 | 117.1 | 8.4 / 8.4 |
| Moving while construction completes | 18.0 | 36.2 | 66.7 / 50.0 |
| Warm 72-unit movement | 16.4 | 38.5 | 66.7 / 50.0 |
| Diagnostic movement without marks | 25.7 | 40.5 | 50.0 / 41.7 |
| Combat | 16.2 | 27.4 | 91.7 / 74.9 |
| Base zoom after combat | 53.4 | 108.4 | 25.1 / 16.6 |

Warm ground-mark draw submission fell from 13.92 to 0.31 ms. Simulation averages were 0.58 to 0.54 ms per tick during movement and 1.28 to 1.18 ms during combat; simulation was not the dominant measured cost. Combat still averaged 6.51 ms sprite preparation and 18.69 ms full render submission, with 4 long tasks and initial shader/asset/cache stalls. Heavy combat remains below 60 FPS; this work does not claim all stutter removed.

## Verification and artifacts
- ground-effects.browser.cjs passed: radar begins idle at frame 5 exactly at build age 1.8 s; dark map exterior; moving and stopped tracks; all four vehicle death explosions/scorches; destroyed-building scorch; selling creates no scorch; lifetime/reset; all three soldier sprites/shadows; zero page or HTTP errors.
- Visual inspection of perf-final-real-moving.png and perf-final-real-combat.png confirmed terrain marks, vehicles, shadows and effects remain visible.
- vehicle-cache.browser.cjs verifies repeated reuse, simulation object unchanged, four distinct IFV weapon modes, tint, hull and turret direction, docking gate and recoil visual changes; cargo and damage states invalidate cache (their pixels need not differ in the tested view).
- Node syntax checks and git diff --check passed. Existing unrelated CRLF warnings were left alone.
- CPU profiles retained beside each report. perf-before / perf-after are preliminary experiments with an incorrect right-click move interaction; do not use those as the final comparison. The *-real reports verify actual left-click movement.
- Reproduce baseline: set PERF_BASELINE=1 and PERF_TAG to a new name, run node client/tests/play-profile.cjs. The route serves preserved pre-performance source. Unset PERF_BASELINE for current build.
