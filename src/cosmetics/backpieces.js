import * as THREE from 'three';
import { kit, plain, cloth, flatCloth, shiny, gold, steel, painted, paint, lathe, rounded, ball, reshape, tube, slab } from './kit.js';

// What a dog carries on its back: the things you see most, because the race is watched from behind.  Each is built one
// unit across (the width of the dog's back at the shoulders, measured by cosmetics.js), standing on y = 0 (the top of the
// back at the shoulders) with +z towards the head and -z towards the tail.
//
//   BACKPIECES[id] = { build() -> a group (kit.js), size }      size: bigger or smaller than one back-width

// A sheet of cloth: w across by l long (running back along -z from the origin), cols by rows
function sheet(w, l, cols, rows, shape = () => 1) {
  const positions = [], uvs = [], index = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const u = i / cols - 0.5, v = j / rows;
    positions.push(u * w * shape(v), 0, -v * l); uvs.push(i / cols, 1 - v);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = j * (cols + 1) + i; index.push(p, p + 1, p + cols + 1, p + 1, p + cols + 2, p + cols + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

// ---------- Hero cape: red outside, gold inside, a paw on it; it lifts and ripples the faster the dog goes
export function cape(outer = 0xd3202d, lining = 0xffc531, emblem = 0xffc531) {
  return () => {
    const k = kit('Cape'), L = 3.3;
    const art = painted(256, (ctx, s) => { paint.fill(ctx, s, outer); paint.grain(ctx, s, 0.05, 3); paint.paw(ctx, s / 2, s * 0.42, s * 0.2, emblem); }, { wrap: false });
    const cloak = sheet(1.5, L, 16, 26, v => 0.62 + 0.5 * v);
    const still = Float32Array.from(cloak.getAttribute('position').array);
    k.add(cloak, flatCloth(0xffffff, { map: art, side: THREE.FrontSide }), { at: [0, 0.06, 0.28] });
    k.add(cloak, flatCloth(lining, { side: THREE.BackSide }), { at: [0, 0.06, 0.28] });
    k.add(tube([[-0.48, 0.06, 0.3], [-0.3, 0.12, 0.36], [0, 0.14, 0.38], [0.3, 0.12, 0.36], [0.48, 0.06, 0.3]], () => 0.07, { along: 20, round: 10 }), cloth(outer));
    for (const side of [1, -1]) k.add(ball(0.065, 16), gold(), { at: [side * 0.44, 0.08, 0.34] });
    const wave = (time, lift) => {
      const p = cloak.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = still[i * 3], z = still[i * 3 + 2], v = -z / L;
        // (hanging: it lies down the dog's back and off its rump; flying: straight out behind, rippling)
        const hang = -v * v * v * 1.5 * (1 - lift) - 0.1 * v, drape = -Math.pow(Math.abs(x), 1.5) * 1.1 * (1 - lift * 0.7) * Math.min(1, v * 3);
        p.setY(i, hang + drape + lift * 0.5 * v + Math.sin(time * 8 - v * 9 + x * 2) * 0.16 * v * (0.2 + lift));
        p.setX(i, x + Math.sin(time * 5 - v * 6) * 0.07 * v * lift);
      }
      p.needsUpdate = true; cloak.computeVertexNormals();
    };
    wave(0, 0);
    let lift = 0;
    k.animate((delta, speed, time) => { lift += (Math.min(1, speed / 13) - lift) * (1 - Math.exp(-4 * delta)); wave(time, lift); });
    return k.done();
  };
}

// ---------- Wings: a pair that beats, faster when the dog runs
function wings({ outline, colour, art, thick = 0.035, name, beat = 1, span = 1.2 }) {
  return () => {
    const k = kit(name);
    const map = art ? painted(256, art, { wrap: false }) : null;
    const material = flatCloth(map ? 0xffffff : colour, { map, side: THREE.DoubleSide });
    const shape = slab(outline, thick, { bevel: 0.012, smooth: true, curve: 20 });
    // (the picture is laid over the wing's own outline)
    const box = new THREE.Box3().setFromBufferAttribute(shape.getAttribute('position')), uv = shape.getAttribute('uv'), p = shape.getAttribute('position');
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - box.min.x) / (box.max.x - box.min.x), (p.getY(i) - box.min.y) / (box.max.y - box.min.y));
    const hinges = [];
    for (const side of [1, -1]) {
      const hinge = k.holder(k.group, [side * 0.16, 0.1, -0.3]);
      const wing = k.add(shape, material, { parent: hinge, scale: [side * span, span, 1], turn: [-0.35, 0, 0] });
      wing.rotation.order = 'YXZ';
      hinges.push([hinge, side]);
    }
    k.add(ball(0.16, 18), cloth(colour), { at: [0, 0.08, -0.3], scale: [1.3, 0.7, 1.4] });
    k.animate((delta, speed, time) => {
      const flap = Math.sin(time * (3.2 + Math.min(speed, 20) * 0.45) * beat);
      for (const [hinge, side] of hinges) { hinge.rotation.z = side * (0.5 + flap * (0.2 + Math.min(0.3, speed * 0.02))); hinge.rotation.y = -side * (0.5 - flap * 0.12); }
    });
    return k.done();
  };
}
// (a wing's outline, from its root at [0, 0] out to its tip: x out, y up)
const FEATHERED = [[0, 0], [0.12, 0.3], [0.4, 0.62], [0.78, 0.78], [1.08, 0.74], [1.2, 0.56], [1.05, 0.5], [1.12, 0.36], [0.94, 0.32], [0.98, 0.18], [0.8, 0.16], [0.82, 0.03], [0.62, 0.04], [0.6, -0.1], [0.42, -0.06], [0.36, -0.2], [0.2, -0.13], [0.1, -0.22]];
const BAT = [[0, 0], [0.1, 0.34], [0.36, 0.66], [0.72, 0.84], [1.18, 0.8], [1.0, 0.6], [1.12, 0.3], [0.86, 0.36], [0.82, 0.02], [0.6, 0.14], [0.5, -0.18], [0.32, 0.0], [0.16, -0.24]];
const BUTTERFLY = [[0, 0], [0.1, 0.4], [0.34, 0.82], [0.72, 0.98], [1.0, 0.82], [1.02, 0.5], [0.8, 0.22], [0.96, 0.02], [0.92, -0.3], [0.66, -0.52], [0.36, -0.46], [0.16, -0.24]];
const featherArt = (ctx, s) => {
  const g = ctx.createLinearGradient(0, s, s, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dfe9f7'); ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(120,140,170,0.5)'; ctx.lineWidth = 2.5;
  for (let i = 0; i < 13; i++) { ctx.beginPath(); ctx.moveTo(s * 0.05, s * 0.75); ctx.quadraticCurveTo(s * 0.5, s * (0.9 - i * 0.06), s * (0.5 + i * 0.045), s * (1.0 - i * 0.075)); ctx.stroke(); }
};
const batArt = (ctx, s) => {
  paint.fill(ctx, s, 0x3b1d5e); ctx.strokeStyle = '#1b0d2e'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const [x, y] of [[1.0, 0.2], [0.9, 0.62], [0.7, 0.9], [0.4, 1.0]]) { ctx.beginPath(); ctx.moveTo(s * 0.04, s * 0.8); ctx.quadraticCurveTo(s * 0.3, s * 0.3, s * x, s * y); ctx.stroke(); }
  paint.grain(ctx, s, 0.08, 4);
};
const butterflyArt = (ctx, s) => {
  const g = ctx.createRadialGradient(s * 0.1, s * 0.6, s * 0.05, s * 0.4, s * 0.5, s * 0.9); g.addColorStop(0, '#ffe066'); g.addColorStop(0.35, '#ff8a3d'); g.addColorStop(0.7, '#ff3d81'); g.addColorStop(1, '#7b2ff7'); ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#1a1030'; for (const [x, y, r] of [[0.62, 0.22, 0.09], [0.7, 0.66, 0.07], [0.42, 0.48, 0.05], [0.84, 0.4, 0.05]]) { ctx.beginPath(); ctx.arc(s * x, s * y, s * r, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#ffffff'; for (const [x, y, r] of [[0.62, 0.22, 0.04], [0.7, 0.66, 0.03]]) { ctx.beginPath(); ctx.arc(s * x, s * y, s * r, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = '#1a1030'; ctx.lineWidth = 9; ctx.strokeRect(0, 0, s, s);
};

