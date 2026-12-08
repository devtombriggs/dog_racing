import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSettings, QUALITY, CAMERA_DISTANCE, HUD_SCALE } from '../src/settings.js';

test('settings: only what a setting may be is kept, and anything else falls back', () => {
  const defaults = { quality: 'medium', cameraDistance: 1, cameraHeight: 1, cameraFollow: 1, cameraShake: true, glow: true, reducedMotion: false, hudScale: 1, showPerf: false };
  assert.deepEqual(cleanSettings(null, defaults), defaults);
  assert.deepEqual(cleanSettings({ quality: 'potato', cameraDistance: 'far', cameraShake: 'yes', hudScale: NaN }, defaults), defaults);
  const set = cleanSettings({ quality: 'low', cameraDistance: 9, hudScale: 0.1, cameraShake: false, reducedMotion: true, showPerf: true }, defaults);
  assert.deepEqual(set, { quality: 'low', cameraDistance: CAMERA_DISTANCE.max, cameraHeight: 1, cameraFollow: 1, cameraShake: false, glow: true, reducedMotion: true, hudScale: HUD_SCALE.min, showPerf: true });
  assert.deepEqual(Object.keys(QUALITY), ['low', 'medium', 'high', 'ultra']);
  assert.ok(QUALITY.low.scale * QUALITY.low.dpr < QUALITY.medium.scale * QUALITY.medium.dpr && QUALITY.high.dpr < QUALITY.ultra.dpr);
});

test('air tricks: one turn round, eased; the boost only for a spin finished before the ground, and smaller than a good start', async () => {
  const { TRICK, trickSpin, trickLanded, START_BOOST } = await import('../shared/kartFeel.js');
  assert.equal(trickSpin(0), 0);
  assert.ok(Math.abs(trickSpin(TRICK.seconds) - Math.PI * 2) < 1e-9 && Math.abs(trickSpin(9) - Math.PI * 2) < 1e-9);
  assert.ok(trickSpin(TRICK.seconds / 2) > 3 && trickSpin(TRICK.seconds / 2) < 3.3);
  assert.equal(trickLanded(TRICK.seconds - 0.01), false);
  assert.equal(trickLanded(TRICK.seconds), true);
  // (a flat jump is 0.875 s in the air, but it is never offered a trick: LocalDog.js trickAir)
  assert.ok(TRICK.boost.speed <= START_BOOST.good.speed + 0.05 && TRICK.boost.seconds <= START_BOOST.good.seconds);
});

test('the race simulation: a dog gets round a course by itself, every lap timed, never stuck', async () => {
  const { simulate } = await import('../tools/simulate.js');
  const run = simulate({ mapId: 'speed_bowl', dog: 'gsp', level: 'hard' });
  assert.ok(run.seconds > 60 && run.seconds < 240 && run.stuck === 0);
  assert.equal(run.laps.length, 5);
  assert.ok(Math.abs(run.laps.reduce((a, b) => a + b, 0) - run.seconds) < 0.2);
});
