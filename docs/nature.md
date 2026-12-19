# Environment texture attribution

These source scans and plant cutouts were acquired from Poly Haven under [CC0 1.0](https://polyhaven.com/license). All runtime maps are local. The game makes no requests to Poly Haven.

| Source | Artist credits | Use in assets/nature |
|---|---|---|
| [Concrete Wall 007](https://polyhaven.com/a/concrete_wall_007) | Charlotte Baglioni, Dario Barresi, Rico Cilliers | wall, wall_n, wall_r |
| [Concrete Moss](https://polyhaven.com/a/concrete_moss) | Rob Tuytel | wall lichen |
| [Concrete Floor Damaged 01](https://polyhaven.com/a/concrete_floor_damaged_01) | Rob Tuytel | path, path_n, path_r |
| [Rough Wood](https://polyhaven.com/a/rough_wood) | Rob Tuytel | wood, wood_n |
| [Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04) | Amal Kumar | steel, rust, rust_n, rust_r |
| [Sparse Grass](https://polyhaven.com/a/sparse_grass) | Amal Kumar | grass, grass_n |
| [Leafy Grass](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni | ground cover in grass |
| [Bark Willow 02](https://polyhaven.com/a/bark_willow_02) | Charlotte Baglioni | bark, bark_n |
| [Island Tree 01](https://polyhaven.com/a/island_tree_01) | Rob Tuytel, Rico Cilliers | leaf cutouts, crowns, ivy and litter in hedgerow |
| [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) | Rico Cilliers | blade cutouts in hedgerow |
| [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel, Rico Cilliers | fronds in hedgerow |

## Rebuilding

The checked-in textures are ready to play. To regenerate the maps, use Python 3 with NumPy and Pillow (including WebP support), and make curl available on your path. Run `python authoring/nature.py` at the project root. This downloads source files to `.ph-cache` on first use. Set `PH_CACHE` to change the cache location. The script bakes seeded fractal stains, fissures, wet patches and normal perturbations onto concrete, remixes other albedos, and composes the plant cutouts into a sixteen-cell atlas. The JavaScript constructs vegetation geometry and places it procedurally.

## Editing the environment

- Edit `scan(...)` arguments in `src/nature.js` for real-world tiling distance in metres, normal strength, roughness and metalness. The floor and wall maps are 2048 pixels square with separate roughness maps.
- Edit the fixed `groves` list in the same file to move trees. Each entry gives X, Z and scale. These locations also create collision obstacles used by navigation. Keep all four gate approaches clear.
- Wall gardens use shared instanced meshes. The presets change their variety and draw distance along with grass, leaf and vine density. Tree limbs are built by sweeping a tapered profile along branching paths. The fine foliage uses alpha-tested texture cards, so their planar construction can become visible up close or edge-on.
- Run `node tests/nature.mjs` after edits. This checks texture file availability, geometry and instance data, trunk collision consistency and the paths to all four gates. It reports build time, object count and typed buffer sizes. These are CPU-side checks without a GPU.

## Meadow and canopy

The field blades and yarrow are generated in `src/meadow.js` from mesh geometry and vertex colors. Near the camera, curved blades have a wide base, bent middle and tapered tip. Distant clusters use simpler triangles. Both sides share the sunward normal to approximate transmission through thin blades. The field is divided into four-metre tiles for distance and view culling. The same generator provides the Low through Ultra presets, changing density, blade count and view distance. A time-dependent shear moves each cluster while leaving the roots fixed.

The field excludes the entrance path, cabin floors, side trails and the centers of shallow pools. The path and pool coordinates are at the top of `src/meadow.js`. Keep them synchronized with `footway` and `wetland` in `src/architecture.js` if moving the camps.

The tree generator samples bent trunks and branch paths as Catmull–Rom splines and sweeps fluted bark sections along them. Layered crowns, secondary branches, draped vines and shrub groups around the roots use the local texture atlas. Woody climbing stems use the bark scan near ground level. Colors, growth patterns and branch variations are seeded for repeatable captures. Grass appears at runtime as the camera moves. The Blender export of static vegetation excludes this camera-dependent field.

## Polar maze

The 98 m court retains its seventeen solid tree trunks. The north, east, south and west gates each lead to an observation gallery and overhead pipework. Static arc and radial sections use the same scanned ivy, moisture stains, fractures, exposed reinforcing bars and rubble. Large segments are divided into strips about fourteen metres wide to keep leaf and crack sizes consistent. Details are scenery only. They add no collision shapes and never attach to moving panels.

Each group of local details uses `detailField` in `src/nature.js`. The field bins placements in 48 m squares and refreshes the active transforms as the camera moves or turns. Crossing from one radial sector into another requires no scene reconstruction. Gallery meshes are shared across placements. Distant overhead views replace detailed vines with four lightweight, instanced clusters of foliage draped over the wall crowns. Detail transitions can be visible when flying rapidly across the rings.

The test visits a middle band and the rim in each of eight sectors for all four quality levels. It checks that distant details deactivate during camera jumps, including the transition to a high aerial view and back into the clearing.
