import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The modelling kit every cosmetic is built with (hats.js, neckwear.js, backpieces.js, rides.js): smooth, well-divided
// shapes, cloth that looks like cloth and metal that looks like metal under the game's lighting (ACES, no environment
// map: so metalness is kept low and gold gets a little glow of its own), and one way of throwing it all away again.
//
//   const k = kit();
//   k.add(geometry, material, { at: [x, y, z], turn: [rx, ry, rz], scale });     // a part
//   k.group                                   // the whole thing
//   k.animate((delta, speed, time) => ...);   // if it moves (a propeller, a cape, wings)
//   return k.done();                          // the group, with userData.dispose and userData.update

export function kit(name = 'Cosmetic') {
  const group = new THREE.Group(); group.name = name;
  const owned = new Set(), movers = [];
  const own = (thing) => { if (thing) owned.add(thing); return thing; };
  const api = {
    group,
    own,
    add(geometry, material, { at, turn, scale, parent = group, shadow = true } = {}) {
      const mesh = new THREE.Mesh(own(geometry), own(material));
      if (material.map) own(material.map);
      if (material.bumpMap) own(material.bumpMap);
      if (at) mesh.position.set(...at);
      if (turn) mesh.rotation.set(...turn);
      if (scale != null) { if (Array.isArray(scale)) mesh.scale.set(...scale); else mesh.scale.setScalar(scale); }
      mesh.castShadow = shadow;
      parent.add(mesh);
      return mesh;
    },
    holder(parent = group, at = null) { const g = new THREE.Group(); if (at) g.position.set(...at); parent.add(g); return g; },
    animate(step) { movers.push(step); },
    done() {
      let time = 0;
      // (a thing that does not move is made one mesh to each of its materials: Berri's garland was 156 things to draw)
      if (!movers.length) for (const made of flatten(group)) own(made);
      group.userData.dispose = () => { for (const thing of owned) thing.dispose?.(); };
      group.userData.update = movers.length ? (delta, speed = 0) => { time += delta; for (const step of movers) step(delta, speed, time); } : null;
      return group;
    },
  };
  return api;
}

// ---------- one mesh to a material
// Every part of `group` that is drawn the same way (the same material, or two plain ones that match in every setting) is
// put together into one mesh, in the group's own space.  Returns the geometries it made, to be thrown away with the rest.
const SETTINGS = ['type', 'roughness', 'metalness', 'emissiveIntensity', 'opacity', 'transparent', 'side', 'flatShading', 'vertexColors', 'depthWrite', 'blending', 'toneMapped', 'alphaTest', 'wireframe', 'envMapIntensity', 'clearcoat', 'sheen', 'transmission', 'bumpScale'];
const MAPS = ['map', 'bumpMap', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'aoMap', 'envMap'];
function drawnAs(material) {
  if (Array.isArray(material) || MAPS.some(name => material[name]) || material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return material.uuid;
  return [...SETTINGS.map(name => material[name]), material.color?.getHex(), material.emissive?.getHex(), material.sheenColor?.getHex()].join('|');
}
export function flatten(group) {
  group.updateMatrixWorld(true);
  const inward = new THREE.Matrix4().copy(group.matrixWorld).invert(), buckets = new Map(), made = [];
  group.traverse((part) => {
    if (!part.isMesh || part.isSkinnedMesh || part.isInstancedMesh || Array.isArray(part.material) || !part.visible || part.userData.keep) return;
    for (let up = part.parent; up && up !== group; up = up.parent) if (!up.visible || up.userData.keep) return;
    const key = drawnAs(part.material);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(part);
  });
  for (const parts of buckets.values()) {
    if (parts.length < 2) continue;
    const textured = MAPS.some(name => parts[0].material[name]);
    if (textured && !parts.every(part => part.geometry.getAttribute('uv'))) continue;
    const pieces = parts.map((part) => {
      const matrix = new THREE.Matrix4().multiplyMatrices(inward, part.matrixWorld);
      const source = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
      const piece = new THREE.BufferGeometry();
      piece.setAttribute('position', source.getAttribute('position'));
      if (!source.getAttribute('normal')) source.computeVertexNormals();
      piece.setAttribute('normal', source.getAttribute('normal'));
      if (textured) piece.setAttribute('uv', source.getAttribute('uv'));
      piece.applyMatrix4(matrix);
      // (a part that was mirrored has its faces the wrong way round: turn each one back)
      if (matrix.determinant() < 0) {
        for (const name of Object.keys(piece.attributes)) {
          const attribute = piece.getAttribute(name), size = attribute.itemSize, array = attribute.array;
          for (let i = 0; i + 2 < attribute.count; i += 3) for (let k = 0; k < size; k++) { const b = (i + 1) * size + k, c = (i + 2) * size + k, held = array[b]; array[b] = array[c]; array[c] = held; }
        }
      }
      return piece;
    });
    const geometry = mergeGeometries(pieces, false);
    for (const piece of pieces) piece.dispose();
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, parts[0].material);
    mesh.name = `${group.name}_${parts[0].material.name || 'parts'}`;
    mesh.castShadow = parts.some(part => part.castShadow); mesh.receiveShadow = parts.some(part => part.receiveShadow);
    mesh.renderOrder = parts[0].renderOrder;
    for (const part of parts) part.removeFromParent();
    group.add(mesh);
    made.push(geometry);
  }
  return made;
}

