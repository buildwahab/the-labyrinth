# Day, sunset and night

Activate the three signals, then reach a marker beyond the north campaign gate before night. If the locks close, keep the signals you have activated and survive until the next opening. The internal doors to the glade still respond to an approaching runner during the night.

## Schedule

All times use the run's simulation clock. Pausing the run pauses the countdown. The Day number increases at sunrise.

| Mode | Day | Sunset | Night | Full cycle |
|---|---|---|---|---|
| Story and Daily | 15 min | 2 min | 5 min | 22 min |
| Quick | 10 min | 1 min | 2 min | 13 min |
| Nightmare | 9 min | 1 min | 7 min | 17 min |
| Endless | 4 min | 1 min | 4 min | 9 min |
| Exploration | Continuous | — | — | — |

Story and Daily use Normal timing. Endless keeps every escape lock shut. Exploration uses manual lighting with no scheduled lockdown.

At night the moving walls can make extra complete sweeps, up to 25% faster. The three-second warning still uses real simulation seconds. The fixed passages stay open throughout the rearrangement. The geometry and collision system share panel positions, and the Sentinel's route planner checks moving obstructions against the current transforms. Pressure channels retain their safety stops and carry occupants toward the nearer end during a synchronized sweep.

The outer airlocks begin a four-second closing stroke at the end of sunset. Plan ahead because the opening becomes too narrow for a runner before the countdown reaches zero. The gates remain closed throughout the night, even if the last signal comes online. A runner still between a gate and its extraction marker at the instant of sealing returns to clear ground just inside the maze. This safety correction can move the camera abruptly. The same safeguard keeps pursuing creatures from getting stuck beyond a locked door. If all three signals are active at sunrise, the leaves take four seconds to reach their fully open positions.

## Integration and verification

`cycleAt(elapsed, mode)` in `src/cycle.js` returns the one-based `day`, current `phase`, seconds `remaining`, `phaseElapsed`, phase `duration`, total `elapsed`, lighting factor `dark` and flags `night`, `closing` and `canEscape`. The lighting factor starts to fall in the final 20 seconds of night and continues to fall through the first 35 seconds of the following day. Gate eligibility follows the phase clock independently of the lighting.

Pass this result to `maze.update(dt, signalsReady, player, cycle.closing, cycle)` before updating actor positions. The flag `canEscape` indicates that extraction is permitted by time of day. The signal count, gate clearance and distance to the extraction marker are separate checks.

Run `node tests/cycle.mjs` from the project root. The tests check mode durations over three cycles, lighting continuity, protected routes in all 21 bands at dawn and sunset, coordinated movement, door closure, nighttime signal activation, sunrise reopening and clearance at all four airlocks. The separate `node tests/maze.mjs --stress` suite exercises maze generation, shift connectivity, actor contacts and the pressure-channel safety stops.
