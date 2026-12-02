import * as THREE from 'three';
import { kit, plain, cloth, flatCloth, shiny, gold, steel, glow, painted, paint, lathe, rounded, ball, reshape, fluff, slab } from './kit.js';
import { createSkateboard } from '../game/dogs/skateboard.js';

// Drift rides (Tom, 2026-12-02: "different things for dogs to drift on"): what a dog hops on to for a skid, in place of
// crouching (or, for Ralph and Nacho, in place of the skateboard and the taco).  Each has the skateboard's interface
// (game/dogs/skateboard.js), so skidView.js treats them all alike:
//
//   const ride = RIDES[id]({ length, width, size });   // metres: as long as the dog's paws are apart and a bit, as wide as its stance
//   ride.object      its origin is on the ground under its middle; it runs along +z
//   ride.deckTop     how high the dog stands on it
//   ride.update(delta, speed)        ride.dispose()

const finish = (k, deckTop, each = null) => {
  const object = k.done();
  return { object, deckTop, update(delta, speed) { object.userData.update?.(delta, speed); each?.(delta, speed); }, dispose() { object.removeFromParent(); object.userData.dispose(); } };
};
// (a board's outline: pointed or round at the nose, squarer at the tail; x across, y along)
const boardOutline = (w, l, nose = 0.5, tail = 0.8) => [[0, l / 2], [w * nose * 0.5, l * 0.38], [w / 2, l * 0.12], [w / 2, -l * 0.25], [w * tail * 0.5, -l * 0.45], [0, -l / 2], [-w * tail * 0.5, -l * 0.45], [-w / 2, -l * 0.25], [-w / 2, l * 0.12], [-w * nose * 0.5, l * 0.38]];
const mapOver = (geometry, w, l) => { const uv = geometry.getAttribute('uv'), p = geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / l + 0.5); return geometry; };

function surf({ length, width }) {
  const k = kit('RideSurfboard'), w = width * 1.9, l = length * 1.55, t = w * 0.13;
  const art = painted(256, (ctx, s) => { paint.fill(ctx, s, 0xfff8e7); ctx.fillStyle = '#17b8a6'; ctx.fillRect(s * 0.36, 0, s * 0.28, s); ctx.fillStyle = '#ff7a3d'; ctx.fillRect(s * 0.455, 0, s * 0.09, s); paint.star(ctx, s / 2, s * 0.24, s * 0.09, 0xffd23f); }, { wrap: false });
  const board = mapOver(slab(boardOutline(w, l, 0.42, 0.7), t, { bevel: t * 0.45, smooth: true, curve: 24 }), w, l);
  reshape(board, (x, y, z) => [x, y, z + Math.max(0, y - l * 0.2) ** 2 * 0.5 / l]);       // (the nose turns up)
  k.add(board, shiny(0xffffff, { map: art, roughness: 0.18 }), { turn: [-Math.PI / 2, 0, Math.PI], at: [0, t * 0.9, 0] });       // (its nose to the front)
  k.add(slab([[0, 0], [w * 0.3, 0], [w * 0.36, -w * 0.3], [w * 0.2, -w * 0.24]], t * 0.3, { bevel: t * 0.1 }), shiny(0x17b8a6), { at: [0, t * 0.5, -l * 0.36], turn: [0, Math.PI / 2, 0], scale: 0.8 });
  return finish(k, t * 1.5);
}

