// What a dog wears (the Shop and the Garage: shared/shop.js), as you see it: in the race, on every player's dog, and on the
// dog in the Garage.  wear(avatar, { head: 'hat_santa', body: 'coat_pippa', ... }) puts it on (and takes off whatever was on).
//
// Every dog has the same skeleton (root, hips, spine1, spine2, chest, neck1, neck2, head, ears, legs, tail), so a thing is
// fitted to a dog by measuring the dog, not by hand:
//   head    a hat (hats.js) is measured from the dog's own head: the part of its skin that moves with the `head` bone.  It
//           goes on top of the skull, as wide as the head, and is fixed to the head bone, so it nods and turns with it
//   neck    a collar, a bandana, a scarf (neckwear.js) goes round the neck where the skin follows the neck bones, as big
//           round as the neck is there, with its front at the throat
//   back    a cape, wings, a fin (backpieces.js) stands on the top of the back at the shoulders, as wide as the back
//   body    a coat (coats.js) is cut from the dog's own skin over its back and sides, and moved by the same bones
//   ride    what it skids on (rides.js): skidView.js brings it out for a skid; in the Garage the dog stands on it
//   trail   the look of its skid's sparks and boost trail (trails.js): skidView.js and driftEffects.js draw it
// The few dogs whose heads are much wider than their skulls (jowls, a ruff of hair) have a number in FIT.
import * as THREE from 'three';
import { HATS } from './hats.js';
import { NECKWEAR } from './neckwear.js';
import { BACKPIECES } from './backpieces.js';
import { COATS, makeCoat, coatSample } from './coats.js';
import { RIDES } from './rides.js';
import { TRAILS } from './trails.js';
import { SKINS } from './skins.js';
import { GEAR_HATS, GEAR_NECK, GEAR_BACK, GEAR_COATS, boxingGlove, revenantFx, grimFx } from './gear.js';
import { DOGS } from '../config/dogs.js';
import { pawStance } from '../game/dogs/animation.js';

// by dog: how much of the measured size a thing is made (head: hats; neck; back)
const FIT = {
  enzo: { head: 0.74, neck: 0.95 }, baz_naz: { head: 0.72 }, kombu: { head: 0.9 }, nacho: { head: 0.78 }, barney: { head: 0.95 },
};
// by dog: parts of the dog itself that are put away while something is worn in that place (Nacho's own sombrero and poncho)
const PUT_AWAY = { nacho: { head: /_Hat$/, body: /_Poncho$/ } };

// ---------- the dog's skin, and which bone each part of it follows
/** The dog's body: its coat (some dogs have hair, a cart, a collar and eyes as meshes of their own) */
function bodyMesh(model, boneName) {
  let best = null, coat = null;
  model.traverse((object) => {
    if (!object.isSkinnedMesh || object.userData.cosmetic) return;
    if (boneName && !object.skeleton.bones.some(bone => bone.name === boneName)) return;
    const size = object.geometry.getAttribute('position').count;
    if (/_Coat$/i.test(object.material?.name ?? '') && (!coat || size > coat.geometry.getAttribute('position').count)) coat = object;
    if (!best || size > best.geometry.getAttribute('position').count) best = object;
  });
  return coat ?? best;
}
/** how much of vertex i follows any of these bones (by their numbers in the skeleton): 0 to 1 */
function weightOn(geometry, i, bones) {
  const index = geometry.getAttribute('skinIndex'), weight = geometry.getAttribute('skinWeight');
  let sum = 0;
  for (let k = 0; k < 4; k++) if (bones.has(index.getComponent(i, k))) sum += weight.getComponent(i, k);
  return sum;
}
const boneNumbers = (mesh, names) => new Set(mesh.skeleton.bones.map((bone, k) => (names.includes(bone.name) ? k : -1)).filter(k => k >= 0));

/** The corners of the dog's skin that follow these bones, in the dog's own space (y up, z to its nose): [[x, y, z], ...] */
function skinOf(model, names, least = 0.6) {
  const mesh = bodyMesh(model, names[0]);
  if (!mesh) return [];
  // (wherever the dog is standing: its place, its bones' places, and the skin's own reckoning of where it is, all up to date.
  // updateMatrixWorld, not updateWorldMatrix: only that one tells a skinned mesh it has moved)
  model.parent?.updateWorldMatrix(true, false); model.updateMatrixWorld(true); mesh.skeleton.update();
  const bones = boneNumbers(mesh, names), geometry = mesh.geometry, count = geometry.getAttribute('position').count;
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(mesh.matrixWorld), v = new THREE.Vector3(), points = [];
  for (let i = 0; i < count; i++) {
    if (weightOn(geometry, i, bones) < least) continue;
    mesh.getVertexPosition(i, v); v.applyMatrix4(toModel); points.push([v.x, v.y, v.z]);
  }
  return points;
}
/** where a bone is, in the dog's own space */
const boneAt = (model, bone) => bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().copy(model.matrixWorld).invert());

