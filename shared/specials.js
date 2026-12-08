// Special abilities: each dog's own move, from a rare Treat Box item ("special").  The rules, shared by
// the server (which decides), the game (which draws and moves its own dog) and the tests.
//
//   Ralph  — Rocket Paws:    fire out of all four paws; for 15 seconds he flies over everyone, fast, and nothing can hit him
//   Pablo  — Pack Rush:      two friends and a sled; 10 seconds of fast, steerable ride that knocks over any dog it runs into
//   Meela  — Zoomies:        5 seconds of low whirling spin with a wide reach; knocks over any dog she spins into
//   Pippa  — Pheasant Flush: one pheasant for every other dog, ahead or behind; each flies its dog down and knocks it over
//   Enzo   — Belly Bounce:   ten seconds of bounding up the road on his belly, a burst of speed on every bounce, squashing any dog he lands on
//   Rocky  — Sheep Stampede: five sheep charge up the road, each knocking over the first dog it reaches
//   Kombu  — Kelp Dive:      seaweed pulls him under and puts him down further up the road: further the further back he is
//   Baz & Naz — Trip Wire:   the twins run out to the two edges of the road with their rope tight between them, faster, straight
//                            through whatever is standing in the way; any dog the rope reaches is tripped unless it jumps it
//   Jazz   — Earthquake:     one great stomp shakes the whole map: every other dog, however far off, can barely move for five seconds
//   Casper — Try Time:       on with his rugby shirt and up on his back legs, the ball in his front paws: six seconds flat out,
//                            knocking over any dog in his way; then he dives back on to all fours and the ball flies up the
//                            road at the dog in first place, knocking over any dog it passes
//   Jimmy  — Dragon Dance:   turns into a dragon, much faster, and sends fireworks up the road after the leader, two seconds
//                            apart: five of them and seven seconds from last place, one fewer and a second less for each place
//                            nearer the front
//   Poppy  — Surf's Up:      belly-flops onto her own wave: the fastest of the lot, but it steers itself for five
//                            seconds, so it only hits who happens to be in the way
//
//   Ziggy  — Lightning Run:  four and a half seconds faster than any dog can run, lightning at her heels; she steers it herself
//   Barney — Ear-copter:     his ears spin like rotor blades and lift him over everyone, fast, and nothing can hit him: Ralph's
//                            flight in every way but its looks, a little shorter
//   Nacho  — Gigante Mode:   six seconds as big as a horse: faster, nothing on the road stops him, and any dog in his way is flattened
//   Merlin — Hocus Croakus:  one by one, leader first, every other dog is turned into a frog that can only hop slowly for
//                            three seconds; then the whole field is shuffled, each dog put where another was, and Merlin
//                            always comes down in 2nd place
//
//   Leo    — Lion's Pride:    six seconds as a golden lion: much faster, and any dog in his way is knocked flying
//   Grim   — Reaper's Toll:   four seconds of spectral speed; then his scythe falls on the dog nearest him, which is knocked
//                             over and sent to the very back of the race
//   Aztec  — Call of the Ancestors:  for six seconds the spirits of his ancestors run with him, and every dog that comes near
//                             gets an arrow or a spear
//   Sarge  — Fire in the Hole:  a grenade each for the three dogs nearest ahead of him (anyone standing close goes down with
//                             them), and a dash
//
// The dog in first place never gets one; for everyone else the chance rises the further back they are.
// Nothing knocks a dog out of its special: while it lasts, whatever is thrown, dropped or driven at
// the dog (another dog's special included) bounces off.  A fall or a catapult still ends it.

import { BASE_SPEED, DOG_STATS, STAT_EFFECT, statScale } from './dogStats.js';

export const SPECIAL_ITEM = 'special';

