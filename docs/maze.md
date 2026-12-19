# The circular maze

The square glade measures 98 metres across. Four entrance locks connect it to the first ring. The four outer lock chambers lie on the same compass axes. From the north exit to the south exit is 1,010 metres. The route through the maze is longer and depends on the seed and on when the runner reaches each machine.

## Layout and navigation

`src/orbit.js` divides the maze into eight survey sectors. North is sector zero and the sector number increases clockwise. Band centres range from radius 84 m to 484 m at a pitch of 20 m. The angular resolution rises with circumference.

| Band numbers | Centre radii | Cells per band |
|---|---|---|
| 0–3 | 84–144 m | 32 |
| 4–10 | 164–284 m | 64 |
| 11–20 | 304–484 m | 128 |

The 1,856 ring cells and four entrance approaches form a network of 1,860 navigation centres. At each resolution change, alternating cells connect across the seam. An inner loop runs at radius 164 m. The broad boulevard between radii 314 and 354 m has sixteen passages through each retaining wall. Eight of those passages remain open while the other eight change with the machinery. Beyond it, longer arcs and radial dividing walls group the outer passages into four districts.

The planner reserves the principal loops and openings, then uses randomized Kruskal joins to link the remaining components. A spanning set of passages in `maze.bypass` stays available during every shift. Machines control additional links. A run can be completed without depending on any one shortcut. Nightmare reduces the number of optional permanent passages and adds more moving assemblies. A seeded Mulberry32 stream controls generation independently of scene detail. Triggering the same gate or emergency sensor at different times can change how machinery responds.

The first signal is northeast of the north entrance. The second is in the southwest and the third is southeast beyond the boulevard. The signal props sit a short distance off the cell centres. The player can activate them in any order. All four outer exits respond to the completed sequence. Three dead-end chambers per sector and three additional hatches provide access to the time-limited refuge.

`src/maze.js` uses 24 m spatial bins. Moving assemblies register their complete swept bounds, so their collision footprint can change each physics tick without rebuilding the bins. Exact ray and swept-disc tests transform into each panel's current local coordinates. The Sentinel's A* graph includes clearance around the relevant static obstacles and checks moving links while searching. The planner allows 1.05 m of clearance for a Sentinel collider of radius 0.96 m. Rendering distance does not affect these tests.

## Machinery and safety

A moving panel has a closed `anchor`, assembly `pivot`, numeric `drive`, motion flag `active` and warning countdown `warning`. Interior machines signal up to three seconds before each stroke. A cluster shares a drive and a rigid transform across a main wall and two return walls. A compression drive moves two 12 m panels inward along their normals.

The pressure sensor maintains 1.20 m between the panels for a runner or 2.12 m if a Sentinel occupies the channel. At high pressure the mechanism carries the occupant toward the nearer end. The gap closes once the lip is clear. The mechanism does not apply damage. Corner pinches elsewhere use iterative contact projection. As a last resort the solver moves the actor to a nearby free position, which can cause a visible sudden displacement.

## Reproduce the northern sequence

Use the DELTA seed and Normal mode. Times are elapsed simulation seconds. The three northern machines repeat after 34 seconds.

| Mechanism | Centre in X, Z | First action |
|---|---|---|
| Sliding shutter | 0, −93.55 | Opens from 9 to 14 s |
| West pivot | −8.23, −83.60 | Turns from 14 to 19 s |
| Pressure channel | 0, −113.45 | Opens from 4 to 9 s and closes from 21 to 26 s if empty |

The entrance itself waits until a runner approaches within 28 m. Its release delay is 1.2 s and the leaves take another 4.5 s to reach their stops. A bypass through the east side of the first ring remains open while the northern machines cycle.

## Tests

Run `node tests/maze.mjs` for the short suite. Run `node tests/maze.mjs --stress` for twelve seeds in each of three layout configurations and an additional 2,275,200 actor contact samples. The suite checks all protected centreline links at 33 sampled phases per seed, independent graph connectivity, warning timing, sensor gaps, ejection, clustered rotation, gate locking, route clearance, reproducibility and in-place restart. The original straight test corridor remains available through the study mode. The geometry tests exercise the simulation without a GPU. The separate survival checks add the rendered level's prop colliders.
