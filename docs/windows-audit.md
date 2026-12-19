# The Labyrinth 4.1 · Windows audit

Local baseline `3843438` preserves the original 175 files. No external deployment or repository push was performed. This report supersedes the gameplay timings in the original release notes.

## Why the spiders turned away

The close encounter test reproduced an immediate retreat when the runner approached head-on at a sprint. An open side lane was enough to repel the hunter for 2.25 seconds without spending a defense. Daylight pursuit also ended after 18 seconds (24 in Nightmare), regardless of sight. The crossing assist repeatedly repelled nearby attackers. After contact, the code sent a daylight hunter away for 14 seconds and pushed nearby allies back for eight. A pack-wide damage delay could last 39 seconds.

The pack also committed hits and began recovery before the run checked collision and refuge protection. A protected player could see the retreat and lose no health. These were distinct ways to reproduce the symptom. The exact trigger in an earlier human session cannot be identified without a recording or trace.

### Changes

- Sprinting toward a Sentinel and staying in its sight no longer cause an automatic retreat. Regular daytime patrols tire gradually from 9 to 14 seconds. Normal visual detection, hearing, search routes, climbing and flanking remain in use. Night hunters move 4.5% faster during pursuit and retain a lost sighting for up to five seconds.
- The leader keeps priority through the windup. Windup requires a frontal, visible target within 4.45 m. The final contact uses the position after movement, a distance below 2.92 m, less than 2.25 m of vertical separation and an unobstructed strike. A hunter in direct pursuit plants at 2.76 m to avoid sliding against the camera.
- The mask pulls back, the fangs open, the eyes brighten and the head snaps forward. A directional snarl and a lower talon sound mark the warning and contact. Story gives a 0.94 s warning, Nightmare 0.85 s and night 0.49 s. Blocking the strike, hiding or dodging out of range resets the warning.
- Protected time now blocks attack commitment. The crossing assist applies at the unsafe entry stripe within 2.15 m. Hunters can remain close. They can commit after the green light or after the player leaves the stripe. A real hit triggers recoil and a shared delay before the next warning of 9 s by day, 8 s in daytime Nightmare and 5.3 s at night. Day reinforcements wait 32 seconds after a hit.
- The first revision without automatic retreats killed the assisted Nightmare runner at 313.1 s. Daylight fatigue, slower recovery movement and delayed reinforcements give a runner room to escape. The pipe arrives with four uses, three in Nightmare. Nightmare now deals 24 damage by day and 30 at night before later-day increases. Story retains 22 damage.
- A successful brace, a lure, loss of sight, a refuge, a distant patrol recall or a shift change at dusk or dawn can still interrupt pursuit. Exploration remains peaceful.

## Executed gameplay checks

The 60 Hz controller issues turns, movement, interactions and defenses. It knows goal positions and can sense unobstructed threats behind the runner. These are scripted runs, with a separate Chromium replay for the complete DELTA Story campaign. The browser simulated every input tick and sampled rendering at intervals and at injuries. Timing is game time. The controller skips story films. No fresh human playthrough is represented here.

| Mode | Seed | Seconds | Hits | Kits | Lowest HP | End HP | Result |
|---|---|---:|---:|---:|---:|---:|---|
| Story | DELTA | 519.8 | 5 | 2 | 34 | 70 | Escaped |
| Quick | DELTA | 242.3 | 0 | 0 | 100 | 100 | Escaped |
| Daily | 2026-08-20 | 478.8 | 6 | 3 | 34 | 88 | Escaped |
| Nightmare | DELTA | 530.5 | 8 | 4 | 36 | 68 | Escaped |
| Endless | DELTA | 331.2 | 5 | 1 | 0 | 0 | Taken as expected |
| Exploration | DELTA | 434.9 | 0 | 0 | 100 | 100 | Escaped |
| Story | BOREAL | 460.8 | 8 | 3 | 34 | 44 | Escaped |
| Quick | CEDAR | 392.1 | 4 | 1 | 40 | 60 | Escaped |
| Daily | 2026-08-21 | 477.9 | 5 | 2 | 34 | 70 | Escaped |
| Nightmare | ORBIT | 495.2 | 9 | 3 | 4 | 4 | Escaped |
| Story overnight | DELTA | 1777.5 | 6 | 3 | 40 | 70 | Escaped on day two |