export const SPECIALS = {
  // Ralph flies for `durationMs` from last place, and `lessPerPlaceMs` less for every place nearer the front
  // (of six: 15, 13.5, 12, 10.5 and 9 seconds from 2nd): specialDurationMs below
  ralph: { kind: 'jet', name: 'Rocket Paws', durationMs: 15000, lessPerPlaceMs: 1500, speed: 1.5, flyHeight: 3.2, immune: true },
  pablo: { kind: 'sled', name: 'Pack Rush', durationMs: 10000, speed: 1.65, hitRadius: 2.2, reach: 6 },
  second_dog: { kind: 'zoomies', name: 'Zoomies', durationMs: 5000, speed: 1.35, hitRadius: 3.0, reach: 0 },
  gsp: { kind: 'flush', name: 'Pheasant Flush', durationMs: 900 },
  // Enzo bounds up the road on his belly: each bounce starts with a burst of speed (bounce.kick on top of
  // `speed`, fading through the bounce), and any dog he comes down on is squashed (`landing`: he has to be
  // this close to the ground to squash one; a dog he is sailing over is safe)
  enzo: { kind: 'bounce', name: 'Belly Bounce', durationMs: 10000, speed: 1.3, hitRadius: 2.6, reach: 1.5, landing: 0.9,
    bounce: { height: 2.4, seconds: 0.85, kick: 0.45 } },
  // (Rocky's is a flock the server runs up the road: SHEEP below has the rules)
  rocky: { kind: 'sheep', name: 'Sheep Stampede', durationMs: 10000 },
  // (Kombu's is over in a moment: the server moves him; shared/specials.js KELP has the rules)
  kombu: { kind: 'kelp', name: 'Kelp Dive', durationMs: 1100 },
  // Baz and Naz: the rope is `rope.reach` thick up and down the road and as wide as the road is; a dog more than
  // `rope.clear` above it has jumped it.  speed: 1.6 (Tom, 2026-11-21: 1.4 was too little).  ghost: whatever stands on the road does not stop them (the walls still do).
  // Like Poppy's wave it steers itself (Tom, 2026-11-21), but straight up the middle of the road (`wander` 0), so the
  // rope reaches both edges and they come out of it in the middle
  baz_naz: { kind: 'rope', name: 'Trip Wire', durationMs: 6000, speed: 1.6, ghost: true, steerLocked: true, wander: 0, rope: { reach: 1.4, clear: 0.9, edge: 0.9, span: 14 } },
  // Jazz: over in a moment for her (the stomp); QUAKE below has what it does to everyone else
  jazz: { kind: 'quake', name: 'Earthquake', durationMs: 900 },
  // Casper charges for `durationMs`, knocking over any dog he runs into (`hitRadius` round him, `reach` in front); when
  // the time is up (`pass`) the ball goes up the road after the leader: a Treat Box firework in every way but its looks
  // (shared/firework.js), so it knocks over any dog it passes on the way.  If Casper is leading, it has nobody to go for
  casper: { kind: 'rugby', name: 'Try Time', durationMs: 6000, speed: 1.5, hitRadius: 2.0, reach: 1.5, pass: true },
  // (steerLocked: the special steers the dog up the road by itself, weaving `wander` of the half width to each side)
  // Jimmy: a dragon for `durationMs` from last place (at this speed a bit further than Poppy's wave goes), and
  // `lessPerPlaceMs` less for every place nearer the front; `fireworks`: how many he sends after the leader from the
  // back half of the field, how far apart, and `front` from the front half (dragonFireworks below).  They are the
  // Treat Box firework (shared/firework.js, FIREWORK in shared/items.js) in every way but who lights them
  jimmy: { kind: 'dragon', name: 'Dragon Dance', durationMs: 7000, lessPerPlaceMs: 1000, speed: 1.8, fireworks: { count: 2, front: 1, everyMs: 2000 } },
  // The Shop's three (Tom, 2026-11-26).  Ziggy: "super run like the flash": faster than Poppy's wave, shorter, and she steers
  ziggy: { kind: 'flash', name: 'Lightning Run', durationMs: 4500, speed: 2.0 },
  // Barney: "his ears fly like a helicopter".  As Ralph's flight (`look`: what the game draws instead of rocket paws)
  barney: { kind: 'jet', name: 'Ear-copter', look: 'ears', durationMs: 13000, lessPerPlaceMs: 1500, speed: 1.5, flyHeight: 3.2, immune: true },
  // Merlin: the server runs the spell (HEX below); durationMs is only how long his own flourish lasts.
  // `borrows` (Tom, 2026-11-26: "nerf merlin... because he's a wizard keep his ult but also give him the chance to get and use
  // everyone else's"): each special he is given is one dog's, picked at random from them all, his own among them
  // (borrowedSpecial below).  What he is holding shows that dog's picture.
  merlin: { kind: 'hex', name: 'Hocus Croakus', durationMs: 900, borrows: true },
  // Nacho (Tom, 2026-11-26: "he goes large and squashes anyone in his way"): his sheet's Gigante Mode.  `giant`: how many times
  // his size he is drawn; any dog he runs into goes down (hitRadius round him, reach in front), and nothing on the road stops him
  nacho: { kind: 'giant', name: 'Gigante Mode', durationMs: 6000, speed: 1.35, hitRadius: 3.4, reach: 3, ghost: true, giant: 3.4 },
  // The four of 2026-12-02 (Tom's briefs, in his words, are beside each):
  // Berri: "fire the berry fruits at 3 players and she gains berry power speed boost as well, which is like all the berries in
  // a rainbow trail from her".  The three dogs nearest in front of her (then behind, if fewer are ahead) each get a berry
  // that knocks them over (the server times them, as Pippa's pheasants); she runs `speed` times faster for `durationMs`
  berri: { kind: 'berries', name: 'Berry Blast', durationMs: 5000, speed: 1.4, berries: 3 },
  // Blackbeard: "ride a pirate ship gaining movement speed firing cannons at anyone he passes, if he comes in line a champ,
  // fire".  While it lasts, any dog that comes within `cannon.range` of him is fired at (once every `reloadMs` for each dog);
  // the ball takes `flightMs` to land and knocks it over
  // (`camera`: how many times further back the camera sits, to take the whole ship in)
  blackbeard: { kind: 'ship', name: 'Broadside', durationMs: 8000, speed: 1.4, camera: 2.3, cannon: { range: 15, reloadMs: 3000, flightMs: 450 } },
  // Roxy: "similar to casper on 2 legs, speed boost and if she gets close to a dog punch them".  At first the punch only slowed a
  // dog; Tom, 2026-12-02: "the ult also does smash anyone.. make it exaggerated and make them spin on impact".  So a dog she
  // reaches (hitRadius round her, reach in front) is knocked over like any special's hit, and `punch.airMs` is how long the
  // game shows it sent up into the air, spinning (src/game/Race.js)
  roxy: { kind: 'boxer', name: 'Knockout Run', durationMs: 6000, speed: 1.5, hitRadius: 2.4, reach: 2, punch: { airMs: 1100 } },
  // Revenant: "similar to force choke, have him raise players in the air that he can see, blast a laser at all of them. when
  // he's done, teleports by a puff of smoke in 2nd place.  Revenant can never get his ult in 1st or 2nd place" (`minPlace`).
  // He sees every dog in front of him within `grip.sees` metres: they are held in the air for `grip.liftMs`, then the laser
  // knocks them over, and `grip.thenMs` later he is put down beside whoever is 2nd.  The server runs it all (deathGrip)
  revenant: { kind: 'grip', name: 'Death Grip', durationMs: 2400, minPlace: 3, grip: { sees: 130, liftMs: 1500, hold: 0.05, thenMs: 500, ahead: 6 } },
  // The four of 2026-12-08 (Tom's briefs, in his words, are beside each; every number is mine):
  // Leo: "should transform into a golden lion like the photo and gain movement speed and hit anyone on route".  Any dog he
  // runs into goes down (hitRadius round him, reach in front), as with Pablo's sled
  leo: { kind: 'lion', name: 'Lion’s Pride', durationMs: 6000, speed: 1.6, hitRadius: 2.6, reach: 3 },
  // Grim: "should gain movement speed then kill the closest dog to him, sending him to the back of the race".  When his
  // time is up (not if he is knocked out of it) the nearest dog to him, ahead or behind, is cut down: knocked over, and
  // `reap.afterMs` later put down `reap.behind` metres behind the last dog in the race (a golden collar saves it, and so
  // does being in the air or underground).  A dog that is last already is only knocked over
  grim: { kind: 'reap', name: 'Reaper’s Toll', durationMs: 4000, speed: 1.5, reap: { behind: 8, afterMs: 650, rideSeconds: 1.1 } },
  // Aztec: "should call on the ancestors and fire bow and arrows/spears at nearby dogs".  As Blackbeard's cannon, without the
  // ship or the speed: any dog within `cannon.range` of him while it lasts is shot at (again after `reloadMs` if it is still
  // there); what flies is `shot`
  aztec: { kind: 'ancestors', name: 'Call of the Ancestors', durationMs: 6000, cannon: { range: 34, reloadMs: 2500, flightMs: 600, shot: 'spear' } },
  // Sarge: "should throw grenades and gain a dash".  A grenade at each of the `count` dogs nearest in front of him within
  // `range` (then behind, if fewer are ahead); each lands `flightMs` later where its dog then is, and every dog within
  // `blast` of that is knocked over.  He runs `speed` times faster for `durationMs`
  sarge: { kind: 'grenades', name: 'Fire in the Hole', durationMs: 3500, speed: 1.6, grenades: { count: 3, range: 80, blast: 5, flightMs: 1100 } },
  black_lab: { kind: 'wave', name: 'Surf’s Up', durationMs: 5000, speed: 1.9, hitRadius: 2.8, reach: 2, steerLocked: true, wander: 0.5 },
};

