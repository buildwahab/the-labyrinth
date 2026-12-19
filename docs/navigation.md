# Navigation and field survey

Follow the instruction under the marker. The gold diamond points to a reachable turn. Wait for green before crossing a moving drive. When a passage closes, watch for a revised instruction. Check the journal for walking distance.

Story and Quick Escape can direct a hunted player to a reachable refuge. The blue marker takes priority until pursuit ends. Refuges provide 24 seconds of air and share a 28 second re-entry cooldown. Nightmare and Daily keep the current mission as the navigation target.

Open the survey with M or Map. Mint records your steps. The optional dashed route stops at unexplored ground, including at night. Drag to pan, scroll or pinch to zoom and use Home to follow the player. Disable route guidance in Settings to navigate independently.

## Implementation and checks

`createGuidance(world, s)` returns the bearing updater. Calling it writes `s.nav` and the same object is available to the survey as `navigation`. The path contains the next waypoint through the destination and excludes the player's position. `distance` sums the segments from that position. `straight` measures to the unadjusted objective. With no route, `distance` is null. With guidance off, both measurements are null.

The shared visibility graph supplies candidate routes. Its clearance is conservative because it also supports larger hunters. The HUD checks each leg against the player's collision radius every update. A blocked segment invalidates the path immediately. A changed destination, a changed wall configuration or substantial player movement can trigger a new search. Distances are for the current configuration, so an opening or closing gate may change them. An unavailable route can also mean the graph has no usable connection to the player, for example on top of a prop.

Run `node tests/guidance.mjs` to check heading, turn directions, standoff, detours, interlocks and moving-wall invalidation. Desktop and touch integration are exercised by `python tests/ui.py` and `python tests/mobile.py` against a running server specified by GAME_URL.

If the player stops gaining ground toward an objective for 60 seconds, guidance tries to keep a stable route through the fixed passages. This takes 23 seconds during the last run. The planner still checks for obstructions. A detour can be substantially longer than the route estimated before the maze moved. A walking distance is a measurement of the currently plotted path, never a guarantee about future openings.
