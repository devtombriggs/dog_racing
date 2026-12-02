import * as THREE from 'three';
import { kit, plain, cloth, shiny, gold, steel, glow, painted, paint, lathe, rounded, ball, reshape, fluff, tube, slab, flower } from './kit.js';

// The hats (Tom, 2026-12-02: "make sure the cosmetics look high quality, the santa hat... didn't").  Each is built one unit
// across (the width of the dog's head), sitting on y = 0 with +z towards the dog's nose; cosmetics.js measures the head
// and puts it on.  They are smooth (finely divided, never faceted), made of cloth, felt, straw, fur and metal that look
// like what they are, and have the small things a real one has: a band, a buckle, a bobble, stitching.
//
//   HATS[id] = { build() -> a group (kit.js: userData.dispose, userData.update), wide, sink, tilt, back }
//     wide   how wide it is against the head (1: as wide)      sink   how far down on to the head it sits (share of its size)
//     tilt   tipped back (radians, negative) or forward         back   moved back along the head (share of its size)

// ---------- Santa hat: deep red velvet that flops over, a thick band of white fur, a fluffy bobble
function santa() {
  const k = kit('SantaHat'), H = 1.25;
  const cone = new THREE.CylinderGeometry(0.03, 0.5, H, 40, 22, true).translate(0, H / 2, 0);
  // it stands up for the first third, then folds over to one side and back, and hangs
  reshape(cone, (x, y, z) => {
    const up = Math.max(0, y / H - 0.3) / 0.7, fold = up * up;
    return [x + 0.62 * fold, y - 0.62 * fold * up - 0.05 * Math.sin(up * Math.PI), z - 0.34 * fold];
  });
  k.add(cone, cloth(0xc1121f, { side: THREE.DoubleSide, sheenColor: new THREE.Color(0xff6b6b) }));
  k.add(fluff(new THREE.TorusGeometry(0.5, 0.16, 20, 64).rotateX(Math.PI / 2), 0.035, 11), cloth(0xfbfaf5, { roughness: 1 }), { at: [0, 0.06, 0], scale: [1, 0.85, 1] });
  k.add(fluff(ball(0.19, 28), 0.035, 16), cloth(0xfbfaf5, { roughness: 1 }), { at: [0.62, H - 0.62 - 0.02, -0.34] });
  return k.done();
}

// ---------- Party hat: a shiny striped cone, a tinsel rim, a pompom
function party() {
  const k = kit('PartyHat');
  const stripes = painted(256, (ctx, s) => {
    paint.fill(ctx, s, 0x2fb5ff);
    ctx.save(); ctx.translate(s / 2, s / 2); ctx.rotate(-0.6);
    for (let i = -6; i < 6; i++) { ctx.fillStyle = i % 2 ? '#ffd23f' : '#ff4f9a'; ctx.fillRect(-s, i * 44, s * 2, 20); }
    ctx.restore();
    paint.dots(ctx, s, 0xffffff, { count: 6, radius: 0.022 });
  }, { repeat: [2, 1] });
  k.add(new THREE.ConeGeometry(0.4, 1.05, 48, 1, true).translate(0, 0.525, 0), shiny(0xffffff, { map: stripes, side: THREE.DoubleSide, roughness: 0.3 }));
  k.add(fluff(new THREE.TorusGeometry(0.4, 0.055, 12, 56).rotateX(Math.PI / 2), 0.03, 26), gold({ roughness: 0.5 }), { at: [0, 0.03, 0] });
  k.add(fluff(ball(0.13, 22), 0.04, 22), cloth(0xff4f9a), { at: [0, 1.07, 0] });
  return k.done();
}

