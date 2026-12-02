// Coins on the road (Tom, 2026-12-02: "do the rest of the list"): rows of them to run through, as kart racers have.
//   each one picked up is a coin for the purse at the end of the race (a signed-in player; at most TRACK_COINS.payMost a race)
//   the coins a dog is carrying (up to TRACK_COINS.most) make it a touch faster: a reason to pick a line
//   knocked over, it drops some of them
// Pure JavaScript: the server decides who took which coin (server/server.js collectTrackCoins); the game draws them
// (src/pickups/trackCoins.js).  The computer's dogs leave them for the players.
import { PICKUP_PATHS, BOX_ROW_S, BONE_S, isClear } from './pickupSpots.js';

export const TRACK_COINS = {
  every: 110,        // metres of road between one row and the next
  first: 45,         // the first row is this far up the road from the line
  row: 5,            // coins in a row
  gap: 3.4,          // metres from one coin of a row to the next
  clear: 11,         // no row within this many metres of a Treat Box row or a Golden Bone
  radius: 1.5,       // a dog whose path comes this close takes it
  height: 0.75,      // how far off the road a coin hangs
  respawnMs: 15000,  // a coin taken is back after this long
  most: 10,          // carried at once
  speedEach: 0.005,  // top speed for each one carried (ten: 5%)
  lostOnHit: 3,      // dropped when knocked over
  payMost: 30,       // coins a race pays for what was picked up, at most
};

const made = {};
/** Where the coins are on a map: [{ x, y (the road there, or null where the map's path does not say), z, row }] */
export function coinSpots(mapId) {
  if (made[mapId]) return made[mapId];
  const path = PICKUP_PATHS[mapId], spots = [];
  if (!path) return (made[mapId] = spots);
  const L = path.length, away = (a, b) => { const d = Math.abs(a - b) % L; return Math.min(d, L - d); };
  const busy = [...(BOX_ROW_S[mapId] ?? []), ...(BONE_S[mapId] ?? [])];
  // (a short lap has its rows closer together, so that it has some)
  const every = Math.max(55, Math.min(TRACK_COINS.every, L / 6)), rows = Math.floor((L - TRACK_COINS.first - 20) / every), long = (TRACK_COINS.row - 1) * TRACK_COINS.gap;
  // (not on a hazard, a jump or the water, and not on top of the boxes and bones)
  const free = (s0) => { for (let d = -4; d <= long + 4; d += 4) if (!isClear(path, (s0 + d + L) % L)) return false; return !busy.some(s => away(s, s0 + long / 2) < TRACK_COINS.clear); };
  for (let n = 0; n <= rows; n++) {
    // (where it would be, or a little up or down the road from there if that is taken)
    const s0 = [0, 14, -14, 26, -26].map(shift => TRACK_COINS.first + n * every + shift).find(free);
    if (s0 == null) continue;
    // a row down the left, a row slanting across, a row down the right, in turn
    const kind = n % 3;
    for (let i = 0; i < TRACK_COINS.row; i++) {
      const s = (s0 + i * TRACK_COINS.gap) % L, here = path.pointAt(s);
      const across = (kind === 0 ? -0.42 : kind === 2 ? 0.42 : -0.5 + i / (TRACK_COINS.row - 1)) * (here.halfWidth ?? 5);
      const p = path.pointAt(s, across);
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
      spots.push({ x: p.x, y: Number.isFinite(p.y) ? p.y : null, z: p.z, row: n });
    }
  }
  return (made[mapId] = spots);
}

/** How much faster a dog carrying `held` coins is: 1 with none */
export const coinPace = held => 1 + TRACK_COINS.speedEach * Math.max(0, Math.min(TRACK_COINS.most, held ?? 0));
