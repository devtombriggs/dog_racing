import * as THREE from 'three';

// Coats (Tom, 2026-12-02: the first one, Pippa's, did not "look high quality").  A coat is still cut from the dog's own
// skin over its back and sides, so it fits any dog and bends as the dog runs; what is new is how it is finished:
//   its hem      is a smooth line drawn across the skin (not the jagged edge of whichever triangles were kept), with a
//                piped trim of even width along it
//   its cloth    is a pattern worked out for every point of the coat (quilting, tartan, knitted stripes, spots...), sharp
//                at any distance and never stretched, lit as cloth is (a soft sheen along its edges)
//   its body     is puffed out from the dog a little, more for a padded coat
//
//   COATS[id] = { pattern, a, b, c (colours), trim, scale (how big the pattern is), puff (how far off the body), under
//                 (how far round under the belly it comes: 0 the top half only, 1 right round), gloss }

const PATTERNS = {
  // p: x across the dog, y up, z along it, in units of half the dog's width.  w: the same, wrapped round its body
  plain: 'vec3 coat(vec3 p, vec2 w) { return uA; }',
  quilt: `vec3 coat(vec3 p, vec2 w) {
    vec2 q = w * uScale; float d = min(abs(fract(q.x + q.y) - 0.5), abs(fract(q.x - q.y) - 0.5));
    float stitch = smoothstep(0.015, 0.05, d), puff = smoothstep(0.0, 0.5, d);
    return mix(uB, uA * (0.86 + 0.2 * puff), stitch); }`,
  tartan: `vec3 coat(vec3 p, vec2 w) {
    vec2 q = w * uScale; float sx = step(0.5, fract(q.x)), sy = step(0.5, fract(q.y));
    vec3 col = mix(uA, uB, 0.5 * (sx + sy));
    float lx = 1.0 - smoothstep(0.02, 0.05, abs(fract(q.x + 0.25) - 0.5)), ly = 1.0 - smoothstep(0.02, 0.05, abs(fract(q.y + 0.25) - 0.5));
    col = mix(col, uC, max(lx, ly) * 0.9);
    float weave = 0.94 + 0.06 * sin((w.x + w.y) * 160.0); return col * weave; }`,
  stripes: `vec3 coat(vec3 p, vec2 w) {
    float s = smoothstep(0.46, 0.5, abs(fract(p.z * uScale) - 0.5) * 2.0 * 0.5 + 0.25);
    float knit = 0.93 + 0.07 * sin(w.x * 90.0) * sin(p.z * 120.0); return mix(uA, uB, step(0.5, fract(p.z * uScale))) * knit + 0.0 * s; }`,
  zigzag: `vec3 coat(vec3 p, vec2 w) {
    float row = p.z * uScale, zig = abs(fract(w.x * 2.2) - 0.5) * 0.9, f = fract(row + zig);
    vec3 col = f < 0.33 ? uA : (f < 0.66 ? uB : uC);
    float dot = 1.0 - smoothstep(0.08, 0.1, length(vec2(fract(w.x * 4.4) - 0.5, fract(row * 3.0) - 0.5)));
    float knit = 0.93 + 0.07 * sin(w.x * 100.0); return mix(col, vec3(1.0), dot * 0.0) * knit; }`,
  dots: `vec3 coat(vec3 p, vec2 w) {
    vec2 q = w * uScale; q.x += step(0.5, fract(q.y * 0.5)) * 0.5;
    float d = length(fract(q) - 0.5); return mix(uB, uA, smoothstep(0.24, 0.27, d)); }`,
  bands: `vec3 coat(vec3 p, vec2 w) {
    float z = p.z * uScale, b = max(1.0 - smoothstep(0.1, 0.12, abs(z - 0.55)), 1.0 - smoothstep(0.1, 0.12, abs(z + 0.75)));
    float glint = 0.8 + 0.2 * sin(w.x * 60.0 + p.z * 60.0); return mix(uA, uB * glint, b); }`,
  camo: `float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    vec3 coat(vec3 p, vec2 w) { vec2 q = w * uScale; float n = noise(q) * 0.6 + noise(q * 2.3 + 7.0) * 0.4;
    return n < 0.42 ? uA : (n < 0.6 ? uB : uC); }`,
  rainbow: `vec3 coat(vec3 p, vec2 w) {
    float h = fract(p.z * uScale * 0.5 + 0.5); float band = floor(h * 6.0);
    vec3 c = band < 1.0 ? vec3(0.9, 0.1, 0.15) : band < 2.0 ? vec3(1.0, 0.5, 0.1) : band < 3.0 ? vec3(1.0, 0.85, 0.15) : band < 4.0 ? vec3(0.2, 0.7, 0.3) : band < 5.0 ? vec3(0.15, 0.4, 0.9) : vec3(0.5, 0.25, 0.8);
    float knit = 0.93 + 0.07 * sin(w.x * 90.0); return c * knit; }`,
  stars: `vec3 coat(vec3 p, vec2 w) {
    vec2 q = w * uScale; q.x += step(0.5, fract(q.y * 0.5)) * 0.5; vec2 c = fract(q) - 0.5;
    float a = atan(c.x, c.y), r = length(c), star = cos(floor(0.5 + a / 1.2566) * 1.2566 - a) * r;
    return mix(uB, uA, smoothstep(0.1, 0.12, star)); }`,
};

