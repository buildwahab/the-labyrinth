# Environment sources

The world uses metres. Three.js runs Y-up and the Blender files open Z-up. Positive Z in the browser points towards negative Y in Blender.

## Surface layout and visibility

The central square measures 98 m across. Its four gate frames connect to eight sectors extending to a perimeter roughly 1 km in diameter. The overview uses the playable wall layout and motion. A moss-covered slope outside the playable perimeter fades into atmospheric haze.

The browser keeps the full collision and navigation model resident. For drawing, `src/wallStream.js` groups static wall references into 56 m spatial bins and evaluates moving panels separately. Each frame repacks visible transforms into shared instance buffers. Nearby walls use one of five detailed concrete and steel modules. Distant walls use a lightweight shell with tinted roof strips. Every preset keeps the complete wall silhouette through the camera frustum. The game camera has a 2,200 m far plane. This covers the whole playable disk, including the 330 m south service corridor. The glade lintels, settlement, lawn, outer buttresses and chamber roofs also remain in the scene at ground level.

The full-detail distances for Low, Medium, High and Ultra are 106, 124, 146 and 166 m plus a bounding margin. A wall stays detailed for another 14 m on departure to avoid switching repeatedly near a threshold. At ground level, a stationary core covering the projected extent of a wall can reduce that wall to its textured shell. The `occluded` counter in `arch.stats` measures these detail reductions. Every in-view wall keeps its surface. Offscreen walls near the camera still cast shadows using a simple box proxy. Collision and moving panel timing are independent of quality.

### Long-distance checks

Run `node tests/architecture.mjs` with each `QUALITY` value from 0 to 3. The checks compare independent collision bounds against the active instance buffers during ground-level, aerial and moving-wall views. They cast rays against each wall module at six elevations.

With the local server and Playwright running, `python tests/sightlines.py 0 2` captures matching Low and High browser frames. Set `GAME_URL` to the local game URL and `WALL_FRAMES` to an output directory. The DELTA south view looks north from the service corridor at world position (0, 1.66, 384). The nearest face of the closed glade gate is 333.5 m away. The test checks the visible meshes along nine rays and saves a fog-disabled diagnostic for comparison. The diagnostic is separate from the ordinary daylit captures.

## Blender projects

- **Foundry.blend** holds the modular gate drive, field case and electrical relay. The objects retain their bevel modifiers, separate fasteners, hoses and housing pieces.
- **Labyrinth.blend** is an editable study of the DELTA survival layout. Its collections separate the playable architecture, machines, vegetation, eroded surfaces, terrain, observation galleries and cameras. Drive blocks and hanging vegetation share linked meshes. Scrub the first 595 frames at 24 fps to see actual transforms sampled from the browser simulation, including the approach and exit triggers. The supplied study uses the low-density scatter setting to keep editing responsive. All sectors and moving surfaces are included. The central 100 m radius uses detailed shells. Hanging growth, small fissures and debris are concentrated within 127 m of the center. Select the Walkway camera for the entrance view or Overhead survey for the full layout. Textures are packed.

The study covers the surface environment. Runtime stencils, contact shading, wind-driven grass, lamp halos, sprocket rotation, actors, the buried vault, signal terminals and interactive effects remain in the browser modules. Lighting in the Blender file is a simple sun and world setup for inspection. Browser screenshots are the visual reference for the running game.

### Walking the settlement

The branching soil track northwest of the starting point leads to the watch house at X = −22 m and Z = −27 m in browser coordinates. Its signal flag, rope stays and open loft distinguish it from the flue-topped storehouses. The lower bays hold hanging linen, a tally board, a rack of packs, tools, oil lanterns and salvage cases. The loft is architectural scenery. Ground-level supplies use the same climbable footprints as the original clearing.

The timber assemblies, wet margins and path aprons use a separate deterministic scatter stream. Changing the detail preset leaves colliders and maze routes unchanged. Cloth and rope use tinted versions of the existing concrete scan with reduced surface relief. The clearing pools and corridor puddles use a roughness-controlled reflection of the light probe and a feathered edge. They do not calculate reflected scene geometry.

### Rebuilding

Use Blender 4.3.2 and Node.js 22 or newer. Run these commands from the project directory after installing the JavaScript dependencies. These scripts replace their corresponding generated files.

```sh
blender -b -t 2 -P authoring/architecture.py
node authoring/level.mjs .level-cache DELTA
blender -b -t 2 -P authoring/level.py -- .level-cache
```

The first command creates Foundry.blend and the browser kit in assets/foundry.bin. For a changed Blender design, make the equivalent changes in the Python generator before regenerating. Geometry, normals and finish IDs are read by src/architecture.js. Runtime modules supply the actual PBR maps.

The second command serializes scene geometry and simulated panel motion. Replace DELTA with a different seed or append `--slice` to export the study corridor. Set the `LEVEL_QUALITY` environment variable to 0–3 for higher or lower vegetation and debris density. The final command writes Labyrinth.blend. A second argument after the cache location selects a different .blend output. The cache can be discarded after export. The browser always builds its own architecture at runtime from the seed and the Foundry kit. Editing the level study does not change collision or generation in the game.

## Verification

Run `node tests/architecture.mjs` for the full map or append `--slice` for the corridor. The test checks vertex attributes, indices, animated wall transforms, sector visibility, architecture buffer size and routes through the populated level. Use environment variables `MODE`, `MAZE_SEED` and `QUALITY` to vary the full test. Geometry and camera statistics are for the architecture layer only and exclude shadow passes, greenery and actors.

## Attribution

The clearing trail uses [Stony Dirt Path](https://polyhaven.com/a/stony_dirt_path) by **eye-candy.xyz**, distributed by Poly Haven under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The original 1K JPEG diffuse, OpenGL normal and roughness maps are included as `assets/trail_diff.jpg`, `assets/trail_nor_gl.jpg` and `assets/trail_rough.jpg`. The remaining shared wall, wood, metal and plant materials are documented in [nature.md](nature.md). The architecture, drives, stencils, shelters and equipment geometry were built for this project.
