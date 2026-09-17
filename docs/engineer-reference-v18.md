# Engineer reference sprites v18

The v17 human rig approximated the requested motion incorrectly. This revision explicitly replaces its active engineer presentation with the actual supplied RA2 GIF frames. It does not claim to be a newly modeled high-resolution character.

Source: https://cnc.fandom.com/wiki/Engineer_(Red_Alert_2)?file=RA2_Engineer_animation.gif
Original GIF, SHA-256 and extraction metadata are retained under client/asset/engineer-reference-v18. The fixed original canvas pivot is preserved; frames are never individually centered or stretched.

Native sequences:
- Ready: 0 + facing.
- Run: 8 + facing*6, six frames.
- Idle 1/2: 56/71, fifteen frames each.
- Prone/crawl: 86 + facing*6, one/six frames.
- Standing backward death: 134, fifteen frames, hold endpoint.
- Down/up: 212/228 + facing*2, two frames / 0.2 seconds.
- Death while prone: grounded tail of second death, 161-163; no standing-up transition.
Source facing order N,NW,W,SW,S,SE,E,NE maps to game E,NE,N,NW,W,SW,S,SE via (gameDir+6)%8.

Reference pixels retain their original low resolution; nearest-neighbor display avoids blurring poses. Red faction ramp is remapped to the current team color. The original drawn shadow remains part of the source frame; no second generated shadow is added.

infantry_visual.js shares the existing infantry/sniper scale (0.11) and approximately 430-pixel body-height basis. Engineer's approximately 26-pixel native body is scaled to the same 47.3-pixel nominal height at zoom 1. Size comparison screenshots at zoom 1 and 2 were inspected. Source helmet/pose and weapon silhouettes account for small direction-to-direction differences.

Renderer state tracks displacement; blocked move orders cannot advance gait. Native six-frame cycles take 0.6 seconds at nominal speed, with actual travel advancing frames. Idle and death use simulation time. Position, orders and combat remain simulation-owned. Picking uses the visible sprite body rather than the old rig.

Validation:
- 192 rendered frames compared against independently calculated reference sequence indices and all visible RGBA channels: zero mismatches.
- Actual mouse selection, run, suppression, crawl, standing recovery and backward death passed. Death source indices advance through 134-148 and hold 148.
- 80-engineer stress scene: median frame 8.4 ms, p95 16.7 ms, renderer preparation 1.12 ms, no page errors (headless Chrome on the user's PC).
- Native motion GIFs are exported through the game selector, not from a separate animation implementation. Individual GIFs and a side-by-side original/death-output comparison were decoded and visually checked.

Developer tools: engineer-v18-runtime.browser.cjs, engineer-v18-export.browser.cjs, engineer-v18-compare.py, engineer-v18-gifs.py, perf-v18.browser.cjs.