// ---------- Cowboy hat: creased felt crown, a brim rolled up at the sides, a leather band and a buckle
function cowboy() {
  const k = kit('CowboyHat');
  const felt = cloth(0x9a6a3a, { sheenColor: new THREE.Color(0xd9b48a) });
  const crown = lathe(rounded([[0.4, 0], [0.39, 0.2], [0.36, 0.42], [0.3, 0.55], [0.16, 0.6], [0, 0.6]], 5), 48);
  // the crease down the middle of the top, and the pinch either side of the front
  reshape(crown, (x, y, z) => {
    const top = Math.max(0, (y - 0.3) / 0.3);
    const crease = Math.exp(-x * x / 0.012) * 0.13 * top * (0.6 + 0.4 * Math.cos(z * 2.2));
    const pinch = z > 0 ? 1 - 0.22 * top * Math.min(1, z / 0.3) * Math.min(1, Math.abs(x) / 0.2) : 1;
    return [x * pinch, y - crease, z];
  });
  k.add(crown, felt);
  const brim = lathe(rounded([[0.36, 0.015], [0.6, 0], [0.86, 0.01], [0.98, 0.05], [1.0, 0.075], [0.97, 0.085], [0.86, 0.045], [0.6, 0.035], [0.36, 0.05]], 4), 64);
  reshape(brim, (x, y, z) => { const side = Math.abs(x); const roll = Math.max(0, side - 0.42) / 0.58; return [x * (1 - 0.1 * roll * roll), y + 0.34 * roll * roll - 0.05 * Math.max(0, Math.abs(z) - 0.5), z * 1.08]; });
  k.add(brim, felt);
  k.add(lathe([[0.405, 0.05], [0.41, 0.06], [0.402, 0.15], [0.395, 0.16]], 48), plain(0x3b2414, { roughness: 0.55 }));
  k.add(slab([[-0.045, -0.04], [0.045, -0.04], [0.045, 0.04], [-0.045, 0.04]], 0.02, { bevel: 0.008 }), gold(), { at: [0, 0.105, 0.41] });
  return k.done();
}

// ---------- Top hat: tall black silk, a flared crown, a curled brim, a satin band
function topHat() {
  const k = kit('TopHat');
  const silk = cloth(0x17171d, { roughness: 0.5, sheenColor: new THREE.Color(0x8a8aa8), sheenRoughness: 0.3 });
  k.add(lathe([[0.4, 0], [0.385, 0.3], [0.4, 0.78], [0.425, 0.86], [0.43, 0.88], [0.41, 0.895], [0.2, 0.9], [0, 0.9]], 56), silk);
  const brim = lathe(rounded([[0.38, 0.02], [0.55, 0], [0.68, 0.015], [0.72, 0.05], [0.7, 0.065], [0.55, 0.04], [0.38, 0.05]], 4), 64);
  reshape(brim, (x, y, z) => { const roll = Math.max(0, Math.abs(x) - 0.4) / 0.32; return [x, y + 0.1 * roll * roll, z]; });
  k.add(brim, silk);
  k.add(lathe([[0.402, 0.045], [0.396, 0.2], [0.39, 0.205]], 56), cloth(0xb3122a, { roughness: 0.4, sheenRoughness: 0.25 }));
  return k.done();
}

// ---------- Crown: gold points with a ball on each, jewels round the band, a red velvet cap, ermine
function crown() {
  const k = kit('Crown'), POINTS = 6, R = 0.44;
  const metal = gold({ side: THREE.DoubleSide });
  const wall = new THREE.CylinderGeometry(R, R * 0.96, 1, 96, 10, true).translate(0, 0.5, 0);
  const peak = a => { const t = (a / (Math.PI * 2) * POINTS) % 1; return Math.pow(Math.abs(t - 0.5) * 2, 1.6); };      // 1 at a point, 0 in the dip
  reshape(wall, (x, y, z) => { const a = Math.atan2(z, x) + Math.PI, h = 0.2 + 0.34 * peak(a), flare = 1 + 0.07 * y * peak(a); return [x * flare, 0.1 + y * h, z * flare]; });
  k.add(wall, metal);
  k.add(new THREE.TorusGeometry(R * 0.965, 0.03, 12, 72).rotateX(Math.PI / 2), gold(), { at: [0, 0.12, 0] });
  k.add(new THREE.TorusGeometry(R * 0.97, 0.022, 12, 72).rotateX(Math.PI / 2), gold(), { at: [0, 0.27, 0] });
  const jewels = [0xe0115f, 0x1f6fff, 0x1fbf6b];
  for (let i = 0; i < POINTS; i++) {
    const a = (i + 0.5) / POINTS * Math.PI * 2 - Math.PI, d = i / POINTS * Math.PI * 2 - Math.PI;
    k.add(ball(0.05, 16), gold(), { at: [Math.cos(a) * R * 1.07, 0.67, Math.sin(a) * R * 1.07] });
    k.add(new THREE.OctahedronGeometry(0.05, 2), glow(jewels[i % 3], 0.45, { roughness: 0.15 }), { at: [Math.cos(d) * R * 0.99, 0.195, Math.sin(d) * R * 0.99], scale: [1, 1.25, 0.7], turn: [0, -d + Math.PI / 2, 0] });
  }
  k.add(ball(0.415, 32), cloth(0x9b0f2e), { at: [0, 0.14, 0], scale: [1, 0.6, 1] });
  k.add(fluff(new THREE.TorusGeometry(R, 0.085, 16, 64).rotateX(Math.PI / 2), 0.022, 13), cloth(0xfbfaf5, { roughness: 1 }), { at: [0, 0.04, 0] });
  return k.done();
}

