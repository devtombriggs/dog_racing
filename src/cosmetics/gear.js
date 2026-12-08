import { glowLamp } from '../abilities/glow.js';
import * as THREE from 'three';
import { kit, plain, shiny, gold, painted, paint, lathe, rounded, ball, reshape, fluff, flower } from './kit.js';
import { pool, dotMaterial } from '../game/dogs/driftEffects.js';
import { HATS } from './hats.js';
import { NECKWEAR } from './neckwear.js';

// What the four dogs of 2026-12-02 wear of their own (src/config/dogs.js `gear`): Berri's goggles, berries, bandana and
// pack; Blackbeard's hat, sash and coat; Roxy's collar, harness and boxing gloves; Revenant's ears, collar and cloak.
// They are made and fitted as things from the Shop are (hats.js, neckwear.js, backpieces.js, coats.js: the same sizes
// and directions), but belong to the dog: cosmetics.js puts them on with the dog, and a thing from the Shop worn in the
// same place takes their place while it is worn.

function strawberry(k, at, size, parent = k.group, turn = [0, 0, 0]) {
  const h = k.holder(parent, at); h.rotation.set(...turn); h.scale.setScalar(size);
  k.add(lathe(rounded([[0, -0.6], [0.28, -0.3], [0.46, 0.1], [0.4, 0.38], [0.2, 0.5], [0, 0.5]], 5), 24), shiny(0xd9142b, { roughness: 0.3 }), { parent: h });
  const seed = k.own(ball(0.03, 6)), yellow = k.own(plain(0xffe08a));
  for (let i = 0; i < 16; i++) { const a = i * 2.4, y = -0.4 + (i % 4) * 0.22, r = 0.2 + 0.26 * Math.sin((y + 0.6) / 1.1 * Math.PI * 0.75); const m = new THREE.Mesh(seed, yellow); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); h.add(m); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.add(reshape(ball(0.5, 8), (x, y, z) => [x * 0.42, y * 0.06, z * 0.16]), plain(0x3f9a3a), { parent: h, at: [Math.cos(a) * 0.2, 0.5, Math.sin(a) * 0.2], turn: [0, -a, 0.35] }); }
  return h;
}

// ---------- Berri (Tom, 2026-12-02: "just do her flowery with strawberries on her"): a crown of flowers and strawberries...
function berriCrown() {
  const k = kit('BerriCrown'), R = 0.45;
  k.add(new THREE.TorusGeometry(R, 0.028, 10, 64).rotateX(Math.PI / 2), plain(0x3f8f3a, { roughness: 0.8 }), { at: [0, 0.03, 0] });
  const petals = [0xff8fc0, 0xffffff, 0xffd1e6, 0xfff0a8];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, x = Math.cos(a) * R * 1.04, z = Math.sin(a) * R * 1.04;
    if (i % 3 === 1) strawberry(k, [x, 0.1, z], 0.2, k.group, [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
    else flower(k, { petal: petals[i % petals.length], petals: 5, at: [x, 0.06, z], turn: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], scale: 0.22 });
    k.add(reshape(ball(0.5, 10), (px, py, pz) => [px * 0.28, py * 0.04, pz * 0.13]), plain(0x4caf50, { roughness: 0.7 }), { at: [Math.cos(a + 0.26) * R * 1.08, 0.03, Math.sin(a + 0.26) * R * 1.08], turn: [0.3, -a, 0.4] });
  }
  return k.done();
}

// ---------- ...and a garland of them round her neck
function berriGarland() {
  const k = kit('BerriGarland');
  k.add(new THREE.TorusGeometry(1.1, 0.045, 8, 48).rotateX(Math.PI / 2), plain(0x3f8f3a));
  const petals = [0xff8fc0, 0xffffff, 0xffd1e6];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, at = [Math.sin(a) * 1.18, i % 2 ? 0.08 : -0.05, Math.cos(a) * 1.18];
    if (i % 4 === 0) strawberry(k, at, 0.42, k.group, [Math.PI + Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4]);
    else flower(k, { petal: petals[i % 3], petals: 5, at, turn: [Math.PI / 2 * Math.cos(a) * 0.9, 0, -Math.PI / 2 * Math.sin(a) * 0.9], scale: 0.48 });
  }
  return k.done();
}

