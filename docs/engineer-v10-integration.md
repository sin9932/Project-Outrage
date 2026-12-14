# Engineer sprite integration v10

The desktop game launcher uses this isolated checkout. The original industrial-art-detail checkout and its pending edits remain intact. This checkout copies the original client working state before adding the engineer integration; unrelated inherited edits must not be staged as engineer changes.

Asset contract: client/asset/prerendered/engineer-v10/manifest.json. 49 sequences, 159 source frames, three losslessly cropped 2048 px atlas pages. No source image resizing. Source canvas 512 px; source ground pivot (256,350) is registered at renderer center (256,256). Renderer span 6.3 gives approximately 47 px standing height at zoom 1. Direction indices are E, NE, N, NW, W, SW, S, SE. Right hand holds one closed case; left hand is empty.

The renderer selects idle, run, prone, crawl, down, up and the single shared death. Run uses six frames over a nominal 0.6-second gait; crawl uses six over 0.72 seconds, distance driven. Two transition keys follow simulation-owned down 0.24 s and up 0.42 s. Death preserves the authored 15-frame timing over 0.85 s and holds frame 14 until the existing corpse fade. Position, commands, facing, damage and suppression remain simulation-owned. New engineer pages are preloaded per team to avoid old-pose fallback on turns and death. Existing palette worker handles case color.

Changed integration files: client/js/prerendered_sprites.js; new client/js/engineer_sprite_motion.js; asset directory above. Module cache versions changed in client/js/tank3d.js, client/js/ground_shadows.js, client/js/tank_bootstrap.js and client/index.html.

Validation: source-to-atlas alpha and all visible RGBA pixels match for all 159 frames. Local selector test covers all eight directions, six run keys, down/up, crawl, held death and unchanged simulation objects. Actual Chrome game test client/tests/engineer-v10-runtime.browser.cjs passed selection, commanded movement, eight-direction rendering, animated run, hit-to-prone, crawl, get-up, common death and held corpse, with no page errors or failed requests. Evidence: engineer-v10-runtime.json and four engineer-v10-*-game.png screenshots in this directory. Both team colors were visually checked.

No gameplay behavior was rewritten. Capture, repair and transport commands were not separately exercised by this renderer integration test. No remote Git push was performed.

## Cache regression and repair, 2026-09-18

The first engineer-only test missed a whole-scene regression. Engineer startup pinning raised pinned pages to 275,530,588 bytes, above the old global 256 MiB limit. Every arriving non-pinned infantry/animation page was immediately evicted, causing missing infantry and stalled construction visuals without HTTP or JavaScript errors. Reproduced with eight buildings and eight infantry; original checkout on port 8776 did not exhibit the failure.

Fixed in client/js/prerender_page_cache.js: pinned startup residency is counted separately from a bounded 256 MiB streaming LRU working set. The just-arrived page cannot evict itself; oversized single pages receive one usable residence. Renderer metrics now report pinned bytes, streaming bytes, budget and evictions. Module versions in the entry chain were bumped to engineer10cache1.

Integrity: all 2,854 pre-existing asset files (1,025,182,411 bytes) match the original checkout byte-for-byte by SHA-256. Both original manifests have 219 sequences and all 1,242 referenced pages present. No data restoration or graphic replacement was necessary.

Validation: client/tests/prerender-page-cache.test.mjs passed pinned overflow, incoming-page residency, bounded LRU eviction, oversized pages and released pins. client/tests/cache-regression.browser.cjs passed in actual Chrome with eight building types, eight infantry facings and eight engineer facings in both colors. Power, barracks, refinery, factory, radar and repair build frames advanced and reached idle; HQ work animated. Both unit types walked, crawled and died. Final queue drained to zero, no page errors or failed requests. Resident pages remained within the measured 543,966,044-byte budget. This raises total decoded image residency relative to the original shared 256 MiB cap to reserve space for streaming art.

Evidence: asset-integrity.json, cache-before-8784.json, cache-before-8776.json, cache-regression.json, cache-fixed-buildings-infantry-engineers.png, cache-fixed-mixed-animation.png. Turret live rendering is unchanged from the original checkout and is not a cache fallback. Original worktree remains untouched.