// ---------- Wizard hat: tall, crooked, midnight blue with gold stars, a wavy brim, a buckled band
function wizard() {
  const k = kit('WizardHat'), H = 1.35;
  const stars = painted(256, (ctx, s) => {
    paint.fill(ctx, s, 0x2a1b6b);
    let seed = 7; const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 16; i++) paint.star(ctx, next() * s, next() * s, 7 + next() * 10, i % 4 ? 0xffd23f : 0xfff6c9);
    paint.grain(ctx, s, 0.08, 3);
  }, { repeat: [2, 1] });
  const felt = cloth(0xffffff, { map: stars, side: THREE.DoubleSide, sheenColor: new THREE.Color(0x9a8cff) });
  const cone = new THREE.CylinderGeometry(0.02, 0.42, H, 44, 24, true).translate(0, H / 2, 0);
  reshape(cone, (x, y, z) => { const up = y / H, kink = Math.max(0, up - 0.45) / 0.55; return [x + 0.05 * Math.sin(up * 7), y - 0.12 * kink * kink, z - 0.42 * kink * kink + 0.04 * Math.sin(up * 5)]; });
  k.add(cone, felt);
  const brim = lathe(rounded([[0.38, 0.03], [0.6, 0.0], [0.82, -0.02], [0.9, 0.0], [0.82, 0.02], [0.6, 0.04], [0.38, 0.07]], 4), 72);
  reshape(brim, (x, y, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z), out = Math.max(0, r - 0.4) / 0.5; return [x, y + 0.07 * out * Math.sin(a * 3 + 0.6) + 0.05 * out, z]; });
  k.add(brim, felt);
  k.add(lathe([[0.415, 0.07], [0.40, 0.2], [0.392, 0.2]], 48), plain(0x6b3fb0, { roughness: 0.5 }));
  k.add(new THREE.TorusGeometry(0.06, 0.018, 10, 4).rotateZ(Math.PI / 4), gold(), { at: [0, 0.135, 0.41], scale: [1, 1, 0.6] });
  return k.done();
}

// ---------- Propeller cap: a six-colour beanie with a propeller that spins faster the faster the dog runs
function propeller() {
  const k = kit('PropellerCap');
  const gores = painted(128, (ctx, s) => { paint.gores(ctx, s, [0xe5233a, 0xffd23f, 0x1f6fff, 0x1fbf6b, 0xff8a1f, 0x8a3ffc]); paint.grain(ctx, s, 0.07, 5); }, { wrap: false });
  k.add(new THREE.SphereGeometry(0.47, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), cloth(0xffffff, { map: gores }), { scale: [1, 0.8, 1] });
  k.add(new THREE.TorusGeometry(0.47, 0.035, 12, 64).rotateX(Math.PI / 2), cloth(0x1f6fff), { at: [0, 0.02, 0] });
  k.add(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 14), steel(), { at: [0, 0.46, 0] });
  k.add(ball(0.045, 16), plain(0xe5233a, { roughness: 0.35 }), { at: [0, 0.38, 0], scale: [1, 0.6, 1] });
  const spinner = k.holder(k.group, [0, 0.56, 0]);
  const blade = reshape(ball(0.5, 20), (x, y, z) => [x * 0.42, y * 0.02 + z * x * 0.18, z * 0.11]);
  k.add(blade, shiny(0xffd23f), { at: [0.2, 0, 0], parent: spinner });
  k.add(blade.clone(), shiny(0xe5233a), { at: [-0.2, 0, 0], turn: [0, Math.PI, 0], parent: spinner });
  k.add(ball(0.04, 14), steel(), { parent: spinner });
  k.animate((delta, speed) => { spinner.rotation.y += delta * (3 + speed * 1.6); });
  return k.done();
}