/** Fix `object` to `bone` so that it is at `inModel` (a matrix in the dog's own space) as the dog stands now, and moves with the bone */
function fixTo(bone, model, object, inModel) {
  const local = new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(model.matrixWorld).multiply(inModel);
  local.decompose(object.position, object.quaternion, object.scale);
  object.traverse((part) => { part.userData.cosmetic = true; });
  bone.add(object);
  return { object, update: object.userData.update ?? null, dispose: () => { bone.remove(object); object.userData.dispose?.(); } };
}

// ---------- head
/** Where the top of the dog's head is, in the dog's own space: { x, y, z, wide } or null if it has no head to measure */
function measureHead(model) {
  const points = skinOf(model, ['head']);
  if (points.length < 12) return null;
  const xs = points.map(q => q[0]), min = Math.min(...xs), max = Math.max(...xs), mid = (min + max) / 2, wide = max - min;
  // the top of the skull: the highest of the head down its middle (not the brows either side), and where along it that is
  const middle = points.filter(q => Math.abs(q[0] - mid) < wide * 0.22), top = Math.max(...middle.map(q => q[1]));
  const crown = middle.filter(q => q[1] > top - wide * 0.12), z = crown.reduce((sum, q) => sum + q[2], 0) / crown.length;
  return { x: mid, y: top, z, wide };
}

function putOnHat(avatar, id) {
  const spec = HATS[id] ?? GEAR_HATS[id], head = avatar.bones.head, at = spec && head ? measureHead(avatar.model) : null;
  if (!at) return null;
  const hat = spec.build(), size = at.wide * spec.wide * (FIT[avatar.dogId]?.head ?? 1);
  const inModel = new THREE.Matrix4().compose(new THREE.Vector3(at.x, at.y - size * spec.sink, at.z - size * (spec.back ?? 0)), new THREE.Quaternion().setFromEuler(new THREE.Euler(spec.tilt, 0, 0)), new THREE.Vector3(size, size, size));
  hat.name = `Cosmetic_${id}`;
  return fixTo(head, avatar.model, hat, inModel);
}

// ---------- neck
/** The dog's neck, in its own space: { centre, axis (towards the head), throat (the way its front faces), radius } or null */
function measureNeck(model, bones) {
  if (!bones.neck1 || !bones.head) return null;
  const points = skinOf(model, ['neck1', 'neck2'], 0.35);
  if (points.length < 12) return null;
  const from = boneAt(model, bones.neck1), to = boneAt(model, bones.head), axis = to.clone().sub(from), long = axis.length();
  axis.normalize();
  const throat = new THREE.Vector3(0, -1, 0.55); throat.addScaledVector(axis, -throat.dot(axis)).normalize();
  const side = new THREE.Vector3().crossVectors(axis, throat).normalize();
  // a slice of the neck a little under half way up it: its middle, and how far out its skin is
  const along = p => (p[0] - from.x) * axis.x + (p[1] - from.y) * axis.y + (p[2] - from.z) * axis.z;
  const slice = points.filter(p => Math.abs(along(p) - long * 0.42) < long * 0.2);
  if (slice.length < 8) return null;
  // (its middle is the middle of its skin there, top to throat and side to side: not of the bone, which runs along the top)
  const spine = from.clone().addScaledVector(axis, long * 0.42), reach = (way) => { const t = slice.map(p => (p[0] - spine.x) * way.x + (p[1] - spine.y) * way.y + (p[2] - spine.z) * way.z).sort((a, b) => a - b); return [t[Math.floor(t.length * 0.03)], t[Math.floor(t.length * 0.97)]]; };
  const [up, down] = reach(throat), [left, right] = reach(side);
  const centre = spine.clone().addScaledVector(throat, (up + down) / 2).addScaledVector(side, (left + right) / 2);
  const radius = Math.max((down - up) / 2, (right - left) / 2) * 0.96;
  return { centre, axis, throat, radius };
}

function putOnNeck(avatar, id) {
  const spec = NECKWEAR[id] ?? GEAR_NECK[id], bone = avatar.bones.neck2 ?? avatar.bones.neck1, at = spec && bone ? measureNeck(avatar.model, avatar.bones) : null;
  if (!at) return null;
  const thing = spec.build(), size = at.radius * (spec.snug ?? 1) * (FIT[avatar.dogId]?.neck ?? 1);
  const side = new THREE.Vector3().crossVectors(at.axis, at.throat).normalize();
  const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, at.axis, at.throat));
  thing.name = `Cosmetic_${id}`;
  return fixTo(bone, avatar.model, thing, new THREE.Matrix4().compose(at.centre, turn, new THREE.Vector3(size, size, size)));
}

