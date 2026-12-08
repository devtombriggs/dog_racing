// Computer-controlled dogs: the four levels the host can choose from.  They differ in how a dog is
// driven, not in what the dog can do: every computer dog has its own dog's stats, and none is given
// speed a player could not have.  The server drives them (server/bots.js); the lobby shows the names.

export const RACE_DOGS = 6;      // how many dogs are in a race (players and computer dogs together)
export const LOCAL_PLAYERS = 4;  // the most players at one split screen (each has a share of the screen)
export const MAX_BOTS = RACE_DOGS - 1;       // the computer dogs take the places the players leave


export const BOT_LEVELS = {
  easy: {
    name: 'Easy',
    pace: 0.85,            // share of the dog's own top speed it runs at
    line: -0.25,           // where it runs through a bend, as a share of the road: + inside, - outside
    wander: 0.4,           // how much it drifts from side to side, as a share of the road
    foresight: 0.3,        // seconds ahead it sees something coming (the tractor, a sheep, a dog)
    jumpMiss: 0.12,        // chance it misjudges a jump it has to make (a broken bridge)
    platformMiss: 0.12,    // ...and a jump from one moving platform to the next (Neon Nexus: it falls into the Undercity)
    reaction: [0.5, 1.1],  // seconds after GO before it moves
    itemDelay: [2, 7],     // seconds it holds an item before thinking of using it
    itemSense: 0,          // 0: uses items at random; 1: when they will do some good; 2: aims and saves them
    pickups: 0.5,          // chance it goes for a Treat Box or a Golden Bone it could reach
    dodges: false,         // steers round chew toys
    tricks: 0.1,           // chance it spins in the air off a kicker ramp, for the boost on landing (shared/kartFeel.js)
    // Too far in front of the players (Tom, 2026-12-02: "we never want the CPU to be so far ahead, if 2 humans are way behind,
    // make more mistakes"): this many metres ahead of the best-placed player it begins to ease off and to run worse, and at
    // `full` metres it is `slow` of its pace down, wanders `wander` times as much and gets jumps and skids wrong `mistakes`
    // times as often.  It only ever holds a computer dog back: one behind the players is not helped.  Hard has none.
    holdBack: { from: 20, full: 90, slow: 0.26, wander: 2, mistakes: 3 },
    // Drifting (shared/drift.js).  A computer dog may skid round a bend like a player's, but not every bend, never
    // for long, and sometimes it gets it wrong:
    drift: {
      chance: 0.3,         // chance it skids round a bend it comes to
      seconds: 1.1,        // the longest it holds one (so it seldom gets as far as blue sparks, and never past them)
      wall: 0.22,          // chance a skid goes wrong: it runs wide into the wall, loses its speed and gets no boost
    },
  },
  medium: {
    name: 'Medium',
    pace: 0.93, line: 0.3, wander: 0.18, foresight: 0.7, jumpMiss: 0.04, platformMiss: 0.07, reaction: [0.25, 0.6],
    itemDelay: [1, 4], itemSense: 1, pickups: 0.8, dodges: true, tricks: 0.35,
    holdBack: { from: 25, full: 100, slow: 0.22, wander: 2, mistakes: 3 },
    drift: { chance: 0.5, seconds: 1.3, wall: 0.14 },
  },
  hard: {
    name: 'Hard',
    pace: 1, line: 0.7, wander: 0.05, foresight: 1.2, jumpMiss: 0.005, platformMiss: 0.035, reaction: [0.05, 0.25],
    itemDelay: [0.3, 1.2], itemSense: 2, pickups: 1, dodges: true, tricks: 0.7,
    drift: { chance: 0.75, seconds: 1.6, wall: 0.07 },
  },
  // (2026-12-08: as Hard, driven better still: tighter lines, no hesitation, nearly every bend skidded and seldom wrong.  No
  //  more speed than its dog has, and nothing a player could not do)
  expert: {
    name: 'Expert',
    pace: 1, line: 0.85, wander: 0.02, foresight: 1.6, jumpMiss: 0, platformMiss: 0.015, reaction: [0, 0.12],
    itemDelay: [0.2, 0.8], itemSense: 2, pickups: 1, dodges: true, tricks: 0.95,
    drift: { chance: 0.95, seconds: 1.9, wall: 0.025 },
  },
};
export const BOT_LEVEL_IDS = Object.keys(BOT_LEVELS);