// ---------- Pirate hat: a black tricorn turned up on three sides, gold braid, a skull and crossbones
function pirate() {
  const k = kit('PirateHat');
  const felt = cloth(0x1c1c22, { side: THREE.DoubleSide, sheenColor: new THREE.Color(0x77778c) });
  k.add(ball(0.42, 40), felt, { scale: [1, 0.72, 1], at: [0, 0.06, 0] });
  // the brim: a wide ring, folded up against the crown in three places (front-left, front-right, back)
  const lift = (x, z) => { const a = Math.atan2(x, z), r = Math.hypot(x, z), out = Math.max(0, r - 0.4) / 0.55, fold = 0.5 + 0.5 * Math.cos(3 * a + Math.PI); return { out, fold, r }; };
  const fold = (x, y, z) => { const { out, fold: f, r } = lift(x, z); const pull = 1 - 0.36 * out * f; return [x / r * (0.4 + (r - 0.4) * pull) || 0, y + 0.52 * out * f * (0.6 + 0.4 * out), z / r * (0.4 + (r - 0.4) * pull) || 0]; };
  const brim = lathe([[0.38, 0.03], [0.55, 0.02], [0.75, 0.02], [0.95, 0.02]], 96);
  reshape(brim, fold);
  k.add(brim, felt);
  // gold braid along its edge
  const edge = [];
  for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; edge.push(fold(Math.sin(a) * 0.95, 0.02, Math.cos(a) * 0.95)); }
  k.add(tube(edge, () => 0.022, { along: 192, round: 8, capped: false }), gold());
  const skull = painted(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s); ctx.strokeStyle = '#f4f1e6'; ctx.fillStyle = '#f4f1e6'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(22, 96); ctx.lineTo(106, 56); ctx.moveTo(106, 96); ctx.lineTo(22, 56); ctx.stroke();
    ctx.beginPath(); ctx.arc(64, 52, 30, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(48, 70, 32, 20);
    ctx.fillStyle = '#1c1c22'; ctx.beginPath(); ctx.arc(52, 52, 8, 0, Math.PI * 2); ctx.arc(76, 52, 8, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(61, 64, 6, 9);
    for (const x of [54, 62, 70]) ctx.fillRect(x, 80, 3, 10);
  }, { wrap: false });
  k.add(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshStandardMaterial({ map: skull, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), { at: [0, 0.3, 0.468], turn: [-0.42, 0, 0], shadow: false });
  return k.done();
}

// ---------- Viking helmet: a riveted steel dome, a bronze rim and nose guard, two great curling horns
function viking() {
  const k = kit('VikingHelmet');
  k.add(new THREE.SphereGeometry(0.48, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), steel(), { scale: [1, 0.92, 1], at: [0, 0.05, 0] });
  const bronze = gold({ color: 0xc98a3a, emissive: 0x4a2a08 });
  k.add(lathe([[0.485, 0], [0.505, 0.02], [0.505, 0.11], [0.485, 0.13]], 56), bronze);
  for (const turn of [0, Math.PI / 2]) k.add(new THREE.TorusGeometry(0.455, 0.028, 10, 48, Math.PI).rotateY(turn), bronze, { at: [0, 0.07, 0], scale: [1.02, 0.98, 1.02] });
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + 0.3; k.add(ball(0.024, 10), steel(), { at: [Math.cos(a) * 0.508, 0.065, Math.sin(a) * 0.508] }); }
  k.add(slab([[-0.045, 0], [0.045, 0], [0.03, -0.26], [-0.03, -0.26]], 0.03, { bevel: 0.01 }), bronze, { at: [0, 0.03, 0.495], turn: [0.12, 0, 0] });
  const horn = side => tube([[side * 0.44, 0.22, 0], [side * 0.66, 0.26, 0], [side * 0.84, 0.44, 0.02], [side * 0.86, 0.7, 0.06], [side * 0.74, 0.9, 0.1]], t => 0.115 * (1 - t) ** 0.8 + 0.006, { along: 30, round: 18 });
  for (const side of [1, -1]) {
    k.add(horn(side), plain(0xf1e6cc, { roughness: 0.45 }));
    k.add(new THREE.TorusGeometry(0.118, 0.022, 10, 28).rotateY(Math.PI / 2), bronze, { at: [side * 0.47, 0.225, 0] });
  }
  return k.done();
}

