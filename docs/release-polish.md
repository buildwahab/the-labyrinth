# THE LABYRINTH 4.1 · Pursuit Edition

## Local release check

The pre-edit game is preserved in local Git commit `e9474a2`. The game stays first person. The scripted ending retains the original exterior camera. Run `Play.cmd` from the project folder on this laptop. It uses the existing local Python runtime even when Windows cannot find `py`.

### What changed

- Story opens with the awakening and a skippable, locally synthesized 9.8-second briefing. Five subtitle cues cover the situation and the mission. The text remains in the journal. Walk straight toward the gate. The radio and first case are optional. The rotor, compression crossing, fuse, capacitor and flood controls remain inside the maze.
- Basic cases collect within two metres with visibility and pack space. Hidden stashes still require action. Press Q to equip a spear or pipe, stone, flare or kit. Left click uses it. Space climbs at a ledge. Touch uses Pack, Item, Jump and Use. The pack pauses play. The live map keeps time running.
- The HUD gives one task, a turn, the sun or lockdown countdown, health, stamina and current item. The journal holds chapter history. Story and Quick Escape can redirect to a reachable blue refuge during a hunt. The map limits route disclosure to surveyed ground. Flight, public performance diagnostics and accidental single-key restart are removed. No delivery or source links appear in play.
- The graphics pass covers concrete variation and roughness, plant detail, atmospheric depth, water, contact shadows, distant wall coverage, flashlight exposure, hand motion and Sentinel strikes. Spent flares previously stayed hidden on reuse. A pooled lamp now illuminates the active flare or the closest illuminated outlet. A flare takes priority during its burn.

## Frame pacing on the RTX 3050 Laptop GPU

Chromium used NVIDIA through ANGLE D3D11 for WebGL 2 and reported NVIDIA Ampere for WebGPU. Each run used High, a 1920 × 1080 drawing buffer, the same DELTA inputs and 60 Hz movement. All 44 baseline JavaScript, HTML and CSS files checked against the checkpoint matched. The first 272 simulation ticks precede the measured 20 seconds. Frame counts come from real browser animation callbacks. Average FPS includes the final GPU drain. Each low is 1,000 divided by the mean milliseconds of the slowest 1% or 0.1% of intervals, rounded up to whole frames.

| Renderer and run | Average FPS | 1% low | 0.1% low | 95th percentile ms | Worst ms | Frames over 50 ms |
|---|---:|---:|---:|---:|---:|---:|
| WebGL 2 before | 114.3 | 7.0 | 1.7 | 9.6 | 946.7 | 8 |
| WebGL 2 after | 142.4 | 88.5 | 62.8 | 8.2 | 16.8 | 0 |
| WebGL 2 before, repeat | 123.8 | 8.6 | 1.8 | 7.8 | 717.9 | 9 |
| WebGL 2 after, repeat | 140.0 | 82.3 | 64.2 | 8.7 | 16.7 | 0 |
| WebGPU before | 35.4 | 2.0 | 1.0 | 47.4 | 1,038.7 | 31 |
| WebGPU after | 42.4 | 3.1 | 1.4 | 29.8 | 710.6 | 21 |

**WebGL 2 remains the recommended default.** WebGPU is opt-in with `?api=gpu` and still stutters. On the first WebGL pair, peak sampled browser working sets went from 1,411 to 1,377 MiB. Peak sampled device-wide VRAM went from 1,060 to 1,166 MiB. These are periodic samples. VRAM includes other desktop workloads. Browser pacing and GPU clocks can vary with power and temperature. The tests exclude initial loading and cannot guarantee a minimum frame rate across every seed, monitor or long session.

### Diagnosis

