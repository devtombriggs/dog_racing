# Zoomie Racers: development plan

Written 2026-12-08 against the "Full game development, polish and expansion" list. It records what the audit found, what
was built in this pass (branch `game-polish`), what was deliberately left alone, and what is still to do. Keep it up to
date as work lands.

## 1. What the audit found (the game before this pass)

Most of the list was already in the game. Nothing below was rebuilt.

| Area in the list | Already there | Where |
|---|---|---|
| Movement, handling, edge help | Per-dog speed, acceleration, agility, swimming; easy handling | `shared/dogStats.js`, `shared/handling.js`, `src/game/dogs/LocalDog.js` |
| Drifting | Locked-arc drift, charge, boost, super boost, drift debug readout | `shared/drift.js`, `LocalDog.js` |
| Slipstream, start boost | Both, with sound and rumble | `shared/kartFeel.js` |
| Camera | Chase camera, look behind, wall-confined indoors, wider view in a boost | `src/game/ChaseCamera.js` |
| Items and specials | Treat boxes, frisbees, balls, chew toys, bones, fireworks; a special per dog | `shared/items.js`, `shared/specials.js`, `src/abilities/` |
| Maps | 17 courses, hazards on the race clock, launches, tunnels, forks | `shared/maps.js`, `shared/trackKit.js`, `src/maps/` |
| Mirror mode | Yes | `shared/raceRules.js` |
| Computer dogs | Easy, Medium, Hard; drifting, items, hold-back | `server/bots.js`, `shared/botLevels.js` |
| Grand Prix | 4 named cups, points, podium | `shared/grandPrix.js` |
| Time-trial ghosts | Best run kept in the browser | `src/game/ghost.js` |
| Economy | Coins, Shop (dogs and about 80 cosmetics), Garage, road coins | `shared/shop.js`, `server/db.js` |
| Accounts, boards | Email and Google sign-in, leaderboards, delete account | `server/accounts.js` |
| Multiplayer | Rooms, lobby, password, kick, ban, friends, spectate, rejoin | `server/server.js` |
| Local play | Split screen for 2 to 4 | `src/ui/LocalJoinScreen.jsx`, `src/ui/RaceScreen.jsx` |
| Input | Keyboard, controller, touch, accessibility mode | `src/game/PlayerInput.js`, `src/touch.js` |
| Audio | Music per course, final-lap speed-up, synthesised effects, two volume sliders | `src/audio/` |

## 2. Built in this pass

| # | List section | What | Commit |
|---|---|---|---|
| 1 | Progression (profiles, XP, mastery, achievements, challenges) | Experience and levels, per-dog mastery (bronze to diamond), 19 achievements, 3 daily and 3 weekly challenges, a Profile sheet, progress on the results card. All counted by the server. | `b8b7efd` |
| 2 | Game modes: Last Dog Standing | A race option: no laps, the dog in last place is out after 30 s and then every 20 s, until one is left. HUD countdown and a warning for the dog in last place. | `a676581`, `ed23ad6` |
| 3 | AI: Expert | A fourth level: no faster than Hard, driven better. | `a676581` |
| 4 | Settings, graphics presets, accessibility | Picture quality Low/Medium/High/Ultra, camera distance, camera shake, reduced motion, readout size. Kept in the browser. In Settings and the race menu. | `73e1481` |
| 5 | Performance profiling | A performance readout (frames a second, frame time, draw calls, triangles, textures, programs, drawn pixels). Settings, or `?perf=1`. | `73e1481` |
| 6 | Jumping: air tricks | Jump again in the air off a kicker or out over a drop: a spin, and a small boost for landing it. Never offered from a jump on the flat. | `c5780a1` |
| 7 | Multiplayer security | Every socket event is checked for shape and rate, and a handler that throws no longer reaches the process. Message size capped. | `caa1d8d` |
| 8 | Automated race simulation | `npm run simulate`: every dog round every course without a browser, with a report. | `caa1d8d` |
| 9 | Error handling | An error screen with a way back, instead of a blank page. | `ed23ad6` |
| 10 | The sticking since the new dogs | Cause found and fixed: effect lamps were real lights, and each time one came or went every shader was rebuilt (0.45 to 0.8 s freezes). Now sprites; every effect is built and drawn once before the race. | `afd515a` |
| 11 | Drawing | Treat Boxes as one batch per part, scenery herds dealt into squares that are skipped when out of view, cosmetics merged, distant Golden Bones skipped, dogs' plain parts merged. Start-line draw calls roughly halved or better on every course. | `90e718c`, `c0bd9ae` |
| 12 | Camera | Looks up the road and into the bend, widens with speed, dips on a landing, jolts on a knock. Camera height and follow settings. | `0c040af` |
| 13 | Sound | Master and Surroundings volumes; wind with speed, paws that sound of the ground, birdsong outdoors; jump, land, trick, special, win and knocked-out sounds; a cap on sounds starting at once. | `58e755e` |
| 14 | Bone Hunt | Two and a half minutes, Golden Bones are the score, a knock drops two and the hitter takes one. | `fc5aaef` |
| 15 | Time Trials | Server-kept records with a handling version, a board for each course, personal bests by dog, boxes give only the boost, Restart Race and Race Again. | `8761889` |
| 16 | Glow | Bloom on High and Ultra, with an off switch; stronger on Neon Nexus. | `48884af` |
| 17 | Dogfight | A battle: five lives, a knock takes one, last dog in wins, or most lives after three minutes. Fought round the chosen course. | `daedb6d` |
| 18 | Computer dogs: air tricks | They spin off kicker ramps for the landing boost, more often at higher levels. | `0509599` |
| 19 | Boost and hit feedback | Speed streaks round the edges in a boost; a red edge flash on a knock. Off with reduced motion. | `7ad1ecd` |
| 20 | Low quality | No shadows. | `0509599` |
| 21 | Documentation | This file, `CHANGELOG.md`, `ARCHITECTURE.md`, `TESTING.md`, `PERFORMANCE.md`, `GAME_BALANCING.md`. | this commit |