function sled({ length, width }) {
  const k = kit('RideSled'), w = width * 1.7, l = length * 1.25, h = w * 0.32;
  const wood = painted(128, (ctx, s) => { paint.fill(ctx, s, 0xc98d4b); ctx.strokeStyle = 'rgba(90,50,10,0.3)'; ctx.lineWidth = 2; for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.moveTo(0, i * 9 + 3); ctx.bezierCurveTo(s * 0.3, i * 9 + 8, s * 0.7, i * 9 - 2, s, i * 9 + 4); ctx.stroke(); } }, { repeat: [1, 2] });
  const timber = plain(0xffffff, { map: wood, roughness: 0.6 });
  for (let i = -2; i <= 2; i++) k.add(slab([[-w * 0.085, -l / 2], [w * 0.085, -l / 2], [w * 0.085, l / 2], [-w * 0.085, l / 2]], h * 0.16, { bevel: h * 0.04 }), timber, { turn: [-Math.PI / 2, 0, 0], at: [i * w * 0.2, h, 0] });
  for (const side of [1, -1]) {
    const runner = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20, z = -l / 2 + t * l * 1.08; const curl = Math.max(0, t - 0.8) / 0.2; runner.push([side * w * 0.42, h * 0.08 + curl * curl * h * 1.25, z - curl * curl * l * 0.04]); }
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(runner.map(p => new THREE.Vector3(...p))), 40, h * 0.085, 10), shiny(0xd3202d, { roughness: 0.3 }));
    for (const z of [-l * 0.3, l * 0.2]) k.add(new THREE.CylinderGeometry(h * 0.06, h * 0.06, h * 0.9, 8), steel(), { at: [side * w * 0.42, h * 0.52, z] });
  }
  return finish(k, h * 1.16);
}

function carpet({ length, width }) {
  const k = kit('RideCarpet'), w = width * 2.4, l = length * 1.5, up = w * 0.32;
  const weave = painted(256, (ctx, s) => {
    paint.fill(ctx, s, 0x8f1d2c); ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 10; ctx.strokeRect(14, 14, s - 28, s - 28); ctx.lineWidth = 4; ctx.strokeRect(30, 30, s - 60, s - 60);
    ctx.fillStyle = '#1f4fd8'; ctx.save(); ctx.translate(s / 2, s / 2); ctx.rotate(Math.PI / 4); ctx.fillRect(-48, -48, 96, 96); ctx.restore();
    paint.star(ctx, s / 2, s / 2, 36, 0xf2c14e, 8);
    for (const [x, y] of [[62, 62], [s - 62, 62], [62, s - 62], [s - 62, s - 62]]) paint.star(ctx, x, y, 14, 0xf2c14e, 4);
    paint.grain(ctx, s, 0.1, 7);
  }, { wrap: false });
  const rug = new THREE.PlaneGeometry(w, l, 14, 26).rotateX(-Math.PI / 2);
  const still = Float32Array.from(rug.getAttribute('position').array);
  k.add(rug, flatCloth(0xffffff, { map: weave, side: THREE.DoubleSide }), { at: [0, up, 0] });
  const tassel = k.own(new THREE.ConeGeometry(w * 0.016, w * 0.09, 8)), yellow = k.own(gold());
  const tassels = [];
  for (const end of [1, -1]) for (let i = 0; i < 13; i++) { const m = new THREE.Mesh(tassel, yellow); m.position.set((i / 12 - 0.5) * w * 0.94, up - w * 0.06, end * l / 2); m.rotation.x = Math.PI; k.group.add(m); tassels.push([m, end]); }
  let time = 0;
  return finish(k, up + w * 0.02, (delta, speed) => {
    time += delta;
    const p = rug.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const x = still[i * 3], z = still[i * 3 + 2]; p.setY(i, Math.sin(time * 5 - z / l * 9) * w * 0.05 * (0.4 + Math.abs(z) / l * 1.6) + Math.cos(x / w * 5 + time * 3) * w * 0.02); }
    p.needsUpdate = true; rug.computeVertexNormals();
    k.group.position.y = Math.sin(time * 2.4) * w * 0.03;
    for (const [m, end] of tassels) m.position.y = up - w * 0.06 + Math.sin(time * 5 - end * 4.5) * w * 0.1;
    void speed;
  });
}

