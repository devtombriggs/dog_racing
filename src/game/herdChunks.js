import * as THREE from 'three';

// Scenery made of many copies of one thing (a wood's trees, a crowd, bushes: a THREE.InstancedMesh) is drawn all at
// once or not at all: one tree in view, and every tree on the map is drawn, twice where there are shadows.  This takes
// each such herd that stands still and deals its copies out into squares of the map, each square a herd of its own.
// A square out of the camera's view is not drawn, nor one beyond where the fog has hidden everything.
// (2026-12-08: Wendover Woods was drawing 1.3 million triangles from the start line, most of them trees behind the camera.)
//
//   const chunks = chunkHerds(scene);        once the map is built (herds that move are left as they are: see `settle`)
//   chunks.settle();                         a little later: any herd that has been moved since is put back as it was
//   each frame: chunks.update(camera, scene.fog);          chunks.dispose();
//
// A herd is left alone if it is small, is told to be (userData.keepWhole), or has copies in only one square.
const CELL = 64;            // metres: the least a square's side can be
const LEAST = 24;           // a herd of fewer copies than this is left whole
const ACROSS = 4;           // at most this many squares each way to a herd (so a herd is never more than 16 things to draw)
const LEAST_TRIANGLES = 6000;

export function chunkHerds(scene, { cell = CELL, least = LEAST, leastTriangles = LEAST_TRIANGLES } = {}) {
  const dealt = [];           // { herd, version, chunks: [InstancedMesh] }
  const all = [];             // every chunk: { mesh, centre, radius }
  const m = new THREE.Matrix4(), world = new THREE.Matrix4(), at = new THREE.Vector3(), colour = new THREE.Color();

  const herds = [];
  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    if (object.isInstancedMesh && object.visible && object.count >= least && !object.userData.keepWhole && !object.userData.herdChunk && !object.isSkinnedMesh && !object.morphTexture) herds.push(object);
  });

  for (const herd of herds) {
    // (not worth it for a herd of little things: more squares to draw than triangles saved)
    const index = herd.geometry.index, each = (index ? index.count : herd.geometry.getAttribute('position').count) / 3;
    if (each * herd.count < leastTriangles) continue;
    // where each copy stands, and how far the herd reaches: it is dealt into at most ACROSS squares each way
    const places = [];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < herd.count; i++) {
      herd.getMatrixAt(i, m);
      at.setFromMatrixPosition(world.multiplyMatrices(herd.matrixWorld, m));
      places.push([at.x, at.z]);
      x0 = Math.min(x0, at.x); x1 = Math.max(x1, at.x); z0 = Math.min(z0, at.z); z1 = Math.max(z1, at.z);
    }
    const side = Math.max(cell, (x1 - x0) / ACROSS, (z1 - z0) / ACROSS) + 0.001;
    const cells = new Map();
    for (let i = 0; i < herd.count; i++) {
      const key = `${Math.floor((places[i][0] - x0) / side)},${Math.floor((places[i][1] - z0) / side)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(i);
    }
    if (cells.size < 2) continue;
    const chunks = [];
    for (const members of cells.values()) {
      const chunk = new THREE.InstancedMesh(herd.geometry, herd.material, members.length);
      members.forEach((i, k) => {
        herd.getMatrixAt(i, m); chunk.setMatrixAt(k, m);
        if (herd.instanceColor) { herd.getColorAt(i, colour); chunk.setColorAt(k, colour); }
      });
      chunk.name = herd.name; chunk.userData = { ...herd.userData, herdChunk: true };
      chunk.castShadow = herd.castShadow; chunk.receiveShadow = herd.receiveShadow; chunk.renderOrder = herd.renderOrder;
      chunk.layers.mask = herd.layers.mask;
      chunk.customDepthMaterial = herd.customDepthMaterial; chunk.customDistanceMaterial = herd.customDistanceMaterial;
      chunk.position.copy(herd.position); chunk.quaternion.copy(herd.quaternion); chunk.scale.copy(herd.scale);
      chunk.matrixAutoUpdate = herd.matrixAutoUpdate; chunk.matrix.copy(herd.matrix);
      chunk.frustumCulled = true;
      herd.parent.add(chunk);
      chunk.updateMatrixWorld(true);
      chunk.computeBoundingSphere();
      const centre = chunk.boundingSphere.center.clone().applyMatrix4(chunk.matrixWorld);
      const radius = chunk.boundingSphere.radius * chunk.matrixWorld.getMaxScaleOnAxis();
      chunks.push(chunk); all.push({ mesh: chunk, centre, radius });
    }
    herd.visible = false;
    dealt.push({ herd, version: herd.instanceMatrix.version, chunks });
  }

  function putBack(entry) {
    for (const chunk of entry.chunks) {
      chunk.removeFromParent(); chunk.dispose();
      const k = all.findIndex(each => each.mesh === chunk);
      if (k >= 0) all.splice(k, 1);
    }
    entry.herd.visible = true;
    dealt.splice(dealt.indexOf(entry), 1);
  }

  let checked = 0;
  return {
    herds: dealt.length, chunks: all.length,
    /** A herd whose copies have been moved since it was dealt out (it is not standing still after all) is whole again */
    settle() { for (const entry of [...dealt]) if (entry.herd.instanceMatrix.version !== entry.version) putBack(entry); },
    /** Squares past the far edge of the fog are not drawn (the camera's own view is three.js's to cut by) */
    update(camera, fog = null) {
      if (++checked % 30 === 0) this.settle();          // (twice a second: cheap, and nothing is left wrong for long)
      const far = fog?.isFog ? fog.far : Infinity;
      if (far === Infinity && !this.hidAny) return;
      const eye = camera.position;
      for (const each of all) each.mesh.visible = eye.distanceTo(each.centre) - each.radius < far;
      this.hidAny = far !== Infinity;
    },
    dispose() { for (const entry of [...dealt]) putBack(entry); },
  };
}
