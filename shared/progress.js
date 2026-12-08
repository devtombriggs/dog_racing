// Progress: what a signed-in player builds up by racing.  Experience and levels, mastery of each dog, achievements, and
// the daily and weekly challenges.  Pure JavaScript: every rule and number is here, the server keeps the counts
// (server/db.js: `counters` and `awards`) and the game only shows them.
//
// Nothing here makes a dog faster: levels, mastery and achievements pay coins and titles.  Everything is counted by the
// server from the race it ran itself; the one thing a browser reports is its drift boosts, and the server limits how
// often it will believe one (server/server.js 'driftBoost').

import { DOG_NAMES } from './dogStats.js';
import { MAP_IDS } from './maps.js';
import { GRAND_PRIX } from './grandPrix.js';

// ---------- experience and levels
export const XP = {
  finished: 40, unfinished: 15,          // for running a race against others
  place: [60, 40, 25, 10],               // more for 1st to 4th
  alone: 20,                             // a race with nobody else in it (a time trial): no place bonus
  grandPrix: 50, grandPrixPlace: [150, 100, 60],
  // how much experience each level takes: 200 for the first, 50 more each level, never more than 1,500
  levelFirst: 200, levelStep: 50, levelMost: 1500,
};
export const xpForLevel = level => Math.min(XP.levelMost, XP.levelFirst + XP.levelStep * (level - 1));

/** { level (1 up), into (experience into this level), need (to reach the next) } */
export function levelOf(xp) {
  let level = 1, left = Math.max(0, Math.floor(xp || 0));
  while (left >= xpForLevel(level)) { left -= xpForLevel(level); level++; }
  return { level, into: left, need: xpForLevel(level) };
}

// ---------- mastery: experience with one dog.  A title at each step, nothing else
export const MASTERY = [
  { id: 'bronze', name: 'Bronze', xp: 300 },
  { id: 'silver', name: 'Silver', xp: 1000 },
  { id: 'gold', name: 'Gold', xp: 2500 },
  { id: 'diamond', name: 'Diamond', xp: 6000 },
];
/** { tier (null or one of MASTERY), next (the step after, or null), xp } */
export function masteryOf(xp) {
  const have = Math.max(0, Math.floor(xp || 0));
  let tier = null, next = MASTERY[0];
  for (const [k, step] of MASTERY.entries()) if (have >= step.xp) { tier = step; next = MASTERY[k + 1] ?? null; }
  return { tier, next, xp: have };
}

// ---------- what one race adds
// summary: { mapId, dog, place, racers (dogs in it), finished, hitsTaken, hitsGiven, itemsUsed, specialsUsed, driftBoosts,
//            roadCoins, metres }
/** { xp, counters: { key: how many to add } } */
export function raceGains(summary) {
  const s = summary, against = (s.racers ?? 1) >= 2, won = against && s.finished && s.place === 1;
  const xp = !against ? (s.finished ? XP.alone : 0) : (s.finished ? XP.finished : XP.unfinished) + (s.finished ? XP.place[s.place - 1] ?? 0 : 0);
  const counters = { xp, [`dogxp:${s.dog}`]: xp };
  const add = (key, n = 1) => { if (n > 0) counters[key] = (counters[key] ?? 0) + Math.round(n); };
  add('races');
  if (s.finished) { add('finished'); add(`map:${s.mapId}`); }
  if (won) { add('wins'); add(`dogwin:${s.dog}`); if (!(s.hitsTaken > 0)) add('cleanWins'); }
  if (against && s.finished && s.place <= 3) add('podiums');
  if (against && s.place === s.racers) add('lastPlaces');
  add(`dograces:${s.dog}`);
  add('hitsTaken', s.hitsTaken); add('hitsGiven', s.hitsGiven); add('itemsUsed', s.itemsUsed); add('specialsUsed', s.specialsUsed);
  add('driftBoosts', s.driftBoosts); add('roadCoins', s.roadCoins); add('metres', s.metres);
  return { xp, counters };
}

/** What the end of a Grand Prix adds: { xp, counters }.  place: 1 up; the trophy kept is the best ever (set, not added) */
export function grandPrixGains({ id, place, dog }) {
  const xp = XP.grandPrix + (XP.grandPrixPlace[place - 1] ?? 0);
  const counters = { xp, grandPrix: 1 };
  if (dog) counters[`dogxp:${dog}`] = xp;
  if (place === 1) counters.grandPrixWins = 1;
  return { xp, counters, trophy: place <= 3 ? { key: `trophy:${id}`, place } : null };
}

