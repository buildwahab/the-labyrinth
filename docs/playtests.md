**Historical baseline.** See [the Windows audit](windows-audit.md) for current timings, damage and verification.

# Pursuit 4.1 simulation replays

The four standard campaign replays escaped during the first day. Nightmare was close. The runner had 10 HP left, had spent all three kits and reached the airlock 8.9 seconds before sunset. Two deliberate attempts without defensive tools or healing ended in capture.

## Reproduce

After installing the project dependencies, run these commands in the project root.

```sh
node tests/adventure.mjs
node tests/adventure.mjs story --overnight
node tests/adventure.mjs story nightmare --negative --unassisted
node tests/adventure.mjs --extended
node tests/adventure.mjs story/DELTA --trace
```

The default suite covers all six modes. The extended suite adds four seeds. Pass mode names or mode/seed pairs to select individual runs. Daily uses the UTC date string as a fixed seed. Each run prints a JSON record. Tracing adds encounter coordinates and times, closest distances, objective splits, route lengths, injuries and pickups.

These are scripted Node replays against the real simulation. The controller builds the architecture, vegetation, props, obstacles, characters' simulation state and sector challenges. It uses the normal turn, movement and action handlers at 60 ticks per second. Turning is limited to 270° per second. It waits for green lamps, sprints, climbs, recovers stamina and picks up supplies with E. E also skips films. No player relocation, inventory edits, skipped clocks or AI overrides are used.

The controller knows the objective locations and can detect an unobstructed hunter behind it. It reads the same guidance routine as the HUD and uses the maze planner as a fallback. The results demonstrate viable routes and reproducible counterexamples. They do not predict completion times for a human. Texture decoding, DOM drawing and audio playback are stubbed. These checks do not measure browser FPS or visual quality.

## Measured playthroughs

Times are elapsed simulation seconds. All seeds are DELTA except Daily, which uses 2026-08-20. Distance includes movement by mechanical panels. HP is sampled before healing.

| Run | Signal times | Finish | Distance (m) | Low / final HP | Hits / damage | Rank and score |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Story | 59.2 / 177.9 / 359.2 | Escaped 523.4 | 2582 | 34 / 92 | 4 / 88 | B 631 |
| Quick | 19.2 / 77.4 / 107.6 | Escaped 242.2 | 1272 | 100 / 100 | 0 / 0 | A 893 |
| Daily | 59 / 138.2 / 297.7 | Escaped 471.2 | 2297 | 34 / 88 | 6 / 132 | C 509 |
| Nightmare | 58.5 / 172.7 / 369.6 | Escaped 531.1 | 2648 | 10 / 10 | 7 / 210 | C 446 |
| Exploration | 15.3 / 127.8 / 251.4 | Escaped 434.9 | 2280 | 100 / 100 | 0 / 0 | Unranked 2210 |
| Endless | — | Taken 331.2 | 5 | 0 / 0 | 5 / 140 | D 0 |
| Story overnight | 59.2 / 1436.2 / 1615.8 | Escaped 1778.5 | 2664 | 40 / 80 | 4 / 100 | C 524 |
| Story unassisted | 92.2 / 209.6 / 388.7 | Taken 469.5 | 2196 | 0 / 0 | 5 / 100 | D 0 |
| Nightmare unassisted | 92.1 / 205.3 | Taken 224.8 | 1046 | 0 / 0 | 4 / 100 | D 20 |

### Encounters and resources

An exposure episode begins when any above-ground hunter has a clear ray to the player's eye within 25 m. Simultaneous hunters share an episode. More than three seconds without contact starts a new episode. The facing count records episodes in which a hunter entered a ±49° horizontal cone at least once. The in-game count tracks each hunter separately at a lower sample rate. Exposure time counts actual clear ticks, excluding gaps. Chase time counts ticks when at least one hunter is pursuing, including pursuit around blind corners.

| Run | Episodes / facing | In-game contacts | Exposure (s) | Pursuits / seconds | Kits | Strikes / repels | Stones | Flares / lured |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Story | 16 / 13 | 28 | 271.9 | 19 / 253.9 | 2 | 4 / 4 | 4 | 1 / 2 |
| Quick | 5 / 4 | 9 | 111.5 | 8 / 87.2 | 0 | 4 / 4 | 3 | 1 / 0 |
| Daily | 12 / 11 | 29 | 260.3 | 14 / 209.2 | 3 | 4 / 4 | 5 | 1 / 1 |
| Nightmare | 9 / 8 | 32 | 355.5 | 10 / 335.2 | 3 | 3 / 3 | 2 | 1 / 1 |
| Exploration | 0 / 0 | 0 | 0 | 0 / 0 | 0 | 0 / 0 | 0 | 0 / 0 |
| Endless | 1 / 1 | 1 | 26.3 | 1 / 25.5 | 1 | 0 / 0 | 0 | 0 / 0 |
| Story overnight | 12 / 11 | 28 | 273.1 | 15 / 229.1 | 2 | 4 / 4 | 5 | 1 / 1 |
| Story unassisted | 13 / 10 | 25 | 246 | 15 / 221.8 | 0 | 0 / 0 | 0 | 0 / 0 |
| Nightmare unassisted | 5 / 5 | 17 | 162.8 | 6 / 168.2 | 0 | 0 / 0 | 0 | 0 / 0 |

