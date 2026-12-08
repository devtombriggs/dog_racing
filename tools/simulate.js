// Race simulation (2026-12-08): runs the computer's dogs round every course without a browser or a server, and reports
// what happened: how long a race took, whether a dog got stuck, and how the dogs compare.
//
//   npm run simulate                                  every course, every dog, Hard
//   npm run simulate -- --level expert --maps wendover,farmyard --dogs gsp,ralph --seeds 3 --out report.md
//
// What it is: each dog runs the race by itself, on the same road rules the server uses for a computer dog
// (server/bots.js createBot).  What it is not: a full race.  There are no items, no knocks, no specials, no other dogs
// in the way, and no player.  So it finds roads a dog cannot get round, and says which dogs are quick on which course
// from their numbers alone; it does not say who wins a real race.
import { writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { botRoute, createBot } from '../server/bots.js';
import { MAPS, lapsFor } from '../shared/maps.js';
import { DOG_STATS } from '../shared/dogStats.js';
import { BOT_LEVELS } from '../shared/botLevels.js';

const TICK = 0.05, LIMIT_SECONDS = 600;
const args = argv.slice(2), arg = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const list = (name, all) => (arg(name) ? arg(name).split(',').filter(id => all.includes(id)) : all);

/** One dog, one race by itself.  -> { seconds (null: not home in ten minutes), laps: [seconds], stuck, top } */
export function simulate({ mapId, dog, level = 'hard', seed = 1 }) {
  const route = botRoute(mapId), start = route.pointAt(0), bot = createBot({ mapId, dog, level, seed });
  const laps = lapsFor(mapId), lapTimes = [];
  bot.place([start.x, start.y, start.z], start.heading);
  let stuck = 0, top = 0, lapStart = 0;
  for (let t = TICK; t <= LIMIT_SECONDS; t += TICK) {
    const move = bot.step(TICK, {});
    if (move.stuck) stuck++;
    top = Math.max(top, bot.speed);
    while (bot.state.travelled >= route.length * (lapTimes.length + 1)) { lapTimes.push(t - lapStart); lapStart = t; }
    if (lapTimes.length >= laps) return { seconds: t, laps: lapTimes, stuck, top, length: route.length };
  }
  return { seconds: null, laps: lapTimes, stuck, top, length: route.length };
}

const mean = values => values.reduce((a, b) => a + b, 0) / (values.length || 1);
const clock = s => (s === null ? 'did not finish' : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`);

export function report({ maps, dogs, level, seeds }) {
  const lines = [`# Race simulation`, '', `Level **${BOT_LEVELS[level].name}** · ${dogs.length} dogs · ${maps.length} courses · ${seeds} run(s) each · each dog by itself (no items, knocks, specials or other dogs)`, ''];
  const problems = [], behind = Object.fromEntries(dogs.map(dog => [dog, []]));
  lines.push('| Course | Laps | Lap length | Quickest | Slowest | Spread | Mean race | Stuck |', '|---|---|---|---|---|---|---|---|');
  for (const mapId of maps) {
    const results = dogs.map(dog => {
      const runs = Array.from({ length: seeds }, (_, i) => simulate({ mapId, dog, level, seed: i + 1 }));
      const done = runs.filter(run => run.seconds !== null);
      for (const run of runs) {
        if (run.seconds === null) problems.push(`${mapId}: ${dog} did not finish in ${LIMIT_SECONDS / 60} minutes (${run.laps.length} laps done)`);
        else if (run.stuck) problems.push(`${mapId}: ${dog} was stuck ${run.stuck} time(s)`);
      }
      return { dog, seconds: done.length === runs.length ? mean(done.map(run => run.seconds)) : null, stuck: runs.reduce((n, run) => n + run.stuck, 0), length: runs[0].length };
    });
    const done = results.filter(r => r.seconds !== null).sort((a, b) => a.seconds - b.seconds);
    if (!done.length) { lines.push(`| ${MAPS[mapId].name ?? mapId} | ${lapsFor(mapId)} | ${results[0].length.toFixed(0)} m | nobody finished | | | | ${results.reduce((n, r) => n + r.stuck, 0)} |`); continue; }
    const best = done[0], worst = done.at(-1);
    for (const r of done) behind[r.dog].push(r.seconds / best.seconds - 1);
    lines.push(`| ${MAPS[mapId].name ?? mapId} | ${lapsFor(mapId)} | ${best.length.toFixed(0)} m | ${best.dog} ${clock(best.seconds)} | ${worst.dog} ${clock(worst.seconds)} | ${((worst.seconds / best.seconds - 1) * 100).toFixed(1)}% | ${clock(mean(done.map(r => r.seconds)))} | ${results.reduce((n, r) => n + r.stuck, 0)} |`);
  }
  lines.push('', '## Dogs: how far behind the quickest dog, on average over the courses', '', '| Dog | Speed | Accel | Agility | Swim | Behind (mean) | Behind (worst) |', '|---|---|---|---|---|---|---|');
  for (const [dog, gaps] of Object.entries(behind).sort((a, b) => mean(a[1]) - mean(b[1]))) {
    const s = DOG_STATS[dog];
    lines.push(`| ${dog} | ${s.speed} | ${s.acceleration} | ${s.agility} | ${s.swimming} | ${gaps.length ? (mean(gaps) * 100).toFixed(1) + '%' : '-'} | ${gaps.length ? (Math.max(...gaps) * 100).toFixed(1) + '%' : '-'} |`);
  }
  lines.push('', '## Problems', '', ...(problems.length ? problems.map(p => `- ${p}`) : ['None: every dog got round every course without being stuck.']), '');
  return { text: lines.join('\n'), problems };
}

if (import.meta.url === `file://${argv[1]}`) {
  const level = BOT_LEVELS[arg('level')] ? arg('level') : 'hard';
  const { text, problems } = report({ maps: list('maps', Object.keys(MAPS)), dogs: list('dogs', Object.keys(DOG_STATS)), level, seeds: Math.max(1, Number(arg('seeds', 1)) || 1) });
  if (arg('out')) { writeFileSync(arg('out'), text); console.log(`Written to ${arg('out')} (${problems.length} problem(s))`); } else console.log(text);
}
