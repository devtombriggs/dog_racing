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

### Changed
- The home screen's Leaderboards button is now two buttons: Boards and Profile.
- Coins from achievements and challenges are added to the purse with a race's own coins.
- The server checks every message for shape and rate before acting on it. `RATE_LIMITS=0` turns the rate limits off.
- The server's largest accepted message is 200 kB (was socket.io's 1 MB).

### Database
- Two new tables, `counters` and `awards`, made on start if missing. Nothing existing is altered.

## 2026-12-08 (commit `7a9e657`)
- Four dogs: Leo, Grim, Aztec, Sarge. New price tiers. Berri, Barney, Roxy and Sarge are free.
