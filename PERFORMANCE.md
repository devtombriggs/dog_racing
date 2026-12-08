# Performance

## What can be measured now

Turn on **Performance readout** in Settings (or add `?perf=1`). In a race it shows, twice a second: frames a second,
mean and worst frame time, draw calls, triangles, geometries, textures, shader programs, drawn pixels, and the
JavaScript heap where the browser reports it. It costs nothing when off.

The drift debug readout (`?driftdebug` on the address; `DRIFT_DEBUG` in `LocalDog.js`) is separate and unchanged.

## One measurement, and its limits

Wendover Woods, start line, six dogs, Medium quality, 2026-12-08:

| Draw calls | Triangles | Geometries | Textures | Programs | Drawn pixels | JS heap |
|---|---|---|---|---|---|---|
| 605 to 656 | about 1,410,000 | 240 | 77 | 110 | 1080 x 1799 | 125 MB |

The frame rate in that run was 20 to 23, but it was a browser tab driven by automation on a desktop, in a tall
window. **It is not a benchmark** and should not be quoted as the game's frame rate. No other course, device or browser
was measured. The triangle and draw-call counts are properties of the scene and are reliable.

## What this pass changed

- **Picture quality** (`src/settings.js`): Low draws 0.7 of the page's pixels each way with no anti-aliasing and half the
  drift particles; Medium is one drawn pixel per page pixel; High and Ultra use up to 1.5 and 2 of the screen's own
  pixels. Before this the renderer always drew one per page pixel, so Medium is what the game was.
- The renderer asks for the high-performance GPU.
- Changing quality in a race resizes the picture at once; anti-aliasing changes at the next race.

Nothing else was optimised. No before-and-after frame rates exist.

## Where to look next

1. **Triangles.** 1.4 million at the start of Wendover Woods is high for a browser game aimed at phones. The trees are
   the likely cost. Instancing them, or a lower-detail tree at distance, is the first thing to try.
2. **Draw calls.** 600 and more. Merging static scenery by material would cut this.
3. **Programs.** 110 shader programs suggests many near-identical materials.
4. **Bundle.** The main script is 1.3 MB (406 kB gzipped). The race code could load after the menu.
5. **A Low preset that does more**: shorter draw distance and fewer scenery objects, which needs each map builder to
   read the setting.

## To do before quoting numbers

Measure each course at its heaviest point on a mid-range phone, a laptop with integrated graphics and a desktop, at
each quality level, with the readout. Record them here.
