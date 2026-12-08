// What the specials of the four dogs of 2026-12-08 look like (the rules are shared/specials.js; the server decides who is
// hit): Leo's golden lion, Grim's spectral run and his scythe, the spirits that run with Aztec, the smoke of Sarge's dash.
// (Aztec's spears and Sarge's grenades fly as Berri's berries and Blackbeard's cannonballs do: newDogs.js createVolleys.)
import * as THREE from 'three';
import { pool, dotMaterial } from '../game/dogs/driftEffects.js';

const ghostly = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const rnd = k => (Math.random() - 0.5) * 2 * k;

// ---------- Leo's Lion's Pride (Tom, 2026-12-08: "should transform into a golden lion like the photo"): a lion of golden fire
// round him and ahead of him, three times his size: a roaring head in a blazing mane, shoulders and a back streaming away
// behind, forepaws that strike out as he runs.  Golden embers pour off it, and it lights the road.
//   const lion = createLionSpirit({ scene, group, size });   lion.setActive(true | false);   each frame: lion.update(delta);   lion.dispose();
export function createLionSpirit({ scene, group, size = 1 }) {
  const lion = new THREE.Group(); lion.name = 'LionSpirit'; lion.visible = false;
  const gold = ghostly(0xffb21a, 0.3), bright = ghostly(0xffe08a, 0.36), deep = ghostly(0xff7a00, 0.2), dark = new THREE.MeshBasicMaterial({ color: 0x3a1500, transparent: true, opacity: 0.75, depthWrite: false });
  const owned = [gold, bright, deep, dark];
  const add = (geometry, material, at, parent = lion, turn = null, scale = null) => {
    const m = new THREE.Mesh(geometry, material); m.position.set(...at); if (turn) m.rotation.set(...turn); if (scale) m.scale.set(...scale);
    m.frustumCulled = false; m.renderOrder = 4; parent.add(m); owned.push(geometry); return m;
  };
  // the head: skull, brow, muzzle, nose, eyes like coals, ears
  const head = new THREE.Group(); head.position.set(0, 2.1, 2.3); lion.add(head);
  add(new THREE.SphereGeometry(0.95, 20, 14), gold, [0, 0, 0], head, null, [1, 0.95, 1.05]);
  add(new THREE.SphereGeometry(0.5, 16, 10), bright, [0, 0.34, 0.72], head, null, [1.5, 0.5, 0.8]);
  add(new THREE.SphereGeometry(0.52, 16, 10), gold, [0, -0.1, 0.95], head, null, [0.95, 0.62, 1.0]);
  add(new THREE.SphereGeometry(0.2, 10, 8), dark, [0, 0.02, 1.45], head, null, [1.3, 0.8, 0.7]);
  for (const side of [1, -1]) {
    add(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), [side * 0.36, 0.22, 0.86], head, [0, 0, side * 0.4], [1.4, 0.6, 0.6]);
    add(new THREE.ConeGeometry(0.26, 0.4, 8), gold, [side * 0.68, 0.82, -0.1], head, [0, 0, -side * 0.5]);
    add(new THREE.SphereGeometry(0.3, 10, 8), bright, [side * 0.3, -0.16, 1.2], head, null, [1, 0.8, 0.9]);
  }
  // the jaw, which opens in a roar; fangs above and below
  const jaw = new THREE.Group(); jaw.position.set(0, -0.36, 0.5); head.add(jaw);
  add(new THREE.SphereGeometry(0.45, 14, 10), gold, [0, -0.12, 0.45], jaw, null, [0.95, 0.42, 1.1]);
  add(new THREE.SphereGeometry(0.36, 12, 8), dark, [0, 0.04, 0.42], jaw, null, [0.85, 0.3, 1.0]);
  const fang = new THREE.ConeGeometry(0.075, 0.42, 6); owned.push(fang);
  for (const side of [1, -1]) {
    const up = new THREE.Mesh(fang, bright); up.position.set(side * 0.27, -0.36, 1.28); up.rotation.x = Math.PI; head.add(up);
    const down = new THREE.Mesh(fang, bright); down.position.set(side * 0.22, 0.1, 0.82); down.scale.setScalar(0.8); jaw.add(down);
  }
  // the mane: three rings of flames swept back from his face, each flame its own flicker
  const flame = new THREE.ConeGeometry(0.34, 1.5, 6).translate(0, 0.75, 0); owned.push(flame);
  const flames = [];
  [[16, 1.0, 1.25, gold, 0.0], [13, 1.25, 1.5, deep, -0.45], [10, 0.75, 1.0, bright, 0.3]].forEach(([count, out, long, material, back], ring) => {
    for (let i = 0; i < count; i++) {
      const a = (i + ring * 0.5) / count * Math.PI * 2;
      if (ring === 2 && Math.sin(a) < -0.3) continue;                       // (not across his mouth)
      const m = new THREE.Mesh(flame, material); m.frustumCulled = false; m.renderOrder = 4;
      m.position.set(Math.cos(a) * out * 0.8, Math.sin(a) * out * 0.8 + 0.1, back - 0.1);
      m.rotation.set(-1.0 - ring * 0.15, 0, a - Math.PI / 2, 'ZXY');
      head.add(m); flames.push({ m, long, k: Math.random() * 6 });
    }
  });
  // the body: shoulders, a back streaming away, a tail of fire
  add(new THREE.SphereGeometry(1.0, 16, 12), deep, [0, 1.55, 0.6], lion, null, [1.15, 1.1, 1.5]);
  add(new THREE.SphereGeometry(0.85, 16, 12), deep, [0, 1.4, -1.1], lion, null, [0.85, 0.8, 1.7]);
  const tail = add(new THREE.ConeGeometry(0.14, 2.2, 8).translate(0, 1.1, 0), gold, [0, 1.6, -2.4], lion, [-0.75, 0, 0]);     // (up and back, like a flame: not at the camera)
  add(new THREE.ConeGeometry(0.22, 0.7, 6), deep, [0, 2.3, 0], tail);
  // forepaws, striking out in turn
  const paws = [1, -1].map((side) => {
    const leg = new THREE.Group(); leg.position.set(side * 0.7, 1.5, 1.2); lion.add(leg);
    add(new THREE.CylinderGeometry(0.22, 0.17, 1.3, 8).translate(0, -0.65, 0), gold, [0, 0, 0], leg);
    add(new THREE.SphereGeometry(0.3, 10, 8), bright, [0, -1.35, 0.12], leg, null, [1, 0.6, 1.3]);
    return leg;
  });
  const lamp = new THREE.PointLight(0xffa520, 0, 16, 1.5); lamp.position.set(0, 1.6, 0.6); lion.add(lamp);
  group.add(lion);
  const embers = pool(scene, 220, dotMaterial({ size: 0.3, glow: true, grow: -0.4, opacity: 1 }), { gravity: -1.5, drag: 1.2 });
  const at = new THREE.Vector3(), speed = new THREE.Vector3();
  let on = false, shown = 0, time = 0, owed = 0;
  return {
    setActive(active) { on = active; },
    update(delta) {
      time += delta;
      shown += ((on ? 1 : 0) - shown) * (1 - Math.exp(-(on ? 7 : 4) * delta));
      lion.visible = shown > 0.02;
      if (lion.visible) {
        lion.scale.setScalar(size * 0.45 * (0.4 + 0.6 * shown));
        gold.opacity = 0.3 * shown; bright.opacity = 0.36 * shown; deep.opacity = 0.2 * shown; dark.opacity = 0.75 * shown;
        lamp.intensity = (9 + 3 * Math.sin(time * 11)) * shown;
        const roar = time < 1.2 || Math.sin(time * 1.4) > 0.55 ? 1 : 0.35;                // (a great roar as it comes, and again now and then)
        jaw.rotation.x += ((0.55 * roar) - jaw.rotation.x) * (1 - Math.exp(-9 * delta));
        head.position.y = 2.1 + Math.sin(time * 9) * 0.12; head.rotation.x = Math.sin(time * 9 + 1) * 0.07;
        for (const f of flames) f.m.scale.set(1, f.long * (0.8 + 0.35 * Math.sin(time * 13 + f.k)), 1);
        paws[0].rotation.x = -0.9 * Math.sin(time * 9); paws[1].rotation.x = 0.9 * Math.sin(time * 9);
        tail.rotation.z = Math.sin(time * 5) * 0.4;
        if (on) {
          const yaw = group.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
          for (owed += delta * 90; owed >= 1; owed--) {
            const along = rnd(0.9) * size, high = 0.2 + Math.random() * 0.9;
            at.set(group.position.x + fx * along + rnd(0.35) * size, group.position.y + high * size, group.position.z + fz * along + rnd(0.35) * size);
            speed.set(-fx * 5 + rnd(1.2), 0.6 + Math.random() * 1.8, -fz * 5 + rnd(1.2));
            embers.emit(at, speed, 0.5 + Math.random() * 0.5, Math.random() < 0.3 ? 0xfff1b0 : Math.random() < 0.5 ? 0xffb21a : 0xff7a00);
          }
        }
      }
      embers.update(delta);
    },
    dispose() { lion.removeFromParent(); embers.dispose(); lamp.dispose(); for (const each of owned) each.dispose(); },
  };
}

