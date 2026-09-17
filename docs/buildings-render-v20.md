# Building rendering v20

Buildings previously used different source pixel densities, and factory dispatch fell back to expensive live geometry. Startup synchronously warmed shaders for architecture that should have stayed prerendered.

## Changes

- All building atlases use full-detail geometry and a uniform target density of two source pixels per screen pixel at zoom 1 (dimensions rounded to 16 pixels).
- Factory dispatch, closing, air and damaged variants remain prerendered. HQ sale tails remain prerendered too. Missing pages hold a cached frame instead of invoking heavy live geometry.
- Lossless sparse PNG packing stores unchanged backgrounds once. The v20 PNG assets occupy 457,452,603 bytes on disk; decoded sprite images have a 256 MiB LRU budget. Initial pages and short HQ sale tails are prepared before gameplay.
- Shader preparation covers live vehicles and aimed turrets only, asynchronously compiling both shadow variants. Preparing/warming guards prevent partial initialization from triggering synchronous gameplay draws. Preparation yields between models and warm draws.
- Uniform high-quality smoothing; aimed turret resolution matches the building bake. Simulation construction duration, footprints, production rules and engineer v19 animation behavior are unchanged.

## Validation

Measured on the local Windows PC using headless Chrome, a fresh browser and the local game server. These are scenario measurements, not a universal frame-rate guarantee.

- Start click to running: 11,626 ms before; 4,978 ms after.
- Longest recorded main-thread task: 8,631 ms before; 350 ms after.
- First five gameplay seconds after preparation: maximum frame interval 8.5 ms; zero intervals over 50 ms.
- Actual completed production orders spawned tank, IFV, harvester and MCV. Dispatch maximum frame intervals were 24.9-25.0 ms; no intervals over 50 ms. Released vehicles still use live rendering; the factory itself used zero GPU draw calls in the mid-dispatch assertion.
- Visual checks passed for construction, completion, damaged factory, reversed radar/repair sale, HQ sale tail and aimed turret transition. Idle/dispatch/damage screenshots were inspected for consistent quality.
- Lossless reconstruction passed for 314 sampled color/shadow frames. Engineer movement, selection, prone, crawl, recovery and death regression passed. Browser errors: none.

## Reproduction

Use client/tests/bake-buildings-v20.cjs then pack-buildings-v20.py to regenerate assets. validate-building-atlas-v20.py checks reconstruction against bake output. render-v20-profile.cjs measures cold preparation and real factory orders; buildings-v20-visual.cjs checks lifecycle rendering; engineer-v20-runtime.browser.cjs checks the preserved engineer behavior. Detailed release measurements are summarized in render-v20-results.json.
