# Game balancing

The numbers that decide how the game plays, where they live, and what the simulation says about them. As of 2026-12-08.

## Where the numbers are

| What | File |
|---|---|
| Dogs: speed, acceleration, agility, swimming | `shared/dogStats.js` |
| What a stat is worth | `shared/dogStats.js` (`STAT_EFFECT`, `BASE_SPEED`), `shared/handling.js` (`HANDLING`) |
| Drift | `shared/drift.js` |
| Slipstream, start boost, air tricks | `shared/kartFeel.js` |
| Items, boost stacking | `shared/items.js` |
| Specials | `shared/specials.js` |
| Computer dogs | `shared/botLevels.js` |
| Coins and prices | `shared/shop.js` |
| Experience, mastery, achievements, challenges | `shared/progress.js` |
| Last Dog Standing timings | `shared/raceRules.js` |

## Rulings already made (do not change without asking Tom)

- Anyone should be able to win with a little skill: easy handling, edge help, and computer dogs that hold back when far
  ahead on Easy and Medium.
- Hard has no hold-back. Expert follows it.
- No speed classes.
- Drift sparks are blue only.
- Boosts stack, to at most twice a dog's top speed.

## New numbers in this pass (all mine, none confirmed)

**Experience.** Finishing 40, not finishing 15, places 1 to 4 add 60/40/25/10, a Grand Prix adds 50 and 150/100/60 for
its podium. Level 2 needs 200, each level 50 more than the last, to a most of 1,500 a level.

**Mastery** (experience earned with one dog). Bronze 300, silver 1,000, gold 2,500, diamond 6,000. Roughly 4, 12, 30 and
70 races.

**Achievements** pay 100 to 3,000 coins once each. **Challenges** pay 120 to 150 coins daily and 600 to 800 weekly. A
player who does all three dailies earns about 420 coins from them; compare a race win.

**Air trick.** 1.2x for 0.8 s. A good start is 1.18x for 1.0 s, so a trick is worth slightly less than a good start,
and courses have few places for one.

**Expert.** Pace 1 (as Hard). Line 0.85, wander 0.02, no missed jumps, drifts 95% of bends, hits the wall in 2.5% of
them.

**Last Dog Standing.** First out at 30 s, then every 20 s. With six dogs the race is 110 s.

## What the simulation says

Level **Hard** · 24 dogs · 17 courses · 1 run(s) each · each dog by itself (no items, knocks, specials or other dogs)

| Course | Laps | Lap length | Quickest | Slowest | Spread | Mean race | Stuck |
|---|---|---|---|---|---|---|---|
| Wendover Woods | 3 | 1784 m | grim 2:57.5 | barney 3:24.2 | 15.0% | 3:11.5 | 0 |
| Frostpeak Alpine Circuit | 3 | 2499 m | second_dog 5:11.7 | barney 6:06.3 | 17.5% | 5:39.8 | 0 |
| Treat Road | 3 | 2300 m | grim 3:16.4 | barney 3:44.3 | 14.2% | 3:28.2 | 0 |
| Modbury Heights | 2 | 3251 m | second_dog 5:31.6 | ralph 6:34.6 | 19.0% | 6:02.6 | 0 |
| Muddy Paws Farm | 3 | 1684 m | second_dog 4:25.1 | jimmy 5:07.2 | 15.9% | 4:41.1 | 0 |
| Water Park | 3 | 1819 m | second_dog 4:38.1 | ralph 5:16.9 | 14.0% | 4:54.4 | 0 |
| Pet Mall Mayhem | 3 | 1410 m | second_dog 3:15.7 | jimmy 3:53.9 | 19.6% | 3:34.8 | 0 |
| Bypass Dash | 3 | 1425 m | second_dog 3:34.0 | jimmy 4:17.0 | 20.1% | 3:54.0 | 0 |
| Squelch Hollow Mud Run | 3 | 1413 m | rocky 3:08.3 | jimmy 3:36.4 | 15.0% | 3:17.6 | 0 |
| Dune Dash | 3 | 1395 m | second_dog 3:28.2 | ralph 3:54.2 | 12.5% | 3:38.8 | 0 |
| The Speed Bowl | 5 | 502 m | second_dog 1:58.7 | barney 2:26.0 | 22.9% | 2:08.3 | 0 |
| Kombu’s House | 3 | 1521 m | second_dog 3:50.5 | barney 4:22.4 | 13.9% | 4:02.5 | 0 |
| Neon Nexus | 2 | 4948 m | second_dog 5:15.5 | jimmy 6:22.3 | 21.2% | 5:46.3 | 0 |
| Yorkshire Dales | 3 | 2349 m | baz_naz 4:39.1 | barney 5:12.7 | 12.0% | 4:53.0 | 0 |
| The Boneyard | 3 | 1755 m | black_lab 4:45.5 | ralph 5:36.0 | 17.7% | 5:05.3 | 0 |
| The Vets | 3 | 1663 m | second_dog 4:09.7 | jimmy 4:50.4 | 16.3% | 4:24.3 | 0 |
| Monkey Jungle | 3 | 2431 m | second_dog 6:14.1 | jimmy 7:26.0 | 19.2% | 6:50.3 | 0 |