// ---------- achievements.  have(c) -> how far along; `need` to earn it.  c: the player's counters (missing = 0)
const n = (c, key) => c[key] ?? 0;
const withPrefix = (c, prefix) => Object.keys(c).filter(key => key.startsWith(prefix) && c[key] > 0);
const DOG_IDS = Object.keys(DOG_NAMES), CUPS = Object.keys(GRAND_PRIX);
export const ACHIEVEMENTS = [
  { id: 'first_race', name: 'Off the Lead', blurb: 'Run your first race', coins: 100, need: 1, have: c => n(c, 'races') },
  { id: 'first_win', name: 'Top Dog', blurb: 'Win a race', coins: 200, need: 1, have: c => n(c, 'wins') },
  { id: 'wins_10', name: 'Best in Show', blurb: 'Win 10 races', coins: 500, need: 10, have: c => n(c, 'wins') },
  { id: 'wins_100', name: 'Crufts Champion', blurb: 'Win 100 races', coins: 3000, need: 100, have: c => n(c, 'wins') },
  { id: 'podium_25', name: 'Regular on the Rostrum', blurb: 'Finish in the first three 25 times', coins: 600, need: 25, have: c => n(c, 'podiums') },
  { id: 'every_course', name: 'Walked Everywhere', blurb: 'Finish a race on every course', coins: 1000, need: MAP_IDS.length, have: c => MAP_IDS.filter(id => n(c, `map:${id}`) > 0).length },
  { id: 'clean_win', name: 'Not a Hair Out of Place', blurb: 'Win a race without being knocked over', coins: 300, need: 1, have: c => n(c, 'cleanWins') },
  { id: 'drift_100', name: 'Sideways', blurb: 'Fire 100 drift boosts', coins: 400, need: 100, have: c => n(c, 'driftBoosts') },
  { id: 'drift_1000', name: 'Drift Royalty', blurb: 'Fire 1,000 drift boosts', coins: 2000, need: 1000, have: c => n(c, 'driftBoosts') },
  { id: 'specials_50', name: 'Special Delivery', blurb: 'Use 50 specials', coins: 500, need: 50, have: c => n(c, 'specialsUsed') },
  { id: 'hits_100', name: 'Fetch This', blurb: 'Knock other dogs over 100 times', coins: 500, need: 100, have: c => n(c, 'hitsGiven') },
  { id: 'coins_1000', name: 'Magpie', blurb: 'Pick up 1,000 coins off the road', coins: 1000, need: 1000, have: c => n(c, 'roadCoins') },
  { id: 'gp_complete', name: 'Cup Runner', blurb: 'Complete a Grand Prix', coins: 300, need: 1, have: c => n(c, 'grandPrix') },
  { id: 'gp_all_gold', name: 'Trophy Cabinet', blurb: 'Win gold in every cup', coins: 2500, need: CUPS.length, have: c => CUPS.filter(id => n(c, `trophy:${id}`) === 1).length },
  { id: 'every_dog', name: 'Pack Leader', blurb: 'Win a race with every dog', coins: 5000, need: DOG_IDS.length, have: c => DOG_IDS.filter(id => n(c, `dogwin:${id}`) > 0).length },
  { id: 'wooden_spoon', name: 'Wooden Spoon', blurb: 'Finish last 10 times', coins: 250, need: 10, have: c => n(c, 'lastPlaces') },
  { id: 'marathon', name: 'Long Walk', blurb: 'Race 100 km', coins: 800, need: 100000, have: c => n(c, 'metres') },
  { id: 'level_10', name: 'Good Dog', blurb: 'Reach level 10', coins: 1000, need: 10, have: c => levelOf(n(c, 'xp')).level },
  { id: 'mastery_gold', name: 'Best Friend', blurb: 'Reach Gold mastery with any dog', coins: 1500, need: 1, have: c => withPrefix(c, 'dogxp:').filter(key => c[key] >= MASTERY[2].xp).length },
];
export const ACHIEVEMENT = Object.fromEntries(ACHIEVEMENTS.map(each => [each.id, each]));

