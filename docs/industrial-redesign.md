Historical revision 8 notes. Current yard, movement and effects: [yard-v9.md](yard-v9.md).

# Industrial redesign and gameplay verification
The supplied three reference images guide physical architecture, not only recoloring.
Factory: rebuilt low barrel vault, six structural bays, deep arched entrance with locking pins, domed cylindrical control room, swept fins, separate turbine columns and rear compressor bank. The 4x3 foundation and exit direction remain unchanged.
Yard: replaced sloped shoulder armor with cylindrical machinery drums, load piers and braces; lengthened the workshop; replaced the wedge cabin with a round observation room and folding fins; moved the crane and updated its work solution. Foundation remains unchanged. The folded fins now stow along the MCV length, retaining its 2.968 x 7.912 m ground bounds and 0.8 mobile scale.
Broad metal surfaces and lighting are neutral; faction identity uses the mast, control collar and factory ridge. Small functional lights/safety markings retain their roles.
IFV: continuous authoritative hull/turret motion now handles movement, aiming and idle tracking. Renderer reads passKind to select missile pods, rounded infantry turret, long sniper barrel or engineer repair head. Hidden modes remain separate rigid branches during material batching.
Explosion: removed 54 streak particles and both streak draw branches; reduced remaining burst particles from 62 to 20; core lifetime 1.15 -> 0.45 s, HQ sprite frame duration multiplied by 0.6.
Performance: retain WebGL backing storage between atlas pages instead of repeatedly reallocating it; adjust color/shadow copy rectangles. Warm atlas shader variants during asset loading to avoid first-combat compilation stalls.
60-unit moving/combat A/B, same new models: repeated-resize baseline combat render median 13.6 ms, p95 19.4, max 187.3. Final median 7.0, p95 12.6, max 31.6. Explosion phase median 16.2 -> 9.5 ms. These are CPU render-call timings, not end-to-end FPS guarantees; startup is heavier and occasional frame spikes remain.
An initial benchmark fixture inadvertently allowed victory and stopped simulation; those earlier test-results files are superseded by docs/redesign-performance-before.json and docs/redesign-performance-final.json. Final fixtures retain both teams and assert advancing simulation plus actual target damage.
Browser verification: eight movement headings; four passenger modes and unloading; building footprints and MCV dispatch; deployment/repacking scale continuity; seven 3D shadow masks; crane Work queue and exact idle endpoints; destruction bursts contain no streaks and expire within 750 ms. No reported JavaScript errors.
Also fixed isBlockedWorldPoint retaining inactive buildings with positive HP, relevant to sold/replaced structures.
Not claimed: final RA2 prerender quality across the entire roster, guaranteed 60 fps, or GitHub publication. The visual redesign in this pass targets the construction yard and factory.
