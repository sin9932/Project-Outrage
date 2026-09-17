# Prerendered animation v17

The prior 33 ms elapsed-time clamp slowed simulation, construction, and economy below 30 FPS. The game now divides elapsed time into small simulation steps (250 ms maximum catch-up); UI/minimap work runs once per display frame.

Building idle, damage, construction/sale, yard work, refinery work and engineer animations use 125 baked sequences. Team palette conversion runs in a worker. Decoded page memory is bounded to 192 MiB. Moving vehicles, aimed sentries and factory dispatch retain the geometry renderer. Missing/unloaded pages fall back to geometry.

Engineer gait state is shared by the rig and sprite selector. Actual displacement drives run/crawl; a blocked order does not jog. Crawl keeps the belly/pelvis low with lateral leg pushes and alternating forearm pulls. Standing death recoils and falls backward, releases the case, and settles supine. Prone death has its own sequence. Corpse lifetime and interaction removal remain simulation-driven.

Bake source: client/tests/bake-sprites-v17.cjs, pack-sprites-v17.py. ENGINEER_ONLY=1 regenerates engineer source frames. The baker isolates its render calls from background game rendering; otherwise background frame cleanup resets gait between exports. Motion GIF export: export-engineer-gifs-v17.py. Raw frames are temporary, packed runtime atlases are committed.

Validation on DESKTOP-5045DKC, headless Chrome, 1600x1000:
- perf-v17: base median 8.4 ms / p95 16.7 ms; renderer preparation 1.13 ms. 80-engineer scene 1.55 ms. Forced 50 ms frame workload: simulation/wall-clock ratio 0.980. No page errors.
- engineer-v17-runtime: real mouse selection/movement, suppression, crawl, recovery, death removal and advancing prerendered death frames passed. Screenshots inspected.
- sprites-v17-clock: six building types finished with wall/simulation drift below 0.3 s under forced slow frames; construction intermediate states and sprite frames observed.
- sprites-v17-lifecycle: radar/repair sales, normal/red health, refund once, occupancy release, explosion-only destruction, crane clearance and selection passed.
- All 10 motion GIFs decode through the final frame; 8 directions per motion. These previews use the exact baked animation frames, with ground translation for run/crawl.

Limits: fixed isometric viewpoint, finite baked frame rates, first-use pages load asynchronously, 250 ms catch-up cap protects against long background pauses. Numbers above are measured test scenes, not a universal FPS guarantee.
