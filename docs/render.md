# Rendering and audio

## Attribution

[**Kloofendal 48d Partly Cloudy (Pure Sky)**](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) is a panorama by **Greg Zaal** with sky edits by **Jarod Guest**, released by Poly Haven under [CC0 1.0](https://polyhaven.com/license). The game ships two locally baked derivatives. `assets/cirrus.jpg` is the 4096 × 2048 sky dome and `assets/daylight.jpg` is its low-resolution lighting and reflection map.

To rebake them, install NumPy and Pillow for Python 3, download [the source HDR](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/kloofendal_48d_partly_cloudy_puresky_4k.hdr), then run `python authoring/sky.py path/to/downloaded.hdr` at the project root. No additional downloads are needed for playback.

The sound design, impulse response, flashlight projection and atmospheric effects are synthesized in this project. No samples or images from the film are used.

## Light and atmosphere

The dome keeps the sky's original angular proportions, with a neutral lower hemisphere in place of mirrored clouds for overhead views. The bake uses a luminance-based shoulder to preserve the hue of the blue sky. The photographed sun sits at an elevation of 47.9°. At player height, a rigid dome rotation raises both the light and the photographed sun to about 57°. Above the maze, the dome gradually levels out to keep the horizon straight. The evening gradient and the direction of the shadow-casting light evolve independently as the sun drops and moonlight takes over.

A cool hemisphere, a softer secondary source representing light reflected off a sunlit wall, and the prefiltered environment map provide indirect fill. Shadow texel snapping and a camera-relative orthographic projection limit shimmer. The projection widens above the canopy and tightens in the corridors. At 240 m altitude the shadow projection covers a 1,070 m square centred on the maze. A 6 m near plane improves depth precision for high survey views. The original near plane returns during descent. Above the maze, the haze thins with elevation so the full kilometre-wide disk stays visible. Light-shaft sampling fades out between 75 and 170 m to avoid marching through empty sky. At midday, the haze attenuates a surface 50 metres away by about 2% in the meadow and 12% in a corridor. Exposure adapts to shade, dusk and the underground spaces. The lower sky darkens below the aerial horizon as the surrounding landscape fades into the distance. The flashlight projects a procedurally generated reflector pattern from in front of the grip. A clearance check against the current collision geometry retracts and dims the beam near obstructions.

| Preset | Sun shadow map | Torch shadows | Ambient occlusion samples | Sun shaft samples | Screen-space bounce |
|---|---|---|---|---|---|
| Low | 1024² | Off | 0 | 0 | Off |
| Medium | 1536² | Off | 6 | 8 | Off |
| High | 2048² | 512² | 10 | 17 | On |
| Ultra | 4096² | 512² | 16 | 29 | On |

WebGPU uses Three Shading Language in `src/atmosphereGPU.js`. WebGL 2 uses GLSL in `src/atmosphere.js`. Both reconstruct positions and normals from the depth buffer, with more samples close to the shaded surface for contact shadows around small objects. At High and Ultra, each sample also transfers a limited amount of diffuse color from its visible neighbours. The light shafts use the current sun shadow map. A local contrast pass, glare, lens falloff and ACES tone mapping finish the image.

Low and renderers without HDR render-target support use direct rendering with tone mapping. These retain the sky, sun shadows, environment map, exposure and bounce lighting. Screen-space effects have limited knowledge of surfaces outside the frame. Indirect lighting is approximate, and detailed sun shadows cover the region around the camera.

## Sound and offline audio

The browser activates Web Audio on entering play. The current camera drives the listener. Stones, machinery, and the Sentinel use positional panners. Mechanical sounds combine pitched impacts, filtered grit, low resonances and a stereo impulse response. The Sentinel's cadence depends on speed and its heartbeat cue depends on the chase state and distance. The [mechanical passage notes](drives.md) explain the warning tones and synchronized motor audio. Headphones are recommended.

Run `node tests/audio.mjs` with the development dependencies installed to synthesize a 14-second test, including every gameplay sound and a moving listener, in headless Chromium. Set `CHROMIUM_PATH` to the browser binary if needed.

The preview uses the same audio graph in an OfflineAudioContext. Use `createAudio(true)`, `start()`, and the regular `play()` and `update()` calls. Each `update(dt,camera,enemy,darkness)` advances the offline clock by dt seconds. `await wav()` returns the rendered stereo 16-bit PCM WAV as a Uint8Array, with 44,100 frames per second. One offline context produces one recording up to 65 seconds. Offline spatialization uses equal-power panning for deterministic rendering while interactive playback requests HRTF.

## Software verification

Set `GAME_URL` to the game server URL including the trailing slash, then run `python tests/webgpu.py` using Python Playwright and Chromium. It forces the software Vulkan backend for testing, checks for a real WebGPU backend selection and takes a 640 × 360 image of the first playable frame. Set `CHROME` and `GPU_CAPTURE` to change the browser binary and output path. These software tests establish API compatibility. Physical GPU frame rates and driver-specific behavior still require hardware testing.