- First appearances coincided with 16 program links in the baseline WebGL sample. The first attempt to compile against the display buffer still stalled. Warming the actual linear render target, preparing the real first run and drawing the gate, hunter, flare, hands and underground light configuration during loading brought in-play links to zero in both final runs. This shifts work to loading. No network resources began loading in the measured windows.
- The first navigation graph build had been deferred to gameplay. Prebuilding it after collider registration, reusing search buffers and nearby-wall storage, and staggering distant nighttime patrol searches cut peak path time from 45.3 to 0.9 ms on the first pair. Peak pack updates fell from 49.2 to 3.2 ms. Movement collision and maze transform calls peaked at 0.2 and 0.3 ms respectively. Immediate attack logic is unchanged. The first pair averaged 217 and 229 draw calls per frame.
- A separate instrumented WebGL run sampled 982 draws of the scene over 65.5 simulated seconds including three repels and a flare. GPU timer queries measured 6.10 ms mean and 8.38 ms at the 99th percentile. CPU paint submission averaged 3.84 ms. The shadow hook, including empty post-process calls, averaged 0.26 ms per invocation. V8 tracing recorded 18 minor collections with a 1.29 ms maximum and one major collection at 5.56 ms. No new shader programs or CPU paint times above 50 ms occurred. CPU and GPU times overlap.

## Gameplay evidence

- The production browser replay of the direct Story route crossed 2,857 m in 571.2 simulated seconds, restored three signals and completed the 12-second ending. Nine injuries dealt 198 damage. Four kits restored 160 HP. Seven repels, four stones and one flare helped the runner escape with 62 HP. A separate night setup registered two Sentinel strikes, reducing health from 100 to 78 to 56. The original recorded route also escaped, with 70 HP.
- The direct route returned a usable walk in 2,195 of 2,202 mission samples. The raised fuse platform briefly required stepping down. Across the ten extended runs, 29,424 of 29,569 mission samples returned routes. No sampled first leg failed the player-radius clearance check. On 37 individual steering ticks the test controller rejected a cached step between its 10 Hz route updates using its slightly wider safety margin.
- A full Story night ran for 18,000 ticks. Progress resumed at dawn and the runner escaped on day two with 13 HP. Exposed Story and Nightmare runners were caught. The controlled refuge test preserved health, then returned the player to ground level after 24 seconds.
- The live browser check used the real frame loop, mouse capture, W, Q, item selection, left click, M, Escape and Resume. A separate run verified all five subtitles, a decoded non-silent voice source, automatic pickup and gate entry without radio use. These checks and the campaign controllers are automated. The controllers know goal locations and use internal actions for equipment. They do not establish first-time human comprehension. Mobile verification used Chromium emulation of Pixel 7 and iPhone 13. Native touch-device performance remains unmeasured.

## Checks and reproduction

The default suite, ten extended runs, overnight, exposed, stress, drive and audio checks passed. Stress exercised 2,275,200 contact samples. The environment check inspected 147 materials and 49 textures across eight sectors and the refuge. The survey, UI, touch, software WebGPU, cinematic, hand pose and sightline checks passed. All 93 files in the static build matched their source bytes. No new cinematic video, ZIP, hosting site or publication was produced.

[Measurements and run records](release-measurements.json) include the input fingerprint, frame outliers, GPU samples, profiling data, route coverage, attacks and remaining health.

With the local project server running and the Playwright browser selected, reproduce the main checks from the project folder in PowerShell.

```powershell
$env:GAME_URL = "http://127.0.0.1:3000/"
$env:CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium-1255\chrome-win64\chrome.exe"
$env:CHROMIUM_PATH = $env:CHROME
npm.cmd test
npm.cmd run test:campaign
npm.cmd run test:overnight
npm.cmd run test:exposed
npm.cmd run test:stress
npm.cmd run test:drives
npm.cmd run test:audio
node tests/benchmark.mjs gl-2-1920 gpu-2-1920
node tests/frame-profile.mjs
node tests/onboarding.mjs
$env:TAPE = ".venv/direct.json"
node tests/adventure.mjs story --direct
node tests/browser-campaign.mjs
Remove-Item Env:TAPE
npm.cmd run build
```
