// What a connection may send, and how fast (2026-12-08).  Every socket event a game sends goes through here before its
// handler: a message that is not the shape a handler takes is dropped, a connection sending faster than a game ever does
// is slowed to what a game does, and a handler that throws is logged instead of taking the server down.
//
//   const guarded = guard(socket, { log });      guarded.on('playerMove', handler) in place of socket.on(...)
//
// The limits are token buckets: `burst` messages at once, refilled at `perSecond`.  They are far above what the game
// sends (a move 20 times a second; a menu press now and then), so a player never meets one.
export const LIMITS = {
  playerMove: { perSecond: 40, burst: 60 },
  hoverDog: { perSecond: 20, burst: 30 },
  voiceSignal: { perSecond: 40, burst: 120 },       // (a call being set up sends a burst of small messages)
  guardItem: { perSecond: 20, burst: 30 },
  driftBoost: { perSecond: 3, burst: 6 },
  useItem: { perSecond: 10, burst: 15 },
  connectionReport: { perSecond: 1, burst: 5 },
  // signing in, hosting, joining, friends: what a person does by hand
  hostGame: { perSecond: 1, burst: 5 }, joinGame: { perSecond: 2, burst: 8 }, account: { perSecond: 2, burst: 8 },
  friendAsk: { perSecond: 0.5, burst: 5 },
  default: { perSecond: 10, burst: 25 },
};
const MAX_STRING = 20000, MAX_DEPTH = 6, MAX_KEYS = 200;

/** A bucket: take() -> may this one go? */
export function bucket({ perSecond, burst }, now = Date.now) {
  let tokens = burst, at = now();
  return () => {
    const t = now();
    tokens = Math.min(burst, tokens + Math.max(0, t - at) / 1000 * perSecond); at = t;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

/** Is this something a game sends: nothing, or a plain object of numbers, strings, booleans, lists and more of the same, not too big */
export function plain(value, depth = 0) {
  if (value === null || value === undefined) return true;
  const type = typeof value;
  if (type === 'number' || type === 'boolean') return true;
  if (type === 'string') return value.length <= MAX_STRING;
  if (type !== 'object' || depth >= MAX_DEPTH) return false;
  if (Array.isArray(value)) return value.length <= MAX_KEYS && value.every(item => plain(item, depth + 1));
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  const keys = Object.keys(value);
  return keys.length <= MAX_KEYS && keys.every(key => plain(value[key], depth + 1));
}

/** limits: false to leave the rate limits off (the tests of the game's rules send a race's worth of moves in an instant) */
export function guard(socket, { log = console.error, limits = true, now = Date.now } = {}) {
  const buckets = new Map(), dropped = { rate: 0, shape: 0, error: 0 };
  const allowed = event => {
    if (!limits) return true;
    if (!buckets.has(event)) buckets.set(event, bucket(LIMITS[event] ?? LIMITS.default, now));
    return buckets.get(event)();
  };
  return {
    dropped,
    on(event, handler) {
      if (event === 'disconnect') { socket.on(event, handler); return; }
      socket.on(event, (...args) => {
        // a handler takes (data, callback), (callback) or (data): anything else is not from the game
        const callback = typeof args.at(-1) === 'function' ? args.at(-1) : null;
        const data = callback ? args.slice(0, -1) : args;
        const refuse = (kind, message) => { dropped[kind]++; try { callback?.({ success: false, message }); } catch { /* the caller's own trouble */ } };
        if (data.length > 1 || !plain(data[0])) return refuse('shape', 'That message was not understood');
        if (!allowed(event)) return refuse('rate', 'Too many messages: slow down');
        try { return handler(...args); } catch (error) {
          log(`socket handler ${event} failed:`, error);
          return refuse('error', 'Something went wrong on the server');
        }
      });
    },
  };
}
