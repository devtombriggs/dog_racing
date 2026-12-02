import test from 'node:test';
import assert from 'node:assert/strict';
import { SLIPSTREAM, START_BOOST, inWake, slipstreamStep, startVerdict, burstNow } from '../shared/kartFeel.js';

test('slipstream: only right behind a dog going the same way, at pace', () => {
  const top = 20, me = { x: 0, z: 0, yaw: 0, speed: 19 };
  assert.ok(inWake(me, { x: 0, z: 8, yaw: 0, speed: 19 }, top));
  assert.ok(!inWake(me, { x: 0, z: 1, yaw: 0, speed: 19 }, top), 'alongside is not behind');
  assert.ok(!inWake(me, { x: 0, z: 30, yaw: 0, speed: 19 }, top), 'too far back');
  assert.ok(!inWake(me, { x: 5, z: 8, yaw: 0, speed: 19 }, top), 'in the next lane');
  assert.ok(!inWake(me, { x: 0, z: -8, yaw: 0, speed: 19 }, top), 'the dog behind gives no tow');
  assert.ok(!inWake(me, { x: 0, z: 8, yaw: Math.PI, speed: 19 }, top), 'coming the other way');
  assert.ok(!inWake({ ...me, speed: 5 }, { x: 0, z: 8, yaw: 0, speed: 19 }, top), 'too slow');
});

test('slipstream: nothing shows at first, the boost comes after a few seconds, and it drains fast', () => {
  let state = { charge: 0, restUntil: 0 }, now = 0, fired = false, show = 0;
  const run = (seconds, towed) => { for (let t = 0; t < seconds - 1e-9; t += 0.05) { now += 0.05; const s = slipstreamStep(state, { towed, dt: 0.05, now }); state = s.state; fired ||= s.fired; show = s.show; } };
  run(1.0, true);
  assert.equal(show, 0, 'a second behind someone shows nothing');
  assert.ok(!fired);
  run(1.0, true);
  assert.ok(show > 0 && show < 1 && !fired, 'then the wind builds');
  run(0.5, false);
  assert.ok(state.charge < 1.2, 'out of the wake it drains quickly');
  run(SLIPSTREAM.seconds, true);
  assert.ok(fired, 'held for long enough, it fires');
  fired = false; run(1.0, true);
  assert.ok(!fired && state.charge === 0, 'and cannot build again during its own boost');
});

test('start boost: after the 2 is a boost, before it a stall, not held nothing', () => {
  assert.equal(startVerdict({ pressedAt: null, twoAt: 1000 }), null);
  assert.equal(startVerdict({ pressedAt: 900, twoAt: 1000 }), 'stall');
  assert.equal(startVerdict({ pressedAt: 1100, twoAt: 1000 }), 'perfect');
  assert.equal(startVerdict({ pressedAt: 1900, twoAt: 1000 }), 'good');
  assert.ok(START_BOOST.perfect.speed > START_BOOST.good.speed);
  assert.equal(burstNow(null, 1), 1);
  assert.equal(burstNow(SLIPSTREAM.boost, 5), SLIPSTREAM.boost.speed);
  assert.ok(burstNow(SLIPSTREAM.boost, 0.1) < SLIPSTREAM.boost.speed && burstNow(SLIPSTREAM.boost, 0.1) > 1);
});