// ---------- materials
const base = (color, o) => ({ color, roughness: 0.7, metalness: 0, ...o });
export const plain = (color, o = {}) => new THREE.MeshStandardMaterial(base(color, o));
/** Cloth with a nap (felt, velvet, wool, fur): lit along its edges, as fabric is */
export const cloth = (color, o = {}) => new THREE.MeshPhysicalMaterial({ ...base(color, { roughness: 0.92 }), sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45), ...o });
/** Cloth that lies flat (a cape, a carpet, a flag): hardly any sheen, which would wash a flat sheet out seen edge-on */
export const flatCloth = (color, o = {}) => cloth(color, { sheen: 0.15, roughness: 0.8, ...o });
export const shiny = (color, o = {}) => new THREE.MeshPhysicalMaterial({ ...base(color, { roughness: 0.22 }), clearcoat: 0.8, clearcoatRoughness: 0.2, ...o });
export const gold = (o = {}) => new THREE.MeshStandardMaterial({ color: 0xffc531, roughness: 0.3, metalness: 0.3, emissive: 0x6b4300, emissiveIntensity: 0.55, ...o });
export const steel = (o = {}) => new THREE.MeshStandardMaterial({ color: 0xc9ced8, roughness: 0.34, metalness: 0.3, emissive: 0x20242c, emissiveIntensity: 0.5, ...o });
export const glow = (color, strength = 1, o = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: strength, roughness: 0.4, ...o });

// ---------- textures drawn here (no files)
/** draw(ctx, size) paints a square canvas; returns a texture of it */
export function painted(size, draw, { repeat = [1, 1], wrap = true } = {}) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (wrap) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  return texture;
}
const css = hex => `#${new THREE.Color(hex).getHexString()}`;
export const paint = {
  fill(ctx, size, hex) { ctx.fillStyle = css(hex); ctx.fillRect(0, 0, size, size); },
  /** stripes across (bands of colour down the canvas: round a hat, along a scarf) */
  bands(ctx, size, colours, weights = null) {
    const total = (weights ?? colours.map(() => 1)).reduce((a, b) => a + b, 0);
    let y = 0;
    colours.forEach((hex, i) => { const h = size * (weights?.[i] ?? 1) / total; ctx.fillStyle = css(hex); ctx.fillRect(0, y, size, h + 1); y += h; });
  },
  /** stripes up and down (gores of a cap) */
  gores(ctx, size, colours) { const w = size / colours.length; colours.forEach((hex, i) => { ctx.fillStyle = css(hex); ctx.fillRect(i * w, 0, w + 1, size); }); },
  dots(ctx, size, hex, { count = 5, radius = 0.06 } = {}) {
    ctx.fillStyle = css(hex);
    const step = size / count;
    for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) { ctx.beginPath(); ctx.arc((i + (j % 2 ? 0.5 : 0)) * step + step * 0.25, j * step + step / 2, size * radius, 0, Math.PI * 2); ctx.fill(); }
  },
  star(ctx, x, y, r, hex, points = 5) {
    ctx.fillStyle = css(hex); ctx.beginPath();
    for (let i = 0; i < points * 2; i++) { const a = i * Math.PI / points - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  },
  /** fine speckle: the tooth of felt, straw, knitting (drawn over a filled canvas) */
  grain(ctx, size, strength = 0.12, seed = 1) {
    let s = seed * 9301 + 49297;
    const next = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let i = 0; i < size * size * 0.35; i++) { ctx.fillStyle = `rgba(${next() < 0.5 ? '0,0,0' : '255,255,255'},${next() * strength})`; ctx.fillRect(next() * size, next() * size, 1.5, 1.5); }
  },
  paw(ctx, x, y, r, hex) {
    ctx.fillStyle = css(hex);
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.3, r * 0.62, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    for (const [dx, dy] of [[-0.62, -0.25], [-0.22, -0.7], [0.22, -0.7], [0.62, -0.25]]) { ctx.beginPath(); ctx.ellipse(x + dx * r, y + dy * r, r * 0.22, r * 0.28, dx * 0.5, 0, Math.PI * 2); ctx.fill(); }
  },
};

