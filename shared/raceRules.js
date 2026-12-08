// The race's options, chosen by the host with the computer dogs.  Pure JavaScript: the server keeps them (room.rules) and
// the game reads them.
//
//   mirror   the map as in a mirror: every left-hander is a right-hander.  The race itself is the same; each player's
//            picture is flipped, and their steering with it (src/game/Race.js).
//
// (There were speed classes here for an afternoon, Fast and Turbo: Tom, 2026-12-02, "take out the dog speed modes, doesn't
// seem right".  Do not bring them back without asking.)
//   knockout Last Dog Standing: nobody finishes on laps.  After KNOCKOUT.firstMs, and every KNOCKOUT.everyMs after that, the
//            dog in last place is out, until one is left: the winner.  A single race only (never in a Grand Prix), and
//            it needs two dogs at least.  The server runs it (server/server.js knockOut).
//   boneHunt Bone Hunt: nobody finishes on laps.  For BONE_HUNT.seconds every dog runs the course picking up Golden Bones,
//            each one a point (and the boost it always was).  A dog that is knocked over drops BONE_HUNT.lostOnHit of
//            them, and the dog that knocked it over takes BONE_HUNT.stolen.  Most bones at the end wins.  A single race
//            only.  It and Last Dog Standing are one or the other: turning one on turns the other off.
//   dogfight Dogfight: a battle, not a race.  Every dog has DOGFIGHT.lives; knocked over, it loses one, and with none left
//            it is out.  The last dog in wins; if the time (DOGFIGHT.seconds) runs out first, the most lives left, and
//            level on lives, the most knocks given.  Treat Boxes give what a dog in the middle of the pack would get,
//            whoever takes them.  A single race only, two dogs at least; one of the three modes at a time.
//            (It is fought round whichever course is picked: there is no arena of its own yet.)
export const DEFAULT_RULES = { mirror: false, knockout: false, boneHunt: false, dogfight: false };
export const DOGFIGHT = { lives: 5, seconds: 180 };
const MODES = ['knockout', 'boneHunt', 'dogfight'];
export const BONE_HUNT = { seconds: 150, lostOnHit: 2, stolen: 1, respawnMs: 3500 };
export const KNOCKOUT = { firstMs: 30000, everyMs: 20000, warnMs: 6000 };

/** The rules after a change asked for by the host: only what is allowed is taken */
export function changeRules(rules, change) {
  const now = { ...DEFAULT_RULES, mirror: Boolean(rules?.mirror), knockout: Boolean(rules?.knockout), boneHunt: Boolean(rules?.boneHunt), dogfight: Boolean(rules?.dogfight) };
  if (typeof change?.mirror === 'boolean') now.mirror = change.mirror;
  // (one mode at a time: turning one on turns the others off)
  for (const mode of MODES) {
    if (typeof change?.[mode] !== 'boolean') continue;
    now[mode] = change[mode];
    if (now[mode]) for (const other of MODES) if (other !== mode) now[other] = false;
  }
  return now;
}
