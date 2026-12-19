# Field guide to the eight sectors

The clearing has four gates. Each sector occupies 45 degrees of the surrounding rings. The names below follow the compass clockwise from north. Use **E** or the on-screen Use control for all equipment.

| Bearing | Sector | What to look for |
| --- | --- | --- |
| N | Threshold | Service lights in groups of three and runway chevrons near the outer north door. When all signals are online they turn mint. Reach the north exit while it is open. |
| NE | Overgrowth | Hanging ivy curtains hide real links between corridors. Moving through a curtain slows you to 80% of your usual speed. |
| E | Machinery | The signal strips underneath overhead pipe racks show the capacitor cycle. Use the twin-lamp cabinet during the green interval to power the pumps. Other cabinets restore up to 18% torch charge once. A premature attempt makes noise. The lamps cycle every six seconds. |
| SE | Flooded Sector | Ankle-deep water slows movement to 63%. In Story, Daily and Nightmare you can restore the pumps to drain it. |
| S | Underground | The concrete service deck covers low, dark runs. Look for blue lights near the floor. Each concealed locker contains one spare cell. |
| SW | Ruins | Concrete platforms with rungs support climbing. Look for the platform carrying an illuminated fuse near the second signal. |
| W | Compression | Red marks on pipes and paving identify this district. Listen for the hydraulic drives, watch for closing faces and keep a route to either open end. |
| NW | Nest | Suspended sacs and red sensor clusters mark a hunting ground. Prying open a nest cache yields one medical kit. Hunters can hear the noise from 65 metres away. |

## Campaign puzzles

Story, Daily and Nightmare share these steps. Quick follows the inner route and skips these interlocks. Exploration and Endless also leave the interlocks off.

1. Leave through the north gate and find the first striped mat. Stand near its centre. When the lamps turn green, follow the painted arrows west through the rotor to the opposite mat. Keep a straight line through the centre. No button press is needed.
2. Find the second mat and face north. Wait for green and sprint between the open pressure plates to the far stripe. An amber or red lamp means wait. The lamps go blue once the crossing registers. If you miss a window, return to the first mat of the unfinished pair.
3. Restore signal 01 in Overgrowth.
4. In the Ruins, approach the block with yellow rungs near signal 02. Use once to climb. When both feet land, use again to retrieve the fuse. Step down and activate signal 02.
5. Find the marked capacitor in Machinery. Look for two tall lamps with three short blue strips between them. Use the cabinet during the green pulse to power the pumps. The lamps stay green for 2.5 seconds per six-second cycle. A wrong attempt alerts nearby hunters and leaves the cabinet available.
6. In the Flooded Sector, locate the two wheel assemblies by signal 03. Shut the single-light inlet first, then open the two-light drain. Both wheels turn and their lights change to green. Water recedes over about 2.3 seconds. Use signal 03 to restore power at the exit.

A failed drain attempt leaves both controls usable. Solved steps persist across nightfall within a run. Restarting resets all interlocks, water and caches.

## Implementation and checks

`src/sectors.js` chooses fixture sites from free floor near the actual terminal in the generated maze. Climbable concrete blocks and valve pedestals participate in collision and pathfinding. Hanging plants, loose caches and decorative pipes are permeable. Angular water and roof meshes follow the playable radius. The southern service tunnels are covered surface corridors. The timed underground refuges use their own lower floor.

`src/interlock.js` reads the position, movement and warning state of the actual inner rotor and pressure drive. Each pair of mats arms when the mechanism is stationary, the central lane is clear, and its warning is off. A centre sensor and a continuous narrow crossing prevent detours around the drive. The controller site is selected from the eastern sector using travel cost on the permanent passage graph, including the clearing shortcut. Cabinet placement can change with the seed.

The props use existing scanned materials and foliage plus original procedural geometry. Static details are streamed through the same instance grid as wall vegetation. The water uses an animated normal map and environment reflections. The model does not simulate flowing water.

Run `node tests/mission.mjs` for target transitions and `node tests/sectors.mjs` for crossing validation, fixture ordering, clearance, mode selection, supplies, capacitor timing, movement penalties, scene assembly and cleanup. Run `node tests/adventure.mjs story nightmare daily` to exercise gameplay using the normal input controller.
