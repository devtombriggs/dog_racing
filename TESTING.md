# Testing

## Commands

```
npm test            all automated tests (node's test runner; about 10 seconds)
npx eslint .        lint
npx vite build      production build
npm run simulate    every dog round every course, with a report
```

State on 2026-12-08, branch `game-polish`: **268 tests pass, 0 fail; lint clean; build succeeds** (with Vite's warning
that the main chunk is over 500 kB).

## What the automated tests cover

The tests call the real server handlers in memory (socket.io is replaced by a recorder; no port is opened) and the
shared rules directly.

- `tests/server.test.js`: rooms, lobby, race start, checkpoints and laps, standings, items, specials, rescue, Grand
  Prix, leaderboards, coins, and Last Dog Standing.
- `tests/bots.test.js`: computer dogs on every course, the four levels, drifting, jumps.
- `tests/progress.test.js`: experience, levels, mastery, achievements, challenges, and the database's side of them.
- `tests/guard.test.js`: rate limits and message shape.
- `tests/settings.test.js`: settings, air-trick rules, the simulation tool.
- The rest: shop, accounts, drift, kart feel, maps, track kit.

Not covered by automated tests: anything drawn (three.js scenes, React screens), sound, controllers, touch.

## The simulation

`npm run simulate -- --level expert --maps wendover,farmyard --dogs gsp,ralph --seeds 3 --out report.md`

Each dog runs alone: no items, knocks, specials or other dogs. It answers "can every dog get round every course" and
"which dogs are quick on raw numbers". It does not answer "who wins a race". The latest run is in `GAME_BALANCING.md`.

## Checked by hand in a browser on 2026-12-08

Chrome on Linux, a private server, sound muted, one signed-in test account:

- Profile sheet: Challenges, Achievements and Dogs tabs open and show the right things for a new account.
- Lobby: Last Dog Standing switch, the Expert level button.
- A Last Dog Standing race on Wendover Woods with five computer dogs: countdown, "YOU ARE LAST" warning, knocked out at
  30 s, results card with coins, experience and an achievement.
- Race menu: Picture and camera; Low quality shrank the drawn picture from 1080 to 755 pixels wide at once; the setting
  was kept.
- Performance readout showed in the race.

## Not tested

- **Air tricks in play.** The rules are unit-tested; nobody has yet done one on a course.
- **Expert dogs in a full race.** Tested alone on the road only.
- **Camera distance, reduced motion, readout size, camera shake** in play. The settings are saved and read; the effect
  on screen was not looked at.
- **The "Knocked Out!" heading** on the results card (added after the browser run).
- **The error screen** (never triggered).
- **Last Dog Standing with more than one person.**
- Firefox, Safari, Edge. Phones and tablets. Controllers. Split screen with the new modes. Slow networks.

## Testing by hand

Start a private server and page so Tom's own are left alone:

```
PORT=3117 UNLOCK_ALL=1 ALWAYS_SPECIAL=1 DB_PATH=/tmp/test.sqlite node server/server.js
VITE_SERVER_URL=http://localhost:3117 npx vite --port 5197 --strictPort
```

Open `http://localhost:5197/?mute=1` (add `&perf=1` for the readout). Progress needs a signed-in account.