// Kombu's Kelp Dive: seaweed comes up out of the ground, pulls him under, and puts him down further up
// the road.  How far goes by his place in the race: from last of six, as far as Poppy travels on her wave
// (her top speed, times the wave's, for as long as it lasts: about 160 m); a place nearer the front, a good
// deal less each time, down to under half of it from 2nd (about 75 m), so that a Kombu who is already
// well up does not jump the whole field.  Whoever is in between is passed, the leader included.  He is
// put down on plain road (never in a jump, a pool or a hazard: a little short of it instead), and on the
// last lap never nearer the finish than `beforeFinish`.
const wave = SPECIALS.black_lab;
export const KELP = {
  seconds: 1.1,          // how long he is under
  distance: BASE_SPEED.sprint * statScale(DOG_STATS.black_lab.speed, STAT_EFFECT.speed) * wave.speed * wave.durationMs / 1000,
  // (Tom, 2026-11-27, playing Kombu in 2nd: "his ult hardly did anything".  From 2nd it was 0.3 of it, 48 m, of which he would
  //  have run 19 m anyway in the time he is under; now 0.44, about 75 m.  Still all of it from 6th)
  fromSecond: 0.44,      // the share of that distance he goes from 2nd place...
  perPlace: 0.14,        // ...and how much more of it for each place further back (all of it from 6th)
  beforeFinish: 20,      // metres short of the finish line he stops, on the last lap
  worthIt: 5,            // if it would move him on less than this he is not moved (he gets a golden bone's dash instead)
  boostSeconds: 1.0, speedMultiplier: 1.2,     // the dash he comes up with
};

