// What the specials of the four dogs of 2026-12-02 look like (the rules are shared/specials.js; the server decides who is
// hit): Berri's berries and her rainbow of them, Blackbeard's ship and his cannonballs, Revenant's grip and his laser.
// (Roxy's is Casper's upright run with her gloves on: specials.js.)
import * as THREE from 'three';
import { kit, plain, shiny, steel, flatCloth, painted, paint, lathe, rounded, ball, slab } from '../cosmetics/kit.js';
import { pool, dotMaterial } from '../game/dogs/driftEffects.js';

const BERRY_COLOURS = [0xd9142b, 0x5b2a86, 0x2a3f9a, 0xc2185b, 0xff8a1f, 0x3ddc5a, 0xffe14d];

// A strawberry big enough to be known for one at a distance (Tom, 2026-12-02: "you can't tell they're strawberries"): heart-
// shaped and red, yellow seeds, a green star of leaves and a stalk on top.  About one unit tall.
function strawberryParts() {
  const body = lathe(rounded([[0, -0.55], [0.2, -0.4], [0.42, -0.05], [0.47, 0.22], [0.36, 0.42], [0.14, 0.48], [0, 0.46]], 6), 24);
  const red = shiny(0xe0142c, { roughness: 0.28, emissive: 0x5a0008, emissiveIntensity: 0.5 });
  const seed = ball(0.035, 6), yellow = plain(0xffe680, { emissive: 0x6b5a00, emissiveIntensity: 0.4 });
  const leaf = new THREE.ConeGeometry(0.11, 0.42, 6).rotateZ(Math.PI / 2).translate(0.2, 0, 0), green = plain(0x2f9e3a, { roughness: 0.6 });
  const stalk = new THREE.CylinderGeometry(0.03, 0.04, 0.2, 6).translate(0, 0.6, 0);
  const make = () => {
    const berry = new THREE.Group();
    berry.add(new THREE.Mesh(body, red));
    for (let i = 0; i < 18; i++) { const a = i * 2.4, y = -0.36 + (i % 6) * 0.13, r = 0.47 * Math.sin(Math.min(1, (y + 0.58) / 0.8) * Math.PI * 0.62) + 0.01; const m = new THREE.Mesh(seed, yellow); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); berry.add(m); }
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(leaf, green); m.position.y = 0.47; m.rotation.set(0, i * Math.PI / 3, -0.25); berry.add(m); }
    berry.add(new THREE.Mesh(stalk, green));
    return berry;
  };
  return { make, dispose() { body.dispose(); red.dispose(); seed.dispose(); yellow.dispose(); leaf.dispose(); green.dispose(); stalk.dispose(); } };
}