// ---------- Chef's hat: a pleated white toque, puffed out at the top
function chef() {
  const k = kit('ChefHat');
  const cotton = cloth(0xfdfdfb, { roughness: 0.85 });
  k.add(lathe([[0.42, 0], [0.435, 0.02], [0.435, 0.3], [0.42, 0.32]], 64), cotton);
  const puff = lathe(rounded([[0.41, 0.3], [0.44, 0.5], [0.58, 0.82], [0.6, 1.0], [0.48, 1.15], [0.24, 1.2], [0, 1.2]], 6), 96);
  reshape(puff, (x, y, z) => { const a = Math.atan2(z, x), pleat = 1 + 0.035 * Math.sin(a * 18) * Math.min(1, (y - 0.3) / 0.25) * Math.min(1, (1.2 - y) / 0.25); return [x * pleat, y, z * pleat]; });
  k.add(puff, cotton);
  return k.done();
}

// ---------- Halo: a ring of light that floats over the head and bobs
function halo() {
  const k = kit('Halo');
  const float = k.holder(k.group, [0, 0.62, 0]);
  k.add(new THREE.TorusGeometry(0.4, 0.05, 16, 72).rotateX(Math.PI / 2), glow(0xffe680, 1.0, { roughness: 0.3 }), { parent: float, shadow: false });
  const haze = new THREE.MeshBasicMaterial({ color: 0xfff0a8, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  k.add(new THREE.TorusGeometry(0.4, 0.13, 12, 56).rotateX(Math.PI / 2), haze, { parent: float, shadow: false, scale: [1, 0.4, 1] });
  k.animate((delta, speed, time) => { float.position.y = 0.62 + Math.sin(time * 2.2) * 0.04; float.rotation.x = Math.sin(time * 1.3) * 0.06 - 0.12; });
  return k.done();
}

// ---------- Devil horns: two glossy red horns on a thin band
function horns() {
  const k = kit('DevilHorns');
  const red = shiny(0xd0101f, { roughness: 0.28 });
  for (const side of [1, -1]) k.add(tube([[side * 0.26, 0.0, 0.02], [side * 0.32, 0.16, 0.02], [side * 0.3, 0.34, 0], [side * 0.2, 0.47, -0.03]], t => 0.105 * (1 - t) ** 0.9 + 0.004, { along: 24, round: 18 }), red);
  k.add(new THREE.TorusGeometry(0.44, 0.022, 10, 48, Math.PI).rotateY(0), plain(0x1c1c22, { roughness: 0.4 }), { at: [0, -0.4, 0.02], scale: [1, 1, 1] });
  return k.done();
}

// ---------- Bunny ears: two tall ears, pink inside, one flopped over; they sway
function bunny() {
  const k = kit('BunnyEars');
  const fur = cloth(0xf7f4ee), pink = cloth(0xffa3c2);
  const ears = [];
  for (const side of [1, -1]) {
    const ear = k.holder(k.group, [side * 0.2, 0.02, 0]);
    ear.rotation.z = -side * 0.16;
    const bent = side < 0;       // (the left one folds over half way up)
    const curl = (x, y, z) => { const up = Math.max(0, y - 0.55) / 0.5, f = bent ? up * up : 0; return [x - 0.0 * f, y - 0.38 * f, z + 0.5 * f - 0.1 * (y / 1.05) ** 2]; };
    k.add(reshape(ball(0.5, 28), (x, y, z) => curl(x * 0.34, (y + 0.5) * 1.05, z * 0.13)), fur, { parent: ear });
    k.add(reshape(ball(0.5, 24), (x, y, z) => curl(x * 0.19, 0.12 + (y + 0.5) * 0.82, z * 0.06 + 0.055)), pink, { parent: ear });
    ears.push([ear, side]);
  }
  k.add(new THREE.TorusGeometry(0.44, 0.03, 10, 48, Math.PI), cloth(0xf7f4ee), { at: [0, -0.4, 0] });
  k.animate((delta, speed, time) => { for (const [ear, side] of ears) ear.rotation.x = -Math.min(0.45, speed * 0.016) + Math.sin(time * 3 + side) * 0.04; });
  return k.done();
}

// ---------- Flower crown: a twist of green with flowers and leaves all the way round
function flowerCrown() {
  const k = kit('FlowerCrown'), R = 0.46;
  k.add(new THREE.TorusGeometry(R, 0.03, 10, 64).rotateX(Math.PI / 2), plain(0x3f8f3a, { roughness: 0.8 }), { at: [0, 0.03, 0] });
  const colours = [0xff7eb6, 0xffffff, 0xffb347, 0xc084fc, 0xff5d5d, 0x7dd3fc];
  const leaf = k.own(reshape(ball(0.5, 12), (x, y, z) => [x * 0.3, y * 0.04, z * 0.14])), green = k.own(plain(0x4caf50, { roughness: 0.7 }));
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R;
    flower(k, { petal: colours[i % colours.length], petals: i % 2 ? 5 : 6, at: [x * 1.04, 0.06 + (i % 3) * 0.012, z * 1.04], turn: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], scale: 0.2 + (i % 3) * 0.035 });
    const m = new THREE.Mesh(leaf, green); m.position.set(Math.cos(a + 0.29) * R * 1.08, 0.03, Math.sin(a + 0.29) * R * 1.08); m.rotation.set(0.3, -a, 0.4); m.castShadow = true; k.group.add(m);
  }
  return k.done();
}

