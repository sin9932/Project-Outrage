# Infantry 3D conversion v21

The old infantry was a collection of source sprite sheets. This adds an authored 3D human rig, armor and AK47, then renders that rig offline for the existing depth-composited game renderer. Source reference pixels are never used as new runtime art.

## Appearance and choreography

The supplied eight-direction design and client/asset/sprite/unit/inf sheets informed the steel helmet, beard, chest/back armor, faction-colored pauldrons, brown webbing/ammunition pouches, knee armor and boots. The AK47 includes walnut stock/foregrip, blued receiver, curved box magazine, barrel/gas tube and sights. Source art has a drum; the requested AK47 uses a curved magazine.

Additional motion reference: https://cnc.fandom.com/wiki/Conscript_(Red_Alert_2)?file=Conscrip_animation.gif (300 frames, retrieved from the public image CDN). Reviewed keys: run 38-43, idle 56-85, crawl 122-127, backward death/rifle release 134-148, standing fire 200-205 and prone fire 248-253. The reference is choreography guidance translated into the new rig, not an exact pixel reproduction.

Rifleman motion supplies ready, run, two idles, fire, down, prone, crawl, prone fire, up and normal death in eight directions. Wrist IK shares explicit rifle grip coordinates with diagnostics. The left arm reaches/plants during crawl while the right retains the rifle. Muzzle effects attach to the posed weapon. Existing damage, targeting and movement orders remain simulation-owned; infantry now opts into the existing suppression/prone system.

Per the latest owner correction, both engineer and infantry always play the normal standing backward death, including when killed while prone. No prone-collapse or roll-death sequence is selected or included in the active manifest. The deliberate posture change at death follows that instruction.

## Engineer running correction

Eight cyclic contact/passing/flight keys replace the uneven run loop. Periodic interpolation closes the wrap seam. Forward lean, push-off and a flight phase make the action read as running. The engineer cycle is 0.32 seconds and still advances by actual traveled distance. Simulation speed is unchanged. All run directions are prepared and pinned in the existing bounded sprite cache, preventing cold page loads from holding/skipping run frames.

## Ownership and rendering

Shared human anatomy and IK remain in engineer_art/engineer_motion; infantry equipment and choreography are isolated in infantry_art/rifleman_motion. Dimensions are hull metres, +Y up and +Z forward, using the same model/world scale as the engineer. Infantry picking now uses the posed rig and authoritative position. Renderer-owned corpse records retain compatibility aliases for old engineer diagnostics.

The v21 manifest references unchanged v20 buildings and unchanged v19 engineer clips. New infantry and engineer run frames are 384px, alpha-cropped and losslessly packed. No runtime live-geometry fallback is introduced for known sprite sequences. The 256 MiB cache budget remains.

## Review and validation

Visual review found and corrected over-rounded/open shoulder shells, rigid guard posture, overextended rifle reach (particularly prone support hand), discontinuous down/up endpoints and the wrong initial death choreography. Final stable-scale contact sheets and game screenshots were inspected. The review page has twelve eight-direction GIFs, including the revised engineer run.

- Rig test: both rifle wrists match grip targets across ready/run/fire/prone/prone fire/down/up, maximum measured error about 2.2e-15 hull units. Engineer phase 0 and 1 match exactly. Loop edge displacement is smaller than the largest normal step.
- Runtime test: clicking, actual movement, firing/damage, suppression/crawl, and death passed. Killing both units while prone produced only engineer-die and infantry-die sequences.
- Continuous engineer run sampling advanced by 0 or 1 frame per sampled browser frame, with no larger discontinuity in that run.
- Local headless Chrome run: start click to running 3,552 ms. A 48-unit mixed infantry/engineer movement scenario had p95 frame interval 8.4 ms and maximum 16.8 ms, with zero live GPU draw calls for the scene. These are scenario measurements, not a universal performance guarantee. Browser errors: none.

Reproduction: bake-infantry-v21.cjs, pack-infantry-v21.py, review-infantry-v21.py, infantry-v21-rig.cjs and infantry-v21-runtime.browser.cjs in client/tests. Open /tests/infantry-v21-review.html on the game server for GIF review.
