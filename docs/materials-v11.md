# Industrial material revision 11

The runtime uses photographed metal/concrete PBR maps and a measured outdoor HDR environment. Normal, roughness, occlusion, metallic response and base-color variation remain separate signals. Faction paint stays a broad runtime tint. No simulation fields or object transforms are changed by this module.

## Source assets and licenses

| Runtime set | Source | Author | License | Processing |
| --- | --- | --- | --- | --- |
| Metal | [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02) | Rob Tuytel / Poly Haven | CC0-1.0 | 2K diffuse, GL normal and ARM converted to WebP; photographic rust used sparingly over neutral alloy or faction paint |
| Concrete | [Concrete Layers 02](https://polyhaven.com/a/concrete_layers_02) | Rob Tuytel / Poly Haven | CC0-1.0 | 2K diffuse, GL normal and ARM; neutral aggregate, pores, chips and staining |
| Rubber | [Rubber001](https://ambientcg.com/view?id=Rubber001) | ambientCG | CC0-1.0 | Authored procedural PBR source; 1K color/GL normal/roughness, packed AO=1 and metallic=0 |
| Environment | [Overcast Industrial Courtyard](https://polyhaven.com/a/overcast_industrial_courtyard) | Grzegorz Wronkowski / Poly Haven | CC0-1.0 | 1K unclipped HDR, convolved once through THREE PMREM |
| HDR loader | [THREE r180 HDRLoader](https://github.com/mrdoob/three.js/blob/r180/examples/jsm/loaders/HDRLoader.js) | Three.js authors | MIT | Unmodified loader matching the vendored engine |

The asset directory includes a manifest with original download URLs, source hashes for Poly Haven files, dimensions and packaged byte sizes. tools/materials/prepare_industrial.py reproduces the package. Approximately 10 MB is downloaded with the game; textures are shared across units and buildings. Runtime texture memory is approximately 144 MiB with mipmaps, plus the small HDR/PMREM target.

## Geometry and runtime integration

1. Await initializeIndustrialMaterials(renderer,scene) before material compilation. Copy environment, environmentIntensity and environmentRotation into the atlas scene.
2. On a complete canonical building pose, call stampIndustrialCoordinates(model) before geometry merging. It clones shared mesh occurrences and stamps world-space material coordinates and projection-normal basis; the frame must match the baked template. Call applyIndustrialFinish(material) before batching and preserve materials with userData.industrialSurface when generating crowd geometry; flattening different material classes into one color-only material loses roughness and normal response.
3. After rigid/crowd geometry merging, assign mesh.geometry = prepareIndustrialGeometry(mesh.geometry). The function caches by source geometry and supplies object-metre coordinates and exact distances to real hard edges. Coplanar triangle diagonals generate no wear.
4. Cloned atlas materials must delete userData.industrialFinish and reapply the shader hook, because THREE does not clone callbacks.
5. Fragments carrying _rest_position use the intact texture coordinates. Centering and rigid-body motion therefore cannot cause texture swimming.

A twelve-sample triplanar material avoids UV seams on procedural buildings. A second photographic concrete sample is stretched along gravity to create nonuniform runoff, with additional deposition near the base. Corrosion is segmented by red/green ratio and luminance so the source scan's ochre paint does not tint every surface uniformly. Cotangent normal reconstruction follows actual view-space derivatives, so rotating or instancing a part also rotates its surface relief. The source scan controls irregular chips near the geometric edge mask. The normal/roughness maps provide fine machining, corrosion and aggregate detail; baked vertex AO and photographed occlusion retain recess depth.

Metal, paint, concrete, ceramic and rubber have distinct roughness/metalness bounds. Bulk cladding retains diffuse response while machined metal uses stronger conductivity; foundation albedo stays physically readable under real self-shadowing. Existing grayscale-only vertex AO is transferred from COLOR_0 into the indirect-light AO channel, combining with architectural AO by minimum instead of multiplying two baked shadows. Intrinsic albedo is never multiplied by architectural AO. Emissive lenses and engineer skin retain their own materials. The original low-frequency procedural-noise and invented panel-grid overlay have been removed.

## Validation and limits

Run node client/tests/material-pbr.browser.cjs docs/material-v11 with OUTRAGE_PLAYWRIGHT pointing to the installed Playwright module. The fixture verifies all material shaders compile, all nine maps load, actual edge data exists, HDR rotation changes rendered reflections, and transformed shared geometry preserves exactly matching canonical coordinates and normal bases when rebuilt as a centered fragment. Evidence: docs/material-v11.json, docs/material-v11.png, docs/material-v11-reflected.png.

Context loss is covered by client/tests/material-context.browser.cjs. Two forced loss/restore cycles recreate the GPU-only PMREM target while preserving all nine scanned map objects. Both cycles reproduced the original pixels exactly (mean/max channel error 0), kept GPU texture count at 10, and emitted no browser errors; evidence is docs/material-v11-context.json. The game restore hook must await restoreIndustrialEnvironment(renderer,scene), copy the restored environment settings to the atlas scene, invalidate cached building frames and refresh directional shadows before resuming draws.

Reflections use a static photographed environment. They are not ray-traced reflections of nearby game objects. The material fixture validates surface rendering; actual building silhouettes, gameplay and battle frame time require the integrated game regression run.