// ---------- things fired from one dog at another: berries (in an arc) and cannonballs (flat and fast)
//   const volleys = createVolleys({ scene });
//   volleys.fire(fromObject, toObject, seconds, 'berry' | 'cannon');     each frame: volleys.update(delta);     volleys.dispose();
export function createVolleys({ scene }) {
  const shots = [];
  const sparks = pool(scene, 260, dotMaterial({ size: 0.34, glow: true, grow: 0.4, opacity: 1 }), { gravity: 6, drag: 1.5 });
  const smoke = pool(scene, 120, dotMaterial({ size: 0.9, glow: false, grow: 2.4, opacity: 0.45 }), { gravity: -0.8, drag: 2 });
  const berries = strawberryParts(), ballGeometry = ball(0.36, 16), ballMaterial = steel({ color: 0x1b1c20, emissive: 0x000000 });
  const at = new THREE.Vector3(), to = new THREE.Vector3(), speed = new THREE.Vector3();
  const rnd = k => (Math.random() - 0.5) * 2 * k;
  // (the dogs of 2026-12-08: a spear of blue light from Aztec's ancestors, and Sarge's grenades)
  const spearShaft = new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6).rotateX(Math.PI / 2), spearTip = new THREE.ConeGeometry(0.11, 0.42, 6).rotateX(Math.PI / 2).translate(0, 0, 1.3);
  const spearFletch = new THREE.ConeGeometry(0.12, 0.4, 4).rotateX(-Math.PI / 2).translate(0, 0, -1.0);
  const spirit = new THREE.MeshBasicMaterial({ color: 0x9be9ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const shell = ball(0.3, 14), shellMaterial = new THREE.MeshStandardMaterial({ color: 0x3d4a22, roughness: 0.6 }), cap = new THREE.CylinderGeometry(0.1, 0.12, 0.2, 8).translate(0, 0.34, 0), capMaterial = steel({ color: 0x8a8f98 });
  const makeSpear = () => { const g = new THREE.Group(); for (const each of [spearShaft, spearTip, spearFletch]) g.add(new THREE.Mesh(each, spirit)); return g; };
  const makeGrenade = () => { const g = new THREE.Group(); const body = new THREE.Mesh(shell, shellMaterial); body.scale.set(1, 1.25, 1); g.add(body, new THREE.Mesh(cap, capMaterial)); return g; };
  const ARC = { cannon: 0.6, spear: 1.0, grenade: 6 };
  function burst(position, kind) {
    if (kind === 'grenade') {
      // a proper bang: a ball of fire, a ring of sparks thrown wide, a column of smoke
      for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, push = 3 + Math.random() * 9; speed.set(Math.cos(a) * push, 1 + Math.random() * 7, Math.sin(a) * push); sparks.emit(position, speed, 0.4 + Math.random() * 0.5, i % 4 === 0 ? 0xfff1b0 : i % 2 ? 0xff8a1f : 0xff3b1a); }
      for (let i = 0; i < 26; i++) { speed.set(rnd(3.5), 1.5 + Math.random() * 3.5, rnd(3.5)); smoke.emit(position, speed, 1.2 + Math.random() * 0.6, i % 3 ? 0x3a3a3a : 0x6b6455); }
      return;
    }
    if (kind === 'spear') { for (let i = 0; i < 30; i++) { const a = Math.random() * Math.PI * 2, push = 2 + Math.random() * 5; speed.set(Math.cos(a) * push, 1 + Math.random() * 4, Math.sin(a) * push); sparks.emit(position, speed, 0.35 + Math.random() * 0.4, i % 3 ? 0x7fe3ff : 0xb06bff); } return; }
    for (let i = 0; i < (kind === 'cannon' ? 26 : 34); i++) {
      const a = Math.random() * Math.PI * 2, push = 2 + Math.random() * 5;
      speed.set(Math.cos(a) * push, 1.5 + Math.random() * 4, Math.sin(a) * push);
      sparks.emit(position, speed, 0.35 + Math.random() * 0.4, kind === 'cannon' ? (i % 3 ? 0xff8a1f : 0xffe14d) : BERRY_COLOURS[i % BERRY_COLOURS.length]);
    }
    if (kind === 'cannon') for (let i = 0; i < 10; i++) { speed.set(rnd(2), 1 + Math.random() * 2, rnd(2)); smoke.emit(position, speed, 0.9, 0x555a66); }
  }
  // (one of each thing that is thrown, kept out of sight, so that its shaders are built before the race: RaceScene.warmUp)
  const samples = new THREE.Group(); samples.visible = false; samples.name = 'volley-samples';
  samples.add(new THREE.Mesh(ballGeometry, ballMaterial), makeSpear(), makeGrenade(), berries.make());
  scene.add(samples);
  return {
    fire(from, target, seconds, kind = 'berry') {
      if (!from || !target) return;
      const object = kind === 'cannon' ? new THREE.Mesh(ballGeometry, ballMaterial) : kind === 'spear' ? makeSpear() : kind === 'grenade' ? makeGrenade() : berries.make();
      if (kind === 'berry') object.scale.setScalar(1.25);          // (a strawberry the size of a football: it has to be seen)
      const start = from.position.clone(); start.y += 1.4;
      scene.add(object);
      shots.push({ object, start, target, t: 0, seconds: Math.max(0.15, seconds), kind, arc: ARC[kind] ?? 3 + Math.min(6, start.distanceTo(target.position) * 0.08) });
      if (kind === 'cannon') { for (let i = 0; i < 8; i++) { speed.set(rnd(2.5), 0.5 + Math.random() * 1.5, rnd(2.5)); smoke.emit(start, speed, 0.8, 0x8a8f98); } speed.set(0, 2, 0); sparks.emit(start, speed, 0.25, 0xffe14d); }
    },
    update(delta) {
      for (let i = shots.length - 1; i >= 0; i--) {
        const shot = shots[i];
        shot.t += delta;
        const k = Math.min(1, shot.t / shot.seconds);
        to.copy(shot.target.position); to.y += 1.0;
        at.lerpVectors(shot.start, to, k); at.y += Math.sin(k * Math.PI) * shot.arc;
        if (shot.kind === 'spear') { if (at.distanceToSquared(shot.object.position) > 1e-6) shot.object.lookAt(at); shot.object.position.copy(at); }      // (point first)
        else { shot.object.position.copy(at); shot.object.rotation.x += delta * (shot.kind === 'cannon' ? 9 : 5); if (shot.kind !== 'cannon') shot.object.rotation.z += delta * 3; }
        speed.set(rnd(0.4), 0.3, rnd(0.4));
        if (shot.kind === 'cannon' || shot.kind === 'grenade') smoke.emit(at, speed, 0.45, 0x6b7280); else sparks.emit(at, speed, 0.4, shot.kind === 'spear' ? 0x7fe3ff : Math.random() < 0.7 ? 0xff3d5a : 0x6dff3a);
        if (k >= 1) { burst(to, shot.kind); scene.remove(shot.object); shots.splice(i, 1); }
      }
      sparks.update(delta); smoke.update(delta);
    },
    /** a little burst on a dog (Roxy's punch landing) */
    pop(object, kind = 'berry') { if (object) { at.copy(object.position); at.y += 1; burst(at, kind); } },
    dispose() {
      for (const shot of shots) scene.remove(shot.object);
      sparks.dispose(); smoke.dispose(); berries.dispose(); ballGeometry.dispose(); ballMaterial.dispose();
      for (const each of [spearShaft, spearTip, spearFletch, spirit, shell, shellMaterial, cap, capMaterial]) each.dispose();
    },
  };
}

