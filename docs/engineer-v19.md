# Engineer traced 3D rig v19

This replaces the rejected v18 native sprite substitution, already reverted by 7be8b76. The source GIF is a choreography reference only; no original GIF pixels are runtime assets.

## Ownership and dimensions
- engineer_art.js owns mesh construction and renderer-only travel/idle state.
- engineer_motion.js owns keyed poses, grounded two-bone IK, prop choreography, and a shared clip selector.
- Both 3D fallback and baked sprite selection use the same clip selector. Simulation position, heading, suppression, orders and damage remain authoritative and untouched.
- Rig coordinates: +Y up, +Z forward; hull scale 1.34, world scale 20, orthographic span 8. Ready alpha bounds measure 45.96–47.38 screen pixels at zoom 1; existing infantry approximately 46–48.
- _artClip is a developer baking override, gated by OUTank3D.baking. Runtime selects from actual movement and suppression/death state.

## Choreography
- Six running keys follow reference E-facing frames 44–49: contact, passing, recovery, opposite stride. Movement phase advances only with actual translation, normalized by the unit speed and clip duration. A blocked order does not jog.
- Six crawling keys follow frames 122–127: forward reach, elbow plant/pull, lateral knee recovery, low pelvis, brief chest recoil. IK bend-circle selection keeps elbows at least .09 hull units above the ground and ankles at least .10.
- Fifteen standing death keys follow frames 134–148: recoil, raised arms, knees buckle, backward fall, supine settle. Feet remain grounded; the released case tumbles and lands beyond the head on the ground plane.
- Idle clips follow the overhead signal in 56–70 and two-hand case inspection in 71–85. Case inspection does not currently include a hinged lid.
- Down/up transitions use a grounded crouch-to-prone chain and preserve the existing simulation durations .24/.42 seconds. A distinct prone-death clip is retained.
- Reference key poses are interpreted in 3D from one low-resolution projection. Other headings rotate the same rig; this is not a pixel-identical reconstruction of every original heading.

## Rendering and validation
- 80 engineer sequences generated from the actual Three.js rig; v19 atlas PNGs total 12.87 MB. Building pages are reused from v17 without changing construction timing.
- Three rounds of rendered review corrected floating/ungrounded death legs, case inspection hand contact, and elbow ground penetration. Final contact sheets inspected for crawling and all eight corpse headings.
- engineer-v19-runtime.browser.cjs PASS: selection, movement, damage suppression, crawling, recovery, corpse animation frames and no browser errors.
- engineer-v19-joints.browser.cjs PASS: 61 samples each of run/crawl/down/up/death; finite grounded foot/elbow trajectories. Worst crawl elbow center .09 and ankle .105 hull units.
- engineer-v19-scale.browser.cjs: actual-game infantry/engineer/sniper comparison captured at zoom 2.
- perf-v19.browser.cjs: 80-engineer crowd, median 8.4 ms / p95 16.7 ms, render portion 1.23 ms; forced low FPS clock ratio .979. Headless Chrome measurements on the connected PC; not a guarantee for every live scene.
- Exported 10 GIFs decoded completely and transferred bytes verified. Repeated final frames may be merged by GIF encoding while preserving their duration.

## Reproduce
Run client/tests/bake-engineer-v19.cjs, then client/tests/pack-engineer-v19.py, then the v19 browser checks and client/tests/export-engineer-gifs-v19.py. Browser scripts currently use this workstation's Chrome/Playwright paths, consistent with earlier project tools.
