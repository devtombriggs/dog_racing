import { RemoteDog } from './dogs/RemoteDog.js';
import { PHYSICS_VERSION } from '../../shared/timeTrial.js';

// Time trial ghosts (Tom, 2026-12-02: "do the rest of the list").  Race alone, with no computer dogs,
// and the run is recorded; the best run on each map is kept on this computer, and next time it runs beside you as a
// see-through dog: your own ghost.  It cannot be bumped, hit or slipstreamed: it is only there to be beaten.
//
//   const ghost = createGhost({ race });        // null when this race is not a time trial
//   each frame: ghost.update(delta, elapsedSeconds);       when home: ghost.finish(seconds) -> true if it was a new best
//   ghost.dispose();

const KEY = mapId => `zoomies.ghost.${mapId}`, EVERY = 0.12;      // seconds between the places it remembers
const round = v => Math.round(v * 100) / 100;

// (a run kept before the versions were written down is version 1; a run under another version of the handling is not
// raced against, and is left where it is until a better run under this one replaces it: shared/timeTrial.js)
export function bestGhost(mapId) {
  try { const run = JSON.parse(localStorage.getItem(KEY(mapId)) ?? 'null'); return run?.samples?.length > 4 && (run.version ?? 1) === PHYSICS_VERSION ? run : null; } catch { return null; }
}

export function createGhost({ race }) {
  const { mapId, local, stage, loader, world } = race;
  const best = bestGhost(mapId), samples = [];
  let dog = null, at = -1, next = 0, saved = false;
  if (best) {
    const first = best.samples[0];
    dog = new RemoteDog({ id: 'ghost', dog: best.dog, position: [first[0], first[1], first[2]], rotation: first[3], animation: 'Idle' }, stage.scene);
    dog.load(loader, {
      castShadow: false, wanted: () => Boolean(dog),
      onLoaded: () => {
        // see-through, and never in the way of the picture of the real dogs
        dog.model.traverse((part) => {
          if (!part.isMesh) return;
          part.material = part.material.clone();
          Object.assign(part.material, { transparent: true, opacity: 0.38, depthWrite: false, map: null, emissiveIntensity: 0.7 });
          part.material.color?.set(0xbfe6ff); part.material.emissive?.set(0x3f9dff);      // (pale blue all over: a ghost, whatever dog it was)
          part.renderOrder = 2;
        });
      },
      onError: () => {},
    });
  }
  return {
    best: best?.seconds ?? null,
    // elapsed: seconds since GO
    update(delta, elapsed) {
      if (elapsed >= next && !saved) {
        next = elapsed + EVERY;
        const p = local.position;
        samples.push([round(p.x), round(p.y), round(p.z), round(local.group.rotation.y), local.drift ? 'Sprint' : local.currentAnimation, local.drift?.side ?? 0]);
      }
      if (!dog) return;
      const index = Math.min(best.samples.length - 1, Math.floor(elapsed / EVERY));
      if (index !== at) {
        at = index;
        const s = best.samples[index];
        dog.moved({ position: [s[0], s[1], s[2]], rotation: s[3], animation: index === best.samples.length - 1 ? 'Idle' : s[4], drift: s[5] ? { side: s[5], tier: 1 } : null }, false);
      }
      dog.update(delta, { swimmingAt: position => world.swimmingAt(position), playsOwnClips: false, runSpeed: local.runSpeed, sprintSpeed: local.sprintSpeed });
    },
    /** This run is over, in `seconds`: kept if it is the best on this map.  Returns whether it was */
    finish(seconds) {
      if (saved || !(seconds > 0)) return false;
      saved = true;
      if (best && best.seconds <= seconds) return false;
      try { localStorage.setItem(KEY(mapId), JSON.stringify({ version: PHYSICS_VERSION, seconds, dog: local.dogId, samples })); } catch { return false; }       // (storage full or blocked: no ghost)
      return true;
    },
    dispose() { if (dog) { stage.scene.remove(dog.group); dog.skid.dispose(); dog = null; } },
  };
}