// ---------- Traffic cone: orange, two reflective white bands, a square foot
function trafficCone() {
  const k = kit('TrafficCone');
  const bands = painted(128, (ctx, s) => { paint.bands(ctx, s, [0xff6a13, 0xf7f7f2, 0xff6a13, 0xf7f7f2, 0xff6a13], [1.2, 0.8, 0.7, 0.8, 1.6]); paint.grain(ctx, s, 0.05, 2); }, { wrap: false });
  k.add(lathe([[0.36, 0.05], [0.3, 0.3], [0.2, 0.7], [0.1, 1.08], [0.085, 1.12], [0.05, 1.14], [0, 1.14]], 48), shiny(0xffffff, { map: bands, roughness: 0.45, clearcoat: 0.3 }));
  const foot = slab([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], 0.05, { bevel: 0.02 }).rotateX(Math.PI / 2);
  k.add(foot, plain(0xe85d0c, { roughness: 0.6 }), { at: [0, 0.035, 0] });
  return k.done();
}

// ---------- Bobble hat: a knitted beanie with a turned-up cuff, stripes and a big pompom
function bobble() {
  const k = kit('BobbleHat');
  const knit = painted(256, (ctx, s) => {
    paint.bands(ctx, s, [0x1f4fd8, 0xf7f4ee, 0xe5233a, 0xf7f4ee, 0x1f4fd8], [3, 0.6, 1.2, 0.6, 3]);
    ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 2;
    for (let x = 0; x < s; x += 8) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke(); }
    paint.grain(ctx, s, 0.1, 9);
  }, { repeat: [3, 1] });
  const wool = cloth(0xffffff, { map: knit, roughness: 1 });
  k.add(lathe(rounded([[0.47, 0.1], [0.475, 0.3], [0.44, 0.5], [0.33, 0.66], [0.15, 0.74], [0, 0.75]], 6), 56), wool);
  const rib = lathe(rounded([[0.46, 0], [0.52, 0.02], [0.525, 0.2], [0.47, 0.22]], 4), 96);
  reshape(rib, (x, y, z) => { const a = Math.atan2(z, x), r = 1 + 0.018 * Math.sin(a * 40); return [x * r, y, z * r]; });
  k.add(rib, cloth(0x1f4fd8, { roughness: 1 }));
  k.add(fluff(ball(0.2, 30), 0.045, 15), cloth(0xf7f4ee, { roughness: 1 }), { at: [0, 0.88, 0] });
  return k.done();
}