**Chromium evidence.** DELTA cleared the rotor, compression plates, climb, machine and flood interlocks. All three signals activated. The first hit at 114.35 s reduced HP from 100 to 78. Later hits occurred at 175.00, 376.87, 434.87 and 481.95 s. The run used four stones, seven successful braces, one flare and two kits before reaching the escape results screen with 70 HP. A separate staged night fixture began just before lockdown at 1014 s near the north gate. Hunter slot zero dealt damage at 1027.45 and 1033.25 s, taking health from 100 to 78 to 56. The two browser runs together emitted 14 snarls and seven injury events.

**Counterexamples.** The unassisted runs tried to activate a signal early and extract before unlocking the gate. Both were blocked. Without healing or defensive actions, Story ended in capture at 151.7 s and Nightmare at 121.8 s. Overnight Story preserved its first signal through 18,000 lockdown ticks, dawn and the return trip.

**Focused regressions.** The new close-range fixture observed Story hits at 0.93, 10.87 and 20.80 s while maintaining pursuit. The first hit came at 2.43 s with 1.5 seconds of protection. Shutter, refuge, dodge and red-stripe cases all restarted the warning. Seed stress tests covered 2,275,200 actuator contact samples. Camera tests covered 420 orbit sweeps. Physical withdrawal, UI, field survey, character rigs, materials, effects, sound scheduling, machinery, inventories, respawn and puzzle order were also exercised.

## Rendering and devices

First-person wrist lag is normalized to frame time. The WebGPU atmosphere now skips distant occlusion work beyond 48 m, matching the WebGL cutoff. Redundant canvas resizes and unchanged touch inventory writes are avoided. Texture resolution, shadow sizes and the quality tiers are retained.

The environment fixture visits all eight sectors and a refuge, checks finite world transforms and loaded texture dimensions and exercises refuge timeout. The first inspection found 123 scene materials and 41 distinct directly referenced textures. I reviewed the sector images, hand poses, the cinematic edit and gameplay samples. The long-view checks passed at Low and High. Suspended machinery uses cables and nest pods are mounted on walls. The review samples selected views and cannot certify every frame of every seed.

The live browser smoke test passed against both the root and the production export. All 90 files served by the export matched the source bytes. Pixel 7 and iPhone 13 landscape input tests passed in Chromium emulation, including orientation, multitouch, map controls and inventory. Native Android, iOS, battery drain, long-session thermal throttling and frame presentation on a physical phone remain unmeasured.

## Reproduction

Use the root server on port 3000. Install Node dependencies with `npm.cmd ci`. The original Python scripts require Python Playwright and a matching Chromium installation. Set `CHROME` and `CHROMIUM_PATH` to the installed Chromium executable if needed. Capture and mastering require an NVIDIA GPU, a current FFmpeg with NVENC and CUDA support and FFprobe. The media scripts use `FFMPEG`, `FFPROBE` and `OUTPUT` overrides. By default they write to the sibling Labyrinth-delivery directory. Repeated renders can replace those files.

```powershell
$env:GAME_URL='http://127.0.0.1:3000/'
npm.cmd test
npm.cmd run test:campaign
npm.cmd run test:overnight
npm.cmd run test:exposed
npm.cmd run test:stress
npm.cmd run test:audio
npm.cmd run test:drives
npm.cmd run build
node tests/browser-campaign.mjs
node tests/environment.mjs
node tests/benchmark.mjs gl-2-1920 gpu-2-1920 mobile-4-1280 gl-3-3840
node tests/render.mjs preview
node tests/render.mjs master
node tests/render.mjs gameplay
node tests/stills.mjs
node tests/select-stills.mjs
node tests/master.mjs
node tests/master.mjs --gameplay
node tests/verify-media.mjs
node tests/verify-media.mjs --gameplay
```

The DELTA tape is bundled. To regenerate input data, set `TAPE` to a new JSON file path for a single `node tests/adventure.mjs story` run. Clear that variable before running multiple seeds. The legacy Python preview and gallery use the updated trace. The separate release films are produced by the JavaScript capture and mastering tools.

## Capture method and scope

The films use the live 3D scene at a 3840 × 2160 WebGL drawing buffer, quality tier 3, a 4096-pixel directional shadow map and a 60 Hz simulation. Each canvas frame is exported individually. The capture mode disables default framebuffer MSAA while retaining the full-resolution HDR postprocess. JPEG quality 0.99 is used for the encoder transfer. PNG stills come directly from the canvas. There is no lower-resolution video source, frame interpolation or spatial enlargement. GPU-accelerated H.264 mastering converts the high-bitrate frame sequences into MP4.

