# MTA 4 — Asset and License Register

This register covers the Stage 1 Pacific Vista prototype. Update it whenever an external asset is added.

| Asset / dependency | Used for | Source | License | Credit / obligations |
|---|---|---|---|---|
| Procedural Pacific Vista environment | Road, sidewalks, buildings, windows, storefronts, palm trees, street furniture, utility poles, skyline, ocean and hills | Generated at runtime by `mta4.html` | Original project-generated geometry and materials | No third-party asset credit required |
| Procedural character | Original protagonist mesh, clothing, face, hair and walk cycle | Generated at runtime by `mta4.html` | Original project-generated geometry and materials | No third-party asset credit required |
| Procedural PBR surface textures | Asphalt, concrete and wall albedo, roughness and normal maps | Generated at runtime by `mta4.html` using CanvasTexture and DataTexture | Original project-generated textures | No third-party asset credit required |
| Procedural hard-surface geometry | Rounded/beveled building shells, vehicle body panels, door seams, handles, wheel spokes and storefront neon | Generated at runtime by `mta4.html` using Three.js RoundedBoxGeometry and custom meshes | Original project-generated geometry | No third-party asset credit required |
| Planar puddle reflection and atmospheric shafts | One 512px road reflector and subtle additive sunlight volumes | Generated at runtime by `mta4.html` | Original project-generated effects | No third-party asset credit required |
| Three.js 0.160.0 | WebGL rendering engine | https://threejs.org/ and https://cdn.jsdelivr.net/npm/three@0.160.0/ | MIT | Preserve the Three.js MIT license notice when redistributing the library |
| Three.js example addons | RoomEnvironment, EffectComposer, RenderPass, UnrealBloomPass, SAOPass, AfterimagePass, Reflector and RoundedBoxGeometry | https://github.com/mrdoob/three.js/tree/r160/examples/jsm | MIT (same Three.js project license) | Preserve the Three.js MIT license notice |
| CC0 light utility helicopter | Flyable aircraft model with animated rotor parts | https://3dassets.dev/assets/28246/v1/model.glb | CC0 1.0 Universal | Free to use, modify and redistribute; no attribution required. |

## Stage 1 notes

- No GTA assets, ripped game assets, third-party character models, downloaded textures, or copyrighted music are included.
- The current protagonist is a procedural prototype character, not a scanned or photorealistic human.
- The environment uses a procedural studio reflection environment plus a single planar road-puddle reflector; no photographed HDRI is required.
- PBR micro-normal and roughness maps are generated procedurally and shared by the road, sidewalks, walls and tyres.
- High quality enables screen-space ambient occlusion and subtle temporal afterimage; Medium and Low reduce expensive post-processing.
- No music is included in this stage.
- Record the exact asset URL, author, license version, and required attribution before adding any external model, texture, animation, sound, or HDRI.