export const COATS = {
  coat_pippa: { pattern: 'quilt', a: 0xc8102e, b: 0x7d0a1c, trim: 0xf3e6c8, scale: 2.6, puff: 0.07, under: 0.35 },
  coat_puffer: { pattern: 'quilt', a: 0x1f6fff, b: 0x123f99, trim: 0xffd23f, scale: 2.2, puff: 0.09, under: 0.4 },
  coat_rain: { pattern: 'plain', a: 0xffd21f, b: 0xffd21f, trim: 0x1f3a8a, scale: 1, puff: 0.04, under: 0.3, gloss: true },
  coat_tartan: { pattern: 'tartan', a: 0xb3122a, b: 0x14321f, c: 0xf2d04b, trim: 0x15151a, scale: 1.4, puff: 0.045, under: 0.3 },
  coat_hivis: { pattern: 'bands', a: 0xd7f205, b: 0xdfe6ee, trim: 0xff6a13, scale: 1, puff: 0.04, under: 0.5 },
  coat_bee: { pattern: 'stripes', a: 0xffc61a, b: 0x17171c, trim: 0x17171c, scale: 0.9, puff: 0.055, under: 0.6 },
  coat_xmas: { pattern: 'zigzag', a: 0xc8102e, b: 0xf7f4ee, c: 0x1f8f4f, trim: 0xf7f4ee, scale: 1.3, puff: 0.055, under: 0.6 },
  coat_dots: { pattern: 'dots', a: 0xff5fa2, b: 0xffffff, trim: 0xffffff, scale: 2.4, puff: 0.045, under: 0.35 },
  coat_camo: { pattern: 'camo', a: 0x4b5d32, b: 0x7a8450, c: 0x2e3b22, trim: 0x23291a, scale: 2.2, puff: 0.045, under: 0.4 },
  coat_rainbow: { pattern: 'rainbow', a: 0xffffff, b: 0xffffff, trim: 0xffffff, scale: 0.75, puff: 0.055, under: 0.6 },
  coat_hero: { pattern: 'stars', a: 0x1f3fbf, b: 0xffffff, trim: 0xd3202d, scale: 2.2, puff: 0.04, under: 0.6 },
  coat_tux: { pattern: 'plain', a: 0x15151b, b: 0x15151b, trim: 0xf7f4ee, scale: 1, puff: 0.04, under: 0.3 },
};

