# First-person arms

Open `authoring/Hands.blend` in Blender 4.3.2 or newer. The armature contains two shoulder, elbow and wrist chains. Each long finger has three joints. The thumbs have two. The lamp and pebble are separate objects. The scene contains the rest pose, with animation computed in `src/hands.js`.

## Anatomy controls

`authoring/hands.py` generates both limbs using author-defined measurements in millimetres. The `digits` table sets the base position across the palm, three shaft and joint widths, each phalanx length, lateral spread, roll and nail width, length and curvature. The nail generator limits width to the distal pad. The small joint offsets in `authoring/digit_fit.py` preserve total reach. This helper adapts MIT-licensed code from Humanoit. The geometry, rig and procedural textures are original. No Humanoit body data is used.

Use Edit Mode to shape either arm. Keep bone names, the rest transforms, vertex weights, `Albedo` point colours and metric UVs intact. The procedural skin includes articulated creases, extensor ridges, raised nail plates, knuckle colour, surface dirt and baked local occlusion. The browser supplies microtexture and weave. The sleeve and its bindings follow the elbow. Runtime wrist roll is distributed over the forearm to reduce pinching.

## Export

Export the scene to `assets/hands.glb` in glTF Binary format with +Y up. Include skinning, materials, normals, active vertex colours and UVs. Leave animation export off. Keep the lamp origin at the grip and the pebble origin at its centre. The runtime attaches them to the wrist bones.

To rebuild from the generator, use the following command at the project root. This overwrites both the editable scene and GLB, so save any manual sculpt edits separately.

```sh
blender -b --factory-startup -P authoring/hands.py
node tests/hands.mjs
```

## Runtime

Attach the returned root to the active camera. Position the camera before calling `update(dt, state, maze, camera)`. All times are in seconds. Successful torch, stone, interaction and chalk commands call `action(key, state)`. The stone leaves the hand after 0.28 seconds. The thrown object then belongs to the world simulation. A two-link solver places each wrist using an outward elbow pole. Finger grip angles follow the carried item.

Unladen hands hang below the frame at rest and during ordinary walking. The rig stops drawing once both hands settle. During a sprint the arms pump in opposition. A raised lamp stays in the right hand while the left can throw or reach. Compression near a wall triggers a brace. Two independent wrist sweeps shorten the rig near obstacles and ease it out when clear.

The arms are camera-relative. Contact gestures are approximate, particularly at the edge of interaction range, and small props or narrow corners may intersect individual fingers. Third-person and free camera modes hide this rig.


## Player camera

Press **V** above ground to switch between first person and a right-shoulder view. The wheel adjusts the follow distance in quarter-metre steps from 2 to 6 m. Walls, gates and the ground can force the camera closer. The shoulder shifts towards the centre beside a wall. If the camera closes in on the head, the avatar disappears until there is room again. Entering a refuge returns the camera to eye level.

Use **P** for a free camera. Move with **WASD**, rise or descend with **Space** or **C**, accelerate with **Shift**, and roll with **Z** or **X**. The wheel changes the lens in free camera and first person. Free camera passes through walls. The game continues while you frame a shot.

`src/view.js` tracks the requested follow distance in `state.cameraDistance` and the current distance in `state.viewDistance`. Call its update before the hand and lighting passes. The lighting pass uses `camera.userData.torchMount` in shoulder view to keep the beam in front of the avatar. The mount approximates the hand position and converges on the sightline at 12 m.

Run `node tests/view.mjs` for orbit, occlusion, zoom, free camera, flashlight and refuge checks. Run `node tests/hands.mjs` to check the exported armature, gesture timing and visibility.

## Limited defenses

In modes that allow defensive tools, **B** raises the current implement in the left hand and drives it forward. **L** casts a flare. Both actions reach their gameplay event at 0.30 seconds. A flare leaves the hand at that point and `src/defense.js` owns its flight and burn. A raised lamp stays in the right hand. The unladen view clears again after the recovery.

`src/implements.js` builds the pipe, spear, flare and sparks in memory. All use the same grip origin on the left wrist. The tool captured at the start of a gesture remains in hand for the recovery even if a signal changes the inventory meanwhile. A separate ray to the tip supplements the wrist collision checks. The close-range glow on the arms uses a light coordinate baked from rest-pose normals and distance. It approximates reflection while the flare is held. The physical flare lights the scene after release.

The first-person rig is hidden during third-person, free camera and cinematic sequences. The tool gesture is visual feedback. The simulation decides whether a shove succeeds based on the hunter's range, direction and line of sight.

Run `node tests/hands.mjs` for grip hierarchy, gesture motion and exact release checks. With the local server running, `python tests/handposes.py` captures a set of diagnostic frames outside the project. This pose test drives the arm solver directly and does not test inventory costs or impact resolution.