/** How far up the road the Kelp Dive takes Kombu from this place in the race (1 = leading) */
export function kelpDistance(place) {
  return KELP.distance * Math.max(KELP.fromSecond, Math.min(1, KELP.fromSecond + KELP.perPlace * (place - 2)));
}

// Rocky's Sheep Stampede: five sheep set off up the road from just in front of him, side by side
// around where he is on the road, faster than any dog, each veering towards the nearest dog in front of
// it.  Each knocks over the first dog it reaches (never Rocky) and is gone; any that reach nobody are gone after ten seconds.  They clear chew toys out of
// their way.  Rocky himself carries on as he was: the special does nothing to him.
export const SHEEP = {
  count: 5,
  seconds: 10,
  speed: 27,             // m/s (a sprinting dog does about 17)
  ahead: 3,              // metres in front of Rocky that they start
  spacing: 1.5,          // metres between one sheep and the next, across the road
  stagger: 1.2,          // ...and how far the outer ones start behind the middle one
  edge: 0.8,             // how close to the edge of the road they will run
  sees: 35,              // a sheep goes for the nearest dog this far up the road in front of it...
  steer: 4.5,            // ...moving across the road towards it at this many m/s
  hitRadius: 1.5, hitHeight: 1.7,      // a dog this close is hit (one jumping clean over is not)
  tickMs: 50,
};

// Jazz's Earthquake: she rears and stomps, and the ground shakes right round the map.  Every other dog still racing
// keeps only `speed` of its pace for `seconds`, wherever it is, and whether or not it is in the middle of its own
// special (Enzo bouncing, Pablo on his sled: all of them have paws on the ground).  Not a dog that is off the ground
// or out of reach: Ralph flying, one under a golden collar's shield, one down a burrow or under the kelp.  Jazz
// herself runs on as she was.
export const QUAKE = {
  seconds: 5,            // the longest any dog is slowed (the leader)
  // how long each place is slowed, from 1st (Tom, 2026-11-21: a dog well back and trying to catch up is not held as long);
  // 7th and further back get the last of them
  secondsByPlace: [5, 4, 3, 2.5, 2, 1],
  speed: 0.25,           // the share of its speed a shaken dog keeps
  stompAt: 0.45,         // seconds into her stomp that her paws come down (when the ring goes out and the screen shakes)
  stompSeconds: 0.9,
};

