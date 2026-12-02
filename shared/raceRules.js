// The race's options, chosen by the host with the computer dogs.  Pure JavaScript: the server keeps them (room.rules) and
// the game reads them.
//
//   mirror   the map as in a mirror: every left-hander is a right-hander.  The race itself is the same; each player's
//            picture is flipped, and their steering with it (src/game/Race.js).
//
// (There were speed classes here for an afternoon, Fast and Turbo: Tom, 2026-12-02, "take out the dog speed modes, doesn't
// seem right".  Do not bring them back without asking.)
export const DEFAULT_RULES = { mirror: false };

/** The rules after a change asked for by the host: only what is allowed is taken */
export function changeRules(rules, change) {
  const now = { ...DEFAULT_RULES, mirror: Boolean(rules?.mirror) };
  if (typeof change?.mirror === 'boolean') now.mirror = change.mirror;
  return now;
}