// ---------- Blackbeard's parrot (Tom, 2026-12-02: "a green parrot on his shoulder"): it sits on his right shoulder, bobs as
// he runs, and now and then cocks its head
// (flying: on the wing, not on his shoulder: the same bird, thrown as his red frisbee is: src/pickups/items.js)
export function parrot(flying = false) {
  const k = kit('Parrot');
  const perch = k.holder(k.group, flying ? [0, -0.4, 0] : [0.34, 0.02, 0.1]); perch.scale.setScalar(flying ? 1 : 0.34);       // (on his shoulder: Tom, 2026-12-02, "make the parrot a lot smaller")
  const green = shiny(0x1fa83a, { roughness: 0.5, clearcoat: 0.2 }), dark = shiny(0x127a2a, { roughness: 0.5, clearcoat: 0.2 });
  k.add(reshape(ball(0.5, 28), (x, y, z) => [x * 0.62, y * 0.95 + 0.06 * z, z * 0.7]), green, { parent: perch, at: [0, 0.62, 0], turn: [0.25, 0, 0] });
  k.add(reshape(ball(0.5, 20), (x, y, z) => [x * 0.5, y * 0.6, z * 0.36]), plain(0xffd23f, { roughness: 0.6 }), { parent: perch, at: [0, 0.52, 0.2], turn: [0.3, 0, 0] });      // its yellow breast
  const head = k.holder(perch, [0, 1.16, 0.12]);
  k.add(ball(0.3, 24), green, { parent: head });
  k.add(reshape(ball(0.5, 14), (x, y, z) => [x * 0.5, y * 0.2, z * 0.5]), plain(0xff3b30, { roughness: 0.5 }), { parent: head, at: [0, 0.24, -0.04] });                        // a red cap
  // the beak: a hooked upper half over a small lower one
  k.add(reshape(new THREE.ConeGeometry(0.13, 0.34, 16), (x, y, z) => [x, y, z - 0.16 * (0.5 - y / 0.34) ** 2 * 2]), shiny(0xff9a1f, { roughness: 0.3 }), { parent: head, at: [0, -0.02, 0.33], turn: [Math.PI / 2 + 0.5, 0, 0] });
  k.add(new THREE.ConeGeometry(0.08, 0.16, 12), plain(0x3a2a1a, { roughness: 0.4 }), { parent: head, at: [0, -0.12, 0.26], turn: [Math.PI / 2 + 1.0, 0, 0] });
  for (const side of [1, -1]) {
    k.add(ball(0.075, 14), plain(0xf7f4ee), { parent: head, at: [side * 0.22, 0.05, 0.17], scale: [0.5, 1, 1] });
    k.add(ball(0.04, 12), plain(0x111111, { roughness: 0.2 }), { parent: head, at: [side * 0.25, 0.05, 0.19], scale: [0.5, 1, 1] });
    // a folded wing: darker green, blue at its tip
    k.add(reshape(ball(0.5, 20), (x, y, z) => [x * 0.14, y * 0.86, z * 0.56]), dark, { parent: perch, at: [side * 0.3, 0.6, -0.06], turn: [0.45, 0, side * 0.1] });
    k.add(reshape(ball(0.5, 14), (x, y, z) => [x * 0.1, y * 0.4, z * 0.3]), shiny(0x1f6fff, { roughness: 0.4 }), { parent: perch, at: [side * 0.3, 0.26, -0.26], turn: [0.6, 0, side * 0.1] });
    // feet: two grey toes over his shoulder
    k.add(new THREE.CapsuleGeometry(0.035, 0.16, 4, 8).rotateX(Math.PI / 2), plain(0x8a8f98), { parent: perch, at: [side * 0.12, 0.1, 0.08] });
  }
  // the tail: three long feathers, red in the middle
  for (const [x, colour, long] of [[-0.09, 0x127a2a, 0.75], [0, 0xd3202d, 0.9], [0.09, 0x1f6fff, 0.75]]) k.add(reshape(ball(0.5, 14), (px, py, pz) => [px * 0.13, py * 0.03, pz * long]), shiny(colour, { roughness: 0.5 }), { parent: perch, at: [x, 0.22, -0.55], turn: [-0.75, 0, 0] });
  k.animate((delta, speed, time) => {
    perch.position.y = 0.02 + Math.abs(Math.sin(time * (3 + Math.min(speed, 20) * 0.35))) * 0.03;
    perch.rotation.z = Math.sin(time * 2.1) * 0.05 - 0.1;
    head.rotation.y = Math.sin(time * 0.9) > 0.6 ? 0.7 : Math.sin(time * 1.7) * 0.15;       // (a look to the side, now and then)
    head.rotation.x = Math.sin(time * 6.5) * 0.06;
  });
  return k.done();
}

