import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSettings, QUALITY, CAMERA_DISTANCE, HUD_SCALE } from '../src/settings.js';

test('settings: only what a setting may be is kept, and anything else falls back', () => {
  const defaults = { quality: 'medium', cameraDistance: 1, cameraShake: true, reducedMotion: false, hudScale: 1, showPerf: false };
  assert.deepEqual(cleanSettings(null, defaults), defaults);
  assert.deepEqual(cleanSettings({ quality: 'potato', cameraDistance: 'far', cameraShake: 'yes', hudScale: NaN }, defaults), defaults);
  const set = cleanSettings({ quality: 'low', cameraDistance: 9, hudScale: 0.1, cameraShake: false, reducedMotion: true, showPerf: true }, defaults);
  assert.deepEqual(set, { quality: 'low', cameraDistance: CAMERA_DISTANCE.max, cameraShake: false, reducedMotion: true, hudScale: HUD_SCALE.min, showPerf: true });
  assert.deepEqual(Object.keys(QUALITY), ['low', 'medium', 'high', 'ultra']);
  assert.ok(QUALITY.low.scale * QUALITY.low.dpr < QUALITY.medium.scale * QUALITY.medium.dpr && QUALITY.high.dpr < QUALITY.ultra.dpr);
});