// ---------- back
/** The top of the dog's back at its shoulders, in its own space: { x, y, z, wide } or null */
function measureBack(model, bones) {
  if (!bones.chest || !bones.neck1) return null;
  const points = skinOf(model, ['chest', 'spine2'], 0.5);
  if (points.length < 12) return null;
  const xs = points.map(q => q[0]).sort((a, b) => a - b), min = xs[Math.floor(xs.length * 0.03)], max = xs[Math.floor(xs.length * 0.97)], mid = (min + max) / 2, wide = max - min;
  const chest = boneAt(model, bones.chest), neck = boneAt(model, bones.neck1), z = chest.z + (neck.z - chest.z) * 0.55;
  const ridge = points.filter(q => Math.abs(q[0] - mid) < wide * 0.2 && Math.abs(q[2] - z) < wide * 0.45);
  if (!ridge.length) return null;
  return { x: mid, y: Math.max(...ridge.map(q => q[1])), z, wide };
}

function putOnBack(avatar, id) {
  const spec = BACKPIECES[id] ?? GEAR_BACK[id], bone = avatar.bones.chest, at = spec && bone ? measureBack(avatar.model, avatar.bones) : null;
  if (!at) return null;
  const thing = spec.build(), size = at.wide * (spec.size ?? 1) * (FIT[avatar.dogId]?.back ?? 1);
  thing.name = `Cosmetic_${id}`;
  return fixTo(bone, avatar.model, thing, new THREE.Matrix4().compose(new THREE.Vector3(at.x, at.y, at.z), new THREE.Quaternion(), new THREE.Vector3(size, size, size)));
}

// ---------- body
function putOnCoat(avatar, id) {
  const spec = COATS[id] ?? GEAR_COATS[id], mesh = spec ? bodyMesh(avatar.model, 'chest') : null;
  if (!mesh) return null;
  // (where the neck starts and the tail starts, as the skin was made: the coat runs from one to the other)
  const restZ = (name) => { const k = mesh.skeleton.bones.findIndex(bone => bone.name === name); return k < 0 ? null : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(mesh.skeleton.boneInverses[k]).invert()).z; };
  const front = restZ('neck1'), back = restZ('tail1') ?? restZ('hips');
  const coat = makeCoat(mesh, spec, boneNumbers(mesh, ['spine1', 'spine2', 'chest', 'hips']), front != null && back != null && front > back ? { front, back } : null);
  if (!coat) return null;
  coat.object.name = `Cosmetic_${id}`; coat.object.userData.cosmetic = true;
  return coat;
}

// ---------- what it skids on, and the look of its sparks
function putOnRide(avatar, id) {
  if (!RIDES[id]) return null;
  // in a race, the skid brings it out (skidView.js)
  if (avatar.skid) { avatar.skid.setRide(id); return { dispose: () => avatar.skid.setRide(null) }; }
  // in the Garage, the dog stands on it
  const stance = pawStance(avatar.group, avatar.bones), scale = avatar.config.scale;
  const ride = RIDES[id]({ length: stance.front - stance.back + 0.2 * scale, width: Math.max(stance.side * 2 + 0.07 * scale, 0.12 * scale), size: Math.min(1, Math.max(0.5, scale / 5)) });
  ride.object.position.z = (stance.front + stance.back) / 2;
  avatar.group.add(ride.object);
  avatar.model.position.y += ride.deckTop;
  return { object: ride.object, update: delta => ride.update(delta, 7), dispose: () => { avatar.model.position.y -= ride.deckTop; ride.dispose(); } };
}

function putOnTrail(avatar, id) {
  if (!TRAILS[id]) return null;
  avatar.trailStyle = TRAILS[id];
  avatar.skid?.restyle();
  return { dispose: () => { avatar.trailStyle = null; avatar.skid?.restyle(); } };
}

// ---------- its coat in another colour
function putOnSkin(avatar, id) {
  const spec = SKINS[id], mesh = spec ? bodyMesh(avatar.model, 'chest') : null;
  if (!mesh) return null;
  const own = mesh.material, picture = new THREE.TextureLoader().load(spec.coat);
  picture.flipY = false; picture.colorSpace = THREE.SRGBColorSpace; picture.anisotropy = 4;
  mesh.material = own.clone(); mesh.material.map = picture;
  return { dispose: () => { mesh.material.dispose(); picture.dispose(); mesh.material = own; } };
}