// ---------- Blackbeard: the Shop's tricorn, worn lower, with a patch over one eye on a strap
function pirateHat() {
  const hat = HATS.hat_pirate.build(), k = kit('Eyepatch');
  k.add(new THREE.TorusGeometry(0.47, 0.02, 8, 48).rotateX(Math.PI / 2), plain(0x15151a, { roughness: 0.5 }), { at: [0, -0.18, 0.02], turn: [0.1, 0, 0.42] });
  k.add(reshape(ball(0.5, 18), (x, y, z) => [x * 0.3, y * 0.3, z * 0.08]), plain(0x15151a, { roughness: 0.45 }), { at: [0.2, -0.3, 0.4], turn: [-0.2, 0.45, 0] });
  const patch = k.done();
  hat.add(patch);
  const dispose = hat.userData.dispose;
  hat.userData.dispose = () => { dispose(); patch.userData.dispose(); };
  return hat;
}

// ---------- Roxy: boxing gloves.  One unit across (the width of her paw); cosmetics.js puts one on each front paw
export function boxingGlove(side = 1) {
  const k = kit('BoxingGlove');
  const red = shiny(0xc8102e, { roughness: 0.32, clearcoat: 0.6 });
  k.add(reshape(ball(0.5, 28), (x, y, z) => [x * 1.05, y * 1.0 + 0.06 * Math.max(0, z), z * 1.25]), red, { at: [0, 0.38, 0.14] });
  k.add(reshape(ball(0.5, 18), (x, y, z) => [x * 0.42, y * 0.5, z * 0.62]), red, { at: [side * 0.5, 0.36, 0.2], turn: [0, side * 0.3, 0] });
  k.add(lathe([[0.4, 0.62], [0.47, 0.66], [0.47, 0.98], [0.4, 1.02]], 32), red);
  k.add(lathe([[0.475, 0.72], [0.485, 0.74], [0.485, 0.9], [0.475, 0.92]], 32), plain(0xf4f1e6, { roughness: 0.6 }));
  return k.done();
}

// ---------- Roxy's collar: red leather with a brass name plate
function roxyCollar() {
  const k = kit('RoxyCollar');
  k.add(lathe([[1.0, -0.2], [1.09, -0.21], [1.1, -0.17], [1.1, 0.17], [1.09, 0.21], [1.0, 0.2]], 64), plain(0xb3122a, { roughness: 0.5 }));
  const plate = painted(128, (ctx, s) => { paint.fill(ctx, s, 0xd9b45a); ctx.fillStyle = '#3a2a0a'; ctx.font = 'bold 54px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ROXY', s / 2, s / 2 + 3); }, { wrap: false });
  k.add(new THREE.PlaneGeometry(0.62, 0.3), gold({ map: plate, color: 0xffffff }), { at: [0, 0, 1.115], shadow: false });
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2 + 0.5; if (Math.abs(Math.sin(a)) < 0.35 && Math.cos(a) > 0) continue; k.add(ball(0.045, 10), gold(), { at: [Math.sin(a) * 1.11, 0, Math.cos(a) * 1.11] }); }
  return k.done();
}