function hover({ length, width }) {
  const k = kit('RideHoverboard'), w = width * 1.9, l = length * 1.35, t = w * 0.13, up = w * 0.3;
  const deck = slab(boardOutline(w, l, 0.8, 0.8), t, { bevel: t * 0.4, smooth: true, curve: 24 });
  k.add(deck, shiny(0x1b1f2e, { roughness: 0.2 }), { turn: [-Math.PI / 2, 0, 0], at: [0, up, 0] });
  k.add(slab(boardOutline(w * 0.8, l * 0.86, 0.8, 0.8), t * 0.2, { bevel: 0, smooth: true }), glow(0x2ff3ff, 1.2), { turn: [-Math.PI / 2, 0, 0], at: [0, up - t * 0.72, 0], shadow: false });
  for (const side of [1, -1]) k.add(new THREE.CapsuleGeometry(t * 0.16, l * 0.6, 6, 12).rotateX(Math.PI / 2), glow(0xff3df2, 1.1), { at: [side * w * 0.36, up + t * 0.56, 0], shadow: false });
  const pads = [];
  for (const z of [l * 0.3, -l * 0.3]) {
    k.add(lathe([[w * 0.2, 0], [w * 0.26, -t * 0.5], [w * 0.2, -t * 0.7]], 28), steel(), { at: [0, up - t * 0.4, z] });
    pads.push(k.add(new THREE.CircleGeometry(w * 0.42, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2ff3ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), { at: [0, 0.03, z], shadow: false }));
  }
  let time = 0;
  return finish(k, up + t * 0.6, (delta) => { time += delta; const bob = Math.sin(time * 3.2) * w * 0.035; k.group.position.y = bob; for (const pad of pads) { pad.position.y = 0.03 - bob; pad.material.opacity = 0.28 + 0.12 * Math.sin(time * 9); } });
}

