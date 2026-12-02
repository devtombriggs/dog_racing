import * as THREE from 'three';
import { kit, plain, cloth, flatCloth, gold, steel, painted, paint, lathe, ball, reshape, fluff, tube, flower } from './kit.js';

// What goes round a dog's neck.  Each is built round a ring of radius 1 (the dog's neck, measured by cosmetics.js): the
// neck runs along y (towards the head), +z is the throat side (down and to the front: where a tag or a bow hangs) and
// -z the back of the neck.
//
//   NECKWEAR[id] = { build() -> a group (kit.js), snug }      snug: how much bigger than the neck its ring is (1.06: close)

const band = (inner, tall, thick = 0.09) => lathe([[inner, -tall / 2], [inner + thick * 0.6, -tall / 2 - 0.01], [inner + thick, -tall / 2 + 0.03], [inner + thick, tall / 2 - 0.03], [inner + thick * 0.6, tall / 2 + 0.01], [inner, tall / 2]], 64);

// ---------- Spiked collar: black leather, steel studs and spikes, a buckle
function spiked() {
  const k = kit('SpikedCollar');
  k.add(band(1.0, 0.42), plain(0x1d1d22, { roughness: 0.5 }));
  const spike = k.own(new THREE.ConeGeometry(0.085, 0.3, 16)), metal = k.own(steel());
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + 0.26, m = new THREE.Mesh(spike, metal);
    m.position.set(Math.sin(a) * 1.22, 0, Math.cos(a) * 1.22); m.rotation.set(Math.PI / 2, 0, 0); m.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), a); m.castShadow = true;
    k.group.add(m);
  }
  k.add(new THREE.TorusGeometry(0.16, 0.035, 8, 4).rotateZ(Math.PI / 4), steel(), { at: [0, 0, 1.1], scale: [1.2, 1.4, 0.5] });
  return k.done();
}

// ---------- Bell collar: a red collar with a round gold bell that swings
function bell() {
  const k = kit('BellCollar');
  k.add(band(1.0, 0.34), cloth(0xd3202d, { roughness: 0.6 }));
  k.add(new THREE.TorusGeometry(1.05, 0.03, 8, 64).rotateX(Math.PI / 2), gold(), { at: [0, 0.12, 0] });
  k.add(new THREE.TorusGeometry(1.05, 0.03, 8, 64).rotateX(Math.PI / 2), gold(), { at: [0, -0.12, 0] });
  const swing = k.holder(k.group, [0, -0.15, 1.08]);
  k.add(new THREE.TorusGeometry(0.07, 0.022, 8, 20), gold(), { parent: swing, at: [0, -0.05, 0], turn: [0, Math.PI / 2, 0] });
  k.add(ball(0.24, 28), gold(), { parent: swing, at: [0, -0.34, 0] });
  k.add(new THREE.TorusGeometry(0.242, 0.02, 8, 36).rotateX(Math.PI / 2), gold({ color: 0xe0a51e }), { parent: swing, at: [0, -0.34, 0] });
  k.add(new THREE.BoxGeometry(0.05, 0.2, 0.3), plain(0x2a1a00), { parent: swing, at: [0, -0.5, 0.0], shadow: false });
  k.animate((delta, speed, time) => { swing.rotation.x = Math.sin(time * (5 + speed * 0.25)) * Math.min(0.5, 0.06 + speed * 0.02); });
  return k.done();
}

// ---------- Bandana: a red neckerchief with white spots, the point hanging at the chest, knotted behind
function bandana(colour0 = 0xd62828, spots0 = 0xffffff) {
  return (colour = colour0, spots = spots0) => {
    const k = kit('Bandana');
    const print = painted(256, (ctx, s) => { paint.fill(ctx, s, colour); paint.dots(ctx, s, spots, { count: 7, radius: 0.035 }); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 7; ctx.strokeRect(6, 6, s - 12, s - 12); paint.grain(ctx, s, 0.06, 8); }, { repeat: [1, 1] });
    const fabric = flatCloth(0xffffff, { map: print, side: THREE.DoubleSide });
    // the rolled top edge, right round
    k.add(new THREE.TorusGeometry(1.07, 0.11, 14, 72).rotateX(Math.PI / 2), cloth(colour, { roughness: 0.85 }), { at: [0, 0.08, 0], scale: [1, 1.25, 1] });
    // the cloth: wrapped half-way round the neck, hanging to a point at the throat, lying on the chest
    const W = 40, H = 14, positions = [], uvs = [], index = [];
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      const u = i / W * 2 - 1, v = j / H, a = u * 1.75, drop = (1 - Math.abs(u)) * 1.75 * v;
      const r = 1.09 + 0.16 * v * (1 - Math.abs(u)) + 0.02 * Math.sin(a * 9) * v;
      positions.push(Math.sin(a) * r, 0.05 - drop, Math.cos(a) * r + 0.1 * drop * (1 - Math.abs(u)));
      uvs.push(0.5 + u * 0.5 * (1 - v * 0.0), 1 - v * (1 - Math.abs(u)));
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = j * (W + 1) + i; index.push(p, p + W + 1, p + 1, p + 1, p + W + 1, p + W + 2); }
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); sheet.setIndex(index); sheet.computeVertexNormals();
    k.add(sheet, fabric);
    // the knot at the back of the neck, and its two ends
    k.add(ball(0.17, 18), cloth(colour), { at: [0, 0.08, -1.14], scale: [1.2, 0.9, 0.8] });
    for (const side of [1, -1]) k.add(reshape(ball(0.5, 14), (x, y, z) => [x * 0.5, y * 0.05, z * 0.2]), fabric, { at: [side * 0.24, 0.14, -1.22], turn: [0.5, side * 0.5, side * 0.5] });
    return k.done();
  };
}

