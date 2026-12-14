# Ground effects and building continuity — 2026-09-18

Applied to the existing isolated engineer-sprites-v10 worktree. Pre-change files are preserved under docs/before-ground-effects-20260918-110218. No push performed.

Changes:
- Radar idle starts at baked frame 5, matching the build endpoint (bake angle difference under 0.006 rad), then eases to the 3.84-second rotation. Phase follows placement time, not map time or first visibility.
- Sparse sprite patches are composed at integer native pixels before resampling. The independent composition cache is capped at 48 MiB and does not pin atlas pages.
- Canvas exterior has an opaque dark green base, including when clouds and fog-off are active.
- World-space vehicle marks sample authoritative simulation motion every 6 world units, distinguish tread/tire profiles, and stop on stationary units. Teleports and hidden movement do not draw connecting trails.
- Vehicle combat deaths produce fire, debris, smoke and ground scorch through centralized death handling.
- Building combat deaths produce footprint-scaled scorch; selling and other removals do not.
- Track life: 20 simulation seconds. Vehicle scorch: 45. Building scorch: 75. Fade occurs over the final 35%; caps are 6,000 paired track stamps and 192 scorch marks.
- Ground marks are drawn after terrain and before fog, structures and unit shadows; match reset clears them.

Validation:
- node syntax checks passed for changed gameplay/render modules.
- Actual Chromium game test client/tests/ground-effects.browser.cjs passed: construction completion at age 1.8 selected radar idle frame 5; rotation reached all quadrants; exterior pixel [14,19,15,255]; all 4 vehicle kinds left tracks and produced 4 explosions/4 scorches; stationary counts stable; building death adds a scorch; sale does not; lifetimes expire independently; infantry/engineer/sniper sprites and shadows remain present. Zero page errors or failed HTTP assets.
- Inspected fan close-up: patch rectangle seams absent. Inspected in-game vehicle tracks and vehicle scorch captures.
- Separate module checks passed for distance sampling, stop, teleport, fog, expiry and reset.

Evidence: ground-effects-report.json and ground-effects-*.png in this directory.