// ---------- shapes
const V2 = (x, y) => new THREE.Vector2(x, y);
/** Turned on a lathe: profile [[radius, height], ...] from the bottom up */
export const lathe = (profile, segments = 48) => new THREE.LatheGeometry(profile.map(([r, y]) => V2(Math.max(r, 0.0001), y)), segments);
/** A smooth curve through profile points (for a lathe): more points, rounded */
export function rounded(profile, steps = 6) {
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => V2(r, y)));
  return curve.getPoints(profile.length * steps).map(p => [p.x, p.y]);
}
export const ball = (radius = 0.5, detail = 24) => new THREE.SphereGeometry(radius, detail, Math.max(8, Math.round(detail * 0.7)));

/** Move every corner of a geometry: move(x, y, z) returns [x, y, z].  Its shading is worked out again after */
export function reshape(geometry, move) {
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const [x, y, z] = move(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, x, y, z); }
  p.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/** Fluffed up: every corner pushed in or out along its own direction by a lumpy amount (fur trim, a pompom, a cloud) */
export function fluff(source, amount = 0.05, lumps = 9) {
  // (welded first, so that the lumps are soft all the way round: no seam where the shape was sewn up)
  source.deleteAttribute('uv'); source.deleteAttribute('normal');
  const geometry = mergeVertices(source, 1e-4);
  source.dispose();
  geometry.computeVertexNormals();
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const bump = Math.sin(x * lumps * 1.7 + y * 3.1) * Math.sin(y * lumps * 2.3 + z * 1.3) * Math.sin(z * lumps * 1.9 + x * 2.7)
      + 0.5 * Math.sin(x * lumps * 4.1 + 1) * Math.sin(y * lumps * 3.7 + 2) * Math.sin(z * lumps * 4.3 + 3);
    p.setXYZ(i, x + n.getX(i) * bump * amount, y + n.getY(i) * bump * amount, z + n.getZ(i) * bump * amount);
  }
  p.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A tube along a path whose thickness changes on the way (a horn, a tail of a scarf, a string, a stalk).
 *   points   [[x, y, z], ...] the path (smoothed)
 *   radius   t => its radius there (t: 0 at the start to 1 at the end)
 *   flat     squash it across (1: round)
 */
export function tube(points, radius, { along = 28, round = 14, flat = 1, capped = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(along, false);
  const positions = [], index = [], uvs = [];
  const at = new THREE.Vector3();
  for (let i = 0; i <= along; i++) {
    const t = i / along, r = radius(t);
    curve.getPointAt(t, at);
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= round; j++) {
      const a = j / round * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r * flat;
      positions.push(at.x + N.x * c + B.x * s, at.y + N.y * c + B.y * s, at.z + N.z * c + B.z * s);
      uvs.push(j / round, t);
    }
  }
  const ring = round + 1;
  for (let i = 0; i < along; i++) for (let j = 0; j < round; j++) {
    const a = i * ring + j, b = a + ring;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  if (capped) {
    for (const [i, flip] of [[0, false], [along, true]]) {
      curve.getPointAt(i / along, at);
      const centre = positions.length / 3;
      positions.push(at.x, at.y, at.z); uvs.push(0.5, i / along);
      for (let j = 0; j < round; j++) { const a = i * ring + j; if (flip) index.push(centre, a, a + 1); else index.push(centre, a + 1, a); }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A flat outline given thickness and softened edges.  outline: [[x, y], ...] (closed for you).  It lies in x/y, thick in z, centred */
export function slab(outline, thick = 0.05, { bevel = 0.012, curve = 12, smooth = false } = {}) {
  const shape = new THREE.Shape();
  if (smooth) shape.splineThru(outline.map(([x, y]) => V2(x, y)).concat([V2(...outline[0])]));
  else { shape.moveTo(...outline[0]); for (const [x, y] of outline.slice(1)) shape.lineTo(x, y); shape.closePath(); }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: curve });
  geometry.translate(0, 0, -thick / 2);
  return geometry;
}

/** A flower: petals round a middle.  One unit across */
export function flower(k, { petal = 0xff7eb6, middle = 0xffd23f, petals = 6, at = [0, 0, 0], turn = null, scale = 1, parent = k.group } = {}) {
  const holder = k.holder(parent, at);
  if (turn) holder.rotation.set(...turn);
  holder.scale.setScalar(scale);
  const petalGeometry = k.own(ball(0.5, 14)), petalMaterial = k.own(cloth(petal, { roughness: 0.75 }));
  for (let i = 0; i < petals; i++) {
    const a = i / petals * Math.PI * 2, mesh = new THREE.Mesh(petalGeometry, petalMaterial);
    mesh.position.set(Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3);
    mesh.scale.set(0.46, 0.14, 0.34); mesh.rotation.y = -a; mesh.castShadow = true;
    holder.add(mesh);
  }
  k.add(ball(0.17, 14), plain(middle, { roughness: 0.9 }), { at: [0, 0.05, 0], scale: [1, 0.7, 1], parent: holder });
  return holder;
}
