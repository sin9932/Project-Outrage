# Building damage and sale revision 12

- Branch: codex/damaged-building-loops; based on 279a95a.
- Complete destruction removes gameplay state immediately under an explosion.
  Baked fracture assets are not loaded and no building-collapse ghosts are spawned.
- Red health is the same strict <20% threshold as the health bars.
- Eight building types have fractured mesh variants and deterministic loose-part loops.
  The radar reflector, yard boom, factory roof, repair bridge and other service
  equipment retain their original materials with darkened broken surfaces.
- Lights flicker irregularly per building. Repair restores intact geometry and lighting.
- Rendering does not mutate health, production, ownership, position or orders.
- Crane bearing clearance is 2.1 hull-local metres with a visible extension collar.
  The hoist compensation preserves its cargo attachment. Restore-before-pose avoids
  repeated sampling accumulating offsets.
- Radar and repair sales use the shared simulation sale-finalization path.
  Reverse construction, footprint retention, operational status and one-time
  refunds now match other animated building sales. Part-built sales start at
  their current construction progress.

Validation:
- building-damage.browser.cjs: eight types change rendered pixels, restore exact
  intact pixels, honor red-health boundary, and keep entity state unchanged.
  No fracture-asset requests or runtime/shader errors.
- building-damage-lifecycle.browser.cjs: normal Start and mouse selection, death
  explosion coverage, absence of collapse ghosts, four intact/damaged sale cases,
  single refunds, and final footprint release.
- Crane sampled over 33 work poses: minimum boom-to-hall bounding-box gap
  0.20169 renderer world units; cargo/gripper lateral error below 0.001.
- Syntax checks and git diff --check pass.
