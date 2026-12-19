# Field survey

Press **M** or tap **Map** to open the live survey. The simulation keeps running. Close with **M**, **Esc**, the map icon or **×**. The map always faces north. The white arrow shows your heading.

The grey wall plan covers all eight sectors immediately. Orange panels use their live positions. Yellow rings mark an impending movement, with countdowns at 4× and closer. A bright turquoise line records your footsteps over the wider green wash. Walls can move across that history, so an old trail may no longer be passable.

| Control | Action |
| --- | --- |
| Select a sector on the overview, tap its numbered button or press 1–8 | Inspect one sector |
| All sectors or 0 | Restore the full overview |
| Mouse wheel, pinch or + and − | Zoom between 1× and 18× |
| Drag or arrow keys | Pan |
| Target button or Home | Follow your position |

Nearby signals, refuges, supplies and exits appear as you discover them. An activated signal changes from an amber diamond to a green check. A crossed grey triangle marks a locked exit. Supplies disappear from the chart when collected. Zoom in to identify the supply type. Nearby symbols have leader lines to keep the player visible. Restarting clears the survey. Enable Route to see the discovered portions of the current guidance path in gold. The route stops at the first patch of unexplored ground, including at night.

## Implementation and verification

The canvas uses one metre per chart unit, with positive X to the east and negative Z to the north. Each wall is drawn from the position, angle and dimensions used by the collision system. Stationary footprints are cached in a canvas path. Moving leaves and equipment markers refresh while the chart is open. The approach does not depend on the renderer's distance cutoff.

Run the local server, install Playwright as described in the verification notes and run `python tests/chart.py`. Set `GAME_URL` if the server uses a different address. Set `CHART_SHOTS` to a directory to save browser screenshots. The test probes both sides of every polygon edge across two seeded layouts and samples moving leaves throughout their cycle. It compares the combined wall footprints directly with the physics engine at 4,800 locations and times. It also checks sector selection, discovery, follow mode and landscape phone dimensions. The separate mobile test exercises simultaneous touch input and pinch gestures.