// ---------- challenges: three a day and three a week, the same for everyone, changing at midnight UTC (the week on Monday).
// Each is counted from the race summaries of its own day or week only.  All can be done with the free dogs, by anyone.
const DAY_MS = 86400000;
export const CHALLENGE_POOL = {
  daily: [
    { id: 'd_races', name: 'Run 3 races', need: 3, coins: 150, xp: 60, count: () => 1 },
    { id: 'd_podium', name: 'Finish in the first three', need: 1, coins: 150, xp: 60, count: s => (s.racers >= 2 && s.finished && s.place <= 3 ? 1 : 0) },
    { id: 'd_specials', name: 'Use 3 specials', need: 3, coins: 150, xp: 60, count: s => s.specialsUsed ?? 0 },
    { id: 'd_items', name: 'Use 6 items', need: 6, coins: 150, xp: 60, count: s => s.itemsUsed ?? 0 },
    { id: 'd_drift', name: 'Fire 8 drift boosts', need: 8, coins: 150, xp: 60, count: s => s.driftBoosts ?? 0 },
    { id: 'd_coins', name: 'Pick up 20 coins off the road', need: 20, coins: 150, xp: 60, count: s => s.roadCoins ?? 0 },
    { id: 'd_hits', name: 'Knock over 3 dogs', need: 3, coins: 150, xp: 60, count: s => s.hitsGiven ?? 0 },
    { id: 'd_clean', name: 'Finish a race without being knocked over', need: 1, coins: 200, xp: 80, count: s => (s.finished && !(s.hitsTaken > 0) ? 1 : 0) },
    { id: 'd_finish', name: 'Finish 2 races', need: 2, coins: 120, xp: 50, count: s => (s.finished ? 1 : 0) },
  ],
  weekly: [
    { id: 'w_races', name: 'Run 15 races', need: 15, coins: 600, xp: 250, count: () => 1 },
    { id: 'w_wins', name: 'Win 3 races', need: 3, coins: 800, xp: 300, count: s => (s.racers >= 2 && s.finished && s.place === 1 ? 1 : 0) },
    { id: 'w_podiums', name: 'Finish in the first three 8 times', need: 8, coins: 700, xp: 250, count: s => (s.racers >= 2 && s.finished && s.place <= 3 ? 1 : 0) },
    { id: 'w_drift', name: 'Fire 40 drift boosts', need: 40, coins: 600, xp: 250, count: s => s.driftBoosts ?? 0 },
    { id: 'w_specials', name: 'Use 12 specials', need: 12, coins: 600, xp: 250, count: s => s.specialsUsed ?? 0 },
    { id: 'w_cup', name: 'Complete a Grand Prix', need: 1, coins: 700, xp: 300, count: s => (s.grandPrixDone ? 1 : 0) },
    { id: 'w_far', name: 'Race 15 km', need: 15000, coins: 600, xp: 250, count: s => s.metres ?? 0 },
  ],
};
export const CHALLENGE = Object.fromEntries([...CHALLENGE_POOL.daily, ...CHALLENGE_POOL.weekly].map(each => [each.id, each]));
export const CHALLENGES_EACH = 3;

// (a small seeded shuffle: the same three for everyone on the same day)
function pick(pool, seed, count) {
  let state = (seed * 2654435761) >>> 0 || 1;
  const next = () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 4294967296; };
  const left = [...pool], out = [];
  while (out.length < count && left.length) out.push(left.splice(Math.floor(next() * left.length), 1)[0]);
  return out;
}

/** The challenges running at `now` (ms): [{ kind: 'daily' | 'weekly', period, endsAt (ms), ...challenge }] */
export function challengesAt(now) {
  const day = Math.floor(now / DAY_MS), week = Math.floor((day + 3) / 7);        // (1 January 1970 was a Thursday: weeks start on Monday)
  return [
    ...pick(CHALLENGE_POOL.daily, day, CHALLENGES_EACH).map(each => ({ ...each, kind: 'daily', period: `d${day}`, endsAt: (day + 1) * DAY_MS })),
    ...pick(CHALLENGE_POOL.weekly, week + 7919, CHALLENGES_EACH).map(each => ({ ...each, kind: 'weekly', period: `w${week}`, endsAt: (week * 7 - 3 + 7) * DAY_MS })),
  ];
}
export const challengeKey = challenge => `ch:${challenge.period}:${challenge.id}`;

/** A player's progress for the screen, from their counters and what they have been awarded.  awards: Set or array of ids */
export function progressView(counters, awards, now) {
  const c = counters ?? {}, got = new Set(awards ?? []);
  return {
    xp: n(c, 'xp'), ...levelOf(n(c, 'xp')),
    stats: Object.fromEntries(['races', 'finished', 'wins', 'podiums', 'lastPlaces', 'cleanWins', 'driftBoosts', 'itemsUsed', 'specialsUsed', 'hitsGiven', 'hitsTaken',
      'roadCoins', 'coinsEarned', 'metres', 'grandPrix', 'grandPrixWins'].map(key => [key, n(c, key)])),
    favouriteDog: withPrefix(c, 'dograces:').sort((a, b) => c[b] - c[a])[0]?.slice(9) ?? null,
    favouriteMap: withPrefix(c, 'map:').sort((a, b) => c[b] - c[a])[0]?.slice(4) ?? null,
    trophies: Object.fromEntries(CUPS.map(id => [id, n(c, `trophy:${id}`) || null])),
    mastery: Object.fromEntries(withPrefix(c, 'dogxp:').map(key => [key.slice(6), n(c, key)])),
    achievements: ACHIEVEMENTS.map(each => ({ id: each.id, name: each.name, blurb: each.blurb, coins: each.coins, need: each.need, have: Math.min(each.need, each.have(c)), earned: got.has(`ach:${each.id}`) })),
    challenges: challengesAt(now).map(each => ({ id: each.id, kind: each.kind, name: each.name, need: each.need, coins: each.coins, xp: each.xp, endsAt: each.endsAt,
      have: Math.min(each.need, n(c, challengeKey(each))), done: got.has(challengeKey(each)) })),
  };
}
