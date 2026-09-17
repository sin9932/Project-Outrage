# Engineer v14
Branch: codex/engineer-infantry-motion, based on b0c7e74.

Active entry: client/index.html -> game.js / sim.js (authoritative damage and movement), render.js -> tank3d.js -> engineer_art.js (render-only rig).
Added infantry_motion.js as the shared posture contract. This change opts the engineer into suppression; existing rifleman/sniper sprites are not replaced or silently squashed into prone poses.

Art: smoother anatomical/clothing volumes, reduced head size, integrated shoulder sleeves, cloth wrinkles, shaped vest, facial eyelids/skin UVs, collar, wristwatch. One thin rounded document briefcase in right hand; left hand free. No imported/copied RA2 assets.

Animations: Ready, distance-driven Run at all 8 simulation headings, Idle1 (hardhat adjustment), Idle2 (watch inspection), Down, Prone, Crawl, Up, Die. Idle actions begin after 7 stationary seconds and alternate in 10-second slots. Actual translation drives cadence, never the existence of a move order. A two-bone leg solver compensates root travel during stance. Models render live; the contact sheet is developer evidence, not an extra runtime sprite dependency.

Suppression tuning for this project: 0.24s down, 3.5s hold refreshed by damage, 0.42s up; crawl speed 38%; established prone state takes 70% damage. These numbers are project choices, not claimed vanilla RA2 constants. Death immediately removes gameplay participation, then renders a nonselectable corpse snapshot for 4.5s including fall and fade. Capture/boarding do not trigger death. Corpse fog/depth ordering follows world rendering.

Reference:
- https://modenc.renegadeprojects.com/InfantrySequences (art.ini sequence layout and facing stride; Ready/Walk/Down/Prone/Crawl/Up/Idle1/Idle2/Die)
- https://modenc.renegadeprojects.com/Fearless (ordinary infantry can go prone when attacked)
- https://modenc.renegadeprojects.com/Prone (prone animation and reduced damage)
- https://phobos.readthedocs.io/en/latest/New-or-Enhanced-Logics.html (engine-extension sequence documentation)

Validation:
ENGINEER_V14_PASS: all 8 requested sequence categories sampled, eight run headings rendered; one case; stationary blocked order has no gait; hit transitions and repeated-hit damage reduction; render poses do not mutate unit state; death snapshot/expiry; no console/shader/page errors.
ENGINEER_V14_RUNTIME_PASS: actual browser mouse selects model, left-click command moves unit, articulated run frames differ, damage transitions to prone, subsequent move crawls, safe timeout restores ready. No page errors.
Screenshots inspected: engineer-v14-sequences.png, engineer-v14-game.png.