// ---------- Revenant's cloak (his sheet: "Cybernetic Revenant Dog Character Sheet.png"): long, black and in rags.  It lies
// over his shoulders and back and hangs down both sides to his elbows, its hems torn into strips, holes worn through it,
// stitched in red where it has been mended; a heavy cowl of it round the base of his neck.  At a run it lifts off his
// flanks and streams out behind.  (Cut out of the cloth by its picture: where the picture is clear, there is no cloth.)
// (look 'lion': Leo's cape, the same cloth whole and shorter: red, a border of gold triangles, a lion's head in gold)
function tornCloak(look = null) {
  const lion = look === 'lion';
  const k = kit(lion ? 'LionCape' : 'TornCloak'), LONG = lion ? 2.3 : 3.3, COLS = 28, ROWS = 30, FLAT = 0.5, HANG = 1.25;
  let seed = 9; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const art = painted(512, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    if (lion) {
      ctx.fillStyle = '#a3141c'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 50; i++) { ctx.strokeStyle = `rgba(${rnd() < 0.5 ? '255,120,90' : '40,0,0'},${0.06 + rnd() * 0.12})`; ctx.lineWidth = 3 + rnd() * 9; const x = rnd() * s; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (rnd() - 0.5) * 60, s); ctx.stroke(); }
      paint.grain(ctx, s, 0.1, 11);
      // the border: a gold band down both hems and across the end, a row of triangles inside it
      const B = 30; ctx.fillStyle = '#e0a020'; ctx.fillRect(0, 0, B, s); ctx.fillRect(s - B, 0, B, s); ctx.fillRect(0, s - B, s, B);
      ctx.fillStyle = '#f5c84a';
      for (let y = 8; y < s - B; y += 40) for (const side of [0, 1]) { const x = side ? s - B : B, d = side ? -26 : 26; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d, y + 20); ctx.lineTo(x, y + 40); ctx.closePath(); ctx.fill(); }
      for (let x = B + 6; x < s - B - 30; x += 40) { ctx.beginPath(); ctx.moveTo(x, s - B); ctx.lineTo(x + 20, s - B - 26); ctx.lineTo(x + 40, s - B); ctx.closePath(); ctx.fill(); }
      // the lion: a mane of points, a face, eyes and a nose
      const cx = s / 2, cy = s * 0.56;
      ctx.fillStyle = '#e0a020'; ctx.beginPath();
      for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, r = i % 2 ? 78 : 118; ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f5c84a'; ctx.beginPath(); ctx.ellipse(cx, cy + 4, 58, 64, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a0f12';
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + side * 24, cy - 12, 10, 6, side * 0.35, 0, Math.PI * 2); ctx.fill(); }
      ctx.beginPath(); ctx.moveTo(cx - 14, cy + 14); ctx.lineTo(cx + 14, cy + 14); ctx.lineTo(cx, cy + 32); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a0f12'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx - 22, cy + 46); ctx.quadraticCurveTo(cx, cy + 34, cx, cy + 32); ctx.quadraticCurveTo(cx, cy + 34, cx + 22, cy + 46); ctx.stroke();
      return;
    }
    ctx.fillStyle = '#0d0d11'; ctx.fillRect(0, 0, s, s);
    // folds: long soft streaks of lighter and darker black down its length
    for (let i = 0; i < 60; i++) { ctx.strokeStyle = `rgba(${rnd() < 0.5 ? '70,70,84' : '0,0,0'},${0.08 + rnd() * 0.14})`; ctx.lineWidth = 2 + rnd() * 7; const x = rnd() * s; ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + (rnd() - 0.5) * 60, s * 0.3, x + (rnd() - 0.5) * 60, s * 0.7, x + (rnd() - 0.5) * 40, s); ctx.stroke(); }
    paint.grain(ctx, s, 0.16, 11);
    // mended in red: runs of stitches
    ctx.strokeStyle = '#c0141a'; ctx.lineWidth = 3; ctx.setLineDash([9, 7]);
    for (let i = 0; i < 9; i++) { const x = s * (0.12 + rnd() * 0.76), y = s * (0.1 + rnd() * 0.7), len = 40 + rnd() * 90, a = rnd() * 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + 12, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke(); }
    ctx.setLineDash([]);
    // torn: bites out of both side hems (the picture's left and right edges) and long rags at the tail end (its bottom); holes
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
    const bite = (x0, y0, x1, y1, x2, y2) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath(); ctx.fill(); };
    for (let y = 0; y < s; ) { const h = 12 + rnd() * 34, d = 14 + rnd() * 58; bite(0, y, d, y + h * (0.3 + rnd() * 0.4), 0, y + h); y += h * (0.6 + rnd() * 0.5); }
    for (let y = 0; y < s; ) { const h = 12 + rnd() * 34, d = 14 + rnd() * 58; bite(s, y, s - d, y + h * (0.3 + rnd() * 0.4), s, y + h); y += h * (0.6 + rnd() * 0.5); }
    for (let x = 0; x < s; ) { const wide = 10 + rnd() * 30, d = 30 + rnd() * 120; bite(x, s, x + wide * (0.3 + rnd() * 0.4), s - d, x + wide, s); x += wide * (0.55 + rnd() * 0.5); }
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(s * (0.15 + rnd() * 0.7), s * (0.25 + rnd() * 0.6), 5 + rnd() * 16, 8 + rnd() * 26, rnd() * 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
  }, { wrap: false });
  // the cloth: u across it (-1 one hem, 1 the other), v from his shoulders (0) to past his tail (1)
  const positions = new Float32Array((COLS + 1) * (ROWS + 1) * 3), uvs = [], index = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) uvs.push(i / COLS, 1 - j / ROWS);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const p = j * (COLS + 1) + i; index.push(p, p + 1, p + COLS + 1, p + 1, p + COLS + 2, p + COLS + 1); }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.BufferAttribute(positions, 3)); cloth.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); cloth.setIndex(index);
  const shape = (time, lift) => {
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
      const u = i / COLS * 2 - 1, v = j / ROWS, side = Math.sign(u) || 1, s = Math.abs(u) * (FLAT + HANG);
      // across: flat over his back, then over the edge and down his side; at a run the hanging part swings out and up
      // (Tom, 2026-12-02: "his cape animation is off, don't make it just so far up": at a run its sides come out from his flanks a
      //  little and flap; they do not fly up level with his back)
      const over = Math.max(0, s - FLAT), swing = 1.35 * (1 - lift * 0.2) + 0.1 * Math.sin(time * 7 - v * 8 + i) * (0.3 + lift);
      const wide = 1 + 0.25 * v;                                    // (wider towards his haunches)
      let x = side * (Math.min(s, FLAT) * wide + Math.cos(swing) * over), y = 0.07 - 0.12 * Math.min(s, FLAT) ** 2 - Math.sin(swing) * over;
      // along: past his rump it falls away; at a run it streams out level, rippling
      const past = Math.max(0, v - 0.72) / 0.28;
      y += -past * past * 1.1 * (1 - lift * 0.8) + lift * 0.04 * v + Math.sin(time * 9 - v * 10 + u * 2) * 0.07 * v * (0.25 + lift);
      x += Math.sin(time * 5 - v * 6) * 0.06 * v * lift;
      positions.set([x, y, 0.3 - v * LONG * (1 + 0.12 * lift)], (j * (COLS + 1) + i) * 3);
    }
    cloth.attributes.position.needsUpdate = true; cloth.computeVertexNormals();
  };
  shape(0, 0);
  const outside = new THREE.MeshStandardMaterial({ map: art, alphaTest: 0.5, side: THREE.FrontSide, roughness: 0.95 });
  const inside = new THREE.MeshStandardMaterial({ map: art, alphaTest: 0.5, side: THREE.BackSide, roughness: 0.95, color: 0x8a2a2a, emissive: 0x5a0508, emissiveIntensity: lion ? 0.15 : 0.55 });
  k.add(cloth, outside); k.add(cloth, inside);
  // the cowl: heavy folds of it round the base of his neck
  if (!lion) k.add(fluff(new THREE.TorusGeometry(0.5, 0.2, 14, 40), 0.07, 5), new THREE.MeshStandardMaterial({ color: 0x0d0d11, roughness: 0.95 }), { at: [0, -0.12, 0.42], turn: [1.15, 0, 0], scale: [1.18, 1, 1.0] });
  let lift = 0;
  k.animate((delta, speed, time) => { lift += (Math.min(1, speed / 13) - lift) * (1 - Math.exp(-4 * delta)); shape(time, lift); });
  return k.done();
}