// ---------- A trail that streams off a dog while its special lasts: Grim's purple ghost-fire, the dust and smoke of Sarge's dash
//   const trail = createTrail({ scene, look: 'spectre' | 'dash' });   trail.setActive(bool);   each frame: trail.update(delta, group);   trail.dispose();
const TRAILS = {
  spectre: { colours: [0x8a2be2, 0xb46bff, 0x4b0f9a, 0xe0b3ff], glow: true, rate: 110, size: 0.5, rise: [0.4, 2.4], life: 0.7, gravity: -2.2, lamp: 0x8a2be2 },
  dash: { colours: [0x8a8468, 0x6b6a55, 0xb7ad8a], glow: false, rate: 60, size: 0.9, rise: [0.2, 0.9], life: 0.8, gravity: -0.6, lamp: null },
};
export function createTrail({ scene, look = 'spectre' }) {
  const L = TRAILS[look] ?? TRAILS.spectre;
  const dots = pool(scene, 240, dotMaterial({ size: L.size, glow: L.glow, grow: L.glow ? -0.5 : 2.2, opacity: L.glow ? 1 : 0.4 }), { gravity: L.gravity, drag: 1.6 });
  const lamp = L.lamp ? new THREE.PointLight(L.lamp, 0, 12, 1.6) : null;
  if (lamp) scene.add(lamp);
  const at = new THREE.Vector3(), speed = new THREE.Vector3();
  let on = false, owed = 0, time = 0;
  return {
    setActive(active) { on = active; },
    update(delta, group) {
      time += delta;
      if (lamp) { lamp.intensity += ((on ? 10 + 3 * Math.sin(time * 9) : 0) - lamp.intensity) * (1 - Math.exp(-6 * delta)); if (group) lamp.position.set(group.position.x, group.position.y + 1.2, group.position.z); }
      if (on && group) {
        const yaw = group.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
        for (owed += delta * L.rate; owed >= 1; owed--) {
          at.set(group.position.x - fx * (0.2 + Math.random() * 1.2) + rnd(0.6), group.position.y + L.rise[0] + Math.random() * (L.rise[1] - L.rise[0]), group.position.z - fz * (0.2 + Math.random() * 1.2) + rnd(0.6));
          speed.set(-fx * 3.5 + rnd(0.8), 0.3 + Math.random() * 1.2, -fz * 3.5 + rnd(0.8));
          dots.emit(at, speed, L.life * (0.6 + Math.random() * 0.8), L.colours[Math.floor(Math.random() * L.colours.length)]);
        }
      }
      dots.update(delta);
    },
    dispose() { dots.dispose(); if (lamp) { scene.remove(lamp); lamp.dispose(); } },
  };
}

