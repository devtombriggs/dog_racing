# Performance

## What can be measured now

Turn on **Performance readout** in Settings (or add `?perf=1`). In a race it shows, twice a second: frames a second,
mean and worst frame time, draw calls, triangles, geometries, textures, shader programs, drawn pixels, and the
JavaScript heap where the browser reports it. It costs nothing when off.

The drift debug readout (`?driftdebug` on the address; `DRIFT_DEBUG` in `LocalDog.js`) is separate and unchanged.

`window.__zrPerf` (development builds) has the same numbers, the frames that took over 50 and 100 ms with the server
event that came before each, and `audit()`, which lists what is in the scene by draw calls and triangles.

## The sticking since the new dogs (fixed, `afd515a`)

Measured with five of the new dogs and every box giving a special: freezes of 455, 539 and 819 ms, each on a special
starting, nearly all of it in the draw. Cause: the effects' lamps were `THREE.PointLight`s. When the number of lights in
view changes, three.js rebuilds every lit shader in the scene. Other effects were also first built the moment they
were first used.

Fix: lamps are additive sprites (`src/abilities/glow.js`); every dog's effect is built hidden as the race loads; the
whole scene, hidden things included, is drawn once into one pixel before the countdown (`RaceScene.warmUp`).
After: no frame over 50 ms from the game in a 35 second run of the same test. Not yet confirmed on Tom's PC.

## Draw load at the start line, six dogs (after `c0bd9ae`)

| Course | Draw calls | Triangles |
|---|---|---|
| Wendover Woods | 245 (was 427) | 561k (was 1.28M) |
| Frostpeak | 103 (was 286) | 546k |
| Treat Road | 102 | 394k |
| Modbury Heights | 169 | 704k |
| Muddy Paws Farm | 242 | 421k |
| Water Park | 180 | 339k |
| Pet Mall | 274 | 384k |
| Bypass Dash | 145 | 414k |
| Mud Park | 200 | 414k |
| Desert Dunes | 213 | 463k |
| Speed Bowl | 196 | 414k |
| Kombu's House | 288 | 409k |
| Neon Nexus | 373 | 310k |
| Yorkshire Dales | 267 | 644k |
| Boneyard | 298 | 801k |
| The Vets | 267 | 391k |
| Monkey Jungle | 286 | 616k |

Counts are properties of the scene and are reliable. All 17 courses held 60 frames a second in the test tab, on one
Linux desktop in Chrome. **That is not a benchmark.** No phone, laptop or other browser was measured.

What did it: Treat Boxes as one instanced batch per part; static instanced scenery dealt into at most 4 x 4 squares so
that squares out of view or past the fog are skipped (`src/game/herdChunks.js`); cosmetics merged by material; Golden
Bones over 170 m away skipped; each dog's plain parts merged into one mesh (`src/game/dogs/mergeParts.js`).

## Picture quality (`src/settings.js`)

| | Pixels | Smooth edges | Shadows | Glow | Drift particles |
|---|---|---|---|---|---|
| Low | 0.7 each way | no | no | no | half |
| Medium (default) | 1 per page pixel | yes | yes | no | all |
| High | up to 1.5 | yes | yes | yes | all |
| Ultra | up to 2 | yes | yes | yes | all |

Glow is a second pass over the whole picture (bloom, half-float buffer, 4x MSAA). The test tab stayed at 60 frames a
second with it on Neon Nexus, Frostpeak and Wendover Woods; its cost on a weaker graphics card was not measured, which is
why it is not on at Medium.

## Still heavy

- Treat Road's clouds: 197k triangles. Boneyard's bone heaps: 211k.
- Neon Nexus accelerator rings: 58 draw calls.
- Golden Bones: about 6 draw calls each when near.
- Main script 1.36 MB (418 kB gzipped).

## To do before quoting numbers

Measure each course at its heaviest point on a mid-range phone, a laptop with integrated graphics and a desktop, at
each quality level, with the readout. Record them here.
