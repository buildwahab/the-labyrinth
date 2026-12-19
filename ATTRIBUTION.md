# Asset manifest

| Material | Origin and license | Local files |
|---|---|---|
| Three.js r180, GLTFLoader, RoundedBoxGeometry and BufferGeometryUtils | Three.js authors, [MIT](vendor/three/LICENSE) | vendor/three |
| Bebas Neue Regular | Dharma Type, [SIL OFL 1.1](assets/Bebas-OFL.txt), [Google Fonts](https://github.com/google/fonts/tree/main/ofl/bebasneue) | assets/Bebas.ttf |
| Barlow Semi Condensed Medium | The Barlow Project Authors, [SIL OFL 1.1](assets/Barlow-OFL.txt), [Google Fonts](https://github.com/google/fonts/tree/main/ofl/barlowsemicondensed) | assets/Barlow.ttf |
| Concrete, floor, moss, weathered metal, lumber, bark, turf, foliage cutouts | Poly Haven, CC0. [Individual sources, artists and derivative maps](docs/nature.md) | assets/nature |
| Fractures, wet stains, aggregate and algae | Original masks with Poly Haven CC0 scans. [Sources and credits](docs/decay.md#sources) | assets/decay.webp and assets/decay-profiles.js |
| Stony Dirt Path | eye-candy.xyz, Poly Haven, CC0. [Source](docs/architecture.md#attribution) | assets/trail_*.jpg |
| Kloofendal 48d Partly Cloudy | Greg Zaal and Jarod Guest, Poly Haven, CC0. [Source and image processing](docs/render.md#attribution) | assets/cirrus.jpg and assets/daylight.jpg |
| Sentinel, surveyor, foundry kit, architecture, trees, terminal, receiver, sector equipment, Array 09 and vault geometry, prop markings, chalk, optical effects and emblem | Original procedural work for this project | authoring, src, assets/*.glb, assets/foundry.bin, mark.svg |
| Eroded title mask | Generated locally with NumPy and Pillow | authoring/type.py and assets/type.png |
| Environment, machinery, movement and creature audio | Original Web Audio synthesis and generated impulse response | src/audio.js |

The ten user-provided reference images were reviewed in the conversation. The chat originals have been left untouched. They were not present as files in the Cloud workspace. No film frames, character art, audio samples or generated stills are used as gameplay imagery. The captures use the running Three.js scene. This is an independent game with an original layout and original creature.

### First-person rig

The phalanx-length and joint-limit calculation in `authoring/digit_fit.py` adapts the [Humanoit fingerProportions function](https://github.com/azakhary/humanoit/blob/main/src/extremities/finger-shape.js), [MIT license](vendor/humanoit/LICENSE), copyright 2026 Avetis Zakharyan and Humanoit contributors. The Blender geometry, skin weights, surface details, hand poses and runtime IK are original to this release. No model, character data, texture or third-party body rig from Humanoit is included. Its [component licenses](https://github.com/azakhary/humanoit/blob/main/LICENSES.md) distinguish the editor code from content. Neither Companion nor Humanoit is required.

## Pursuit update

The spear, pipe, flare, motion, defensive sound cues and interlock additions are original procedural game content. This update introduces no external asset dependencies.


## Opening narration

The original Surveyor Eight script was synthesized locally with Piper and the [LJ Speech high voice](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/high/MODEL_CARD), trained on the [LJ Speech Dataset](https://keithito.com/LJ-Speech-Dataset/) by Keith Ito and Linda Johnson. The model card identifies the dataset as public domain. Only the mixed spoken cues are included in the game.
