# Changelog

## Unreleased (branch `game-polish`, 2026-12-08)

### Added
- **Progress.** Experience and levels, mastery for each dog (bronze, silver, gold, diamond), 19 achievements that pay
  coins, three daily and three weekly challenges, and a Profile sheet on the home screen. The results card shows what a
  race earned. Signed-in players only; counted by the server.
- **Last Dog Standing.** A race option beside Mirror. No laps: after 30 seconds, and every 20 after that, the dog in
  last place is out. The last one left wins. Not in a Grand Prix; no time goes on the leaderboards.
- **Expert computer dogs.** A fourth level above Hard.
- **Air tricks.** Press Jump again in the air off a kicker ramp, or when a jump carries out over a drop, to spin. Land
  it for a small boost.
- **Settings.** Picture quality (Low, Medium, High, Ultra), camera distance, camera shake, reduced motion, readout
  size. In Settings on the home screen and under "Picture and camera" in the race menu.
- **Performance readout.** Settings, or `?perf=1` on the address.
- **`npm run simulate`.** Runs every dog round every course and writes a report.
- **Error screen.** A crashed page says so and offers "Start again".

- **Bone Hunt.** A race option. No laps: 150 seconds to pick up the most Golden Bones. A knock makes a dog drop two, and
  the dog that knocked it takes one.
- **Dogfight.** A race option. Five lives each; a knock takes one; out at none. Last dog in wins, or the most lives after
  three minutes. One of Last Dog Standing, Bone Hunt and Dogfight at a time.
- **Time Trials on the server.** Race with no computer dogs, signed in: the time is kept, with the handling version it
  was set under. Leaderboards has a Time Trials tab; the results show your best and the top five. Every box gives a
  Golden Bone. Restart Race in the Esc menu, Race Again on the results (single player).
- **Glow.** On High and Ultra picture quality, bright things shine into the picture round them. Off switch in Settings.
- **Camera.** Looks up the road and into bends, a little wider at speed, dips on landing, jolts when hit. New settings:
  camera height, camera follow.
- **Sound.** Volume (everything) and Surroundings sliders. Wind, paws on the ground (road, grass, mud, snow, sand,
  water), birds outdoors. Sounds for a jump, a landing, a trick, a special, a win and being knocked out.
- **Speed streaks** at the edges of the picture in a boost, and a red flash at the edges when knocked over.
- Computer dogs do air tricks off kicker ramps.

### Fixed
- **Freezes of half a second and more since the new dogs.** Their effects used real lights; each one appearing made the
  graphics card rebuild every shader. They are sprites now, and everything is built before the race starts.

### Faster
- Treat Boxes, scenery, cosmetics and dogs are drawn in far fewer batches (Wendover Woods start line: 427 draw calls
  to 245, 1.28 million triangles to 561 thousand). See `PERFORMANCE.md`.
- Low picture quality draws no shadows.

### Changed
- The home screen's Leaderboards button is now two buttons: Boards and Profile.
- Coins from achievements and challenges are added to the purse with a race's own coins.
- The server checks every message for shape and rate before acting on it. `RATE_LIMITS=0` turns the rate limits off.
- The server's largest accepted message is 200 kB (was socket.io's 1 MB).

### Database
- Three new tables, `counters`, `awards` and `time_trials`, made on start if missing. Nothing existing is altered.

## 2026-12-08 (commit `7a9e657`)
- Four dogs: Leo, Grim, Aztec, Sarge. New price tiers. Berri, Barney, Roxy and Sarge are free.
