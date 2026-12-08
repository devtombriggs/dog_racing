// Slipstream and the start boost (Tom, 2026-12-02: "needs to be a few seconds behind them and then it comes... see how it's
// done in Mario Kart").  Pure JavaScript: the rules and every number, for the game and the tests.
//
// SLIPSTREAM.  Mario Kart's works like this: sit in another racer's wake and nothing shows for about a second; then thin
// wind lines build up round the kart; hold it for about three seconds in all and a boost fires.  Lose the wake and what
// has built up drains away fast.  So being behind someone for a moment does nothing and shows nothing.
export const SLIPSTREAM = {
  near: 2.5,          // metres: the dog ahead has to be at least this far in front (closer is alongside, not behind)
  far: 16,            // ...and no further than this
  wide: 1.9,          // metres either side of its line that still counts as its wake (wider further back: `spread`)
  spread: 0.06,       // the wake widens this much for every metre back
  facing: 0.75,       // both dogs heading the same way: the least their headings may agree (cosine)
  pace: 0.7,          // both have to be moving at this share of the follower's top speed at least
  showAfter: 1.2,     // seconds in the wake before anything is drawn at all
  seconds: 2.6,       // seconds in the wake before the boost fires
  drain: 2.5,         // out of the wake, what has built up goes this many times faster than it came
  boost: { speed: 1.22, seconds: 1.8, easeOut: 0.5, quick: 3, kick: 0.5 },
  rest: 1.0,          // seconds after a boost ends before the next can start to build
};

/**
 * Is `other` giving `me` a tow?  me, other: { x, z, yaw (the way it travels), speed (m/s) }.  top: my top speed (m/s).
 */
export function inWake(me, other, top) {
  if (me.speed < top * SLIPSTREAM.pace || other.speed < top * SLIPSTREAM.pace) return false;
  const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw), dx = other.x - me.x, dz = other.z - me.z;
  const ahead = dx * fx + dz * fz;
  if (ahead < SLIPSTREAM.near || ahead > SLIPSTREAM.far) return false;
  const across = Math.abs(dx * fz - dz * fx);
  if (across > SLIPSTREAM.wide + SLIPSTREAM.spread * ahead) return false;
  return Math.cos(me.yaw - other.yaw) >= SLIPSTREAM.facing;
}

/**
 * One step of the slipstream.  state: { charge (seconds built up), restUntil (seconds on the same clock as `now`) }.
 * Returns { state, fired (the boost goes now), show (0 to 1: how strongly to draw the wind; 0 for the first SLIPSTREAM.showAfter) }.
 */
export function slipstreamStep(state, { towed, dt, now }) {
  let charge = state?.charge ?? 0;
  const restUntil = state?.restUntil ?? 0;
  if (now < restUntil) return { state: { charge: 0, restUntil }, fired: false, show: 0 };
  charge = towed ? charge + dt : Math.max(0, charge - dt * SLIPSTREAM.drain);
  if (charge >= SLIPSTREAM.seconds) {
    const b = SLIPSTREAM.boost;
    return { state: { charge: 0, restUntil: now + b.seconds + b.easeOut + SLIPSTREAM.rest }, fired: true, show: 1 };
  }
  const show = Math.max(0, Math.min(1, (charge - SLIPSTREAM.showAfter) / (SLIPSTREAM.seconds - SLIPSTREAM.showAfter)));
  return { state: { charge, restUntil }, fired: false, show };
}

// START BOOST.  The countdown shows 3, 2, 1, a second apart, then GO.  Press and hold Go after the "2" appears and the
// dog leaves the line with a boost: a big one for pressing just as the 2 shows, a small one for any time after it.  Hold
// it from before the 2 and the dog scrabbles on the spot when the race starts.  Not holding it at GO: an ordinary start.
export const START_BOOST = {
  perfectWithin: 0.45,                                                         // seconds after the "2" shows
  // (launch: the share of its running pace it has the moment it leaves the line; the rest builds, quickly)
  perfect: { speed: 1.35, seconds: 1.6, easeOut: 0.5, quick: 4, kick: 0.3, launch: 0.55 },
  good: { speed: 1.18, seconds: 1.0, easeOut: 0.4, quick: 3, kick: 0.25, launch: 0.3 },
  stall: { seconds: 0.9, speed: 0.2 },                                         // held to this share of its pace, for this long
};

/** pressedAt: when Go was pressed and held (null: it is not held).  twoAt: when the "2" showed.  Same clock, in ms. */
export function startVerdict({ pressedAt, twoAt }) {
  if (pressedAt == null || twoAt == null) return null;
  if (pressedAt < twoAt) return 'stall';
  return pressedAt - twoAt <= START_BOOST.perfectWithin * 1000 ? 'perfect' : 'good';
}

/** How much of a burst (a slipstream's or a start's boost) is left, as a top-speed multiplier.  left: seconds to its end */
export const burstNow = (burst, left) => (!burst || left <= 0 ? 1 : 1 + (burst.speed - 1) * Math.min(1, left / burst.easeOut));

// ON-TRACK FEEDBACK that is the same for everyone
// AIR TRICKS (2026-12-08): off a kicker, or a jump that carries out over ground that drops away, Jump pressed again in the
// air spins the dog once round.  Land with the spin finished: a small boost.  Land part way through: nothing.  A jump on
// the flat is never long enough to be offered one (so it is not a way to go faster down a straight).
export const TRICK = { seconds: 0.45, boost: { speed: 1.2, seconds: 0.8, easeOut: 0.4, quick: 3, kick: 0.25 } };
/** How far round (radians) the dog has spun, `elapsed` seconds into its trick: once round, eased at both ends */
export function trickSpin(elapsed) {
  const t = Math.min(1, Math.max(0, elapsed / TRICK.seconds));
  return (t * t * (3 - 2 * t)) * Math.PI * 2;
}
/** landing: did the trick earn its boost? */
export const trickLanded = elapsed => elapsed >= TRICK.seconds;

export const FINAL_LAP = { musicRate: 1.12, bannerMs: 1600 };