// ---------- Grim's scythe (Tom, 2026-12-08: "kill the closest dog to him, sending him to the back of the race"): a great scythe
// of purple light rises over the dog and sweeps down through it; where the dog goes from, and where it is put down, a
// burst of black smoke, purple fire and a few small skulls that float up and fade
//   const reaper = createReaper({ scene });   reaper.strike(object);   reaper.burst([x, y, z]);   each frame: reaper.update(delta);   reaper.dispose();
export function createReaper({ scene }) {
  const smoke = pool(scene, 180, dotMaterial({ size: 1.2, glow: false, grow: 1.8, opacity: 0.7 }), { gravity: -1.2, drag: 1.6 });
  const fire = pool(scene, 200, dotMaterial({ size: 0.4, glow: true, grow: -0.5, opacity: 1 }), { gravity: -2.5, drag: 1.2 });
  const blade = ghostly(0xb46bff, 0.9), haft = new THREE.MeshStandardMaterial({ color: 0x1a1220, roughness: 0.6, emissive: 0x3a1070, emissiveIntensity: 0.8 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.6, emissive: 0x6a2ad0, emissiveIntensity: 0.5, transparent: true });
  // the scythe: a long haft, a blade that curves to a point (a slice of a flat ring)
  const scythe = new THREE.Group(); scythe.visible = false; scene.add(scythe);
  const haftGeometry = new THREE.CylinderGeometry(0.07, 0.09, 5.2, 8).translate(0, 2.6, 0);
  const bladeGeometry = new THREE.RingGeometry(1.5, 2.6, 28, 1, 0.15, 1.7);
  const p = bladeGeometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getY(i)), k = (a - 0.15) / 1.7, mid = 2.05 + 0.5 * (1 - k), wide = 0.55 * (1 - k) ** 0.8; const rr = mid + (r > 2 ? wide : -wide * 0.25); p.setXY(i, Math.cos(a) * rr, Math.sin(a) * rr); }
  bladeGeometry.translate(-2.05, 0, 0);
  const haftMesh = new THREE.Mesh(haftGeometry, haft), bladeMesh = new THREE.Mesh(bladeGeometry, blade);
  bladeMesh.position.set(0, 5.1, 0); bladeMesh.rotation.set(0, 0, -0.2);
  scythe.add(haftMesh, bladeMesh);
  const skullGeometry = new THREE.SphereGeometry(0.22, 10, 8), jawGeometry = new THREE.BoxGeometry(0.22, 0.14, 0.2), holeGeometry = new THREE.SphereGeometry(0.06, 6, 6), dark = new THREE.MeshBasicMaterial({ color: 0x0a0410 });
  const skulls = [];
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Group();
    s.add(new THREE.Mesh(skullGeometry, bone));
    const jaw = new THREE.Mesh(jawGeometry, bone); jaw.position.set(0, -0.2, 0.05); s.add(jaw);
    for (const side of [1, -1]) { const hole = new THREE.Mesh(holeGeometry, dark); hole.position.set(side * 0.09, 0.02, 0.18); s.add(hole); }
    s.visible = false; scene.add(s); skulls.push({ s, life: 0, v: new THREE.Vector3() });
  }
  const at = new THREE.Vector3(), speed = new THREE.Vector3();
  let swing = null, next = 0;       // { object, t }
  const SWING = 0.55;
  function burst(position, count = 5) {
    const [x, y, z] = position;
    for (let i = 0; i < 44; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * 1.2; at.set(x + Math.cos(a) * r, y + Math.random() * 2.2, z + Math.sin(a) * r); speed.set(-Math.sin(a) * 2.4, 0.6 + Math.random() * 1.8, Math.cos(a) * 2.4); smoke.emit(at, speed, 0.9 + Math.random() * 0.6, Math.random() < 0.3 ? 0x2a1140 : 0x0c0a10); }
    for (let i = 0; i < 50; i++) { at.set(x + rnd(0.9), y + Math.random() * 1.8, z + rnd(0.9)); speed.set(rnd(3), 1 + Math.random() * 4, rnd(3)); fire.emit(at, speed, 0.5 + Math.random() * 0.5, Math.random() < 0.5 ? 0xb46bff : 0x8a2be2); }
    for (let i = 0; i < count; i++) {
      const k = skulls[next]; next = (next + 1) % skulls.length;
      k.s.position.set(x + rnd(0.8), y + 0.8 + Math.random(), z + rnd(0.8)); k.v.set(rnd(1.5), 1.6 + Math.random() * 1.6, rnd(1.5)); k.life = 1.5; k.s.visible = true; k.s.rotation.set(0, Math.random() * 6, 0);
    }
  }
  return {
    strike(object) { if (object) { swing = { object, t: 0 }; scythe.visible = true; } },
    burst,
    update(delta) {
      if (swing) {
        swing.t += delta;
        const k = Math.min(1, swing.t / SWING), o = swing.object;
        // (it stands up behind the dog, then comes over and down through it)
        scythe.position.set(o.position.x, o.position.y, o.position.z);
        scythe.rotation.set(0, o.rotation.y + Math.PI / 2, 0.9 - 2.5 * k * k);
        scythe.scale.setScalar(0.4 + 0.6 * Math.min(1, swing.t / 0.15));
        blade.opacity = 0.9 * (swing.t > SWING ? Math.max(0, 1 - (swing.t - SWING) / 0.25) : 1);
        if (swing.t >= SWING && !swing.cut) { swing.cut = true; burst([o.position.x, o.position.y, o.position.z], 4); }
        if (swing.t > SWING + 0.25) { swing = null; scythe.visible = false; }
      }
      for (const k of skulls) {
        if (k.life <= 0) continue;
        k.life -= delta; k.s.position.addScaledVector(k.v, delta); k.s.rotation.y += delta * 2;
        k.s.scale.setScalar(Math.min(1, k.life / 0.5) * 1.3);
        if (k.life <= 0) k.s.visible = false;
      }
      smoke.update(delta); fire.update(delta);
    },
    dispose() {
      scene.remove(scythe); for (const k of skulls) scene.remove(k.s);
      smoke.dispose(); fire.dispose();
      for (const each of [blade, haft, bone, dark, haftGeometry, bladeGeometry, skullGeometry, jawGeometry, holeGeometry]) each.dispose();
    },
  };
}

