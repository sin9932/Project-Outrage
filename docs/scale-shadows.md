# Mobile scale, faction identity, and ground shadows
Mobile MCV uses scale 0.8; deployed yard retains 1.98. Smoothstep over deployment progress connects the endpoints in both directions. Factory release clearance uses the mobile scale.
Measured same-heading bounds: tank length 6.210, mobile MCV length 7.912 (1.274 times tank); MCV width 2.968. This is a presentation choice informed by references, not a claim of exact original RA2 dimensions.
Yard and factory ground footprints remain unchanged: yard fill 1.008 x 0.997; factory fill 0.995 x 0.991 (4 x 3 tiles).
Faction color is concentrated on the yard mast and one central factory roof bay. Small fascia, roof, crane, equipment, cargo, and hub markings are neutral metal.
GroundShadows projects posed visible geometry along the key-light direction. Underground assembly fragments are clipped. Masks are unioned before entity drawing and composited at 32% opacity, respecting entity visibility filtering. Settled yards cache both color and shadow frames.
Shadow rasterization uses half resolution, then filtered upscaling. On this machine, the 63-unit browser scene measured median 41.8 ms / p95 50.1 ms (previous full-resolution shadow pass: 49.9 ms median). This remains slower than the previous no-shadow renderer (~33 ms); 60 fps is not claimed.
Validation: scale-shadows.browser.cjs, architecture.browser.cjs, industrial-art.browser.cjs. Deployment/repacking endpoints and intermediate scales match; seven isolated 3D assets have nonempty masks with max alpha 82. No browser/shader errors. IFV rendering does not mutate simulation pose; engineer movement passes.
References inspected:
- https://cncnz.com/games/red-alert-2/allied-structures/
- https://cncnz.com/games/red-alert-2/allied-units/
- Original game screenshot in https://suburbankillbot.blogspot.com/2017/04/tiberian-sun-vs-red-alert-2.html
The reference screenshot informed the restrained large metal surfaces, concentrated ownership markings, and consistent directional ground shadows.