// ---------- Bow tie: a crisp collar and a big bow at the throat
function bowTie(colour = 0x111318, spots = null) {
  return () => {
    const k = kit('BowTie');
    k.add(band(1.0, 0.3, 0.06), cloth(0xfbfbf8, { roughness: 0.7 }));
    const print = spots == null ? null : painted(128, (ctx, s) => { paint.fill(ctx, s, colour); paint.dots(ctx, s, spots, { count: 5, radius: 0.05 }); });
    const silk = cloth(print ? 0xffffff : colour, { map: print, roughness: 0.45, sheenRoughness: 0.3 });
    const wing = side => reshape(ball(0.5, 26), (x, y, z) => { const out = (x + 0.5); return [side * out * 0.62, y * (0.18 + 0.62 * out) * 1.0, z * (0.1 + 0.2 * out) + 0.05 * Math.sin(y * 9) * out]; });
    const bow = k.holder(k.group, [0, -0.02, 1.13]);
    for (const side of [1, -1]) k.add(wing(side), silk, { parent: bow });
    k.add(ball(0.13, 18), silk, { parent: bow, scale: [1, 1.15, 0.9] });
    return k.done();
  };
}

// ---------- Medal: a striped ribbon and a gold medal with a paw on it, swinging at the chest
function medal() {
  const k = kit('Medal');
  const stripes = painted(64, (ctx, s) => paint.gores(ctx, s, [0x1f4fd8, 0x1f4fd8, 0xffffff, 0xd62828, 0xd62828]), { wrap: false });
  const ribbon = flatCloth(0xffffff, { map: stripes, side: THREE.DoubleSide });
  k.add(band(1.0, 0.26, 0.05), ribbon);
  const swing = k.holder(k.group, [0, -0.1, 1.06]);
  for (const side of [1, -1]) k.add(new THREE.PlaneGeometry(0.2, 0.75), ribbon, { parent: swing, at: [side * 0.13, -0.33, 0], turn: [0, 0, side * 0.34] });
  const face = painted(128, (ctx, s) => { paint.fill(ctx, s, 0xffc531); ctx.strokeStyle = '#b97d10'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2); ctx.stroke(); paint.paw(ctx, s / 2, s / 2 + 2, s * 0.24, 0xb97d10); }, { wrap: false });
  k.add(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 40).rotateX(Math.PI / 2), gold(), { parent: swing, at: [0, -0.86, 0.02] });
  k.add(new THREE.CircleGeometry(0.31, 40), gold({ map: face, color: 0xffffff }), { parent: swing, at: [0, -0.86, 0.052], shadow: false });
  k.animate((delta, speed, time) => { swing.rotation.z = Math.sin(time * (4 + speed * 0.2)) * Math.min(0.35, 0.03 + speed * 0.012); });
  return k.done();
}

// ---------- Scarf: thick striped wool wound round the neck, one end hanging, one end streaming out behind
function scarf() {
  const k = kit('Scarf');
  const knit = painted(128, (ctx, s) => {
    paint.bands(ctx, s, [0xe5233a, 0xfbfaf5, 0x1f8f4f, 0xfbfaf5]);
    ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 2; for (let x = 0; x < s; x += 6) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke(); }
    paint.grain(ctx, s, 0.1, 6);
  }, { repeat: [1, 6] });
  const wool = cloth(0xffffff, { map: knit, roughness: 1 });
  const wound = [];
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; wound.push([Math.sin(a) * 1.16, 0.06 * Math.sin(a * 2), Math.cos(a) * 1.16]); }
  k.add(tube(wound, () => 0.24, { along: 80, round: 16, flat: 1.25, capped: false }), wool);
  // the end that hangs down the chest
  k.add(tube([[0.3, 0.0, 1.14], [0.36, -0.5, 1.24], [0.34, -1.1, 1.2]], () => 0.2, { along: 12, round: 14, flat: 0.3 }), wool);
  // the end that flies out behind: it lifts with speed and flutters
  const tail = k.holder(k.group, [-0.5, 0.1, -1.05]);
  const flying = tube([[0, 0, 0], [-0.1, 0.05, -0.6], [-0.05, 0, -1.3], [0, -0.05, -1.9]], () => 0.2, { along: 20, round: 14, flat: 0.3 });
  const still = Float32Array.from(flying.getAttribute('position').array);
  k.add(flying, wool, { parent: tail });
  k.animate((delta, speed, time) => {
    const p = flying.getAttribute('position'), lift = Math.min(1, speed / 14);
    for (let i = 0; i < p.count; i++) {
      const z = still[i * 3 + 2], along = Math.min(1, -z / 1.9);
      p.setY(i, still[i * 3 + 1] - along * along * 1.5 * (1 - lift) + Math.sin(time * 9 + along * 6) * 0.12 * along * (0.25 + lift));
      p.setX(i, still[i * 3] + Math.sin(time * 6 + along * 4) * 0.08 * along * lift);
    }
    p.needsUpdate = true; flying.computeVertexNormals();
  });
  return k.done();
}

