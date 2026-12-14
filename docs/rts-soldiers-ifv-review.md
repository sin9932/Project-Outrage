# RTS soldiers and IFV review

Implemented in isolated worktree `codex/engineer-sprites-v10`; original checkout and its edits are preserved.

- Original infantry PNG idle/run/fire/death restored; no rifleman GLB request. Sniper remains 2D.
- Shared animation key cadence: 40 ms. Engineer run/crawl: six keys in 240 ms, independent of world movement speed.
- Infantry, engineer and sniper share a 47 px standing crown-to-sole reference at zoom 1. Eight directional constants exclude the sniper barrel above the head. A direction's scale stays constant through all movement frames; posture and stride retain their authored shape.
- Same ground-shadow layer as buildings; masks come from the visible soldier frame. Flat projection for prone/death. Renderer-owned bounded mask cache.
- Healthy radar idle: all 96 frames resident, full rotation in 3.84 s. Loop seam pixel difference 7.23 versus neighboring-frame difference 7.14.
- Harvesting requires no pending path, no rotation/flow movement, zero velocity, and no displacement during the simulation tick. Cargo gained only while stationary in 151 audited ticks.
- Base movement speeds: IFV 528 (+10%), infantry/engineer 180 (-10%), sniper 153 (-10%). Existing global game-speed multiplier retained.
- IFV capacity remains ONE, explicitly selected by the owner. A group click creates an ordered passenger queue. One approaches a free cardinal side while the others wait at distinct positions. Unloading advances the queue. New commands cancel a passenger's reservation; moving carriers update approach positions. Dead passengers are pruned; destroyed carriers cancel boarding.
- Boarding range accounts for infantry subslots within an adjacent tile. Boarding clears old navigation, targeting and selection state. Manual and AI boarding share one state transition.

Actual-browser verification:

- `client/tests/boarding.browser.cjs`: three soldier types, loading/unloading, full carrier, group queue, unload-to-next, cancellation, moving carrier, building detour, carrier destruction. PASS, zero browser errors.
- `client/tests/final-review.cjs`: 48 direction/state samples, constant scale across 12 movement samples, six-unit queue (one inside/five outside), distinct waiting goals, zero waiting drift, dead queue-head removal. PASS.
- `client/tests/rts2d.browser.cjs`: original PNG rendering, picking frame integration, frame-matched shadows, animation cadence, six building types, full radar loop, stationary harvesting and movement tuning. PASS.
- `client/tests/rts2d-visual-combat.browser.cjs`: picking, actual infantry damage, original 2D deaths and corpse shadows, radar quarter views and loop seam. PASS.
- `git diff --check` and JavaScript syntax checks: PASS.

Images and machine-readable reports are beside this document. Source art is preserved; scaling does not redraw anatomy or remove natural stride-height changes.
