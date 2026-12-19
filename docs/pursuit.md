# Sentinel patrols

## Deployment

In Story and Daily, two patrols leave the service lifts after the player clears the central enclosure. Restoring the first signal or entering the Nest raises the target to three. Quick starts with one patrol and rises to two. Nightmare starts with three. A special hunter rises behind the runner on the final northern approach. Exploration always stays peaceful.

The director samples the navigation graph toward the next signal and selects nearby clear junctions. A hunter gets a route when its lift opens. The route stays fixed until a sighting, sound or relay broadcast changes its behavior. Distant patrols return to a lift and descend before their slots are reused. The system can deploy replacements farther along a route. It never moves a visible hunter directly from one point to another.

At night the first patrol target is six hunters in Story, Daily and Endless, four in Quick and eight in Nightmare. Each second completed night adds one slot up to eight. Some slots can still be occupied by withdrawing patrols at a phase transition. Dawn disables their attacks immediately. They must then turn back, descend from any walls and walk to service lifts.

## Sensing and avoidance

- Bright light increases detection range. Crouching reduces visual and acoustic exposure. A crack of stone briefly takes priority over footsteps and distant sightings. Hunters with a close visual lock can ignore the impact.
- The nearest eligible hunter leads an attack and keeps the lead while winding up. Other hunters with sight of the runner test open lateral approaches. Each nearby ally can investigate the position of a reported sighting independently.
- A close frontal target must stay in range during a strike windup. A directional snarl accompanies this warning. Running toward a hunter no longer repels it. After 9–14 seconds of daylight pursuit, regular patrols slow down while continuing to pursue. Slower turns during the strike give the player time to dodge.
- The pack spaces damaging hits. A hit gives you 9 seconds of recovery by day (8 in Nightmare) or 5.3 seconds at night before the next windup. Daytime reinforcements wait 32 seconds after a hit. The red entry stripe protects a waiting runner within 2.15 m while the mechanism is unsafe. Pursuers stay close, and attacks resume when the lamp turns green or you leave the stripe.
- A sustained lure can draw hunters away. A strike forces one hunter to break contact and retreat. Neither tool kills a Sentinel.

## Integration

`pack.repel(enemy, seconds)` returns true when a mobile actor starts a defensive retreat. The controller checks reach, aim and visibility before calling it. `pack.flare(point, seconds)` returns the number of nearby hunters that immediately investigated a flare. Hunters entering its 58 m sound radius later can also respond. The caller supplies the time remaining after the flare lands. `pack.hear(point, radius)` handles isolated sound events.

The renderer uses stable slots 0 through 7. A separate audio budget selects the three nearest positional creature sources. Entering an attack windup and beginning a defensive retreat trigger distinct sounds.

## Reproducing tests

- `node tests/commitment.mjs` checks continuous close contact, rushing, collision grace, closing walls, hiding, dodging and the entry stripe.

- `node tests/pack.mjs` exercises the 3D lift meshes, phase transition, pursuit and spawn clearance in multiple modes.
- `node tests/encounters.mjs` exercises daytime patrols, the airlock escape, flank paths, climbing, defensive retreat, flares, refuge and late-night escalation.
- `node tests/withdrawal.mjs` checks mixed patrol turnover at the three DELTA signals and north entrance. It advances through selected phases and skips the quiet middle of the night. These are isolated sensor and movement tests.
- `node tests/night-audio.mjs` checks directional sound events and the three-source audio budget in Chromium.
- `node tests/adventure.mjs story quick nightmare daily` exercises full runs using movement and interaction commands.