// ---------- Aztec's Call of the Ancestors (Tom, 2026-12-08: "should call on the ancestors and fire bow and arrows/spears at
// nearby dogs"): four spirit warriors of blue light rise round him and run with him, two with bows and two with spears,
// each in a headdress of feathers, with a round shield; a ring of light turns on the road under them.
//   const spirits = createSpirits({ scene, group });   spirits.setActive(bool);   spirits.loose();   each frame: spirits.update(delta);   spirits.dispose();
export function createSpirits({ scene, group }) {
  const host = new THREE.Group(); host.name = 'Ancestors'; host.visible = false;
  const blue = ghostly(0x2fb8ff, 0.3), pale = ghostly(0xbfeeff, 0.34), violet = ghostly(0xb06bff, 0.3);
  const owned = [blue, pale, violet];
  const geo = g => { owned.push(g); return g; };
  const body = geo(new THREE.CapsuleGeometry(0.26, 0.7, 4, 10)), headGeometry = geo(new THREE.SphereGeometry(0.2, 10, 8)), limb = geo(new THREE.CapsuleGeometry(0.075, 0.55, 3, 6).translate(0, -0.3, 0));
  const feather = geo(new THREE.ConeGeometry(0.07, 0.6, 5).translate(0, 0.3, 0)), shield = geo(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16).rotateZ(Math.PI / 2));
  const spear = geo(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6)), tip = geo(new THREE.ConeGeometry(0.08, 0.3, 6).translate(0, 1.25, 0));
  const bow = geo(new THREE.TorusGeometry(0.5, 0.025, 6, 16, Math.PI));
  const warriors = [[-1.9, 0.5, 'bow'], [1.9, 0.5, 'bow'], [-1.3, -1.5, 'spear'], [1.3, -1.5, 'spear']].map(([x, z, arm], n) => {
    const w = new THREE.Group(); w.position.set(x, 0.5, z);
    const mesh = (g, m, at, turn) => { const o = new THREE.Mesh(g, m); o.position.set(...at); if (turn) o.rotation.set(...turn); o.frustumCulled = false; o.renderOrder = 4; w.add(o); return o; };
    mesh(body, blue, [0, 1.0, 0]); mesh(headGeometry, pale, [0, 1.72, 0]);
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; mesh(feather, i % 2 ? violet : pale, [Math.sin(a) * 0.2, 1.85 + Math.cos(a) * 0.08, -0.08], [-0.25, 0, -a]); }
    const legs = [1, -1].map(side => mesh(limb, blue, [side * 0.13, 0.62, 0]));
    const armL = mesh(limb, blue, [-0.3, 1.38, 0], [0, 0, -0.3]);
    const right = new THREE.Group(); right.position.set(0.3, 1.4, 0); w.add(right);
    const armR = new THREE.Mesh(limb, blue); right.add(armR);
    mesh(shield, violet, [-0.44, 1.05, 0.1]);
    if (arm === 'spear') { const s = new THREE.Mesh(spear, pale), t = new THREE.Mesh(tip, pale); s.position.set(0, -0.3, 0.2); t.position.set(0, -0.3, 0.2); s.rotation.x = t.rotation.x = Math.PI / 2; right.add(s, t); }
    else { const b = new THREE.Mesh(bow, pale); b.position.set(0, -0.55, 0.25); b.rotation.set(0, Math.PI / 2, Math.PI / 2); right.add(b); }
    host.add(w);
    return { w, legs, armL, right, arm, x, z, k: n * 1.7, loosed: 0 };
  });
  const ringGeometry = geo(new THREE.RingGeometry(2.6, 2.9, 48).rotateX(-Math.PI / 2)), ringMaterial = ghostly(0x4fd8ff, 0.5); owned.push(ringMaterial);
  const ring = new THREE.Mesh(ringGeometry, ringMaterial); ring.position.y = 0.08; ring.renderOrder = 3; host.add(ring);
  const glyph = geo(new THREE.RingGeometry(1.9, 2.0, 6).rotateX(-Math.PI / 2)), glyphMesh = new THREE.Mesh(glyph, ringMaterial); glyphMesh.position.y = 0.09; host.add(glyphMesh);
  const lamp = new THREE.PointLight(0x4fd8ff, 0, 14, 1.6); lamp.position.set(0, 1.6, 0); host.add(lamp);
  group.add(host);
  const motes = pool(scene, 160, dotMaterial({ size: 0.26, glow: true, grow: -0.4, opacity: 1 }), { gravity: -1.6, drag: 1.4 });
  const at = new THREE.Vector3(), speed = new THREE.Vector3();
  let on = false, shown = 0, time = 0, owed = 0, turn = 0;
  return {
    setActive(active) { on = active; },
    /** one of them looses an arrow or throws (the server has just fired at somebody) */
    loose() { const w = warriors[turn++ % warriors.length]; w.loosed = 0.35; },
    update(delta) {
      time += delta;
      shown += ((on ? 1 : 0) - shown) * (1 - Math.exp(-6 * delta));
      host.visible = shown > 0.02;
      if (host.visible) {
        host.scale.setScalar(0.9 / Math.max(group.scale.x, 1e-3));          // (as tall as a dog is long, whatever his size)
        blue.opacity = 0.3 * shown; pale.opacity = 0.34 * shown; violet.opacity = 0.3 * shown; ringMaterial.opacity = 0.3 * shown;
        lamp.intensity = 7 * shown;
        ring.rotation.y = time * 0.9; glyphMesh.rotation.y = -time * 1.4;
        for (const w of warriors) {
          w.w.position.set(w.x, 0.5 + Math.sin(time * 3 + w.k) * 0.12 + (1 - shown) * -2.2, w.z);      // (they rise out of the road)
          w.legs[0].rotation.x = Math.sin(time * 11 + w.k) * 0.9; w.legs[1].rotation.x = -Math.sin(time * 11 + w.k) * 0.9;
          w.loosed = Math.max(0, w.loosed - delta);
          w.right.rotation.x = -1.5 + (w.loosed > 0 ? 1.2 * (w.loosed / 0.35) : 0) + Math.sin(time * 2 + w.k) * 0.08;
        }
        if (on) for (owed += delta * 40; owed >= 1; owed--) {
          const a = Math.random() * Math.PI * 2, r = 2.5;
          at.set(group.position.x + Math.cos(a) * r, group.position.y + 0.1, group.position.z + Math.sin(a) * r); speed.set(0, 1.5 + Math.random() * 2, 0);
          motes.emit(at, speed, 0.7 + Math.random() * 0.5, Math.random() < 0.3 ? 0xb06bff : 0x7fe3ff);
        }
      }
      motes.update(delta);
    },
    dispose() { host.removeFromParent(); motes.dispose(); lamp.dispose(); for (const each of owned) each.dispose(); },
  };
}
