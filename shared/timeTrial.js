// Time Trials: one player alone on the course, no computer dogs, against the clock (and the ghost of their own best run:
// src/game/ghost.js).  Pure JavaScript: the server keeps the records (server/db.js time_trials), the game shows them.
//
// PHYSICS_VERSION: which handling a time was set under.  Put it up by one whenever a change makes the same driving
// faster or slower (speeds, boosts, drift, the courses themselves): the boards then start again for the new version, and
// the old times are kept, apart, under theirs.  A ghost recorded under another version is not raced against.
//   1  everything up to and including the air tricks of 2026-12-08
export const PHYSICS_VERSION = 1;

// In a time trial every Treat Box gives the same thing, a Golden Bone (a boost): nothing to throw, and no luck in it
export const TIME_TRIAL_ITEM = 'bone';

/** Is this race a time trial?  (room: the server's, or the lobby the browser was sent: `players` a Map or an array) */
export function isTimeTrial(room) {
  const players = room?.players instanceof Map ? [...room.players.values()] : room?.players ?? [];
  return Boolean(room?.singlePlayer) && !room.local && !room.localKey && players.length === 1 && !players[0].bot
    && !room.grandPrix && !room.rules?.knockout && !room.rules?.boneHunt && !room.rules?.dogfight;
}

// No dog covers ground faster than this over a whole race (m/s: a flat-out sprint is about 17, and boosts stack to twice
// that at most).  A time that would need more is not kept.
export const FASTEST_POSSIBLE = 34;
/** The least time (seconds) a race of `laps` round these checkpoints could take */
export function leastSeconds(checkpoints, laps) {
  let length = 0;
  for (let i = 0; i < checkpoints.length; i++) {
    const a = checkpoints[i], b = checkpoints[(i + 1) % checkpoints.length];
    length += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return (length * laps) / FASTEST_POSSIBLE;
}