/** The cloth of a coat: lit as cloth, drawn only where the coat is (its `aCover` is over a half), trimmed along its hem */
export function coatMaterial(spec) {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: spec.gloss ? 0.25 : 0.88, metalness: 0, side: THREE.DoubleSide,
    sheen: spec.gloss ? 0 : 0.3, sheenRoughness: 0.5, sheenColor: new THREE.Color(spec.a).lerp(new THREE.Color(0xffffff), 0.5),
    clearcoat: spec.gloss ? 1 : 0, clearcoatRoughness: 0.2,
  });
  const uniforms = {
    uA: { value: new THREE.Color(spec.a) }, uB: { value: new THREE.Color(spec.b ?? spec.a) }, uC: { value: new THREE.Color(spec.c ?? spec.b ?? spec.a) },
    uTrim: { value: new THREE.Color(spec.trim ?? spec.a) }, uScale: { value: spec.scale ?? 1 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCover; attribute vec3 aRest; varying float vCover; varying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCover = aCover; vRest = aRest;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vCover; varying vec3 vRest; uniform vec3 uA, uB, uC, uTrim; uniform float uScale;\n${PATTERNS[spec.pattern] ?? PATTERNS.plain}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vCover < 0.5) discard;
        // (wrapped round the body: how far round from the top of the back, and how far along)
        vec2 wrapped = vec2(atan(vRest.x, vRest.y + 0.35) * 0.9, vRest.z);
        float edge = fwidth(vCover), hem = 1.0 - smoothstep(0.62, 0.62 + edge * 1.5, vCover);
        diffuseColor.rgb = mix(coat(vRest, wrapped), uTrim, hem);`);
  };
  material.customProgramCacheKey = () => `coat_${spec.pattern}`;
  return material;
}

const weightOn = (geometry, i, bones) => {
  const index = geometry.getAttribute('skinIndex'), weight = geometry.getAttribute('skinWeight');
  let sum = 0;
  for (let k = 0; k < 4; k++) if (bones.has(index.getComponent(i, k))) sum += weight.getComponent(i, k);
  return sum;
};

/**
 * A coat for the dog whose body is `mesh` (its skinned mesh): a skinned mesh of its own on the same bones, or null if the
 * dog has no such body.  torso: the numbers (in the mesh's skeleton) of the bones a coat is worn over.  ends: { front, back }:
 * how far along the dog (z, in the mesh's own space) it runs, from the base of the neck to the root of the tail.
 */
export function makeCoat(mesh, spec, torso, ends = null) {
  const from = mesh.geometry, position = from.getAttribute('position'), normal = from.getAttribute('normal'), count = position.count;
  if (!normal || !from.getAttribute('skinIndex')) return null;
  // how much each corner of the skin is under the coat: by how much of it follows the back and chest...
  const cover = new Float32Array(count);
  let low = Infinity, high = -Infinity, left = Infinity, right = -Infinity, back = Infinity, front = -Infinity;
  for (let i = 0; i < count; i++) {
    const w = weightOn(from, i, torso);
    cover[i] = Math.max(0, Math.min(1, (w - 0.3) / 0.36));
    if (w < 0.5) continue;
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    low = Math.min(low, y); high = Math.max(high, y); left = Math.min(left, x); right = Math.max(right, x); back = Math.min(back, z); front = Math.max(front, z);
  }
  if (!(high > low)) return null;
  // ...and not underneath it: the hem runs along its sides at `belly`, a soft line, not a row of triangles
  const tall = high - low, half = Math.max((right - left) / 2, 1e-4), belly = low + tall * (0.52 - spec.under * 0.5), soft = tall * 0.16;
  const midX = (left + right) / 2, midZ = (back + front) / 2, midY = low + tall * 0.55;
  // (and from the base of the neck to the root of the tail: straight hems across the dog, front and back)
  const edge = half * 0.22, frontZ = ends ? ends.front - half * 0.1 : Infinity, backZ = ends ? ends.back + half * 0.15 : -Infinity;
  for (let i = 0; i < count; i++) {
    const y = position.getY(i), z = position.getZ(i);
    cover[i] = Math.min(cover[i], Math.max(0, Math.min(1, 0.5 + (y - belly) / soft)), Math.max(0, Math.min(1, 0.5 + (frontZ - z) / edge)), Math.max(0, Math.min(1, 0.5 + (z - backZ) / edge)));
  }
  // its triangles: every one the coat reaches into (the cloth's shader cuts it off at the hem)
  const index = from.getIndex(), corners = index ? index.count : count, at = k => (index ? index.getX(k) : k), kept = [];
  for (let k = 0; k < corners; k += 3) { const a = at(k), b = at(k + 1), c = at(k + 2); if (Math.max(cover[a], cover[b], cover[c]) > 0.5) kept.push(a, b, c); }
  if (kept.length < 30) return null;
  const remap = new Map(), used = [];
  for (const i of kept) if (!remap.has(i)) { remap.set(i, used.length); used.push(i); }
  const geometry = new THREE.BufferGeometry(), n = used.length;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), rest = new Float32Array(n * 3), cov = new Float32Array(n), lift = half * spec.puff;
  used.forEach((i, k) => {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
    pos.set([x + nx * lift, y + ny * lift, z + nz * lift], k * 3); nor.set([nx, ny, nz], k * 3);
    rest.set([(x - midX) / half, (y - midY) / half, (z - midZ) / half], k * 3);
    cov[k] = cover[i];
  });
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute('aRest', new THREE.BufferAttribute(rest, 3)); geometry.setAttribute('aCover', new THREE.BufferAttribute(cov, 1));
  for (const name of ['skinIndex', 'skinWeight']) {
    const source = from.getAttribute(name), array = new source.array.constructor(n * 4);
    used.forEach((i, k) => { for (let c = 0; c < 4; c++) array[k * 4 + c] = source.getComponent(i, c); });
    geometry.setAttribute(name, new THREE.BufferAttribute(array, 4, source.normalized));
  }
  geometry.setIndex(kept.map(i => remap.get(i)));
  const material = coatMaterial(spec);
  const coat = new THREE.SkinnedMesh(geometry, material);
  coat.castShadow = mesh.castShadow; coat.frustumCulled = false;
  coat.position.copy(mesh.position); coat.quaternion.copy(mesh.quaternion); coat.scale.copy(mesh.scale);
  mesh.parent.add(coat);
  coat.bind(mesh.skeleton, mesh.bindMatrix);
  return { object: coat, dispose: () => { coat.parent?.remove(coat); geometry.dispose(); material.dispose(); } };
}

/** A coat by itself, on a dog-shaped dummy (for its picture in the Shop): about three units long, on y = 0 */
export function coatSample(id) {
  const spec = COATS[id];
  if (!spec) return null;
  const geometry = new THREE.CapsuleGeometry(0.5, 1.5, 16, 40).rotateX(Math.PI / 2);
  const p = geometry.getAttribute('position'), rest = new Float32Array(p.count * 3), cov = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 2, y = p.getY(i) * 2, z = p.getZ(i) * 2;
    rest.set([x, y, z], i * 3);
    cov[i] = Math.min(Math.max(0, Math.min(1, 0.5 + (y + 0.55 - spec.under * 0.5) / 0.3)), Math.max(0, Math.min(1, 0.5 + (1.75 - Math.abs(z)) / 0.3)));
  }
  geometry.setAttribute('aRest', new THREE.BufferAttribute(rest, 3)); geometry.setAttribute('aCover', new THREE.BufferAttribute(cov, 1));
  const material = coatMaterial(spec), group = new THREE.Group();
  const mesh = new THREE.Mesh(geometry, material); mesh.position.y = 0.55; mesh.scale.setScalar(1.05);
  const dummyMaterial = new THREE.MeshStandardMaterial({ color: 0xb9a48a, roughness: 0.9 });
  const dummy = new THREE.Mesh(geometry, dummyMaterial); dummy.position.y = 0.55;
  group.add(dummy, mesh);
  group.userData.dispose = () => { geometry.dispose(); material.dispose(); dummyMaterial.dispose(); };
  return group;
}