// Merlin's Hocus Croakus (Tom, 2026-11-26: "he basically teleports to every dog and turns them into a frog one by one, then
// he swaps all 6 characters positions with each other by random but he always goes into 2nd").  Leader first, a dog every
// `everyMs`: each becomes a frog for `frogSeconds`, keeping only `speed` of its pace (not one that is flying, shielded or
// underground: it is missed).  `swapAfterMs` after the last, the shuffle: every dog still racing (and not in mid-air or
// underground) is put where another of them was, lap and checkpoints and all, at random, but for Merlin, who is put where the
// dog in 2nd was.  Each is `rideSeconds` in the going.
export const HEX = { everyMs: 450, frogSeconds: 3, speed: 0.25, swapAfterMs: 600, rideSeconds: 0.9 };

/** How long Jazz's Earthquake slows the dog in `place` (1 = leading), whatever place Jazz is in */
export function quakeSeconds(place) {
  const byPlace = QUAKE.secondsByPlace;
  return byPlace[Math.min(Math.max(1, place ?? 1), byPlace.length) - 1];
}

/**
 * Can a dog jump in the middle of this special?  Yes (Tom, 2026-11-21: in a special a dog could not get over anything),
 * but for the ones that already have it off the ground and keep it at their own height: Ralph flying, Enzo bouncing
 */
export function jumpsInSpecial(spec) {
  return !spec || !(spec.flyHeight || spec.bounce);
}

/** Enzo's Belly Bounce at `seconds` since it began: { height (m off the ground), speed (multiplier) } */
export function bellyBounce(spec, seconds) {
  const b = spec.bounce, phase = (seconds % b.seconds) / b.seconds;
  return { height: b.height * 4 * phase * (1 - phase), speed: spec.speed * (1 + b.kick * (1 - phase)), phase };
}

export const SPECIAL_HIT = {
  stunMs: 1300,         // how long a dog hit by a special is knocked about
  clearHeight: 3,       // a dog this far above or below the special is not touched
};

// Pippa's birds: the server times each one (it knows where every dog is) and says when it lands
export const PHEASANT = {
  speed: 46,            // game units a second, about 2.7x a sprinting dog
  minFlightMs: 900,     // even the nearest dog gets to see it coming
  maxFlightMs: 4000,
};

// How far back a place is: 0 in 2nd, 1 in last (with only two racers the one behind is last)
const behindShare = (place, racers) => (racers <= 2 ? 1 : Math.max(0, Math.min(1, (place - 2) / (racers - 2))));

/**
 * The chance that a Treat Box gives the special instead of an ordinary item, by place in the race.
 * First place (and a solo racer, who is first) never gets it.  2nd gets 10 %, rising evenly to 30 %
 * for last; with only two racers the one behind is last: 30 %.
 *   e.g. 5 racers: 0, 10, 17, 23, 30 %.
 * comeback: the dog's comeback charge (comebackGain), added on top: certain once the two make 100 %.
 */
export function specialChance(place, racers, comeback = 0, spec = null) {
  if (place <= 1 || racers <= 1) return 0;
  if (place < (spec?.minPlace ?? 2)) return 0;          // (Revenant: never from 1st or 2nd)
  return Math.min(1, 0.1 + 0.2 * behindShare(place, racers) + Math.max(0, comeback));
}

/**
 * The comeback charge (Tom, 2026-11-24: "the time you spend in like 6th or 5th to increase the chances of you getting
 * your ult... skill matters but anyone can really win").  Each second behind adds this much to the dog's chance of its
 * special from the next Treat Box: 1 % a second in last, less the nearer the front, nothing in 1st or 2nd.  It is kept
 * when the dog moves up, and goes back to nothing when the special is given.
 *   e.g. 30 s in last of 6: 30 % + 30 % = 60 % at the next box; about 70 s there and it is certain.
 */
export const COMEBACK = { perSecondInLast: 0.01 };
export function comebackGain(place, racers, seconds) {
  if (place <= 1 || racers <= 1) return 0;
  return COMEBACK.perSecondInLast * behindShare(place, racers) * seconds;
}

/**
 * How long a dog's special lasts, used from this place (1 = leading) in a race of this many dogs: all of
 * `durationMs` from last, and for a special with `lessPerPlaceMs` (Ralph's) that much less for each place
 * nearer the front.
 */