// ---------- Berri's boost (Tom, 2026-12-02: "have strawberries come out behind her for the speed boost"): strawberries tumble
// out behind her and bounce down the road, with a rainbow of sparkles among them, for as long as it lasts
export function createBerryTrail({ scene }) {
  const dots = pool(scene, 200, dotMaterial({ size: 0.36, glow: true, grow: -0.3, opacity: 1 }), { gravity: 1.5, drag: 0.8 });
  const berries = strawberryParts(), COUNT = 28, flying = [];
  for (let i = 0; i < COUNT; i++) { const object = berries.make(); object.visible = false; scene.add(object); flying.push({ object, life: 0, v: new THREE.Vector3(), spin: new THREE.Vector3(), floor: 0 }); }
  const at = new THREE.Vector3(), speed = new THREE.Vector3();
  let on = false, owed = 0, owedBerries = 0, n = 0, next = 0;
  return {
    setActive(active) { on = active; },
    update(delta, group) {
      if (on && group) {
        const yaw = group.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
        owed += delta * 60; owedBerries += delta * 13;
        for (; owed >= 1; owed--) {
          const lane = n++ % BERRY_COLOURS.length, across = (lane - 3) * 0.22;
          at.set(group.position.x - fx * 0.6 + lx * across, group.position.y + 0.3 + Math.random() * 0.5, group.position.z - fz * 0.6 + lz * across);
          speed.set(-fx * 1.5, 0.3 + Math.random() * 0.6, -fz * 1.5);
          dots.emit(at, speed, 0.6 + Math.random() * 0.3, BERRY_COLOURS[lane]);
        }
        for (; owedBerries >= 1; owedBerries--) {
          const b = flying[next]; next = (next + 1) % COUNT;
          const across = (Math.random() - 0.5) * 1.6;
          b.object.position.set(group.position.x - fx * 0.9 + lx * across, group.position.y + 0.7 + Math.random() * 0.5, group.position.z - fz * 0.9 + lz * across);
          b.v.set(-fx * (2 + Math.random() * 2) + lx * across, 2.5 + Math.random() * 2.5, -fz * (2 + Math.random() * 2) + lz * across);
          b.spin.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4);
          b.life = 1.3; b.floor = group.position.y + 0.3; b.object.visible = true;
        }
      }
      for (const b of flying) {
        if (b.life <= 0) continue;
        b.life -= delta; b.v.y -= 14 * delta;
        b.object.position.addScaledVector(b.v, delta);
        if (b.object.position.y < b.floor) { b.object.position.y = b.floor; b.v.y = Math.abs(b.v.y) * 0.5; b.v.x *= 0.7; b.v.z *= 0.7; }      // (a bounce on the road)
        b.object.rotation.x += b.spin.x * delta; b.object.rotation.y += b.spin.y * delta; b.object.rotation.z += b.spin.z * delta;
        b.object.scale.setScalar(0.62 * Math.min(1, b.life / 0.3));
        if (b.life <= 0) b.object.visible = false;
      }
      dots.update(delta);
    },
    dispose() { dots.dispose(); for (const b of flying) scene.remove(b.object); berries.dispose(); },
  };
}

