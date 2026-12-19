# Mechanical passages

The maze simulation owns the geometry used for collisions, the current navigation graph and each panel’s transform. The drive assemblies in `src/drives.js` follow those transforms. Decorative fittings can extend slightly beyond the collision surfaces.

| Passage | Mechanism |
|---|---|
| Four entrance locks and four exits | Opposing gate leaves travel on separate tracks and share one motor per opening. |
| Sliding shutter | The panel travels along the local X axis of the closed anchor. |
| Rotary shutter | A circular race surrounds a pivoting panel. The gears follow the angular displacement and lateral offset. |
| Compression passage | Two long walls move across the passage along their local normals. Two sets of short transverse rails run beneath them. |
| Rotating group | A central carriage and two attached wings sweep a shared race around the assembly pivot. |

The moving castings carry sleeved cylinders, return lines, collars, bearing housings, conduit, vents and sprockets. The floor rails, wear strips, fasteners and roller beds stay fixed. The rollers reverse when the drive changes direction. Amber lenses set into bolted steel housings pulse during the warning countdown and stay lit throughout motion. The lights are visible on either face of a moving panel.

## Rendering cost

Carriages share geometry and use the scanned steel surfaces documented in [material sources](nature.md). Nine instanced batches cover the local machinery, plus three for the debris. The renderer prioritizes the closest visible panels using the current and closed positions, with a shorter range for detailed gears. The architecture and collision surfaces are independent of this detail budget.

| Preset | Machinery range | Maximum detailed panels | Gear range |
|---|---|---|---|
| Low | 21 m | 5 | 21 m |
| Medium | 31 m | 8 | 26 m |
| High | 44 m | 12 | 31 m |
| Ultra | 59 m | 17 | 36 m |

Fine dust, sparks and concrete chips use bounded ring buffers. Movement emits debris according to travel. Stops trigger an impact burst. Sparks and chips follow ballistic trajectories with damped ground bounces. Fine dust uses translucent textured billboards. The first visible frame of an active drive includes a short simulated wake. Dust has no effect on AI perception.

## Sound

`audio.drives(panels, player)` runs after each simulation step using the local moving panels. It groups leaves by assembly ID regardless of orientation. The two closest active motors drive a continuous mix of servo, rumble, bearing and brake sounds. The warning tones differ by mechanism and follow the countdown in half-second intervals. A separate two-pitch siren sweeps up from 221 to 737 Hz as the compression walls close around a runner. The siren stops as the runner leaves the press. Mechanical release, track joints, opening stops and closing impacts use separate sound envelopes. An empty panel list fades the motors and clears the prior state.

The browser synthesizes the soundscape with Web Audio oscillators, filtered noise and a stereo impulse response. Interactive playback uses HRTF panning. Offline WAV export uses equal-power panning. All sound sources are generated in the project.

## Verification

From the project directory, run `node tests/drives.mjs` with Playwright and Chromium installed. Set `CHROMIUM_PATH` if needed. The test simulates twenty seconds on the DELTA course, checks particle transforms and capacity, then checks a stereo WAV for duration, channel separation and clipping. Additional cases cover all eight locks, four oblique mechanisms, warning deduplication, pressure pitch, beacon bounds, flashlight clearance and aerial light frustum coverage. Chromium intercepts local requests and the test inspects scene data without a GPU render.