export function specialDurationMs(spec, place, racers) {
  return spec.lessPerPlaceMs ? Math.max(3000, spec.durationMs - spec.lessPerPlaceMs * Math.max(0, racers - place)) : spec.durationMs;
}

/** How many fireworks Jimmy's Dragon Dance sends, used from this place (1 = leading) in a race of this many dogs: `count` from the back half, `front` nearer the front */
export function dragonFireworks(spec, place, racers) {
  if (!spec?.fireworks) return 0;
  return place > racers / 2 ? spec.fireworks.count : spec.fireworks.front;
}

export function specialFor(dog) {
  return SPECIALS[dog] ?? null;
}

/** The dogs that may go down the burrows (Ralph, and Nacho: Tom, 2026-11-26 "he can also use ralphs tunnels") */
export const BURROWERS = ['ralph', 'nacho'];

// The specials Merlin cannot borrow: the twins' Trip Wire is a rope between two dogs, and he is one
const NOT_BORROWED = ['baz_naz'];
/**
 * Whose special a dog that `borrows` is given this time: a dog's id, any of them as likely as another (its own too).
 * racing: the dogs in this race (Tom, 2026-11-27: "merlins ult should only be able to use ults from dogs that are currently
 * racing, not every dog"): his own, and that of each other kind of dog on the road with him.
 */
export function borrowedSpecial(dog, random = Math.random, racing = []) {
  if (!SPECIALS[dog]?.borrows) return dog;
  const from = [...new Set([dog, ...racing])].filter(id => SPECIALS[id] && !NOT_BORROWED.includes(id));
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))];
}

/**
 * Does a dog using a ramming special (sled, zoomies, wave) touch another dog?  The special reaches
 * from the user's middle to `reach` ahead of it (Pablo's team runs in front of him), `hitRadius` wide.
 * owner/other: [x, y, z] of their feet; rotationY: the way the user faces.
 */
export function specialTouches(spec, ownerPosition, rotationY, otherPosition) {
  if (spec?.rope) {
    // (the twins' rope, without knowing the road: straight out to both sides of them, `span` each way)
    const dy = otherPosition[1] - ownerPosition[1];
    if (dy > spec.rope.clear || dy < -SPECIAL_HIT.clearHeight) return false;
    const fx = Math.sin(rotationY), fz = Math.cos(rotationY), dx = otherPosition[0] - ownerPosition[0], dz = otherPosition[2] - ownerPosition[2];
    return Math.abs(dx * fx + dz * fz) <= spec.rope.reach && Math.abs(dx * fz - dz * fx) <= spec.rope.span;
  }
  if (!spec?.hitRadius) return false;
  if (Math.abs(otherPosition[1] - ownerPosition[1]) > SPECIAL_HIT.clearHeight) return false;
  if (spec.landing && ownerPosition[1] - otherPosition[1] > spec.landing) return false;      // (Enzo, still up in the air)
  const fx = Math.sin(rotationY), fz = Math.cos(rotationY);
  const dx = otherPosition[0] - ownerPosition[0], dz = otherPosition[2] - ownerPosition[2];
  const along = Math.max(0, Math.min(spec.reach ?? 0, dx * fx + dz * fz));
  return Math.hypot(dx - fx * along, dz - fz * along) <= spec.hitRadius;
}

/**
 * The twins' rope across a road: does it reach a dog?  Both are given as places on the road
 * ({ s: metres round the lap, y: height }); the rope is as wide as the road, so across does not come into it.
 */
export function ropeTrips(spec, owner, other, lapLength) {
  if (!spec?.rope) return false;
  const gap = Math.abs(other.s - owner.s) % lapLength, dy = other.y - owner.y;
  return Math.min(gap, lapLength - gap) <= spec.rope.reach && dy <= spec.rope.clear && dy >= -SPECIAL_HIT.clearHeight;
}

/** In a special that goes through things (`ghost`), is this block (a track's query) something on the road, not its edge? */
export function ghostsThrough(spec, ground) {
  return Boolean(spec?.ghost && ground?.blocked && Math.abs(ground.lateral) < ground.halfWidth - 1);
}

/** How long one of Pippa's pheasants takes to reach a dog `distance` away. */
export function pheasantFlightMs(distance) {
  return Math.round(Math.max(PHEASANT.minFlightMs, Math.min(PHEASANT.maxFlightMs, 500 + distance / PHEASANT.speed * 1000)));
}
