# Campaign and guidance

Story, Daily and Nightmare use the same sequence of objectives. Quick takes a shorter route and omits the five mandatory obstacles. Walk directly toward the north gate. The radio adds an optional journal entry. Cases within reach refill available pack space automatically. The opening briefing remains in your journal after skipping.

Open the journal through Pack, Pause or **J** to review objectives, controls and survival advice. Guidance controls the turn marker. Hints controls contextual reminders and the journal hint button.

## Chapter guide

| Chapter | What advances the story |
| --- | --- |
| 01 · The Awakening | Approach the north gate. The receiver and supplies are optional. The green battery case is on the way to the north gate. |
| 02 · Into the Unknown | Approach the north gate. Cross the first striped lane west through the rotor on green. Then run north through the press from mat to mat on green. Head east through the vines and restore signal 01. |
| 03 · The Forgotten Sector | Reach the southwest Ruins. Climb the broken platform using **Space** or **Jump**, interact to take the fuse, then restore signal 02. Quick sends you east to Machinery instead. |
| 04 · Nightfall | If darkness falls, the exit closes. You may keep restoring signals or concentrate on surviving. A blue hatch gives 24 seconds of air. Dawn resumes the outstanding task. |
| 05 · The Final Signal | Use the capacitor in Machinery during the green pulse. Wade into the flood in the southeast, close the valve with one light and then open the valve with two. Restore signal 03. Quick skips the valves. |
| 06 · The Last Run | Get through the north airlock and keep moving until you cross the outer passage. The other airlocks stay closed in the campaign. |
| 07 · Beyond the Walls | Crossing the threshold starts the ending. |

Nightfall can interrupt a later chapter or be skipped entirely. Mission history records the chapters actually visited. Neither a sunrise nor a return to the clearing resets solved puzzles. Restarting starts a fresh journal.

The marker and turn prompt follow the walkable route. The map records footsteps and live machinery. Under pursuit, Story and Quick Escape can direct you to shelter. At night the airlocks seal until dawn.

## Other modes

Exploration allows the three terminals in any order and any outer exit. Endless has no escape objective. Look for supplies and use the relays to replenish your reserves.

## Verification

Run `node tests/mission.mjs` from the project root. It exercises the real sector interactions and mission state, including a wrong valve order, a night between valves, optional nights, hints, recovery advice and unrestricted modes. It places the player at each interaction for focused checks. Run `node tests/adventure.mjs` for movement through the full environment.