Campaign runners inspect the receiver, collect the starter battery and activate the signals in order. Full campaigns cross the rotor and compression sensors at about 20.9 and 45.3 seconds, climb to retrieve the fuse, charge the capacitor on green, then shut the inlet before opening the drain. Quick omits these challenges. The runner can use G at 55 HP or less. Nightmare required collecting optional kits near signals one and three. All four daytime campaigns used the flare, though it drew no hunters in Quick. The Story torch ran for 35.1 seconds underground. No daylight replay depleted a battery.

## Navigation coverage

The test samples the HUD guidance function at 10 Hz during travel toward the current mission target. It excludes unrelated destinations and stationary cover waits. Estimated distance sums the first valid route longer than six metres on each comparable leg. Walked distance covers those same intervals until interaction range or escape. Alternate shortcuts can open while travelling. The test rejects freshly issued waypoints obstructed at the player's radius. It also discards stale or tight waypoints on intervening frames using a stricter 0.34 m clearance check.

| Run | Route found / samples | Coverage | Fresh occlusions | Stale or tight ticks | Initial route (m) | Walked (m) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Story | 4829 / 4857 | 99.4% | 0 | 8 | 2734.6 | 2512.6 |
| Quick | 2358 / 2378 | 99.2% | 0 | 5 | 1369.8 | 1245.4 |
| Daily | 4308 / 4335 | 99.4% | 0 | 6 | 2377 | 2228.6 |
| Nightmare | 4926 / 4952 | 99.5% | 0 | 3 | 2747.2 | 2579.8 |
| Exploration | 3193 / 3199 | 99.8% | 0 | 0 | 1838.9 | 1725.8 |
| Story overnight | 4533 / 4561 | 99.4% | 0 | 7 | 2548.9 | 2350.6 |

The four standard campaigns returned 16,421 routes in 16,522 samples. A missing route can occur while waiting for a door. The optional Quick/CEDAR seed exposed a different problem. Two distant moving shutters alternately shortened opposite routes, reversing the suggested direction. The compass tracks whether the best straight-line distance to the current target improves by more than two metres. After 60 seconds without that progress, it looks for a path through permanent passages. Once the third signal is live, this threshold drops to 23 seconds. It validates each leg against the current obstacles. If a shortcut closes, the compass tries to keep the first walkable turns and reroute the blocked section. If there is no permanent route, it holds the live plan for up to 80 seconds while still checking for obstructions. The test controller has no separate timer to force this behaviour. Use `--planner` to run entirely on the fallback planner.

## Additional seed checks

All four extended campaign runs also escaped on day one. None issued an obstructed waypoint.

| Mode and seed | Escape (s) | Lowest HP | Exposure episodes | Pursuit (s) | Route coverage | Initial route / walked (m) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Story BOREAL | 461 | 34 | 13 | 209.4 | 99.3% | 2319.6 / 2195.4 |
| Quick CEDAR | 387.3 | 100 | 8 | 148.4 | 99.5% | 1253.7 / 2043.3 |
| Daily 2026-08-21 | 582.2 | 34 | 14 | 303.7 | 99.5% | 2391 / 2672.4 |
| Nightmare ORBIT | 498.8 | 40 | 11 | 343 | 99.4% | 2511.3 / 2372.1 |

## Early diversion stress test

An earlier test used the 23-second threshold throughout the campaign. Nightmare DELTA reached the second signal at 204.7 seconds, then took the eighth and fatal hit on the approach to the inlet valve at 425.7 seconds. This runner had used three kits, landed three defensive strikes and spent both stones and the flare. It had 274.5 seconds of exposure and 233.7 seconds of pursuit. That diversion showed how an early route change could exhaust available supplies even with active defenses. The final setting reserves the shorter threshold for the escape leg.

## Progression and failure checks

- The overnight runner restores signal one, returns to the clearing, crouches under cover, survives all 18,000 night ticks and resumes chapter three. The map, supplies and active signal survive the transition. The replays verify chapter seven, the north exit and the three remaining locked exits.
- With `--negative`, the controller tries to activate the first signal before the crossings. The signal stays off and the north exit remains sealed. Both unassisted runs then complete the crossings. The runner declines healing, extra loot and defenses. Story falls on the escape leg. Nightmare falls on the way to the capacitor.
- Endless deliberately waits in the clearing and is caught after the first night begins. The runner cannot extract. Exploration remains in daylight with zero enemies and all four exits reachable after three signals.
- Tests compare independent damage, pursuit and healing counters to the game's report, verify film skips and check for ground-level embedding. Each run restarts in the same world with zero elapsed time, restored supplies, full health and no active signals.