// ---------- Blackbeard's ship (Tom, 2026-12-02: "make it a grand pirate ship not a tiny boat"): a three-masted galleon as long
// as five of him, with a raised forecastle and a tall stern castle with lit windows, black sails (a skull on the mainsail), a
// bowsprit, rails, a row of cannon down each side, a crow's nest and a red flag.  It rides the road like a swell.
//   const ship = createShip({ group, size });     ship.setActive(true | false);     each frame: ship.update(delta);     ship.dispose();
export function createShip({ group, size = 1 }) {
  // (SCALE: against the dog.  At 1.25 its stern filled the screen; at this it is about ten metres long and its mainmast seven tall)
  const k = kit('PirateShip'), SCALE = 0.8;
  const planks = painted(256, (ctx, s) => {
    paint.fill(ctx, s, 0x5a3418);
    for (let y = 0; y < s; y += 26) { ctx.fillStyle = `rgba(${y % 52 ? '255,220,170' : '0,0,0'},0.07)`; ctx.fillRect(0, y, s, 24); ctx.fillStyle = 'rgba(20,10,4,0.55)'; ctx.fillRect(0, y + 24, s, 2); for (let x = (y * 7) % 90; x < s; x += 90) ctx.fillRect(x, y, 2, 24); }
    paint.grain(ctx, s, 0.12, 5);
  }, { repeat: [4, 2] });
  const timber = plain(0xffffff, { map: planks, roughness: 0.75, side: THREE.DoubleSide }), dark = plain(0x2a1a10, { roughness: 0.7 }), trim = plain(0xc9963a, { roughness: 0.4, metalness: 0.2, emissive: 0x3a2500, emissiveIntensity: 0.4 });
  const iron = steel({ color: 0x24262c, emissive: 0x000000 }), black = flatCloth(0x121216, { side: THREE.DoubleSide });
  // the hull: deep, bluff in the bow, rising to the stern; open at the waist (where he stands)
  const hull = lathe(rounded([[0.0, 0.0], [0.42, 0.04], [0.7, 0.3], [0.82, 0.7], [0.86, 1.0], [0.84, 1.04]], 7), 56);
  const p = hull.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), fore = Math.max(0, z), aft = Math.max(0, -z);
    p.setXYZ(i, x * (1 - 0.5 * fore * fore) * (1 - 0.12 * aft), y * (1 + 0.55 * fore * fore + 0.75 * aft * aft) + 0.1 * fore * fore, z * 3.1 + 0.25 * fore * y);
  }
  hull.computeVertexNormals();
  k.add(hull, timber);
  // (a gold stripe along the wale, and the rail)
  for (const [y, r] of [[1.04, 0.045], [0.74, 0.025]]) k.add(new THREE.TorusGeometry(0.85, r, 8, 64).rotateX(Math.PI / 2), y > 1 ? dark : trim, { at: [0, y, -0.05], scale: [y > 1 ? 0.99 : 0.965, 1, 3.0] });
  // the decks: forecastle, waist (low) and the stern castle, two storeys with windows
  k.add(slab([[-0.6, -0.5], [0.6, -0.5], [0.42, 0.55], [0, 0.95], [-0.42, 0.55]], 0.06, { bevel: 0.02 }).rotateX(-Math.PI / 2), timber, { at: [0, 1.5, 2.0] });
  const castle = k.holder(k.group, [0, 1.05, -2.25]);
  k.add(new THREE.BoxGeometry(1.5, 0.9, 1.3), timber, { parent: castle, at: [0, 0.45, 0] });
  k.add(new THREE.BoxGeometry(1.3, 0.6, 1.0), timber, { parent: castle, at: [0, 1.2, -0.12] });
  k.add(new THREE.BoxGeometry(1.6, 0.07, 1.4), dark, { parent: castle, at: [0, 0.92, 0] });
  k.add(new THREE.BoxGeometry(1.42, 0.07, 1.12), dark, { parent: castle, at: [0, 1.53, -0.12] });
  const lit = new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb23a, emissiveIntensity: 1.1, roughness: 0.4 });
  for (const x of [-0.5, -0.17, 0.17, 0.5]) { k.add(new THREE.BoxGeometry(0.2, 0.3, 0.03), lit, { parent: castle, at: [x, 0.5, -0.66], shadow: false }); k.add(new THREE.BoxGeometry(0.26, 0.36, 0.02), trim, { parent: castle, at: [x, 0.5, -0.655] }); }
  for (const x of [-0.35, 0, 0.35]) k.add(new THREE.BoxGeometry(0.2, 0.26, 0.03), lit, { parent: castle, at: [x, 1.2, -0.63], shadow: false });
  for (const side of [1, -1]) for (const z of [-0.3, 0.3]) k.add(new THREE.BoxGeometry(0.03, 0.26, 0.2), lit, { parent: castle, at: [side * 0.76, 0.5, z], shadow: false });
  // a lantern on the stern
  k.add(ball(0.09, 12), new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffc23a, emissiveIntensity: 1.6 }), { parent: castle, at: [0, 1.85, -0.6], shadow: false });
  k.add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), iron, { parent: castle, at: [0, 1.68, -0.6] });
  // rails along the waist and round the castles
  const post = k.own(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6));
  for (const side of [1, -1]) for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(post, dark); m.position.set(side * 0.8, 1.14, -1.2 + i * 0.36); k.group.add(m); }
  // the masts: fore, main (tallest) and mizzen; yards and square sails, black; a skull and crossbones on the mainsail
  const skull = painted(256, (ctx, s) => {
    paint.fill(ctx, s, 0x121216); ctx.fillStyle = '#efece0'; ctx.strokeStyle = '#efece0'; ctx.lineWidth = 15; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(62, 204); ctx.lineTo(194, 132); ctx.moveTo(194, 204); ctx.lineTo(62, 132); ctx.stroke();
    ctx.beginPath(); ctx.arc(128, 100, 46, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.roundRect(100, 122, 56, 40, 8); ctx.fill();
    ctx.fillStyle = '#121216'; ctx.beginPath(); ctx.ellipse(110, 100, 13, 15, 0, 0, Math.PI * 2); ctx.ellipse(146, 100, 13, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(128, 112); ctx.lineTo(121, 126); ctx.lineTo(135, 126); ctx.fill();
    for (const x of [110, 122, 134, 146]) ctx.fillRect(x, 146, 3, 16);
  }, { wrap: false });
  const sails = [];
  const mast = (z, tall, wide, picture) => {
    k.add(new THREE.CylinderGeometry(0.035, 0.06, tall, 10), dark, { at: [0, 1.0 + tall / 2, z] });
    [[0.42, 1.0], [0.74, 0.72]].forEach(([up, share], n) => {
      const y = 1.0 + tall * up, w = wide * share, h = tall * (n ? 0.24 : 0.3);
      k.add(new THREE.CylinderGeometry(0.02, 0.02, w * 1.08, 8).rotateZ(Math.PI / 2), dark, { at: [0, y + h / 2, z + 0.05] });
      const sail = new THREE.PlaneGeometry(w, h, 12, 6);
      const mesh = k.add(sail, picture && !n ? flatCloth(0xffffff, { map: skull, side: THREE.DoubleSide }) : black, { at: [0, y, z + 0.06] });
      sails.push({ sail, still: Float32Array.from(sail.getAttribute('position').array), w, mesh });
    });
  };
  mast(1.35, 3.2, 1.7, false); mast(-0.15, 4.2, 2.1, true); mast(-1.65, 3.0, 1.5, false);
  // the crow's nest, and the flag over it
  k.add(new THREE.CylinderGeometry(0.16, 0.12, 0.16, 14, 1, true), dark, { at: [0, 1.0 + 4.2 * 0.92, -0.15] });
  const flag = new THREE.PlaneGeometry(0.7, 0.36, 8, 3); flag.translate(0.35, 0, 0);
  const flagStill = Float32Array.from(flag.getAttribute('position').array);
  k.add(flag, flatCloth(0xa5121d, { side: THREE.DoubleSide }), { at: [0, 1.0 + 4.2 + 0.1, -0.15], turn: [0, Math.PI / 2, 0] });
  // the bowsprit, with a small jib
  k.add(new THREE.CylinderGeometry(0.025, 0.04, 1.6, 8).rotateX(Math.PI / 2 - 0.3), dark, { at: [0, 1.75, 3.2] });
  k.add(slab([[0, 0], [1.3, 0.1], [0, 1.4]], 0.01, { bevel: 0 }), black, { at: [0, 1.75, 1.5], turn: [0, -Math.PI / 2, 0] });
  // five cannon a side, poking out of their ports
  const barrel = k.own(new THREE.CylinderGeometry(0.05, 0.065, 0.42, 12).rotateZ(Math.PI / 2)), port = k.own(new THREE.BoxGeometry(0.03, 0.17, 0.2));
  for (const side of [1, -1]) for (let i = 0; i < 5; i++) {
    const z = -1.2 + i * 0.62, gun = new THREE.Mesh(barrel, iron), hole = new THREE.Mesh(port, dark);
    gun.position.set(side * 0.93, 0.8, z); hole.position.set(side * 0.82, 0.8, z); k.group.add(gun, hole);
  }
  // the plank (Tom, 2026-12-02: "have him walk the plank at the end to end his ult animation"): run out over the bow when his
  // time is up; the ship falls away behind him as he goes along it, he steps off the end, and she goes down
  const plank = k.add(new THREE.BoxGeometry(0.42, 0.06, 2.6), timber, { at: [0, 1.56, 2.2] });
  plank.visible = false;
  const ship = k.done();
  ship.visible = false;
  group.add(ship);
  const PLANK = { out: 0.3, walk: 0.75, sink: 0.4, reach: 6.2 };       // seconds for each part, and how far (in the ship's own units) she falls behind him
  let on = false, shown = 0, time = 0, leaving = -1;
  return {
    setActive(active) { if (on && !active && shown > 0.5) leaving = 0; if (active) { leaving = -1; plank.visible = false; ship.position.z = 0; } on = active; },
    update(delta) {
      time += delta;
      if (leaving >= 0) {
        // the plank out; then she drops back as he walks it; then down she goes
        leaving += delta;
        const walk = Math.max(0, Math.min(1, (leaving - PLANK.out) / PLANK.walk)), sink = Math.max(0, (leaving - PLANK.out - PLANK.walk) / PLANK.sink);
        plank.visible = true; plank.scale.z = Math.min(1, leaving / PLANK.out); plank.position.z = 3.3 + 1.3 * plank.scale.z;
        ship.position.z = -walk * PLANK.reach * size * SCALE;
        shown = Math.max(0, 1 - sink);
        if (sink >= 1) { leaving = -1; plank.visible = false; ship.position.z = 0; shown = 0; }
      } else shown += ((on ? 1 : 0) - shown) * (1 - Math.exp(-7 * delta));
      ship.visible = shown > 0.02;
      if (!ship.visible) return;
      ship.scale.setScalar(size * SCALE * (leaving >= 0 ? 1 : shown));
      ship.rotation.z = Math.sin(time * 1.9) * 0.05; ship.rotation.x = Math.sin(time * 2.6) * 0.035;
      ship.position.y = (Math.sin(time * 3.6) * 0.06 - 0.12) * size - (leaving >= 0 ? (1 - shown) * 2.2 * size : 0);
      // the sails belly out with the wind from behind; the flag streams
      for (const { sail, still, w } of sails) {
        const s = sail.getAttribute('position');
        for (let i = 0; i < s.count; i++) { const u = still[i * 3] / (w / 2); s.setZ(i, (0.32 * (1 - u * u)) * (1 + 0.12 * Math.sin(time * 5 + still[i * 3 + 1] * 3))); }
        s.needsUpdate = true;
      }
      const f = flag.getAttribute('position');
      for (let i = 0; i < f.count; i++) f.setZ(i, Math.sin(time * 9 - flagStill[i * 3] * 8) * 0.08 * flagStill[i * 3] * 2);
      f.needsUpdate = true;
    },
    dispose() { ship.removeFromParent(); ship.userData.dispose(); },
  };
}

// ---------- Revenant's Death Grip: the dogs he can see are lifted off the road in a red glow; then a laser from him to each
//   const grip = createGrip({ scene });
//   grip.start(ownerGroup, [{ group, model }], seconds);     grip.blast();     each frame: grip.update(delta);     grip.dispose();
export function createGrip({ scene }) {
  const HEIGHT = 2.6;
  const beamGeometry = new THREE.CylinderGeometry(0.045, 0.045, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const beamMaterial = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const auraGeometry = ball(1, 16), auraMaterial = new THREE.MeshBasicMaterial({ color: 0xff1a12, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  let now = null;       // { owner, held: [{ group, model, aura, beam }], t, seconds, blastAt }
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  const drop = () => { for (const each of now?.held ?? []) { if (each.model) each.model.position.y = 0; scene.remove(each.aura, each.beam); } now = null; };
  return {
    start(owner, victims, seconds) {
      drop();
      now = { owner, t: 0, seconds, blastAt: null, held: victims.filter(v => v?.group).map((v) => {
        const aura = new THREE.Mesh(auraGeometry, auraMaterial), beam = new THREE.Mesh(beamGeometry, beamMaterial);
        beam.visible = false; scene.add(aura, beam);
        return { ...v, aura, beam };
      }) };
    },
    blast() { if (now) now.blastAt = now.t; },
    update(delta) {
      if (!now) return;
      now.t += delta;
      const since = now.blastAt === null ? -1 : now.t - now.blastAt;
      if (since > 0.45 || now.t > now.seconds + 1.2) { drop(); return; }
      const up = Math.min(1, now.t / 0.35), lift = HEIGHT * up * up * (3 - 2 * up) * (since > 0 ? Math.max(0, 1 - since / 0.3) : 1);
      from.copy(now.owner?.position ?? now.held[0]?.group.position ?? from); from.y += 1.5;
      for (const each of now.held) {
        if (each.model) { each.model.position.y = (lift + Math.sin(now.t * 9 + each.group.id) * 0.08 * up) / Math.max(each.group.scale.y, 1e-3); each.model.rotation.z = Math.sin(now.t * 6 + each.group.id) * 0.12 * up; }
        to.copy(each.group.position); to.y += lift + 0.8;
        each.aura.position.copy(to); each.aura.scale.setScalar(1.05 + 0.1 * Math.sin(now.t * 14));
        each.beam.visible = since >= 0;
        if (each.beam.visible) { each.beam.position.copy(from); each.beam.lookAt(to); each.beam.scale.set(1 + 1.2 * Math.max(0, 1 - since / 0.4), 1 + 1.2 * Math.max(0, 1 - since / 0.4), from.distanceTo(to)); }
      }
      beamMaterial.opacity = since >= 0 ? Math.max(0, 0.95 - since * 2) : 0.9;
    },
    dispose() { drop(); beamGeometry.dispose(); beamMaterial.dispose(); auraGeometry.dispose(); auraMaterial.dispose(); },
  };
}

// ---------- Revenant's step into 2nd place (Tom, 2026-12-02: "have it more dark and twisted like ravens going away instead of
// purple funky"): where he goes, and where he comes out, a twist of black smoke and a dozen ravens that burst out of it and
// flap away into the sky.
//   const ravens = createRavens({ scene });     ravens.burst([x, y, z]);     each frame: ravens.update(delta);     ravens.dispose();
export function createRavens({ scene }) {
  const smoke = pool(scene, 160, dotMaterial({ size: 1.1, glow: false, grow: 1.8, opacity: 0.7 }), { gravity: -1.2, drag: 1.6 });
  const embers = pool(scene, 60, dotMaterial({ size: 0.14, glow: true, grow: -0.6, opacity: 1 }), { gravity: -0.5, drag: 1 });
  // a raven: a body, a head and beak, a fan of a tail, and two wings that beat
  const black = new THREE.MeshStandardMaterial({ color: 0x08080b, roughness: 0.6, side: THREE.DoubleSide });
  const body = ball(0.5, 10); body.scale(0.2, 0.18, 0.5);
  const head = ball(0.5, 8); head.scale(0.17, 0.16, 0.2); head.translate(0, 0.05, 0.3);
  const beak = new THREE.ConeGeometry(0.035, 0.16, 6).rotateX(Math.PI / 2).translate(0, 0.04, 0.46);
  const tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.2, 0.16, 0, -0.55, -0.16, 0, -0.55], 3)); tail.computeVertexNormals();
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, 0.75, 0, 0.05, 0.6, 0, -0.14, 0, 0, 0.16, 0.6, 0, -0.14, 0.3, 0, -0.26, 0, 0, 0.16, 0.3, 0, -0.26, 0, 0, -0.18], 3)); wing.computeVertexNormals();
  const birds = [];
  const make = () => {
    const bird = new THREE.Group();
    for (const g of [body, head, beak, tail]) bird.add(new THREE.Mesh(g, black));
    const left = new THREE.Mesh(wing, black), right = new THREE.Mesh(wing, black); right.scale.x = -1;
    bird.add(left, right); bird.visible = false; scene.add(bird);
    return { bird, left, right, life: 0, v: new THREE.Vector3(), beat: 0 };
  };
  for (let i = 0; i < 26; i++) birds.push(make());
  const at = new THREE.Vector3(), speed = new THREE.Vector3();
  let next = 0;
  return {
    burst(position, count = 12) {
      const [x, y, z] = position;
      for (let i = 0; i < 46; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * 1.1; at.set(x + Math.cos(a) * r, y + Math.random() * 2.2, z + Math.sin(a) * r); speed.set(-Math.sin(a) * 2.6 + Math.cos(a) * 0.6, 0.6 + Math.random() * 1.8, Math.cos(a) * 2.6 + Math.sin(a) * 0.6); smoke.emit(at, speed, 0.9 + Math.random() * 0.7, Math.random() < 0.85 ? 0x0a0a0e : 0x2a0a10); }
      for (let i = 0; i < 14; i++) { at.set(x + (Math.random() - 0.5), y + Math.random() * 1.5, z + (Math.random() - 0.5)); speed.set((Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2); embers.emit(at, speed, 0.7, 0xff2a1a); }
      for (let i = 0; i < count; i++) {
        const b = birds[next]; next = (next + 1) % birds.length;
        const a = i / count * Math.PI * 2 + Math.random() * 0.6, out = 5 + Math.random() * 5;
        b.bird.position.set(x + Math.cos(a) * 0.5, y + 0.6 + Math.random() * 1.2, z + Math.sin(a) * 0.5);
        b.v.set(Math.cos(a) * out, 3 + Math.random() * 4, Math.sin(a) * out);
        b.life = 1.9 + Math.random() * 0.6; b.beat = Math.random() * 6; b.bird.visible = true; b.bird.scale.setScalar(1.5 + Math.random() * 0.8);
      }
    },
    update(delta) {
      for (const b of birds) {
        if (b.life <= 0) continue;
        b.life -= delta; b.beat += delta * 17;
        b.v.y += 2.2 * delta;                                   // (they climb as they go)
        b.bird.position.addScaledVector(b.v, delta);
        b.bird.rotation.set(0, Math.atan2(b.v.x, b.v.z), 0);
        const flap = Math.sin(b.beat) * 0.9;
        b.left.rotation.z = flap; b.right.rotation.z = -flap;
        if (b.life < 0.4) b.bird.scale.multiplyScalar(Math.exp(-6 * delta));
        if (b.life <= 0) b.bird.visible = false;
      }
      smoke.update(delta); embers.update(delta);
    },
    dispose() { for (const b of birds) scene.remove(b.bird); smoke.dispose(); embers.dispose(); black.dispose(); for (const g of [body, head, beak, tail, wing]) g.dispose(); },
  };
}
