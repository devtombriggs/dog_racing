# Architecture

How Zoomie Racers is put together, as of 2026-12-08. The README describes what each feature does for a player; this
file says where things live and who decides what.

## The three parts

```
src/      the game in the browser: React menus, three.js race          (Vite)
server/   the game server: rooms, the race's rules, accounts, database (node, socket.io, node:sqlite)
shared/   rules and data both sides import: maps, dogs, items, drift, progress
```

`shared/` is the important one. A number that both the player's game and the server need (a dog's speed, where a
checkpoint is, what a drift is worth, what an achievement needs) is written once there.

## Who decides what

| Thing | Decided by | Notes |
|---|---|---|
| Where a player's dog is | The player's game | Sent 20 times a second. The server checks it against the road, the checkpoints and the walls (`applyMove`). |
| Laps, checkpoints, places, finishing | Server | `raceStandings`, `broadcastProgress` |
| Items: what a box gives, what a throw hits | Server | `useItem`, `hitPlayer` |
| Specials | Server starts and ends them; each game draws them | `shared/specials.js`, `src/abilities/` |
| Computer dogs | Server | `server/bots.js`, one driver per dog |
| Coins, purchases, what is owned | Server | `server/db.js`. The game never tells the server a balance. |
| Experience, achievements, challenges | Server | Tallied per race. The one thing a game reports is "a drift boost fired", capped at one per 900 ms. |
| Last Dog Standing | Server | `knockOut` in `server/server.js` |
| Settings, ghosts | The browser | `localStorage` |

## Server

- `server/server.js`: rooms, lobby, the race loop, items, specials, bots' place in the race, results. One process, all
  rooms in memory.
- `server/guard.js`: wraps every socket event. Drops what is not plain data, rate-limits per event, catches handler
  errors.
- `server/bots.js`: a computer dog. `botRoute(mapId)` is the road; `createBot(...)` returns `{ place, step, hit, boost,
  finish, state }`. No sockets, no clock of its own: it can be run in a test or by `tools/simulate.js`.
- `server/db.js`: SQLite through `node:sqlite`. Tables are made on start (`CREATE TABLE IF NOT EXISTS`); a new column or
  table is added the same way, never by rebuilding. `counters(user_id, key, value)` and `awards(user_id, award_id,
  earned_at)` hold all progress, so a new statistic or achievement needs no schema change.
- `server/accounts.js`: HTTP routes for sign-in, the Shop, the boards and `/api/progress`.

### A race, start to finish

1. `startRace` → every game loads the map → `raceLoaded` from each → countdown → GO.
2. Each game sends `playerMove`; the server validates, updates checkpoints, tells the others.
3. Bots are stepped on the server's tick and sent the same way.
4. A dog finishes its laps (or is knocked out) → `playerFinished` / `playerKnockedOut`.
5. Everyone home, or the grace time ends → `endRace` → `recordRace`: results to the database, coins paid, progress
   added, `progressEarned` sent → back to the lobby.

## Client

- `src/session/GameSession.js`: the one object that talks to the server and holds what the menus and the race read.
- `src/ui/`: React. `MenuScreen`, `DogSelectScreen`, `MapScreen`, `RaceScreen`, and the Shop, Garage and Profile.
- `src/game/Race.js`: builds the three.js scene for a race and runs the frame loop.
- `src/game/dogs/LocalDog.js`: the player's dog: input to movement, drift, jump, boosts. `RemoteDog.js`: everyone else.
- `src/maps/`: one builder per course; most are generated from `shared/trackKit.js`.
- `src/settings.js`: the player's picture, camera and motion settings.
- `src/game/perfOverlay.js`: the performance readout.

## Adding things

- **An achievement:** one entry in `ACHIEVEMENTS` in `shared/progress.js`. If it needs a new count, add it in
  `raceGains`.
- **A challenge:** one entry in `CHALLENGE_POOL`.
- **A race option:** `shared/raceRules.js`, the rules line in the server's lobby message, a switch in
  `src/ui/BotSettings.jsx`.
- **A bot level:** `shared/botLevels.js` and `BOT_LEVEL_SHARE` in `shared/shop.js`.
- **A dog, a map, a Shop item:** see the README.

## Added on 2026-12-08, second pass

- **Race modes are rules on a room** (`shared/raceRules.js`): `knockout`, `boneHunt`, `dogfight`, one at a time, plus
  `mirror`. The server copies them to `room.knockout / boneHunt / dogfight` when the race starts and runs each from a
  timer; `raceStandings` orders by the mode's score. The browser only shows what it is sent.
- **Time Trials** (`shared/timeTrial.js`): a single-player race with no computer dogs. The server times it, refuses a
  time no dog could run, and writes `time_trials` with `PHYSICS_VERSION`. Put the version up whenever handling changes.
- **Effects never add lights** (`src/abilities/glow.js`). A light appearing rebuilds every shader. Use `glowLamp`.
- **Everything is built before the race**: `specials.js` `PREPARE`, then `RaceScene.warmUp()`.
- **Drawing**: `src/game/herdChunks.js` (scenery in squares), `src/game/dogs/mergeParts.js` (a dog's plain parts as one
  mesh; `keepParts` in `config/dogs.js` opts a dog out), `src/cosmetics/kit.js` `flatten`.
- **Glow** is an `EffectComposer` in `RaceScene`, only when the quality preset and the setting both ask for it.
- **Sound**: `src/audio/sfx.js` is all synthesised. `sfx.surroundings()` is called every frame by the race.
- **Camera**: the race sets `chaseCamera.pace` and `.turning` each frame and calls `knock()` and `land()`.

