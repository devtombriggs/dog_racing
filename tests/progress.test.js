import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { XP, levelOf, xpForLevel, masteryOf, MASTERY, raceGains, grandPrixGains, ACHIEVEMENTS, CHALLENGE_POOL, challengesAt, challengeKey, progressView } from '../shared/progress.js';

const race = (over = {}) => ({ mapId: 'wendover', dog: 'gsp', place: 1, racers: 6, finished: true, hitsTaken: 0, hitsGiven: 2, itemsUsed: 3, specialsUsed: 1, driftBoosts: 5, roadCoins: 10, metres: 5000, ...over });

test('levels: each takes a little more experience than the last, and never more than the cap', () => {
  assert.deepEqual(levelOf(0), { level: 1, into: 0, need: XP.levelFirst });
  assert.deepEqual(levelOf(XP.levelFirst), { level: 2, into: 0, need: XP.levelFirst + XP.levelStep });
  assert.equal(levelOf(XP.levelFirst - 1).level, 1);
  for (let level = 1; level < 80; level++) assert.ok(xpForLevel(level + 1) >= xpForLevel(level) && xpForLevel(level) <= XP.levelMost);
  assert.equal(masteryOf(0).tier, null); assert.equal(masteryOf(MASTERY[0].xp).tier.id, 'bronze'); assert.equal(masteryOf(1e9).next, null);
});

test('what a race earns: more for a better place, next to nothing alone, and a win only counts against somebody', () => {
  const win = raceGains(race()), fourth = raceGains(race({ place: 4 })), dnf = raceGains(race({ finished: false, place: 6 })), alone = raceGains(race({ racers: 1 }));
  assert.ok(win.xp > fourth.xp && fourth.xp > dnf.xp && dnf.xp > 0 && alone.xp === XP.alone);
  assert.equal(win.counters.wins, 1); assert.equal(win.counters.cleanWins, 1); assert.equal(win.counters['dogwin:gsp'], 1); assert.equal(win.counters['dogxp:gsp'], win.xp);
  assert.equal(alone.counters.wins, undefined, 'a time trial is not a win'); assert.equal(alone.counters.podiums, undefined);
  assert.equal(raceGains(race({ hitsTaken: 1 })).counters.cleanWins, undefined);
  assert.equal(dnf.counters.lastPlaces, 1); assert.equal(dnf.counters['map:wendover'], undefined);
  assert.deepEqual(grandPrixGains({ id: 'gp1', place: 1, dog: 'gsp' }).trophy, { key: 'trophy:gp1', place: 1 });
  assert.equal(grandPrixGains({ id: 'gp1', place: 5 }).trophy, null);
});

test('challenges: three a day and three a week, the same for everyone, new ones each day', () => {
  const day = 86400000, now = 20000 * day + 5000;
  const a = challengesAt(now), b = challengesAt(now + 3600000), tomorrow = challengesAt(now + day);
  assert.equal(a.filter(each => each.kind === 'daily').length, 3); assert.equal(a.filter(each => each.kind === 'weekly').length, 3);
  assert.deepEqual(a.map(challengeKey), b.map(challengeKey));
  assert.notDeepEqual(a.filter(each => each.kind === 'daily').map(challengeKey), tomorrow.filter(each => each.kind === 'daily').map(challengeKey));
  assert.ok(a.every(each => each.endsAt > now && each.endsAt - now <= 7 * day));
  assert.equal(new Set(a.map(each => each.id)).size, 6);
  // (every challenge in the pool can be moved by an ordinary race or the end of a cup)
  for (const each of [...CHALLENGE_POOL.daily, ...CHALLENGE_POOL.weekly]) assert.ok(each.count(race()) > 0 || each.count({ grandPrixDone: true }) > 0, each.id);
  assert.equal(new Set(ACHIEVEMENTS.map(each => each.id)).size, ACHIEVEMENTS.length);
});

test('the server keeps it: a race adds experience and counts, pays each achievement and challenge once, and survives being asked twice', () => {
  let clock = 20000 * 86400000 + 1000;
  const db = openDb(':memory:', { now: () => clock });
  const pat = db.createPasswordUser({ email: 'pat@example.com', username: 'Pat', password: 'longenough' });
  assert.equal(db.addProgress(999, raceGains(race()), race(), 'gsp'), null, 'nobody');
  const first = db.addProgress(pat.id, raceGains(race()), race(), 'gsp');
  assert.deepEqual(first.achievements.map(each => each.id).sort(), ['clean_win', 'first_race', 'first_win']);
  assert.equal(first.coins, first.achievements.reduce((sum, each) => sum + each.coins, 0) + first.challenges.reduce((sum, each) => sum + each.coins, 0));
  assert.equal(db.wallet(pat.id).coins, first.coins, 'paid into the purse');
  assert.equal(first.level.before.level, 1); assert.equal(first.mastery.dog, 'gsp');
  const second = db.addProgress(pat.id, raceGains(race()), race(), 'gsp');
  assert.deepEqual(second.achievements, [], 'not twice');
  const view = db.progress(pat.id);
  assert.equal(view.stats.races, 2); assert.equal(view.stats.wins, 2); assert.equal(view.favouriteDog, 'gsp'); assert.equal(view.favouriteMap, 'wendover');
  assert.ok(view.xp >= 2 * raceGains(race()).xp); assert.equal(view.achievements.find(each => each.id === 'first_win').earned, true);
  assert.equal(view.achievements.find(each => each.id === 'wins_10').have, 2);
  assert.equal(view.challenges.length, 6);
  // a challenge that is done pays once, and its count starts again the next day
  const races = challengesAt(clock).find(each => each.id === 'd_races' || each.id === 'd_finish' || each.kind === 'daily');
  for (let k = 0; k < 12; k++) db.addProgress(pat.id, raceGains(race()), race(), 'gsp');
  const done = db.progress(pat.id).challenges.find(each => each.id === races.id);
  assert.ok(done.done && done.have === done.need, `${races.id} is done`);
  const coins = db.wallet(pat.id).coins;
  db.addProgress(pat.id, { xp: 0, counters: {} }, null, null);
  assert.equal(db.wallet(pat.id).coins, coins, 'nothing more for nothing');
  clock += 86400000 * 8;
  assert.ok(db.progress(pat.id).challenges.every(each => !each.done && each.have === 0), 'a new week: all to do again');
  // a trophy is the best ever
  db.addProgress(pat.id, grandPrixGains({ id: 'gp1', place: 2, dog: 'gsp' }), { grandPrixDone: true }, 'gsp');
  db.addProgress(pat.id, grandPrixGains({ id: 'gp1', place: 3, dog: 'gsp' }), { grandPrixDone: true }, 'gsp');
  assert.equal(db.progress(pat.id).trophies.gp1, 2);
  db.addProgress(pat.id, grandPrixGains({ id: 'gp1', place: 1, dog: 'gsp' }), { grandPrixDone: true }, 'gsp');
  assert.equal(db.progress(pat.id).trophies.gp1, 1);
  assert.deepEqual(progressView({}, [], clock).stats.races, 0);
  db.close();
});