## 3. Looked at and left alone, on purpose

- **Drift tiers (three colours of spark).** Tom ruled on 2026-11-23: blue sparks only. The drift was reworked to a
  locked arc on 2026-11-21 and has not been reported as wrong since. Not changed.
- **Speed classes.** Removed earlier at Tom's request, with a note not to bring them back without asking. Not added.
- **Hard computer dogs' hold-back.** Hard has none, by Tom's ruling. Expert follows Hard.
- **Ranked play.** The list says not to switch it on until results can be trusted. Movement is checked by the server and
  messages are now rate-limited, but a player's position is still reported by their own game, so a modified game could
  drive a perfect line. Not built.
- **Deployment, CI, hosting (section 57).** Tom is doing these by hand.
- **Real-money purchases, loot boxes, login streaks.** Ruled out by the list. Challenges reset daily and weekly but
  nothing is lost by missing a day.

## 4. Not done

| List section | State | What it needs |
|---|---|---|
| Dogfight Arena: an arena of its own | Not built | Dogfight is fought round a race course. An enclosed arena needs a map with no lap road and computer dogs that hunt instead of lap. |
| Reverse mode | Not started | Checkpoints, pickups, launches, cannons and bot routes are all one-way; every course needs a pass, and several (Frostpeak's cannon, Modbury's lift) cannot be run backwards. |
| Ghost upload | Not done | Times are kept by the server; the ghost itself is still only in the browser, so you race your own ghost, not the record holder's. |
| Model and animation polish | Not started | Blender work per dog, judged against the character sheets by eye. |
| Environment art pass | Not started | Per-course scenery work. |
| Map audit by play | Not done | The simulation shows every dog gets round every course; it does not judge fun, sight lines or item placement. |
| New shortcuts and moving hazards | Not added | Tom removed rough short cuts on 2026-11-26; none were added back without asking. |
| Computer dogs in the new modes | Partly | They race as normal: they go for bones and use items, but do not know about lives, the hunt's clock or that they are about to be knocked out. |
| Computer dogs' tricks on other screens | Not shown | The boost is real; the spin is not drawn for a computer dog. |
| HUD race timer and place number | Left out | Tom removed the timer and the commentary on 2026-11-24. Place is in the standings list. |
| Main bundle size | Not changed | `index` is 1.36 MB (418 kB gzipped). The dog-select screen uses three.js too, so splitting the race off saves little. Courses already load on demand. |
| Browser and device testing | Chrome on one Linux desktop only | Firefox, Safari, phones, controllers: see `TESTING.md`. |
| Ranked play | Blocked | See section 3. |

## 5. Choices made without asking (change any of them)

- Experience numbers, mastery thresholds, achievement and challenge rewards (`shared/progress.js`).
- The Leaderboards button became two: Boards and Profile.
- Last Dog Standing timings (30 s, then every 20 s), and that the race ends once every person is out.
- Last Dog Standing puts no time on the leaderboards, and is off in a Grand Prix.
- Expert pays coins at Hard's rate.
- Air-trick boost size (1.2x for 0.8 s) and where a trick is allowed.
- Picture quality defaults to Medium; reduced motion follows the system setting until changed.
- Rate limits per event (`server/guard.js`).
- Bone Hunt: 150 s, two bones dropped on a knock, one taken, bones back after 3.5 s.
- Dogfight: five lives, 180 s, boxes give what the middle of the pack would get. Neither mode puts a time on the boards.
- Time Trials: every box gives a Golden Bone. A time faster than 34 m/s round the checkpoints is refused.
- Old ghosts in the browser count as handling version 1.
- Glow is on by default at High and Ultra. Medium is still the default quality, so it is not seen until High is picked.
- Camera: 2.6 m look-ahead at full pace, 4 degrees wider at a sprint, landing dip up to 0.45 m.
- Computer dogs' trick chance: 10, 35, 70, 95 percent by level.
- Which courses sound of grass, mud, snow or sand, and which have birds (`src/audio/sfx.js` `MAP_SOUND`).

## 6. Next, in order

1. Play the new parts: Bone Hunt, Dogfight and Last Dog Standing with friends; a Time Trial signed in; High quality for the glow.
2. Say whether the sticking has gone on your PC.
3. Decide the balance questions in `GAME_BALANCING.md`.
4. An arena map for Dogfight; ghost upload for Time Trials.