// (a sash for Blackbeard: the Shop's bandana in pirate red; a cloak for Revenant: the hero's cape in black, lined blood red)
export const GEAR_HATS = {
  gear_berri_crown: { build: berriCrown, wide: 0.98, sink: 0.1, tilt: -0.14 },
  gear_pirate_hat: { build: pirateHat, wide: 1.04, sink: 0.12, tilt: -0.1 },
};
export const GEAR_NECK = {
  gear_berri_garland: { build: berriGarland, snug: 1.0 },
  gear_pirate_sash: { build: () => NECKWEAR.neck_bandana.build(0xa5121d, 0xa5121d), snug: 1.0 },
  gear_roxy_collar: { build: roxyCollar, snug: 1.0 },
};
export const GEAR_BACK = {
  gear_parrot: { build: () => parrot(), size: 1 },
  gear_cloak: { build: () => tornCloak(), size: 1.0 },
  gear_lion_cape: { build: () => tornCloak('lion'), size: 0.9 },
};
export const GEAR_COATS = {
  gear_pirate_coat: { pattern: 'plain', a: 0x241a16, b: 0x241a16, trim: 0xc9963a, scale: 1, puff: 0.06, under: 0.45 },
  gear_roxy_harness: { pattern: 'bands', a: 0xb3122a, b: 0x17171c, trim: 0x17171c, scale: 1, puff: 0.045, under: 0.75 },
};

