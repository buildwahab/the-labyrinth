# Beyond the Walls 4.1 · Release checks

The 4.0 human playtest lasted 27:25, with one night, one reported Sentinel and rank A. This pass keeps the existing world, renderer, chapters, cinematic ending and game modes. The original project and archive were kept separately. The SHA-256 digest of THE-LABYRINTH-Beyond.zip remains `9bf4cb056a40c5fb0cf0e161b991682ef91fcdc35d5343ac81702018ea843c72`.

## What the runner experienced

The [run tables](playtests.md) and [raw results](test-results.txt) include escape times, near encounters, first-person facing, damage, resource use, mandatory actions and navigation. A simultaneous pack counts as one exposure episode in those tables. The results screen counts individual hunters.

- DELTA Story crossed the rotor and press, climbed for the fuse, powered the capacitor and waded through the flood to operate both valves. Four close attacks landed. Two kits, four stones, all four available strikes and one flare were spent. Two hunters responded to the flare. The runner survived with 92 HP and no kits.
- Withholding medical aid, optional pickups and defenses led to capture on the escape leg. The same strategy in Nightmare failed before the capacitor. The first relay refused a deliberate bypass.
- An overnight run returned to cover after the first signal and spent a full night there. All 18,000 night ticks ran. A separate exposed Endless runner waited in the clearing and was caught. These runs test distinct survival choices. They do not establish the experience of roaming the entire night.
- The first fallback for moving shortcuts could leave the compass without guidance for 80 seconds after dawn. Retaining a valid path fixed this case. The final overnight run returned 4,533 routes during 4,561 samples and reached the exit at 1,778.5 seconds. Moving walls may lengthen a route substantially, particularly on Quick CEDAR. The HUD gives a current estimate.

## Visual and input checks

The 38-second preview uses nine excerpts from a DELTA gameplay input replay recorded during this pass before the last routing adjustment. The physics advances at 60 ticks per second through omitted stretches. The excerpts show the northern crossings, close attacks, flare distraction, climbing and the approach through the flood to signal three. The ten full-HD stills include the field survey and journal. Both use Chromium WebGL 2 High. The 12 fps video uses 768 × 432 frames and stereo game audio. A smaller 640 × 360 mobile copy is available.

The release checks also exercise the normal keyboard and animation loop, desktop menus, settings, touch events in landscape, portrait rotation, WebGPU startup and a six-hunter night scene. A separate WebGL 2 check compared distant walls from the same position in Low and High. The closed south gate remained present at 333.5 metres. All four quality levels passed 74,098 geometry comparisons each. The survey check used 46,616 edge probes and 4,800 occupancy samples. Stress testing covered 2,275,200 actuator contacts.

## Scope and limits

The timings come from scripted movement against the game simulation. The runner knows objective positions and can use the navigation planner when the compass has no path. Visual review included actual in-engine frames of attacks and obstacles. There was no second human playtest. Recheck first-time navigation, supplies and perceived pressure with a human player before treating balance as final. Browser rendering used software drivers. Pixel 7 and iPhone 13 profiles ran in Chromium emulation. Native Safari, physical mobile thermals and desktop GPU frame rates remain unverified.

For a comparable retest use Story Survival on DELTA. Note first-sight times, whether an attack forced a detour, kits left at each relay, confusing turns and the final score. An early escape skips nighttime. A second run outside during lockdown gives an independent night-pressure check.
