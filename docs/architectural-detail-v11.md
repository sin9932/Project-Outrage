# Architectural detail, revision 11

## Coverage and model contract
The active BUILD table defines exactly eight building types: hq, power, refinery, factory, barracks, radar, repair, turret. No civilian building kind or civilian spawn is defined; existing civ checks are guards. Power was the only remaining sprite-only building and now has a renderer-native 3D asset.

All new geometry uses metres with +Y up and the existing 20 world units/metre scale. The new power plant keeps the 2x2 footprint: the chamfered foundation measures 10.85 x 10.85 m including bevels, against 11 x 11 m occupied ground. Its maximum solid height is 10.395 m. The source silhouette is client/asset/sprite/const/normal/power/power_idle.png: three staggered cylindrical stacks, lower boiler bases, two front transformer cabinets and central generator coupling. Team colour is concentrated on stack collars and cabinet fields; structure, pipes and concrete remain neutral.

## Files and integration
- client/js/power_art.js exports createPowerPlant(), returning the same model/hull/base/body/materials/extraParts/config shape as createBuildingArt().
- client/js/architectural_detail.js exports addArchitecturalDetail(kind,hull). Invoke once on each prototype before material traversal, fracture snapshots and merging.
- Power construction/selling must use the existing _power build and sale timestamps.
- The factory detail follows WallL, WallR and Equipment nodes, preserving the assembly clip.
- HQ/MCV details are retained in their authored articulated GLB. The retrofit deliberately avoids unparented dressing that would float outside the folded vehicle.
- No simulation, footprint, pathfinding, damage or selection state is changed by these modules.

## Structural additions
Barracks gains service cable races, captive hatch hardware, roof access and cast frame anchors. Refinery gains a rear grated catwalk, pressure crossover, service wiring and arch footings, with all new geometry left of x=2.04 m (the docking lane begins beyond x=5.3 m). Radar gains rear reflector stiffeners attached to the rotating dish, feed conduits and foundation anchors. Repair gains exterior hydraulic lines, service hatches, crane access ladder and hoist flange. Factory gains wall conduits, a service gangway and control-drum ladder. Power has real hollow exhaust throats, stacked shell seams, ladders, radiator fins, curved pressure lines and drainage. Refinery mouth cylinders were also opened and lined with recessed soot throats. All four procedural building aprons have a visible concrete wearing course with expansion joints.

## Verification
client/tests/architectural-detail.browser.cjs executes imports and geometry checks in Chrome against the running game origin. It passed finite-coordinate, named-material, bounds, footprint, docking-clearance and geometry-budget assertions. Report: docs/architectural-detail-v11.json.

Before renderer batching, triangle counts including added details were power 13,814; barracks 8,310; refinery 13,528; radar 12,302; repair 6,980. This structural test does not establish final lighting quality, physics-bake quality or game frame rate; those require the integrated render and gameplay verification.

## Final sentry material pass
The sentry now reserves faction colour for Top_silver_panel. Team_foot*, Base_flange and Orange_barrel_band* use neutral machined edges; Orange_receiver uses silver armour; Ammo_drum* and Belt_housing use dark steel. Browser verification confirmed 55 meshes and every geometry reference/world matrix unchanged, with 20 material assignments changed and no page errors. See docs/realism-v11-turret-materials.json and docs/realism-v11-turret-refined.png.

The existing factory.browser.cjs also passed after idle factory caching: actual captured roof-open and vehicle-dispatch frames remain animated, and sequential production, blocked exit, cancellation, paid production, primary-factory switching and reverse sale passed. Evidence is docs/realism-v11-factory-cache-regression.json.