// ---------- Revenant's dust, sparks and the red light he throws (Tom, 2026-12-02: "glowing evil red as well with dust coming
// up when he runs").  Not a thing he wears: an empty holder on him that, each frame, kicks dust up from his feet when he
// is moving, red sparks at a sprint, and carries a red lamp under his chest that lights the road round him.
// Grim's: a purple light under his cloak, and wisps of ghost-fire that rise off him wherever he is (more as he runs)
export function grimFx() {
  const holder = new THREE.Group(); holder.name = 'GrimFx';
  const lamp = glowLamp(0x8a2be2, 0, 8); lamp.position.set(0, 0.9, 0); holder.add(lamp);
  let wisps = null, owed = 0, time = 0;
  const at = new THREE.Vector3(), speedOf = new THREE.Vector3(), place = new THREE.Vector3();
  const rnd = spread => (Math.random() - 0.5) * 2 * spread;
  holder.userData.update = (delta, speed = 0) => {
    time += delta;
    let scene = holder; while (scene.parent) scene = scene.parent;
    if (!scene.isScene) return;
    wisps ??= pool(scene, 120, dotMaterial({ size: 0.3, glow: true, grow: -0.5, opacity: 0.9 }), { gravity: -1.8, drag: 1.5 });
    lamp.intensity = 4 + 1.2 * Math.sin(time * 4) + Math.min(5, speed * 0.25);
    holder.getWorldPosition(place);
    const yaw = holder.parent?.rotation.y ?? 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (owed += delta * (8 + Math.min(30, speed * 1.5)); owed >= 1; owed--) {
      const along = rnd(1.1);
      at.set(place.x + fx * along + rnd(0.35), place.y + 0.5 + Math.random() * 1.2, place.z + fz * along + rnd(0.35));
      speedOf.set(-fx * speed * 0.15 + rnd(0.4), 0.4 + Math.random() * 0.9, -fz * speed * 0.15 + rnd(0.4));
      wisps.emit(at, speedOf, 0.5 + Math.random() * 0.6, Math.random() < 0.5 ? 0x8a2be2 : Math.random() < 0.5 ? 0xb46bff : 0x5a1fb0);
    }
    wisps.update(delta);
  };
  holder.userData.dispose = () => { wisps?.dispose(); lamp.dispose(); };
  return holder;
}
export function revenantFx() {
  const holder = new THREE.Group(); holder.name = 'RevenantFx';
  const lamp = glowLamp(0xff1a12, 0, 9); lamp.position.set(0, 0.7, 0.2); holder.add(lamp);
  let dust = null, sparks = null, owedDust = 0, owedSparks = 0, time = 0;
  const at = new THREE.Vector3(), speedOf = new THREE.Vector3(), place = new THREE.Vector3();
  const rnd = spread => (Math.random() - 0.5) * 2 * spread;
  holder.userData.update = (delta, speed = 0) => {
    time += delta;
    let scene = holder; while (scene.parent) scene = scene.parent;
    if (!scene.isScene) return;
    dust ??= pool(scene, 90, dotMaterial({ size: 0.7, glow: false, grow: 2.6, opacity: 0.34 }), { gravity: -0.6, drag: 2.2 });
    sparks ??= pool(scene, 140, dotMaterial({ size: 0.16, glow: true, grow: -0.6, opacity: 1 }), { gravity: 7, drag: 1 });
    lamp.intensity = 5 + 1.5 * Math.sin(time * 5) + Math.min(8, speed * 0.4);
    holder.getWorldPosition(place);
    const dog = holder.parent, yaw = dog?.rotation.y ?? 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (speed > 5) {
      owedDust += delta * Math.min(34, speed * 1.6);
      for (; owedDust >= 1; owedDust--) { at.set(place.x - fx * 0.5 + rnd(0.5), place.y + 0.08, place.z - fz * 0.5 + rnd(0.5)); speedOf.set(-fx * 1.5 + rnd(0.8), 0.5 + Math.random() * 0.9, -fz * 1.5 + rnd(0.8)); dust.emit(at, speedOf, 0.6 + Math.random() * 0.5, Math.random() < 0.25 ? 0x7a2a22 : 0x5a514c); }
    }
    if (speed > 13) {
      owedSparks += delta * 45;
      for (; owedSparks >= 1; owedSparks--) { at.set(place.x + rnd(0.45), place.y + 0.06, place.z + rnd(0.45)); speedOf.set(-fx * 3 + rnd(1.5), 1 + Math.random() * 2.5, -fz * 3 + rnd(1.5)); sparks.emit(at, speedOf, 0.25 + Math.random() * 0.3, Math.random() < 0.3 ? 0xffb38a : 0xff2a1a); }
    }
    dust.update(delta); sparks.update(delta);
  };
  holder.userData.dispose = () => { dust?.dispose(); sparks?.dispose(); lamp.dispose(); };
  return holder;
}