// ---------- Shark fin: tall, grey, swept back
function sharkFin() {
  const k = kit('SharkFin');
  const skin = painted(128, (ctx, s) => { const g = ctx.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#5f7385'); g.addColorStop(0.75, '#8fa3b3'); g.addColorStop(1, '#c7d3dc'); ctx.fillStyle = g; ctx.fillRect(0, 0, s, s); paint.grain(ctx, s, 0.06, 5); }, { wrap: false });
  const fin = slab([[0.55, 0], [0.42, 0.42], [0.12, 0.92], [-0.28, 1.22], [-0.2, 0.9], [-0.3, 0.45], [-0.55, 0.1], [-0.6, 0]], 0.16, { bevel: 0.07, smooth: true, curve: 24 });
  const box = new THREE.Box3().setFromBufferAttribute(fin.getAttribute('position')), uv = fin.getAttribute('uv'), p = fin.getAttribute('position');
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5, 1 - (p.getY(i) - box.min.y) / (box.max.y - box.min.y));
  // (thin at its edge, thick at its root)
  reshape(fin, (x, y, z) => [x, y, z * (1 - 0.75 * Math.min(1, y / 1.2))]);
  k.add(fin, shiny(0xffffff, { map: skin, roughness: 0.4, clearcoat: 0.4 }), { turn: [0, -Math.PI / 2, 0], at: [0, -0.04, -0.1] });
  return k.done();
}

// ---------- Jetpack: two red tanks, straps, and flames that roar when the dog is going
function jetpack() {
  const k = kit('Jetpack');
  const red = shiny(0xd3202d, { roughness: 0.3 });
  const flames = [];
  for (const side of [1, -1]) {
    const tank = k.holder(k.group, [side * 0.26, 0.26, -0.1]);
    tank.rotation.x = Math.PI / 2 - 0.12;
    k.add(lathe(rounded([[0.0, 0.52], [0.12, 0.48], [0.2, 0.36], [0.21, -0.3], [0.17, -0.4], [0.13, -0.42]], 5), 32), red, { parent: tank });
    k.add(lathe([[0.1, -0.4], [0.16, -0.56], [0.14, -0.57], [0.08, -0.42]], 28), steel({ side: THREE.DoubleSide }), { parent: tank });
    k.add(new THREE.TorusGeometry(0.212, 0.022, 8, 32).rotateX(Math.PI / 2), steel(), { parent: tank, at: [0, 0.18, 0] });
    k.add(new THREE.TorusGeometry(0.212, 0.022, 8, 32).rotateX(Math.PI / 2), steel(), { parent: tank, at: [0, -0.2, 0] });
    const flame = k.add(lathe(rounded([[0.0, 0], [0.12, -0.12], [0.1, -0.4], [0, -0.85]], 5), 20), new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), { parent: tank, at: [0, -0.52, 0], shadow: false });
    const core = k.add(lathe(rounded([[0.0, 0], [0.06, -0.1], [0.05, -0.25], [0, -0.5]], 5), 16), new THREE.MeshBasicMaterial({ color: 0xfff6c2, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), { parent: tank, at: [0, -0.52, 0], shadow: false });
    flames.push(flame, core);
  }
  k.add(slab([[-0.3, -0.16], [0.3, -0.16], [0.3, 0.2], [-0.3, 0.2]], 0.1, { bevel: 0.03 }).rotateX(-Math.PI / 2), plain(0x2a2d36, { roughness: 0.5 }), { at: [0, 0.1, -0.08] });
  k.add(new THREE.TorusGeometry(0.56, 0.035, 8, 40), plain(0x1c1c22), { at: [0, -0.42, 0.1], scale: [1, 1.0, 1], turn: [0, 0, 0] });
  k.animate((delta, speed, time) => {
    const power = Math.min(1, 0.15 + speed / 16);
    flames.forEach((flame, i) => { flame.scale.set(0.7 + power * 0.4, power * (0.85 + 0.25 * Math.sin(time * 37 + i * 1.7)), 0.7 + power * 0.4); });
  });
  return k.done();
}

// ---------- Balloons: three on strings, bobbing behind
function balloons() {
  const k = kit('Balloons');
  const colours = [0xff3d5a, 0xffd23f, 0x2fb5ff];
  const bunch = k.holder(k.group, [0, 0.05, -0.1]);
  const each = [];
  colours.forEach((colour, i) => {
    const sway = k.holder(bunch);
    const lean = [(i - 1) * 0.42, 1.9 + (i === 1 ? 0.35 : 0), -0.25 - (i === 1 ? 0 : 0.1)];
    k.add(tube([[0, 0, 0], [lean[0] * 0.4, lean[1] * 0.5, lean[2] * 0.3], lean], () => 0.012, { along: 10, round: 5 }), plain(0xf4f4f4), { parent: sway, shadow: false });
    k.add(lathe(rounded([[0.0, -0.05], [0.05, 0.0], [0.26, 0.3], [0.36, 0.62], [0.3, 0.9], [0.14, 1.03], [0, 1.05]], 6), 36), shiny(colour, { roughness: 0.15, clearcoat: 1 }), { parent: sway, at: lean });
    k.add(new THREE.ConeGeometry(0.05, 0.08, 12), plain(colour), { parent: sway, at: [lean[0], lean[1] - 0.07, lean[2]] });
    each.push(sway);
  });
  k.animate((delta, speed, time) => {
    const drag = Math.min(0.9, speed * 0.045);
    each.forEach((sway, i) => { sway.rotation.x = -drag + Math.sin(time * 1.7 + i * 2) * 0.07; sway.rotation.z = Math.sin(time * 1.3 + i * 1.9) * 0.09; });
  });
  return k.done();
}

// ---------- Backpack: a little school bag with a bone sticking out of the top
function backpack() {
  const k = kit('Backpack');
  const canvas = cloth(0x2f6fdf, { roughness: 0.8 });
  k.add(reshape(ball(0.5, 32), (x, y, z) => [x * 0.92, Math.max(-0.2, y) * 0.95 + 0.2, z * 1.15]), canvas, { at: [0, 0.16, -0.1] });
  k.add(reshape(ball(0.5, 24), (x, y, z) => [x * 0.66, y * 0.5, z * 0.2]), cloth(0xffd23f, { roughness: 0.8 }), { at: [0, 0.3, -0.66] });
  k.add(new THREE.TorusGeometry(0.33, 0.012, 6, 32, Math.PI), plain(0xf4f4f4), { at: [0, 0.3, -0.69], turn: [0.2, 0, Math.PI], shadow: false });
  for (const side of [1, -1]) k.add(new THREE.TorusGeometry(0.5, 0.05, 8, 32).rotateY(Math.PI / 2), plain(0x1d3f8a, { roughness: 0.7 }), { at: [side * 0.3, -0.2, 0], scale: [0.5, 1, 1] });
  const bone = k.holder(k.group, [0.08, 0.62, -0.12]); bone.rotation.z = -0.3;
  k.add(new THREE.CapsuleGeometry(0.06, 0.42, 6, 14), plain(0xf7f1df, { roughness: 0.6 }), { parent: bone });
  for (const x of [-0.07, 0.07]) k.add(ball(0.09, 16), plain(0xf7f1df, { roughness: 0.6 }), { parent: bone, at: [x, 0.3, 0] });
  return k.done();
}

// ---------- Dino spikes: a row of plates down the back, biggest in the middle
function dinoSpikes() {
  const k = kit('DinoSpikes');
  const plate = slab([[-0.3, 0], [-0.22, 0.3], [0, 0.62], [0.22, 0.3], [0.3, 0]], 0.1, { bevel: 0.04, smooth: false });
  const green = plain(0x3fae49, { roughness: 0.55 }), tip = plain(0xffd23f, { roughness: 0.55 });
  [[0.5, 0.75], [0.0, 1.0], [-0.55, 1.15], [-1.1, 1.0], [-1.6, 0.8], [-2.0, 0.6]].forEach(([z, size], i) => {
    k.add(plate, i % 2 ? tip : green, { at: [0, -0.06 - Math.abs(z + 0.5) * 0.02, z], turn: [0, Math.PI / 2, 0], scale: size });
  });
  return k.done();
}

// ---------- Chequered flag on a pole, streaming
function flag() {
  const k = kit('Flag');
  k.add(new THREE.CylinderGeometry(0.03, 0.035, 2.3, 12), steel(), { at: [0, 1.1, -0.2] });
  k.add(ball(0.07, 14), gold(), { at: [0, 2.28, -0.2] });
  const checks = painted(128, (ctx, s) => { for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { ctx.fillStyle = (i + j) % 2 ? '#15151a' : '#fafafa'; ctx.fillRect(i * s / 6, j * s / 4, s / 6 + 1, s / 4 + 1); } }, { wrap: false });
  const banner = new THREE.PlaneGeometry(1.5, 0.95, 22, 8);
  banner.translate(0.75, 0, 0);
  const still = Float32Array.from(banner.getAttribute('position').array);
  k.add(banner, flatCloth(0xffffff, { map: checks, side: THREE.DoubleSide }), { at: [0, 1.72, -0.2], turn: [0, Math.PI / 2, 0] });
  k.animate((delta, speed, time) => {
    const p = banner.getAttribute('position'), blow = 0.3 + Math.min(1, speed / 14) * 0.7;
    for (let i = 0; i < p.count; i++) { const x = still[i * 3]; p.setZ(i, Math.sin(time * (6 + blow * 6) - x * 6) * 0.13 * x * blow); p.setY(i, still[i * 3 + 1] - x * x * 0.22 * (1 - blow)); }
    p.needsUpdate = true; banner.computeVertexNormals();
  });
  return k.done();
}

// ---------- Turtle shell: a domed green shell with its plates marked out
function shell() {
  const k = kit('TurtleShell');
  const plates = painted(256, (ctx, s) => {
    paint.fill(ctx, s, 0x4f9f3a); ctx.strokeStyle = '#2c6b22'; ctx.lineWidth = 9;
    const hex = (cx, cy, r) => { ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(cx + Math.cos(i * Math.PI / 3) * r, cy + Math.sin(i * Math.PI / 3) * r); ctx.closePath(); ctx.fillStyle = '#62b548'; ctx.fill(); ctx.stroke(); };
    for (let j = -1; j < 6; j++) for (let i = -1; i < 6; i++) hex(i * 66 + (j % 2 ? 33 : 0), j * 57, 30);
    paint.grain(ctx, s, 0.07, 2);
  }, { repeat: [2, 1] });
  k.add(new THREE.SphereGeometry(0.5, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), shiny(0xffffff, { map: plates, roughness: 0.4, clearcoat: 0.5 }), { scale: [1.5, 1.05, 2.5], at: [0, -0.12, -0.75] });
  k.add(new THREE.TorusGeometry(0.5, 0.06, 12, 64).rotateX(Math.PI / 2), plain(0xe8d9a0, { roughness: 0.6 }), { scale: [1.5, 1.4, 2.5], at: [0, -0.1, -0.75] });
  return k.done();
}

// ---------- Rocket: one big toy rocket strapped along the back, with a flame
function rocket() {
  const k = kit('Rocket');
  const body = k.holder(k.group, [0, 0.3, -0.4]); body.rotation.x = Math.PI / 2;
  const paintJob = painted(128, (ctx, s) => { paint.bands(ctx, s, [0xd3202d, 0xfafafa, 0xfafafa, 0xd3202d, 0xfafafa], [1.2, 1, 1, 0.5, 1.6]); }, { wrap: false });
  k.add(lathe(rounded([[0.0, 1.15], [0.1, 1.0], [0.24, 0.6], [0.27, 0.1], [0.25, -0.5], [0.2, -0.72]], 6), 40), shiny(0xffffff, { map: paintJob, roughness: 0.25 }), { parent: body });
  k.add(new THREE.TorusGeometry(0.1, 0.03, 10, 24), steel(), { parent: body, at: [0, 0.5, 0.25], turn: [0, 0, 0] });
  k.add(new THREE.CircleGeometry(0.09, 24), shiny(0x7dd3fc, { roughness: 0.1, emissive: 0x2a6f9a, emissiveIntensity: 0.6 }), { parent: body, at: [0, 0.5, 0.262], shadow: false });
  const fin = slab([[0, 0], [0.34, -0.3], [0.34, -0.5], [0, -0.36]], 0.04, { bevel: 0.012 });
  for (let i = 0; i < 3; i++) { const h = k.holder(body, [0, -0.3, 0]); h.rotation.y = i * Math.PI * 2 / 3 + Math.PI / 2; k.add(fin, shiny(0xd3202d, { roughness: 0.3 }), { parent: h, at: [0.22, 0, 0] }); }
  const flame = k.add(lathe(rounded([[0.0, 0], [0.17, -0.15], [0.13, -0.5], [0, -1.1]], 5), 20), new THREE.MeshBasicMaterial({ color: 0xff9a1f, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), { parent: body, at: [0, -0.72, 0], shadow: false });
  k.add(new THREE.TorusGeometry(0.5, 0.035, 8, 40), plain(0x1c1c22), { at: [0, -0.36, -0.2] });
  k.animate((delta, speed, time) => { const power = Math.min(1, 0.12 + speed / 16); flame.scale.set(0.6 + power * 0.5, power * (0.85 + 0.25 * Math.sin(time * 41)), 0.6 + power * 0.5); });
  return k.done();
}

// ---------- Fairy-light antlers... no: a surfboard strapped across the back
function surfboard() {
  const k = kit('Surfboard');
  const art = painted(128, (ctx, s) => { paint.fill(ctx, s, 0xfdf6e3); ctx.fillStyle = '#17b8a6'; ctx.fillRect(s * 0.38, 0, s * 0.24, s); ctx.fillStyle = '#ff7a3d'; ctx.fillRect(s * 0.46, 0, s * 0.08, s); }, { wrap: false });
  const board = slab([[0, 1.5], [0.26, 1.05], [0.36, 0.3], [0.33, -0.7], [0.2, -1.3], [0, -1.42], [-0.2, -1.3], [-0.33, -0.7], [-0.36, 0.3], [-0.26, 1.05]], 0.09, { bevel: 0.04, smooth: true, curve: 24 });
  const uv = board.getAttribute('uv'), p = board.getAttribute('position');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.72 + 0.5, (p.getY(i) + 1.42) / 2.92);
  k.add(board, shiny(0xffffff, { map: art, roughness: 0.2 }), { at: [0, 0.32, -0.5], turn: [-Math.PI / 2 + 0.1, 0, 0.5] });
  k.add(slab([[0, 0], [0.26, 0], [0.34, -0.3], [0.2, -0.24]], 0.03, { bevel: 0.01 }), shiny(0x17b8a6), { at: [0.52, 0.5, -1.45], turn: [0.1, Math.PI / 2 + 0.5, Math.PI] });
  k.add(new THREE.TorusGeometry(0.52, 0.035, 8, 40), plain(0x1c1c22), { at: [0, -0.4, -0.3] });
  return k.done();
}

export const BACKPIECES = {
  back_cape: { build: cape(), size: 1 },
  back_cape_royal: { build: cape(0x4b1f8f, 0xf2f2f2, 0xffc531), size: 1 },
  back_wings_angel: { build: wings({ outline: FEATHERED, colour: 0xffffff, art: featherArt, name: 'AngelWings' }), size: 1 },
  back_wings_bat: { build: wings({ outline: BAT, colour: 0x3b1d5e, art: batArt, name: 'BatWings', beat: 1.3 }), size: 1 },
  back_wings_butterfly: { build: wings({ outline: BUTTERFLY, colour: 0xff8a3d, art: butterflyArt, name: 'ButterflyWings', beat: 0.8, span: 1.3 }), size: 1 },
  back_fin: { build: sharkFin, size: 1 },
  back_jetpack: { build: jetpack, size: 1 },
  back_rocket: { build: rocket, size: 1 },
  back_balloons: { build: balloons, size: 1 },
  back_backpack: { build: backpack, size: 1 },
  back_dino: { build: dinoSpikes, size: 1 },
  back_flag: { build: flag, size: 1 },
  back_shell: { build: shell, size: 1 },
  back_surfboard: { build: surfboard, size: 1 },
};