// ---------- Unicorn horn: a pearly spiral horn that glows faintly, in a ring of pastel flowers
function unicorn() {
  const k = kit('UnicornHorn'), H = 1.25;
  const horn = new THREE.CylinderGeometry(0.01, 0.17, H, 40, 60, false).translate(0, H / 2, 0);
  reshape(horn, (x, y, z) => { const a = Math.atan2(z, x), groove = 1 + 0.13 * Math.sin(a * 2 + y * 22); return [x * groove, y, z * groove]; });
  k.add(horn, new THREE.MeshPhysicalMaterial({ color: 0xfff3e0, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, emissive: 0xffc8f0, emissiveIntensity: 0.35, sheen: 1, sheenColor: new THREE.Color(0x9ad8ff) }), { turn: [0.28, 0, 0], at: [0, 0.02, 0.12] });
  const pastel = [0xffb3d9, 0xb3e5ff, 0xfff0a8, 0xd4b3ff, 0xb3ffd9];
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; flower(k, { petal: pastel[i % 5], middle: 0xfff8e0, petals: 5, at: [Math.cos(a) * 0.19, 0.04, 0.1 + Math.sin(a) * 0.19], turn: [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8], scale: 0.17 }); }
  return k.done();
}

// ---------- Sombrero: woven straw, a tall crown, a huge upturned brim, bright braid and a row of pompoms
function sombrero() {
  const k = kit('Sombrero');
  const straw = painted(256, (ctx, s) => {
    paint.fill(ctx, s, 0xe9c46a);
    ctx.strokeStyle = 'rgba(120,80,20,0.22)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < s; i += 6) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke(); }
    paint.grain(ctx, s, 0.1, 4);
  }, { repeat: [6, 3] });
  const woven = plain(0xffffff, { map: straw, roughness: 0.9, side: THREE.DoubleSide });
  k.add(lathe(rounded([[0.4, 0.02], [0.37, 0.3], [0.27, 0.58], [0.13, 0.72], [0, 0.74]], 6), 56), woven);
  k.add(lathe(rounded([[0.38, 0.05], [0.7, 0.0], [1.0, 0.02], [1.17, 0.14], [1.2, 0.26], [1.17, 0.27], [1.12, 0.17], [0.98, 0.07], [0.7, 0.045], [0.38, 0.09]], 5), 80), woven);
  const braid = painted(128, (ctx, s) => { paint.fill(ctx, s, 0xd62828); ctx.strokeStyle = '#2a9d8f'; ctx.lineWidth = 12; ctx.beginPath(); for (let x = -16; x <= s + 16; x += 32) { ctx.lineTo(x, 28); ctx.lineTo(x + 16, 100); } ctx.stroke(); ctx.fillStyle = '#ffd23f'; ctx.fillRect(0, 0, s, 12); ctx.fillRect(0, s - 12, s, 12); }, { repeat: [8, 1] });
  k.add(lathe([[0.41, 0.08], [0.385, 0.25]], 56), cloth(0xffffff, { map: braid, side: THREE.DoubleSide }));
  const pom = k.own(fluff(ball(0.045, 14), 0.012, 40)), colours = [0xd62828, 0x2a9d8f, 0xffd23f].map(c => k.own(cloth(c)));
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, m = new THREE.Mesh(pom, colours[i % 3]); m.position.set(Math.cos(a) * 1.19, 0.2, Math.sin(a) * 1.19); m.castShadow = true; k.group.add(m); }
  return k.done();
}

