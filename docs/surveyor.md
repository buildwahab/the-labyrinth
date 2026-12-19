# The field surveyor

The public release disables the follow camera. These notes describe the retained internal rig. The visible torch is carried in one hand. The other reaches for terminals, draws chalk marks and throws stones. The lens brightens when the torch is lit. The scene lighting system controls the actual beam.

## Editable source

Open `authoring/Surveyor.blend` to edit the mesh, change its materials or inspect the rig. The adult face, swept curls, fingers, stitched field harness, radio, bedroll, rope, boots and torch were generated in Blender using the project's own geometry. The woven base color and normal maps are packed in the project. No third-party character models or scanned faces are required.

To regenerate the Blender project and runtime asset from the project root, back up any manual edits first and run

```sh
blender -b -t 2 -P authoring/surveyor.py
node tests/avatar.mjs
```

The generator writes both the editable project and `assets/surveyor.glb`. The test loads the actual exported skin and joint hierarchy in Node, using an image decoding stub. It checks foot placement, motion through a range of gaits, jumping, climbing, reaching, throwing, chalk marking and the torch lens.

## Rig and motion

The armature has 16 joints. All rest rotations are parallel. The runtime model faces +Z and uses metres. The backpack is attached to the load joint under the spine so the harness can respond to turns and impacts. The two sets of limbs use suffixes A and B. Keep the bone names and the lens material name intact when re-exporting.

Motion is computed in `createAvatar` in `src/survival.js`. Distance travelled advances the gait. A two-link solve places the ankles relative to the player's support plane, alternating heel and toe contact with recovery. Landing compresses the legs. Sprint, crouch and stamina alter stride, breath and torso pitch. The climb pose follows the traversal timer. Gesture timing follows the simulation clock, including the stone release at 0.28 seconds.

The face is static. Hand gestures and climb reaches are timed poses, so the hands may miss a small object or ledge. Each foot assumes the player's support height, which can produce a floating boot at the edge of a platform.
