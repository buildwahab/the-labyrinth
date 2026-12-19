# Surface weathering

`src/decay.js` adds deterministic decay to exposed concrete wall faces and walkways. The unit is one metre. Cracks, rising damp, algae, mineral wash and old impact scars share a 3072 × 3072 WebP atlas. Local triangles add aggregate and fallen rubble. Tubular segments represent the damaged steel grid inside the exposed cover. The impact recess is an optical treatment on the wall face. Its geometry projects outward from the surface, leaving the physical collider intact.

The code groups these details by 24 m square and material. A camera range check limits visible groups to 41, 54, 69 or 87 m for Low through Ultra. The marks do not modify the walkable maze. Walls with active mechanisms keep their original machinery and geometry.

## Rebuilding

Run `python authoring/nature.py` from the project root to populate the source texture cache. Install NumPy, SciPy and Pillow with WebP support, then run `python authoring/decay.py`. Both scripts respect `PH_CACHE` and default to `.ph-cache`. The game includes both generated files, `assets/decay.webp` and `assets/decay-profiles.js`. The latter supplies the cut profiles used to position exposed rod ends and chipped edges.

## Sources

All three photographic textures come from [Poly Haven under CC0](https://polyhaven.com/license). The atlas adds original seeded fracture paths, stochastic edge erosion, grain and directional runoff. The physical aggregate and metal reuse the materials listed in [the environment credits](nature.md).

| Scan | Artist credits | Use |
|---|---|---|
| [Concrete Wall 007](https://polyhaven.com/a/concrete_wall_007) | Charlotte Baglioni, Dario Barresi, Rico Cilliers | Worn edges and concrete dust |
| [Concrete Floor Damaged 01](https://polyhaven.com/a/concrete_floor_damaged_01) | Rob Tuytel | Exposed aggregate |
| [Concrete Moss](https://polyhaven.com/a/concrete_moss) | Rob Tuytel | Damp patches, algae and streaks |