// ---------- on its front paws (Roxy's boxing gloves: only a dog's own gear goes here)
function putOnPaws(avatar, id) {
  if (id !== 'gear_boxing_gloves') return null;
  const made = [];
  for (const [name, side] of [['pawL', 1], ['pawR', -1]]) {
    const bone = avatar.bones[name], points = bone ? skinOf(avatar.model, [name], 0.5) : [];
    if (points.length < 6) continue;
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]), zs = points.map(p => p[2]);
    const wide = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...zs) - Math.min(...zs)) * 0.7) * 1.6;
    const glove = boxingGlove(side);
    glove.name = `Cosmetic_${id}`;
    made.push(fixTo(bone, avatar.model, glove, new THREE.Matrix4().compose(
      new THREE.Vector3((Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys) - wide * 0.12, (Math.min(...zs) + Math.max(...zs)) / 2), new THREE.Quaternion(), new THREE.Vector3(wide, wide, wide))));
  }
  return made.length ? { dispose: () => made.forEach(each => each.dispose()) } : null;
}

// ---------- what a dog gives off (Revenant's dust, sparks and red light: only a dog's own gear goes here)
function putOnFx(avatar, id) {
  const make = { gear_revenant_fx: revenantFx, gear_grim_fx: grimFx }[id];
  if (!make) return null;
  const fx = make();
  avatar.group.add(fx);
  return { object: fx, update: fx.userData.update, dispose: () => { fx.removeFromParent(); fx.userData.dispose(); } };
}

const PUT_ON = { fx: putOnFx, paws: putOnPaws, skin: putOnSkin, head: putOnHat, neck: putOnNeck, back: putOnBack, body: putOnCoat, ride: putOnRide, trail: putOnTrail };

/**
 * Puts on a dog what it is wearing, taking off whatever it had on.  avatar: a DogAvatar whose model has loaded (LocalDog,
 * RemoteDog, or the one in the Garage).  cosmetics: { slot: item id } (shared/shop.js cosmeticsFor), or nothing.
 */
export function wear(avatar, cosmetics) {
  for (const worn of avatar.worn ?? []) worn.dispose();
  for (const part of avatar.putAway ?? []) part.visible = true;
  avatar.worn = []; avatar.putAway = [];
  if (!avatar.model) return;
  // (the dog's own gear first: config `gear`; anything from the Shop worn in the same place goes on instead)
  for (const [slot, id] of Object.entries({ ...(DOGS[avatar.dogId]?.gear ?? {}), ...(cosmetics ?? {}) })) {
    let worn = null;
    try { worn = PUT_ON[slot]?.(avatar, id) ?? null; } catch (error) { console.warn(`[Cosmetics] ${id} could not be put on ${avatar.dogId}:`, error); }
    if (!worn) continue;
    avatar.worn.push(worn);
    const away = PUT_AWAY[avatar.dogId]?.[slot];
    if (away) avatar.model.traverse((part) => { if (part.isMesh && !part.userData.cosmetic && away.test(part.material?.name ?? '')) { part.visible = false; avatar.putAway.push(part); } });
  }
}

/** Each frame: whatever a dog is wearing that moves (a propeller, a cape, wings).  speed: the dog's, in m/s */
export function tickCosmetics(avatar, delta, speed = 0) {
  for (const worn of avatar.worn ?? []) worn.update?.(delta, speed);
}

/**
 * Something from the shop by itself, standing on y = 0 (for its picture in the Shop, and the gallery): a group with
 * userData.dispose (and userData.update if it moves), or null for what has no shape of its own (a trail).
 */
export function standalone(id) {
  if (HATS[id]) return HATS[id].build();
  if (BACKPIECES[id]) return BACKPIECES[id].build();
  if (COATS[id]) return coatSample(id);
  if (NECKWEAR[id]) {
    // (stood up, its front to the front)
    const thing = NECKWEAR[id].build(), holder = new THREE.Group();
    thing.scale.setScalar(0.42); thing.position.y = 0.75; thing.rotation.x = 0.25;
    holder.add(thing); holder.userData = thing.userData;
    return holder;
  }
  if (RIDES[id]) {
    // (in a holder of its own: the ride's own update is the one that moves it)
    const ride = RIDES[id]({ length: 1.25, width: 0.42, size: 0.8 }), holder = new THREE.Group();
    holder.add(ride.object);
    holder.userData.update = delta => ride.update(delta, 7);
    holder.userData.dispose = () => ride.dispose();
    return holder;
  }
  return null;
}