function pizza({ length, width }) {
  const k = kit('RidePizza'), w = width * 2.5, l = length * 1.5, t = w * 0.07;
  const top = painted(256, (ctx, s) => {
    paint.fill(ctx, s, 0xf6c244);
    let seed = 11; const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(255,${200 + next() * 40 | 0},${90 + next() * 60 | 0},0.6)`; ctx.beginPath(); ctx.arc(next() * s, next() * s, 10 + next() * 22, 0, Math.PI * 2); ctx.fill(); }
    for (const [x, y] of [[0.5, 0.2], [0.36, 0.42], [0.63, 0.45], [0.28, 0.68], [0.5, 0.66], [0.72, 0.7]]) { ctx.fillStyle = '#b3261e'; ctx.beginPath(); ctx.arc(s * x, s * y, s * 0.065, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#8f1a14'; ctx.beginPath(); ctx.arc(s * x - 4, s * y - 3, s * 0.014, 0, Math.PI * 2); ctx.arc(s * x + 6, s * y + 4, s * 0.012, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#2f7d32'; for (let i = 0; i < 14; i++) { ctx.save(); ctx.translate(next() * s, next() * s); ctx.rotate(next() * 6); ctx.fillRect(-7, -2, 14, 4); ctx.restore(); }
  }, { wrap: false });
  const slice = mapOver(slab([[0, l / 2], [w / 2, -l * 0.42], [-w / 2, -l * 0.42]], t, { bevel: t * 0.3 }), w, l);
  // (its point to the front, its crust along the wide end at the back: Tom, 2026-12-02, "the crust is the wrong side")
  k.add(slice, plain(0xffffff, { map: top, roughness: 0.6 }), { turn: [-Math.PI / 2, 0, Math.PI], at: [0, t * 1.2, 0] });
  k.add(fluff(new THREE.CapsuleGeometry(t * 1.5, w * 0.98, 10, 24).rotateZ(Math.PI / 2), t * 0.22, 14 / w), plain(0xd9984a, { roughness: 0.8 }), { at: [0, t * 1.7, -l * 0.43] });
  return finish(k, t * 2.1);
}

function cloud({ length, width }) {
  const k = kit('RideCloud'), w = width * 2.6, l = length * 1.45, up = w * 0.24;
  const puffy = cloth(0xffffff, { roughness: 1, sheenColor: new THREE.Color(0xcfe8ff), emissive: 0x9fb8d8, emissiveIntensity: 0.25 });
  const lumps = [[0, 0, 0, 0.5], [0.34, -0.02, 0.2, 0.36], [-0.34, -0.02, 0.15, 0.38], [0.22, 0, -0.3, 0.4], [-0.25, -0.01, -0.28, 0.4], [0, 0.02, 0.42, 0.34], [0, -0.02, -0.5, 0.32], [0.42, -0.05, -0.08, 0.28], [-0.44, -0.05, -0.05, 0.28]];
  for (const [x, y, z, r] of lumps) k.add(fluff(ball(1, 22), 0.07, 4), puffy, { at: [x * w, up + y * w, z * l], scale: [r * w * 0.62, r * w * 0.34, r * l * 0.5] });
  let time = 0;
  return finish(k, up + w * 0.1, (delta) => { time += delta; k.group.position.y = Math.sin(time * 2) * w * 0.03; });
}

function ufo({ length, width }) {
  const k = kit('RideSaucer'), r = Math.max(width * 1.5, length * 0.72), up = r * 0.42;
  const disc = k.holder(k.group, [0, up, 0]);
  k.add(lathe(rounded([[0, -0.2], [0.45, -0.19], [0.85, -0.08], [1.0, 0], [0.85, 0.07], [0.5, 0.12], [0, 0.13]], 6).map(([x, y]) => [x * r, y * r]), 64), steel({ color: 0xb9c4d6 }), { parent: disc });
  k.add(new THREE.TorusGeometry(r * 0.93, r * 0.035, 10, 64).rotateX(Math.PI / 2), shiny(0x7b2ff7, { roughness: 0.25 }), { parent: disc });
  const lights = [];
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; lights.push(k.add(ball(r * 0.055, 12), glow([0x2ff3ff, 0xffe14d, 0xff3df2][i % 3], 1.3), { parent: disc, at: [Math.cos(a) * r * 0.8, r * 0.085, Math.sin(a) * r * 0.8], shadow: false })); }
  const beam = k.add(new THREE.CylinderGeometry(r * 0.25, r * 0.6, up, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0x9dfcff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), { at: [0, up / 2, 0], shadow: false });
  let time = 0;
  return finish(k, up + r * 0.13, (delta) => {
    time += delta; disc.rotation.y += delta * 1.6; disc.position.y = up + Math.sin(time * 2.6) * r * 0.03;
    lights.forEach((light, i) => { light.material.emissiveIntensity = 0.5 + 1.2 * (0.5 + 0.5 * Math.sin(time * 8 + i * 1.9)); });
    beam.material.opacity = 0.16 + 0.07 * Math.sin(time * 11);
  });
}

function bone({ length, width }) {
  const k = kit('RideBone'), w = width * 1.5, l = length * 1.2, r = w * 0.36;
  const ivory = plain(0xf7f1df, { roughness: 0.5 });
  k.add(new THREE.CapsuleGeometry(r, l * 0.8, 10, 24).rotateX(Math.PI / 2), ivory, { at: [0, r * 0.75, 0], scale: [1.5, 0.75, 1] });
  for (const z of [l * 0.5, -l * 0.5]) for (const x of [w * 0.34, -w * 0.34]) k.add(ball(r * 1.1, 22), ivory, { at: [x, r * 0.8, z], scale: [1, 0.78, 1] });
  return finish(k, r * 1.32);
}

function binLid({ length, width }) {
  const k = kit('RideBinLid'), r = Math.max(width * 1.5, length * 0.66);
  const lid = lathe(rounded([[0, 0.16], [0.3, 0.15], [0.7, 0.1], [0.94, 0.03], [1.0, 0.05], [0.98, 0.08], [0.9, 0.07]], 5).map(([x, y]) => [x * r, y * r]), 64);
  reshape(lid, (x, y, z) => { const a = Math.atan2(z, x), d = Math.hypot(x, z) / r; return [x, y + Math.sin(a * 16) * r * 0.012 * Math.sin(d * Math.PI), z]; });
  k.add(lid, steel({ side: THREE.DoubleSide, roughness: 0.4 }));
  k.add(new THREE.TorusGeometry(r * 0.14, r * 0.03, 8, 20, Math.PI), steel({ color: 0x8d949f }), { at: [0, r * 0.15, 0] });
  let spin = 0;
  return finish(k, r * 0.19, (delta, speed) => { spin += delta * speed * 0.4; k.group.rotation.y = spin; });
}

function leaf({ length, width }) {
  const k = kit('RideLeaf'), w = width * 2.3, l = length * 1.5;
  const veins = painted(128, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#e2572b'); g.addColorStop(0.55, '#f2a03d'); g.addColorStop(1, '#f7d154'); ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(120,50,10,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s); ctx.stroke(); ctx.lineWidth = 2;
    for (let i = 1; i < 7; i++) for (const side of [1, -1]) { ctx.beginPath(); ctx.moveTo(s / 2, i * s / 7.5 + 12); ctx.lineTo(s / 2 + side * s * 0.45, i * s / 7.5 - 12); ctx.stroke(); }
  }, { wrap: false });
  const blade = mapOver(slab([[0, l / 2], [w * 0.22, l * 0.3], [w / 2, l * 0.05], [w * 0.4, -l * 0.25], [w * 0.14, -l * 0.42], [0, -l * 0.46], [-w * 0.14, -l * 0.42], [-w * 0.4, -l * 0.25], [-w / 2, l * 0.05], [-w * 0.22, l * 0.3]], w * 0.03, { bevel: w * 0.01, smooth: true, curve: 20 }), w, l);
  reshape(blade, (x, y, z) => [x, y, z + (x * x) * 0.5 / w + Math.max(0, y - l * 0.2) ** 2 * 0.6 / l]);
  k.add(blade, plain(0xffffff, { map: veins, roughness: 0.6, side: THREE.DoubleSide }), { turn: [-Math.PI / 2, 0, Math.PI], at: [0, w * 0.04, 0] });
  k.add(new THREE.CylinderGeometry(w * 0.012, w * 0.02, l * 0.2, 8).rotateX(Math.PI / 2), plain(0x7a4a1c), { at: [0, w * 0.05, -l * 0.55] });
  return finish(k, w * 0.07);
}

// Berri's skis (hers alone, not in the Shop: src/config/dogs.js SKI_SKID): a pair, pink with white tips turned up
function skis({ length, width }) {
  const k = kit('RideSkis'), l = length * 1.5, w = Math.max(width * 0.36, 0.06), t = w * 0.22, apart = Math.max(width * 0.5, w * 1.3);
  const art = painted(128, (ctx, s) => { paint.fill(ctx, s, 0xff5fa2); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, s, s * 0.16); ctx.fillRect(s * 0.42, 0, s * 0.16, s); for (let i = 0; i < 4; i++) { ctx.fillStyle = '#d9142b'; ctx.beginPath(); ctx.arc(s / 2, s * (0.3 + i * 0.18), s * 0.06, 0, Math.PI * 2); ctx.fill(); } }, { wrap: false });
  const outline = [[0, l / 2], [w * 0.42, l * 0.44], [w / 2, l * 0.3], [w / 2, -l * 0.48], [0, -l / 2], [-w / 2, -l * 0.48], [-w / 2, l * 0.3], [-w * 0.42, l * 0.44]];
  for (const side of [1, -1]) {
    const ski = mapOver(slab(outline, t, { bevel: t * 0.35, smooth: true, curve: 16 }), w, l);
    reshape(ski, (x, y, z) => [x, y, z + Math.max(0, y - l * 0.3) ** 2 * 2.2 / l]);        // (its tip turns up)
    k.add(ski, shiny(0xffffff, { map: art, roughness: 0.2 }), { turn: [-Math.PI / 2, 0, Math.PI], at: [side * apart / 2, t * 0.9, 0] });
    k.add(slab([[-w * 0.4, -w * 0.5], [w * 0.4, -w * 0.5], [w * 0.4, w * 0.5], [-w * 0.4, w * 0.5]], t * 0.9, { bevel: t * 0.2 }).rotateX(-Math.PI / 2), plain(0x2a2d36, { roughness: 0.5 }), { at: [side * apart / 2, t * 1.9, 0] });
  }
  return finish(k, t * 2.4);
}

const skate = colour => ({ length, width, size }) => createSkateboard({ length, width, colour, size });

export const RIDES = {
  ride_skate: skate(0x21c36b),
  ride_surf: surf,
  ride_sled: sled,
  ride_carpet: carpet,
  ride_hover: hover,
  ride_pizza: pizza,
  ride_cloud: cloud,
  ride_ufo: ufo,
  ride_bone: bone,
  ride_lid: binLid,
  ride_leaf: leaf,
  skis,          // (Berri's own)
};