// ---------- Lei: a garland of bright flowers
function lei() {
  const k = kit('Lei');
  const colours = [0xff5d8f, 0xffb347, 0xfff06a, 0xff7eb6, 0xc084fc, 0xffffff];
  k.add(new THREE.TorusGeometry(1.12, 0.05, 8, 48).rotateX(Math.PI / 2), plain(0x3f8f3a));
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2, wob = (i % 2 ? 0.1 : -0.06);
    flower(k, { petal: colours[i % colours.length], middle: 0xffe066, petals: 5, at: [Math.sin(a) * 1.2, wob, Math.cos(a) * 1.2], turn: [Math.PI / 2 * Math.cos(a) * 0.9, 0, -Math.PI / 2 * Math.sin(a) * 0.9], scale: 0.5 });
  }
  return k.done();
}

// ---------- Bling: a fat gold chain with a big gold bone on it
function bling() {
  const k = kit('Bling');
  const link = k.own(new THREE.TorusGeometry(0.13, 0.045, 10, 20)), metal = k.own(gold());
  const N = 26;
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, sag = Math.max(0, Math.cos(a)) ** 2 * 0.55, m = new THREE.Mesh(link, metal);
    m.position.set(Math.sin(a) * 1.16, -sag, Math.cos(a) * (1.16 + sag * 0.15));
    m.rotation.set(Math.PI / 2, 0, 0); m.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), a + Math.PI / 2); if (i % 2) m.rotateX(Math.PI / 2);
    m.castShadow = true; k.group.add(m);
  }
  // the bone: two knuckles at each end of a shaft
  const swing = k.holder(k.group, [0, -0.62, 1.3]);
  k.add(new THREE.CapsuleGeometry(0.1, 0.5, 8, 16).rotateZ(Math.PI / 2), gold(), { parent: swing, at: [0, -0.22, 0] });
  for (const x of [-0.3, 0.3]) for (const y of [-0.13, -0.31]) k.add(ball(0.13, 18), gold(), { parent: swing, at: [x, y, 0] });
  k.animate((delta, speed, time) => { swing.rotation.z = Math.sin(time * (4 + speed * 0.2)) * Math.min(0.3, 0.03 + speed * 0.012); });
  return k.done();
}

// ---------- Ruff: a pleated white Elizabethan ruff
function ruff() {
  const k = kit('Ruff');
  const pleats = lathe([[1.0, 0], [1.75, 0]], 144);
  reshape(pleats, (x, y, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z), out = (r - 1) / 0.75; return [x, Math.sin(a * 24) * 0.2 * (0.25 + out), z]; });
  k.add(pleats, cloth(0xfdfdfb, { side: THREE.DoubleSide, roughness: 0.8 }));
  k.add(band(0.99, 0.2, 0.05), cloth(0xfdfdfb));
  return k.done();
}

// ---------- Fluffy mane: a lion's mane all the way round
function mane() {
  const k = kit('Mane');
  k.add(fluff(new THREE.TorusGeometry(1.2, 0.62, 24, 72).rotateX(Math.PI / 2), 0.16, 5), cloth(0xc9792a, { roughness: 1, sheenColor: new THREE.Color(0xffd28a) }), { scale: [1, 0.8, 1] });
  k.add(fluff(new THREE.TorusGeometry(1.1, 0.42, 20, 64).rotateX(Math.PI / 2), 0.12, 7), cloth(0x8a4b17, { roughness: 1 }), { at: [0, 0.3, 0] });
  return k.done();
}

export const NECKWEAR = {
  neck_bandana: { build: bandana(0xd62828, 0xffffff), snug: 1.0 },
  neck_bandana_blue: { build: bandana(0x1f4fd8, 0xffd23f), snug: 1.0 },
  neck_bowtie: { build: bowTie(0x111318), snug: 1.0 },
  neck_bowtie_spots: { build: bowTie(0xd62828, 0xffffff), snug: 1.0 },
  neck_spiked: { build: spiked, snug: 1.0 },
  neck_bell: { build: bell, snug: 1.0 },
  neck_medal: { build: medal, snug: 1.0 },
  neck_scarf: { build: scarf, snug: 1.0 },
  neck_lei: { build: lei, snug: 1.0 },
  neck_bling: { build: bling, snug: 1.0 },
  neck_ruff: { build: ruff, snug: 1.0 },
  neck_mane: { build: mane, snug: 1.0 },
};
