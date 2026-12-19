# Nightfall sound and lighting

## Listening cues

The transition into sunset starts a long two-tone warning. The perimeter horns sound again with thirty and ten seconds left. Three shorter upward sweeps count off the last three seconds. A descending bass impact marks lockdown. At dawn a soft chord signals that the locks are releasing. The shorter amber-lamp alarms belong to individual moving walls. A continuous rising pitch means the runner is inside an active press.

The nearest three active Sentinels within 95 m each have an independent stride, voice pitch and servo cycle. Distant footfalls have a low metallic ring. At close range the alternating claw strikes spread to the left and right of the body. A closing hunter snarls. The background wind and ventilation fall away briefly as a Sentinel enters an eight-metre radius. This leaves the player's breathing, heartbeat, nearby threats and warning signals audible. The soundscape also has irregular quiet intervals. The heartbeat accelerates with exertion, injury and nearby threats. Breathing recovers gradually after a sprint.

All sounds use locally synthesized Web Audio sources. The game uses directional HRTF playback and the offline recorder uses equal-power panning for stereo export. Distance and direction drive positional sound. There is no acoustic ray tracing. The impulse response approximates concrete reflections.

## Night lighting

A higher blue directional source casts light into the corridors. Sky fill, indirect light and exposure lift the shadows. The flashlight in third person uses the avatar's collision-tested mount. In first person the light retracts near surfaces. Low and Medium omit flashlight shadows. The daytime lighting and aerial survey retain their existing settings.

## Tests and capture

Run `node tests/night-audio.mjs` from the project directory with Playwright and Chromium. The test renders forty seconds of stereo audio, checks the three-voice limit, alarm counts, dynamic cues and peak levels, restarts the simulation, then exports a second short WAV. `node tests/audio.mjs` covers the single-enemy fallback. `node tests/drives.mjs` checks moving wall warnings, the pressure siren, lighting bounds and flashlight clearance.

Pass the active simulation as argument five in `audio.update(dt,camera,nearestEnemy,darkness,state)`. The original four-argument API still handles a single enemy. `createAudio(true)` records up to 65 seconds of simulation updates at 44.1 kHz. After `await audio.wav()`, call `audio.start()` to begin a fresh recording. Pausing and resuming before export preserves the timeline.
