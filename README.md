# THE LABYRINTH — Beyond the Walls 4.1

[Play THE LABYRINTH in your browser](https://the-labyrinth-wine.vercel.app/)

A first-person maze survival game. Activate the signals, evade the Sentinels and reach the mechanical exit.

[Controls](#controls) · [Asset credits and licenses](ATTRIBUTION.md) · [Touch controls](#phone-and-tablet-play)

## Local installation

Clone the repository and open its folder. Install Python 3.9 or later and run `python launch.py` (or `python3 launch.py`). Windows users with Python on PATH can also run `Play.cmd`. Open [the game](http://127.0.0.1:3000/) and keep the server running. Runtime libraries and assets are included.

WebGL 2 and adaptive graphics are the defaults. Use landscape orientation on touch devices. Capture and study tools are available only in the development copy.

## Develop and export

Install Node.js 22 or 24 LTS with npm. The first developer install needs registry access or an existing npm cache. The .cmd suffix works even with PowerShell script execution disabled.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
python -m http.server 3100 --bind 127.0.0.1 --directory dist
```

Open http://localhost:3100/ to check the export. The root is the development version, with readable ES modules. Edit the root files and reload the browser. There is no compile step. The build command copies the runtime into dist for separate serving. Use an empty dist for a clean export since the command does not delete old files. Keep authoring work in the root. The launcher binds to loopback by default.

## Capture and camera setup

For optional browser capture, install FFmpeg on PATH. Use two terminals in the project directory. In the first run `py -3 launch.py --headless --port 3123`. In the second run the following setup and choose the desired capture command.

```powershell
py -3 -m venv .venv
$py = ".\.venv\Scripts\python.exe"
& $py -m pip install playwright==1.56.0
& $py -m playwright install chromium
$env:PYTHONUTF8 = "1"
$env:GAME_URL = "http://127.0.0.1:3123/"
& $py tests\live.py
& $py tests\film.py
& $py tests\gallery.py
& $py tests\record.py
```

The film check stages intro and ending shots. The gallery writes full-HD stills. The recorder renders nine excerpts of the included QA input trace and muxes stereo audio into ../pursuit-replay/Labyrinth-Pursuit.mp4. These tools write into sibling folders and can replace earlier captures. The default recorder uses software WebGL for reproducibility. Its default is 768 × 432 at 12 fps. Set WIDTH, FPS and QUALITY environment variables before running to override it. Use an even 16:9 size and a frame rate dividing 60. Camera positions, cuts and timing are in src/film.js, player and free camera in src/run.js and src/view.js, and replay edit points in tests/record.py. For manual hardware recording use the normal game in a GPU-enabled browser. See Manual recording below.

For optional Node audio tests install the Node Playwright browser separately with `npx.cmd playwright install chromium`. No Blender installation is needed for runtime or browser recording.

## Editable assets

Open the five .blend files in authoring with Blender 4.3.2. Work on copies when regenerating. With Blender on PATH, the following exports an architecture study to a new file.

```powershell
node authoring\level.mjs .level-cache DELTA
blender -b -t 2 -P authoring\level.py -- .level-cache study.blend
```

The remaining generators are documented in docs and authoring. Optional texture processing uses Pillow, NumPy, SciPy and curl. Recreating some maps from raw scans requires the external originals identified in ATTRIBUTION.md. The processed textures already ship in assets.


**4.1 · Pursuit** is a standalone update to Beyond the Walls 4.0. Play in first person. The original surveyor, follow camera and rigs remain in the source for editing and cinematics.

**First run** — Choose Story Survival. Walk north after waking. The gate opens on approach. The receiver is optional. Walk within two metres of a supply case with space in your pack to pick it up. Hidden stashes still require interaction. Follow the lit stripes inside the maze and sprint across on green.

**Survival** — Face a close Sentinel and left click with the spear equipped. A miss spends a use. Signal two replaces it with a shorter pipe. Open the pack to equip stones, flares and first aid. Blue hatches offer 24 seconds of air. Leave via the ladder. Wait 28 seconds before using another refuge.

The journal pauses the game. The live survey keeps time running. The starting seed is DELTA. Runs stay in memory until you leave the game or restart. See the [chapter guide](docs/mission.md) and [sector notes](docs/sectors.md) for spoilers.

WebGL 2 is the default. [Low](http://localhost:3000/?api=gl&q=0) and [WebGPU](http://localhost:3000/?api=gpu) are available for comparison. Check Settings for the active renderer. Use a local server so the browser can load modules and assets.

## Choose a run

| Mode | Route and rules |
|---|---|
| Quick Escape | Inner rings, three nearby signals and the north airlock. No fuse or valve locks. Aim for 5–10 minutes. |
| Story Survival | Awakening through Beyond the Walls. Expect to explore and retrace your steps. The design target for a first run is 25–45 minutes. |
| Nightmare | Full campaign with less daylight, fewer cases, heavier hits and a larger pack. |
| Endless Survival | All escape gates stay locked. Restore signals for supplies. Score by surviving repeated nights. |
| Daily Challenge | Full campaign on a shared UTC date seed. Compare times using **Copy result**. The clock measures active simulation time. No online leaderboard. |
| Exploration | Free exploration without enemies or a deadline. Use any signal order and any of four activated exits. |

Campaign signals remain active through every dawn. At sunset the sirens begin. Allow four seconds for the final closing stroke and get clear of the outer airlock before it seals. During lockdown, hide, keep moving or work on unfinished signals. A blue refuge has 24 seconds of air. Sunrise reopens the escape window after the gates travel. Finishing before night skips the Nightfall chapter.

The marker points to the next reachable turn. Open the field survey for the route across explored ground. In Story and Quick Escape, a blue marker can guide a hunted player to a reachable refuge. [Navigation guide](docs/navigation.md).

## Controls

| Input | Action |
|---|---|
| WASD and mouse | Move and look |
| Shift, Space, C | Sprint, jump or climb, crouch |
| E | Interact, enter or leave a refuge, skip a scene or dismiss guidance |
| Q | Quick inventory, field journal and chalk |
| Left click | Use equipped item |
| F | Flashlight |
| M | Live map. Drag to pan and scroll to zoom |
| Escape | Pause or close the current panel |
| J, X, H | Optional journal, chalk and HUD shortcuts |
| T in Exploration | Change the light |

### Manual recording

Use **High** as a starting point. Set 1920 × 1080 or a percentage of native display resolution. Fixed sizes preserve 16:9. Higher values including 3840 × 2160 are available for local hardware. Quality changes rebuild the scene on returning to the title menu. Volume and resolution change immediately. **Uncapped** removes the gameplay frame limiter. Browser scheduling, display refresh and driver sync still apply. The menu is limited to 30 fps. Press **H** before recording. All 21 bands are playable. The hills beyond the outer airlocks are scenery.

### Source and editing

- `src/assessment.js` scores the run. `src/defense.js` checks tool use, range and line of sight. `src/interlock.js` validates physical crossings.
- `src/mission.js` manages chapter state, notes and hints. `src/guidance.js` selects a turn. `src/sectors.js` adds the service deck, water and sector equipment. `src/panels.js` renders the journal and rankings.
- `src/film.js` directs the live camera. `src/array.js` builds the research facility in Three.js. The generated maze, sector objects and ending are code-driven, with reusable Blender assets in `authoring/`.

- `src/cycle.js` runs the phase clock. `src/stock.js` places the field cases. `src/pack.js` schedules release, lift movement and retreat. `src/soundscape.js` schedules close threats, silence and alarms.
- `src/view.js` handles player-relative camera movement and obstruction checks. A shared second Sentinel mesh reduces the distant rig to about one fifth of the original triangles. Rebuild with `blender -b authoring/Sentinel.blend -P authoring/pack_lod.py`.

- `src/game.js`, `run.js`, `interface.js` and `props.js` control scene lifetime, input, interaction, interface, vaults and objective props.
- `src/orbit.js` constructs the seeded polar layout. `src/maze.js` handles collisions and navigation. `src/survey.js` draws the field survey. The same oriented wall records drive rendering, visibility tests, navigation and player collision.
- `src/survival.js` controls movement, the player skeleton and the enemy state machine. `src/sentinel.js` poses the creature's articulated parts with two-link inverse kinematics and foot locks.
- `src/architecture.js`, `nature.js`, `meadow.js`, `relics.js`, `decay.js`, `drives.js` and `outer.js` assemble the environment from scanned maps, the Blender kit and procedural geometry.
- `src/light.js`, `atmosphere.js`, `atmosphereGPU.js` and `audio.js` implement both render paths and Web Audio.
- [Hands.blend](docs/hands.md) is the first-person arm rig. `assets/hands.glb` contains the skinned geometry, lamp and stone. No character editor or external service is required.
- `authoring/Labyrinth.blend` is a surface layout study with animated wall transforms. `Foundry.blend` contains machinery parts. `Sentinel.blend` and `Surveyor.blend` contain the editable character rigs. Their motion is evaluated in the browser. Open the projects in Blender 4.3.2 or later. Keep backups before regenerating. The Python generators replace their outputs.
- Read the [architecture](docs/architecture.md), [environment maps](docs/nature.md), [Sentinel](docs/sentinel.md), [lighting and sound](docs/render.md), [verification](docs/verification.md) and [attribution](ATTRIBUTION.md) notes.
- Run `blender -b --factory-startup -P authoring/surveyor.py` to rebuild the field surveyor. Keep the bone names in sync with `createAvatar`. The generator builds a skinned mesh, 16-bone armature, cloth relief and vertex shading.

### Development checks

Run from the extracted directory with Node 22+ and Python. Runtime files are already bundled. The following installs development dependencies for the tests.

```sh
npm ci
npm test
npm run test:campaign
npm run test:overnight
npm run test:exposed
npm run test:stress
npm run test:audio
npm run test:drives
```

For Python browser checks install Playwright and Chromium. Set CHROME to your Chromium executable if needed. Run `python launch.py --headless --port 3123` in one terminal and `python tests/ui.py`, `python tests/chart.py`, `python tests/mobile.py` or `python tests/live.py` in a second. For a different test server, set GAME_URL to its root including the trailing slash. The capture scripts `tests/gallery.py` and `tests/record.py` save to sibling directories. The latter needs FFmpeg. See [simulation results](docs/playtests.md) and [build verification](docs/verification.md).

## Phone and tablet play

Mobile play requires landscape. Rotate your device sideways to load the game. Turning it upright during play pauses the run. Turn it sideways again and tap Resume. Touch devices get their own saved settings. The fullscreen icon requests landscape where supported. If Safari restricts fullscreen, add the game to the Home Screen and launch it from there. Rotate manually if needed. Leave system rotation unlocked.

Drag the left stick to move and swipe to look. Sprint and Crouch cancel each other. Use Jump to climb, Use to interact and Pack to choose equipment. Tap Item to use it. The field journal is in Pack and Pause. Tap a subtitle to skip narration.

Adaptive graphics selects Low or Medium using device capabilities. Under sustained load, WebGL 2 can refresh shadows every other frame. Adaptive resolution varies the pixel count with measured frame times. Choose a fixed preset or scale in Settings to override either option. WebGL 2 is the default on mobile too. Append `?touch=1` to force touch controls or `?touch=0` for desktop input on hybrid devices.

With the test server running, `python tests/mobile.py` emulates Pixel 7 and iPhone 13 viewports in Chromium using actual multi-touch events. This checks input and layout, not native Safari or device performance.
