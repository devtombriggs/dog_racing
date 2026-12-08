import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// A dog's model is drawn once for each of its materials.  The older dogs have two (coat and eyes); the dogs with modelled
// gear have ten to fifteen (Sarge: eyes, pupils, ears, webbing, buckles, brass, khaki, rubber, lens...), each a plain
// colour, and each drawn again for the shadow.  This puts every plain-coloured part of a dog into one mesh: the colour,
// shine and glow that were each material's are written on to the corners of the mesh instead, and one material reads
// them back.  Parts with a picture on them (the coat, a patterned scarf) are left as they are.
//
//   mergeDogParts(model);       // once, when the model has loaded.  Returns how many parts were put together.
//
// The model's files are not changed: this is done as each dog is loaded.

// The one material: a standard one that takes its roughness, metalness and glow from each corner
export class DogPartsMaterial extends THREE.MeshStandardMaterial {
  constructor(parameters) {
    super(parameters);
    this.vertexColors = true;
  }
  onBeforeCompile(shader) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 partSurface;\nattribute vec3 partGlow;\nvarying vec2 vPartSurface;\nvarying vec3 vPartGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPartSurface = partSurface;\nvPartGlow = partGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPartSurface;\nvarying vec3 vPartGlow;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vPartSurface.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vPartSurface.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vPartGlow;');
  }
  customProgramCacheKey() { return 'dog-parts'; }
}

const MAPS = ['map', 'normalMap', 'bumpMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'aoMap'];
const plain = material => material?.isMeshStandardMaterial && !Array.isArray(material) && !material.transparent && material.opacity === 1
  && !material.alphaTest && !MAPS.some(name => material[name]) && !material.userData.keep;

/** least: a dog with fewer plain parts than this on a skeleton is left alone (nothing worth saving) */
export function mergeDogParts(model, { least = 3 } = {}) {
  const groups = new Map();
  model.traverse((part) => {
    if (!part.isSkinnedMesh || !plain(part.material) || part.morphTargetInfluences?.length || part.userData.cosmetic) return;
    const key = `${part.skeleton.uuid}|${part.parent?.uuid}|${part.material.side}|${part.material.flatShading}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(part);
  });
  let merged = 0;
  for (const parts of groups.values()) {
    const first = parts[0];
    // (only parts that sit in the same place the same way can share a mesh)
    const same = parts.filter(part => part.matrix.equals(first.matrix) && part.bindMatrix.equals(first.bindMatrix) && part.bindMode === first.bindMode);
    if (same.length < least) continue;
    const pieces = same.map((part) => {
      const source = part.geometry, count = source.getAttribute('position').count, material = part.material;
      const piece = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) piece.setAttribute(name, source.getAttribute(name));
      if (!piece.getAttribute('normal')) piece.computeVertexNormals();
      piece.setIndex(source.index ?? [...Array(count).keys()]);
      // colour (with the model's own corner colours, where the material used them), then shine, then glow
      const own = material.vertexColors ? source.getAttribute('color') : null;
      const colour = new Float32Array(count * 3), surface = new Float32Array(count * 2), glow = new Float32Array(count * 3);
      const c = material.color, e = material.emissive, strength = material.emissiveIntensity ?? 1;
      for (let i = 0; i < count; i++) {
        colour[i * 3] = c.r * (own ? own.getX(i) : 1); colour[i * 3 + 1] = c.g * (own ? own.getY(i) : 1); colour[i * 3 + 2] = c.b * (own ? own.getZ(i) : 1);
        surface[i * 2] = material.roughness; surface[i * 2 + 1] = material.metalness;
        glow[i * 3] = e.r * strength; glow[i * 3 + 1] = e.g * strength; glow[i * 3 + 2] = e.b * strength;
      }
      piece.setAttribute('color', new THREE.BufferAttribute(colour, 3));
      piece.setAttribute('partSurface', new THREE.BufferAttribute(surface, 2));
      piece.setAttribute('partGlow', new THREE.BufferAttribute(glow, 3));
      return piece;
    });
    let geometry;
    try { geometry = mergeGeometries(pieces, false); } catch { geometry = null; }
    if (!geometry) continue;
    const material = new DogPartsMaterial({ color: 0xffffff, roughness: 1, metalness: 1, side: first.material.side, flatShading: first.material.flatShading });
    material.name = 'Dog_Parts';
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = `${first.name || 'Dog'}_Parts`;
    mesh.bindMode = first.bindMode;
    mesh.position.copy(first.position); mesh.quaternion.copy(first.quaternion); mesh.scale.copy(first.scale);
    mesh.castShadow = same.some(part => part.castShadow); mesh.receiveShadow = same.some(part => part.receiveShadow);
    mesh.frustumCulled = first.frustumCulled; mesh.renderOrder = first.renderOrder;
    first.parent.add(mesh);
    mesh.bind(first.skeleton, first.bindMatrix);
    for (const part of same) part.removeFromParent();
    merged += same.length;
  }
  return merged;
}
