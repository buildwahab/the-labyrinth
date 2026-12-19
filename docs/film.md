# Camera sequences

Campaign runs begin with a 4.8 second sit-up in the clearing. The player camera settles at the live spawn, facing the radio and the north entrance. Loss triggers a 2.2 second fall that turns towards the nearest threat. Press **E** or **Space** to skip. Reduced motion dampens the roll and camera lift.

The 12 second campaign ending opens on the actual north gate as the two leaves slide together. At 3.3 seconds the camera cuts past the gate to the survivor crossing a suspended bridge. A mechanical aperture turns, its centre illuminates and a new array number identifies the installation. The bridge and facility are scenery beyond the exit. The walk is staged using the playable character rig and leaves the final player position intact.

## Implementation

The run advances the sequence clock in seconds, separately from the survival timer. Each audio cue fires once on a simulation tick. Door and brake sounds also follow the live gate. The UI handles captions and fades. No prerendered frames or external audio are used.

The facility in `src/array.js` uses original procedural geometry and reuses the scene's licensed concrete, paving and steel textures. It is generated on approach. It owns its vertex buffers, materials and sign textures, which are released when the run is disposed. The camera paths and cue timings live in `src/film.js`.

Run `node tests/film.mjs` to check framing, gate and bridge shot timing, lines of sight, reduced motion and cleanup. With the local server running, `python tests/film.py` saves diagnostic stills to `../film-review`. This developer test stages the completed objectives at the north exit to sample the final camera without replaying the full campaign.
