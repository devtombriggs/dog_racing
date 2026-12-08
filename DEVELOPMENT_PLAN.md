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
| 10 | Documentation | This file, `CHANGELOG.md`, `ARCHITECTURE.md`, `TESTING.md`, `PERFORMANCE.md`, `GAME_BALANCING.md`. | this commit |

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
| Dogfight Arena, Bone Hunt | Not started | Arena maps (no lap road), new server rules, new bot behaviour. Each is days of work. |
| Reverse mode | Not started | Checkpoints, pickups, launches and bot routes are all one-way; every course needs a pass. |
| Time-trial records on the server | Not started | Ghosts are browser-only. Needs an upload, a size cap and a replay check. |
| Model and animation polish | Not started | Blender work per dog, judged against the character sheets by eye. |
| Environment and effects polish | Not started | Per-course art pass. |
| Map audit by play | Not done | The simulation shows every dog gets round every course; it does not judge fun, sight lines or item placement. |
| Separate ambience volume | Not done | There is no ambience track to put a slider on. Music and effects have sliders. |
| Computer dogs in Last Dog Standing | Partly | They race as normal and do not know they are about to go out. |
| Computer dogs doing air tricks | Not done | Players only. |
| Asset optimisation | Measured, not changed | See `PERFORMANCE.md`: Wendover Woods draws about 1.4 million triangles. |
| Main bundle size | Not changed | `index` is 1.3 MB (406 kB gzipped). Menus could be split from the race. |
| Browser and device testing | Chrome on one Linux desktop only | Firefox, Safari, phones, controllers: see `TESTING.md`. |

## 5. Choices made without asking (change any of them)

- Experience numbers, mastery thresholds, achievement and challenge rewards (`shared/progress.js`).
- The Leaderboards button became two: Boards and Profile.
- Last Dog Standing timings (30 s, then every 20 s), and that the race ends once every person is out.
- Last Dog Standing puts no time on the leaderboards, and is off in a Grand Prix.
- Expert pays coins at Hard's rate.
- Air-trick boost size (1.2x for 0.8 s) and where a trick is allowed.
- Picture quality defaults to Medium; reduced motion follows the system setting until changed.
- Rate limits per event (`server/guard.js`).

## 6. Next, in order

1. Play the new parts: Last Dog Standing with friends, air tricks on Wendover Woods and Squelch Hollow, Expert dogs.
2. Decide the balance questions in `GAME_BALANCING.md`.
3. Triangle count on the heaviest courses (`PERFORMANCE.md`).
4. Time-trial records on the server, then Bone Hunt.
