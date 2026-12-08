// Treat Boxes on any map: the floating crates (model built by treat_box/create_treat_box.py) at the
// spots in shared/treatBoxes.js.  The server decides when a crate is taken and when it comes back;
// this only draws them.
//
// All of a map's crates are drawn together (2026-12-08): each of the model's nine parts is one herd of every crate, so a
// map of 48 crates is 9 things to draw, where it was 432, with one clock in place of 48.  The crate's own Idle clip (it
// bobs and turns) is read for each crate at its own point in the clip, as before, so that a row does not turn together.
//
//   const boxes = createTreatBoxes({ scene, mapId });
//   boxes.setVisible(id, visible);   // from the server's 'treatBoxChanged'
//   boxes.update(seconds);           // each frame
//   boxes.dispose();
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TREAT_BOXES_BY_MAP, TREAT_BOX_SCALE } from '../../shared/treatBoxes.js';

const POP_SECONDS = 0.25;        // a crate that comes back grows to its size in this long

export function createTreatBoxes({ scene, mapId, model = '/models/treat_box.glb' }) {
  const definitions = TREAT_BOXES_BY_MAP[mapId] ?? [];
  const holder = new THREE.Group(); holder.name = 'TreatBoxes'; scene.add(holder);
  const hidden = new Set(), index = new Map(definitions.map((definition, n) => [definition.id, n]));
  const size = new Float32Array(definitions.length).fill(1);        // 0 (taken) to 1
  const herds = [];
  let last = null, clock = 0, disposed = false, pose = null;

  if (definitions.length) {
    new GLTFLoader().loadAsync(model).then(gltf => {
      if (disposed) return;
      const root = gltf.scene.getObjectByName('TreatBox_ROOT') ?? gltf.scene;
      gltf.scene.updateMatrixWorld(true);
      // each part, in the root's own space, as one herd of every crate
      const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
      root.traverse((part) => {
        if (!part.isMesh) return;
        // (the flash a crate gives when it is taken is kept at nothing in the model until then: it is not drawn)
        if (part.getWorldScale(new THREE.Vector3()).x < 0.05) return;
        const geometry = part.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, part.matrixWorld));
        const herd = new THREE.InstancedMesh(geometry, part.material, definitions.length);
        herd.name = `TreatBoxes_${part.name}`;
        herd.frustumCulled = false; herd.userData.keepWhole = true;      // (they move every frame: game/herdChunks.js leaves them)
        holder.add(herd); herds.push(herd);
      });
      // the Idle clip moves and turns the root: read it for each crate at its own time
      const idle = THREE.AnimationClip.findByName(gltf.animations, 'Idle');
      const track = ending => idle?.tracks.find(each => each.name.startsWith(root.name) && each.name.endsWith(ending));
      const move = track('.position')?.createInterpolant(), turn = track('.quaternion')?.createInterpolant();
      pose = {
        duration: idle?.duration || 1, move, turn,
        restAt: root.position.clone(), restTurn: root.quaternion.clone(), rootScale: root.scale.clone(),
        // (where the root itself sits in the model: usually nowhere, but it is the model's to say)
        above: new THREE.Matrix4().copy(root.parent?.matrixWorld ?? new THREE.Matrix4()),
      };
      place(0);
    }).catch(err => console.warn('[TreatBoxes] model failed to load:', err));
  }

  const box = new THREE.Matrix4(), local = new THREE.Matrix4(), whole = new THREE.Matrix4();
  const at = new THREE.Vector3(), turned = new THREE.Quaternion(), scale = new THREE.Vector3(), boxTurn = new THREE.Quaternion(), boxScale = new THREE.Vector3();
  function place(dt) {
    if (!pose || !herds.length) return;
    definitions.forEach((definition, n) => {
      const want = hidden.has(definition.id) ? 0 : 1;
      size[n] = want ? Math.min(1, size[n] + dt / POP_SECONDS) : 0;
      const time = (clock + (n * 0.618) % 1 * pose.duration) % pose.duration;     // out of step, so a row doesn't spin together
      if (pose.move) at.fromArray(pose.move.evaluate(time)); else at.copy(pose.restAt);
      if (pose.turn) turned.fromArray(pose.turn.evaluate(time)); else turned.copy(pose.restTurn);
      local.compose(at, turned, scale.copy(pose.rootScale));
      boxTurn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, definition.rotationY);
      box.compose(at.fromArray(definition.position), boxTurn, boxScale.setScalar(TREAT_BOX_SCALE * Math.max(0.0001, size[n])));
      whole.multiplyMatrices(box, pose.above).multiply(local);
      for (const herd of herds) herd.setMatrixAt(n, whole);
    });
    for (const herd of herds) herd.instanceMatrix.needsUpdate = true;
  }

  return {
    group: holder,
    setVisible(id, visible) {
      if (visible) hidden.delete(id); else hidden.add(id);
      if (!visible && index.has(id)) size[index.get(id)] = 0;
    },
    update(seconds) {
      const dt = last === null ? 0 : Math.min(Math.max(seconds - last, 0), 0.1); last = seconds;
      clock += dt;
      place(dt);
    },
    dispose() {
      disposed = true;
      scene.remove(holder);
      const seen = new Set();
      for (const herd of herds) {
        herd.geometry.dispose();
        for (const m of Array.isArray(herd.material) ? herd.material : [herd.material]) {
          if (seen.has(m)) continue;
          seen.add(m);
          for (const k in m) if (m[k]?.isTexture) m[k].dispose();
          m.dispose();
        }
        herd.dispose();
      }
    },
  };
}