// ---------- Racing helmet... of a kind: a jockey's cap in racing silks, with goggles pushed up on it
function jockey() {
  const k = kit('JockeyCap');
  const silks = painted(128, (ctx, s) => { paint.gores(ctx, s, [0xff2d6f, 0xffffff, 0xff2d6f, 0xffffff, 0xff2d6f, 0xffffff, 0xff2d6f, 0xffffff]); }, { wrap: false });
  k.add(new THREE.SphereGeometry(0.47, 48, 22, 0, Math.PI * 2, 0, Math.PI / 2), shiny(0xffffff, { map: silks, roughness: 0.3 }), { scale: [1, 0.86, 1.04] });
  k.add(ball(0.05, 14), shiny(0xff2d6f), { at: [0, 0.4, 0], scale: [1, 0.5, 1] });
  const peak = reshape(new THREE.CylinderGeometry(0.44, 0.44, 0.03, 40, 1, false, -Math.PI / 2.4, Math.PI / 1.2), (x, y, z) => [x * 0.95, y - 0.22 * Math.max(0, z - 0.2) ** 1.3, z * 1.42]);
  k.add(peak, shiny(0xff2d6f, { roughness: 0.3 }), { at: [0, 0.03, 0.0] });
  // goggles on the front of the cap
  const strap = new THREE.TorusGeometry(0.475, 0.028, 10, 56).rotateX(Math.PI / 2);
  k.add(strap, plain(0x1c1c22, { roughness: 0.6 }), { at: [0, 0.17, 0], turn: [0.12, 0, 0] });
  for (const side of [1, -1]) {
    k.add(new THREE.TorusGeometry(0.095, 0.026, 12, 28), steel(), { at: [side * 0.125, 0.2, 0.455], turn: [-0.3, side * 0.26, 0] });
    k.add(new THREE.CircleGeometry(0.09, 24), shiny(0x7dd3fc, { roughness: 0.08, emissive: 0x2a6f9a, emissiveIntensity: 0.5 }), { at: [side * 0.125, 0.2, 0.458], turn: [-0.3, side * 0.26, 0], shadow: false });
  }
  return k.done();
}

export const HATS = {
  hat_santa: { build: santa, wide: 0.95, sink: 0.1, tilt: -0.14 },
  hat_party: { build: party, wide: 0.8, sink: 0.04, tilt: -0.1 },
  hat_cowboy: { build: cowboy, wide: 1.02, sink: 0.07, tilt: -0.12 },
  hat_top: { build: topHat, wide: 0.92, sink: 0.05, tilt: -0.12 },
  hat_crown: { build: crown, wide: 0.9, sink: 0.05, tilt: -0.1 },
  hat_wizard: { build: wizard, wide: 0.98, sink: 0.08, tilt: -0.14 },
  hat_propeller: { build: propeller, wide: 0.98, sink: 0.12, tilt: -0.1 },
  hat_pirate: { build: pirate, wide: 1.0, sink: 0.1, tilt: -0.1 },
  hat_viking: { build: viking, wide: 1.0, sink: 0.14, tilt: -0.1 },
  hat_chef: { build: chef, wide: 0.9, sink: 0.06, tilt: -0.12 },
  hat_halo: { build: halo, wide: 0.95, sink: 0, tilt: -0.06 },
  hat_horns: { build: horns, wide: 0.95, sink: 0.05, tilt: -0.1 },
  hat_bunny: { build: bunny, wide: 0.95, sink: 0.05, tilt: -0.1 },
  hat_flowers: { build: flowerCrown, wide: 0.98, sink: 0.1, tilt: -0.14 },
  hat_cone: { build: trafficCone, wide: 0.9, sink: 0.05, tilt: -0.1 },
  hat_bobble: { build: bobble, wide: 0.98, sink: 0.16, tilt: -0.14 },
  hat_unicorn: { build: unicorn, wide: 0.9, sink: 0.04, tilt: -0.1 },
  hat_sombrero: { build: sombrero, wide: 0.9, sink: 0.08, tilt: -0.12 },
  hat_jockey: { build: jockey, wide: 0.98, sink: 0.12, tilt: -0.12 },
};
