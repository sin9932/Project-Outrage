# Visual v13: industrial motion, battle wear, human engineer

Implemented on codex/power-damage-human-engineer, based on 7526416.

- Power stacks contain independently pulsing emissive cores. Red health switches to clipped, jagged stack shells at distinct heights, lowered cores and intermittent light.
- Instanced damage attribute controls shell-impact soot, scorched paint, exposed edges and upward soot deposits per building. Healthy neighbours keep their own finish. Repair restores original geometry and materials.
- Twelve ventilation rotors across HQ (2), factory (2), barracks (2), refinery (3), repair (2), power (1) animate before batching. Power loss and selling stop drive motion; red health introduces slow, uneven or stalled motion.
- Engineer now has grey fabric workwear, protective vest/harness, yellow hardhat, visible facial features, black boots and two team-colour toolboxes (one open with tools), following the user's eight-view reference. Articulated pelvis, torso, knees, ankles, shoulders, elbows and wrists use distance-driven gait, idle breathing and carried-tool motion. Organic materials bypass industrial metal weathering.
- All animation state remains in renderer caches, without modifying game position, health or orders.

Reference study: https://ppmforums.com/topic-45735/ra2-allied-power-plant-smoke-trails/ (community RA2 power-plant animation modification and normal/damaged imagery, not an official source). No downloaded art is embedded in the game.

Validation on local Chrome:
- VISUAL_V13_PASS: 12 rotors rotate; unpowered rotors stationary; diagnostic calls preserve unit state; power pulse and damage frames differ; knees articulate; no browser/shader errors.
- DAMAGE_VISUAL_PASS: 8 building types visibly damaged; exact repaired-frame restoration; red threshold unchanged; no baked destruction asset requests.
- VISUAL_V13_RUNTIME_PASS: actual mouse selection and left-click move work; engineer travels and knee poses vary. Sample scene median frame 33.4ms, p95 50ms, 28 GPU draw calls (headless local sample, not a full-game performance guarantee).
- DAMAGE_LIFECYCLE_PASS: healthy/damaged radar and repair sell through reverse assembly, no duplicate refund; crane clearance and attached cargo pass; destruction leaves no geometry/occupancy ghosts and blast covers removal.

Evidence: visual-v13-{check,damage,runtime,lifecycle}.json and PNGs.