## Dogs: how far behind the quickest dog, on average over the courses

| Dog | Speed | Accel | Agility | Swim | Behind (mean) | Behind (worst) |
|---|---|---|---|---|---|---|
| second_dog | 10 | 5 | 5 | 4 | 1.3% | 6.5% |
| grim | 8.5 | 8 | 8.5 | 3 | 2.3% | 4.9% |
| revenant | 8.5 | 9 | 8 | 3 | 2.6% | 5.0% |
| ziggy | 9 | 7 | 6 | 3 | 3.3% | 7.6% |
| rocky | 8 | 7 | 10 | 6 | 3.8% | 7.4% |
| gsp | 8.5 | 7 | 7 | 6 | 3.8% | 8.8% |
| blackbeard | 8 | 8 | 9 | 6.5 | 4.2% | 7.5% |
| black_lab | 8 | 7 | 8 | 10 | 4.7% | 8.8% |
| kombu | 8 | 8 | 9 | 4 | 4.9% | 7.7% |
| sarge | 8 | 8 | 8 | 6 | 5.3% | 8.1% |
| aztec | 8 | 7 | 8 | 5 | 5.6% | 8.8% |
| leo | 8 | 8 | 7.5 | 5 | 6.2% | 9.4% |
| baz_naz | 7 | 8.5 | 9.5 | 5 | 6.3% | 12.5% |
| jazz | 7.5 | 9 | 10 | 5.5 | 7.0% | 10.6% |
| merlin | 7.5 | 8 | 9 | 5 | 7.8% | 11.0% |
| enzo | 7 | 6 | 8 | 4 | 8.2% | 16.6% |
| roxy | 7.5 | 8.5 | 7 | 4 | 10.2% | 13.8% |
| pablo | 7 | 9 | 10 | 5 | 10.3% | 13.8% |
| casper | 7 | 8.5 | 9.5 | 4.5 | 10.8% | 14.0% |
| nacho | 7 | 10 | 10 | 3 | 11.0% | 15.2% |
| berri | 7 | 8 | 9 | 7 | 11.1% | 17.1% |
| jimmy | 5.5 | 9 | 8.5 | 4 | 14.3% | 21.2% |
| ralph | 6 | 10 | 9 | 4 | 14.9% | 19.2% |
| barney | 6.5 | 10 | 9 | 4.5 | 15.3% | 22.9% |

## Problems

None: every dog got round every course without being stuck.

### Reading it

- This is each dog alone. **Specials, items and slipstream are not in it**, and the slowest dogs here are the ones whose
  specials do the most (Ralph and Barney fly, Jimmy's Dragon Dance). The table is not a tier list.
- The spread between the quickest and slowest dog is 12% to 23% a race. That is a lot for specials and items to make
  up, and it is widest on the Speed Bowl, where there is nothing but speed.
- `second_dog` (Meela, speed 10) is quickest on 12 of 17 courses despite the lowest acceleration and agility. Top speed
  is worth more than the other stats put together.
- Nacho has 10 acceleration and 10 agility and is 11% behind: the same point from the other side.

### Questions for Tom

1. Is a 15% to 20% gap on raw pace intended, with specials as the equaliser? If not, the lever is `STAT_EFFECT.speed`
   (narrow it) or raising what acceleration and agility are worth.
2. Should the Speed Bowl be this decisive for fast dogs?
3. Are the challenge rewards too generous next to race payouts?

Nothing in `shared/dogStats.js` was changed in this pass.

## How to re-run

`npm run simulate -- --out report.md` (about 12 seconds for everything). Add `--level expert` or `--seeds 5`.

## Modes added on 2026-12-08 (all first guesses, none played by people)

| Mode | Numbers | Where |
|---|---|---|
| Bone Hunt | 150 s; a knock drops 2, hitter takes 1; bones back after 3.5 s (6 s in a race) | `shared/raceRules.js` `BONE_HUNT` |
| Dogfight | 5 lives; 180 s; boxes roll as for the middle of the pack | `shared/raceRules.js` `DOGFIGHT` |
| Time Trial | every box a Golden Bone; fastest believable 34 m/s | `shared/timeTrial.js` |
| Computer dogs' tricks | 10 / 35 / 70 / 95 percent of kicker ramps, Easy to Expert | `shared/botLevels.js` `tricks` |

Seen in one Dogfight with three lives: two computer dogs were out inside a minute, so lives went up to five.
Questions: is five right with six dogs? Should a hazard (a tractor, a sheep) cost a life, as it does now?

