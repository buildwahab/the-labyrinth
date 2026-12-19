# Sentinel workshop

Open `authoring/Sentinel.blend` in Blender 4.3 or newer. The model uses metres, with +Y forward and +Z up in Blender. Material Preview shows the baked shading and different finishes. The real-time renderer adds capillary pigmentation, oxidised steel, scratches, fine surface relief, the amber bloom sprites and ground contact shadows.

## Anatomy and articulation

The mesh has 38 hinged parts. The forward pair of legs folds close to the ground, the second pair carries the high hydraulic struts and the rear pairs spread for balance. Mechanical joints have recessed axles, hexagonal sockets, fasteners and lock rings. A ten-part recurved probe extends from the back of the larval thorax. The optical arrays are intentionally asymmetrical, with four sensors on the right and two on the left. Each half of the jaw carries an independent row of inward-facing teeth. The small apparent splits in the upper mantle follow the seams between the two cranial plates.

## Edit and export

1. Keep `Carapace` at the top of the object hierarchy. It carries `Mask`, the eight `Hip` objects and the first of ten `Spine` objects. Every object's origin is its articulation point. Use Edit Mode to change shapes while preserving these pivots.
2. Each hip parents a knee, which parents a claw. Limb indices 0 through 3 run front to back on the left, and 4 through 7 on the right. The claw's `toe` custom property gives the contact tip relative to the claw origin in Blender coordinates. Update it after lengthening a claw.
3. Preserve the `Tint` vertex colours and `Scale` UVs. The three materials are `Chrysalis` for living tissue, `Ferro` for forged parts and `Amber` for the six optical sensors. The Python generator bakes occlusion into the vertex colours by tracing a hemisphere of rays against the assembled mesh.
4. Export glTF Binary to `assets/sentinel.glb`. Use +Y Up, custom properties, active vertex colours, UVs, normals and materials. Disable animation export. Verify changes in a fresh game session after reloading the page.

## Rebuild from the procedural source

Run this command in the project directory. It **overwrites both the Blender scene and the GLB**, so save manual edits elsewhere first.

```sh
blender -b --factory-startup -P authoring/sentinel.py
```

The generator uses Blender's bundled Python and has been tested with Blender 4.3.2. All meshes and surface patterns are original procedural work.

## In-game movement

`src/sentinel.js` loads the articulated mesh once. The caller places and orients its root, then calls `update(dt, speed, elapsed, maze)` in seconds and metres per second. Forward in the game is −Z. A staggered alternating gait locks each planted foot to its world position. The swing target leads the current motion. Each leg solves hip and knee angles analytically while the claw pitches independently. Near walls, the solver limits foot reach and rotates the knee around its allowed circle. The body banks according to turn rate. The skull scans independently when idle and extends on a strike. The jaw timing and the travelling wave along the probe vary with movement speed. Wall climbs use the local contact plane supplied by the root orientation. The pose is computed at runtime and the Blender project contains the editable rest pose.

Contacts use flat ground and nearby wall footprints. Small rubble, foliage and individual surface irregularities have no collision mesh for feet. At wall transitions or in tight corners individual parts can briefly intersect the environment.
