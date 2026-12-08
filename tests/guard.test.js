import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bucket, guard, plain, LIMITS } from '../server/guard.js';

const fake = () => { const handlers = new Map(); return { on: (event, handler) => handlers.set(event, handler), send: (event, ...args) => handlers.get(event)(...args) }; };

test('guard: a burst is let through, then no faster than the rate; time refills it', () => {
  let t = 0;
  const take = bucket({ perSecond: 10, burst: 3 }, () => t);
  assert.deepEqual([take(), take(), take(), take()], [true, true, true, false]);
  t = 100; assert.deepEqual([take(), take()], [true, false]);
  t = 60000; assert.deepEqual([take(), take(), take(), take()], [true, true, true, false], 'never more than the burst saved up');
});

test('guard: only what a game sends gets to a handler', () => {
  assert.ok(plain(undefined) && plain(null) && plain({ position: [1, 2, 3], rotation: 0.5, drift: { side: 1, tier: 2 }, name: 'A' }));
  assert.equal(plain('x'.repeat(30000)), false);
  assert.equal(plain({ a: { b: { c: { d: { e: { f: { g: 1 } } } } } } }), false, 'too deep');
  assert.equal(plain(new Map()), false);
  assert.equal(plain(Array(500).fill(0)), false);
  assert.equal(plain({ f() {} }), false);

  let t = 0; const socket = fake(), got = [], logged = [];
  const guarded = guard(socket, { now: () => t, log: (...a) => logged.push(a) });
  guarded.on('useItem', data => got.push(data));
  guarded.on('hostGame', (data, callback) => callback({ success: true, name: data.name }));
  guarded.on('boom', () => { throw new Error('no'); });
  socket.send('useItem', { a: 1 }); socket.send('useItem', new Date()); socket.send('useItem', 1, 2);
  assert.deepEqual(got, [{ a: 1 }]);
  assert.equal(guarded.dropped.shape, 2);
  // a handler that throws answers the caller and does not throw out
  let answer = null; socket.send('boom', {}, a => { answer = a; });
  assert.equal(answer.success, false); assert.equal(logged.length, 1);
  // too fast: refused, and told so
  const answers = [];
  for (let i = 0; i < LIMITS.hostGame.burst + 3; i++) socket.send('hostGame', { name: 'A' }, a => answers.push(a.success));
  assert.equal(answers.filter(Boolean).length, LIMITS.hostGame.burst);
  assert.equal(guarded.dropped.rate, 3);
  // a game's own pace is never met: twenty moves a second for a minute
  const moves = []; guarded.on('playerMove', () => moves.push(1));
  for (let i = 0; i < 1200; i++) { t += 50; socket.send('playerMove', { position: [0, 0, 0], rotation: 0 }); }
  assert.equal(moves.length, 1200);
  // limits off
  const open = guard(fake(), { limits: false });
  assert.equal(open.dropped.rate, 0);
});