The cinematic timeline combines programmed aerial and gate cameras, real Story input excerpts, a staged transition to lockdown, an actual AI hit, the follow camera and the game's escape film. The time-of-day edit is a montage. The 30-second edit selects full-resolution shots with their matching game audio. Each film has a synthesized score. Audio timing advances once per output frame. The separate gameplay recording covers the first 24 seconds of the updated DELTA input replay continuously at 1920 × 1080 and 60 fps, with game audio and no HUD or added music.

See [machine-readable run results](windows-results.json) for the counters, chapter history, health transitions and early failure runs. Generated dependencies, program binaries, the local Git database, test caches and intermediate movies are excluded from the source archive. Game assets, source art, generators, licensed runtime modules, test programs, the input tape and attribution are included.

## Laptop performance

The laptop reported an AMD Ryzen 7 5800H, 31.3 GiB of system memory and an NVIDIA GeForce RTX 3050 Laptop GPU with 4096 MiB and driver 610.91. Chromium reported ANGLE D3D11 on that GPU for WebGL and an NVIDIA Ampere device for WebGPU. All four measured runs completed without browser errors.

| Backend and quality | Drawing buffer | Mean FPS | Mean ms | P95 ms | Worst ms | Peak sampled browser RAM, MiB | Peak sampled GPU memory, MiB |
|---|---|---:|---:|---:|---:|---:|---:|
| WebGL 2 High | 1920 × 1080 | 132.1 | 7.57 | 7.1 | 396.8 | 1286 | 918 |
| WebGPU High | 1920 × 1080 | 66.4 | 15.07 | 17.9 | 345.9 | 1868 | 1281 |
| WebGL 2 Ultra | 3840 × 2160 | 31.9 | 31.31 | 31.4 | 430.2 | 1389 | 1627 |
| WebGL 2 Adaptive touch, initial Low tier | 998 × 562 | 132.8 | 7.53 | 7.1 | 391.9 | 1260 | 750 |

Each measurement used a fresh headless Chromium session after rendering was finished. After 32 warmup draws, the benchmark replayed the same opening gate approach for approximately 10 seconds on requestAnimationFrame, draining the GPU queue before and after the timed interval. Mean time includes the final drain. P95 and the maximum use frame callback intervals. Five memory samples came from the browser process working sets and NVIDIA system management tools. Summed working sets can double-count shared pages. GPU memory includes other desktop processes. Peaks between samples can be higher.

These are short browser throughput tests. Monitor presentation, thermal limits during extended play and heavy late-game scenes can change the result. The adaptive test uses the mobile layout at 1280 × 720 on the laptop and the initial drawing scale. It does not measure real phone performance or exercise the entire dynamic scaling loop. The measured worst frames remain noticeable hitches. The cause of those spikes was not isolated. No controlled before-and-after speedup is claimed.

For this laptop, try [WebGL 2 High](http://127.0.0.1:3000/?api=gl&q=2) at 1920 × 1080 first. Ultra 4K reached 100% sampled GPU utilization. The 60 fps film uses offline rendering and took 869.1 seconds to produce 3,600 frames before the final mix and encode.

## Final media validation

FFprobe checked the stream metadata. FFmpeg then decoded every video frame with error checking enabled. All three files start at zero, have a constant 60 fps rate and carry stereo AAC at 44.1 kHz. The decoded channels differ. The original stereo mix and decoded PCM were compared sample by sample at zero offset, with correlations over 0.9998 for all three. The night impact is visible at 41.45 seconds in the long edit.

| File | Resolution | Decoded frames | Video and audio duration | Bytes |
|---|---|---:|---:|---:|
| Labyrinth-60.mp4 | 3840 × 2160 | 3,600 | 60 s | 1,092,634,551 |
| Labyrinth-30.mp4 | 3840 × 2160 | 1,800 | 30 s | 548,339,705 |
| Labyrinth-Gameplay.mp4 | 1920 × 1080 | 1,440 | 24 s | 129,715,053 |

The stills archive contains 20 native 3840 × 2160 PNGs. All 20 ZIP entries matched the source stills byte for byte. The separate JPEG contact sheet is a reduced preview. The 4K films average roughly 145 Mb/s and benefit from local playback with hardware decoding.
