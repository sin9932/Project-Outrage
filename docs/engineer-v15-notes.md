# Engineer v15 ? direct RA2 GIF reference
Base d9cf8ce; branch codex/engineer-ra2-reference.

Reference supplied by owner:
https://cnc.fandom.com/wiki/Engineer_(Red_Alert_2)?file=RA2_Engineer_animation.gif
Actual GIF fetched from https://static.wikia.nocookie.net/cnc/images/3/38/RA2_Engineer_animation.gif/revision/latest
76x80, 252 frames; inspected full sequence contact sheet and running frames 14?19 and 38?43. Reference excerpts are developer comparison evidence only and not loaded by the game.

Reworked rather than retaining the grey harness mannequin:
- Ivory shirt with cuffs, khaki trousers, open faction-colour vest, larger faction-colour document case, yellow hardhat. Broader body, shaped jaw, shoulder underlaps and softened garment contours.
- Removed tubular harness rails and chest bib; V-shaped vest opening follows shirt surface.
- Six authored running keys for shoulder/elbow motion, stronger forward weight shift, lower pelvis/contact poses. Two-bone stance legs remain linked to world displacement. Case follows swinging carry arm with restrained lag instead of cancelling all rotation to remain vertical.
- Free hand loosely clenched instead of open tray palm.
- Death releases the case onto the ground independently of the falling hand.
- Existing eight headings, two idle actions, hit/down/crawl/up gameplay and corpse cleanup remain.

Validation:
ENGINEER_V15_PASS and ENGINEER_V15_RUNTIME_PASS: one case; eight headings and all motion-state samples; blocked move does not jog; actual mouse select/move, hit suppression, crawl command and automatic recovery; renderer does not mutate gameplay state; death/expiry; no browser/shader errors.
Visual review: engineer-v15-reference-comparison.png places original frames 38?43 above six corresponding model samples. engineer-v15-reference-comparison.gif compares running cycles. Differences remain because the game uses new 3D geometry rather than copying the source SHP.
