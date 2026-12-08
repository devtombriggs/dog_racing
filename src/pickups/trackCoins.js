import * as THREE from 'three';
import { TRACK_COINS, coinSpots } from '../../shared/trackCoins.js';

// The coins on the road (shared/trackCoins.js), as you see them: gold coins with a paw on each, turning, in rows.  All of
// a map's coins are one mesh.  The server says when one is taken (take); it is back, with a pop, after the time it gives.
//
//   const coins = createTrackCoins({ scene, mapId });
//   coins.take(index, backMs);     each frame: coins.update(delta);     coins.dispose();
export function createTrackCoins({ scene, mapId }) {
  const spots = coinSpots(mapId);
  // the coin's face: gold, with a rim and a paw
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffc531'; ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#c98a12'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(64, 64, 52, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#c98a12';
  ctx.beginPath(); ctx.ellipse(64, 76, 19, 15, 0, 0, Math.PI * 2); ctx.fill();
  for (const [x, y] of [[40, 56], [54, 40], [74, 40], [88, 56]]) { ctx.beginPath(); ctx.ellipse(x, y, 7.5, 9, 0, 0, Math.PI * 2); ctx.fill(); }
  const face = new THREE.CanvasTexture(canvas); face.colorSpace = THREE.SRGBColorSpace;
  const gold = { roughness: 0.3, metalness: 0.3, emissive: 0x6b4300, emissiveIntensity: 0.6 };
  const materials = [new THREE.MeshStandardMaterial({ color: 0xe0a51e, ...gold }), new THREE.MeshStandardMaterial({ color: 0xffffff, map: face, ...gold }), new THREE.MeshStandardMaterial({ color: 0xffffff, map: face, ...gold })];
  const geometry = new THREE.CylinderGeometry(0.5, 0.5, 0.09, 28).rotateX(Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geometry, materials, Math.max(1, spots.length));
  mesh.count = spots.length; mesh.frustumCulled = false; mesh.userData.keepWhole = true; mesh.castShadow = false;
  scene.add(mesh);
  const back = new Float64Array(spots.length), grow = new Float32Array(spots.length).fill(1);
  const at = new THREE.Object3D();
  let turn = 0;
  const place = () => {
    spots.forEach((spot, i) => {
      at.position.set(spot.x, spot.y + TRACK_COINS.height + Math.sin(turn * 1.3 + spot.row) * 0.08, spot.z);
      at.rotation.y = turn + i * 0.35;
      at.scale.setScalar(Math.max(0.0001, grow[i]));
      at.updateMatrix(); mesh.setMatrixAt(i, at.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  place();
  return {
    take(index, backMs) { if (index >= 0 && index < spots.length) { back[index] = performance.now() + backMs; grow[index] = 0; } },
    update(delta) {
      turn += delta * 2.6;
      const now = performance.now();
      for (let i = 0; i < spots.length; i++) if (grow[i] < 1 && now >= back[i]) grow[i] = Math.min(1, grow[i] + delta * 5);
      place();
    },
    dispose() { scene.remove(mesh); geometry.dispose(); face.dispose(); materials.forEach(m => m.dispose()); },
  };
}
