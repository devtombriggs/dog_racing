// A page for looking at the cosmetics while they are being made (not part of the game: cosmetics-gallery.html, dev server only).
//   ?items=hat_santa,hat_crown      those things by themselves, in a row (any builder: hats, neckwear, back pieces, rides)
//   ?dogs=gsp,ralph&wear=head:hat_santa,back:back_cape     those dogs wearing that
//   &view=back|front|side|top       where the camera is          &skid=1  the dogs in their skid (to see a ride)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/Addons.js';
import { DOGS } from '../config/dogs.js';
import { DogAvatar } from '../game/dogs/DogAvatar.js';
import { wear, tickCosmetics, standalone } from './cosmetics.js';
import { SHOP_ITEM, SHOP_ITEMS } from '../../shared/shop.js';

const q = new URLSearchParams(location.search), list = name => (q.get(name) ?? '').split(',').filter(Boolean);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x5d8fd6);
// (the race's own light: a sky light and a sun, no reflections map)
scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7a5a, 1.6));
const sun = new THREE.DirectionalLight(0xfff2d6, 2.4); sun.position.set(4, 8, 5); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6a8f58, roughness: 1 })); scene.add(ground);
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 400);
window.__g = { scene, get avatars() { return avatars; } };
const view = q.get('view') ?? 'front', things = [], avatars = [];

const place = (object, i) => { object.position.x = i * 60; };
const items = list('items');
items.forEach((id, i) => { const made = standalone(id); if (!made) { console.warn('no builder for', id); return; } made.position.y = 0.02; place(made, i); scene.add(made); things.push(made); });
const dogs = list('dogs').flatMap(id => (id === 'all' ? Object.keys(DOGS) : [id]));
const worn = Object.fromEntries(list('wear').map(pair => pair.split(':')));
const loader = new GLTFLoader();
// ?dog=gsp&each=neck_bandana,neck_bell,... : that dog once for each thing, wearing it (each=slot:head for every hat)
const each = list('each').flatMap(id => (id.startsWith('slot:') ? SHOP_ITEMS.filter(item => item.slot === id.slice(5)).map(item => item.id) : [id]));
const wears = [];
for (const id of each) { dogs.push(q.get('dog') ?? 'gsp'); wears[dogs.length - 1] = { [SHOP_ITEM[id].slot]: id }; }
let pending = dogs.length;
dogs.forEach((dogId, i) => {
  const avatar = new DogAvatar({ id: `g${i}`, dogId, config: DOGS[dogId], scene });
  place(avatar.group, items.length + i);
  avatar.load(loader, { castShadow: false, wanted: () => true, onError: console.error, onLoaded: () => { avatar.play('Idle')?.play(); avatar.mixer.update(0); wear(avatar, wears[i] ?? worn); avatars.push(avatar); pending--; } });

});
// every thing has a tile of the picture to itself, with the camera set for it
//   &focus=head|body|neck|back (dogs)   &zoom=1.4 (closer)   &cols=6
const subjects = () => [...things.map(object => ({ object })), ...avatars.map(avatar => ({ object: avatar.group, avatar }))].sort((a, b) => a.object.position.x - b.object.position.x);
const dirs = { front: [0.25, 0.3, 1], back: [-0.2, 0.45, -1], side: [1, 0.25, 0.2], top: [0, 1, 0.3], chase: [0, 0.42, -1], quarter: [0.8, 0.4, 0.8], rear: [0.7, 0.45, -0.8] };
const at = new THREE.Vector3();
function frame() {
  const all = subjects(), cols = Math.min(Math.max(all.length, 1), Number(q.get('cols') ?? 6)), rows = Math.ceil(all.length / cols) || 1;
  const w = innerWidth / cols, h = innerHeight / rows, zoom = Number(q.get('zoom') ?? 1), focus = q.get('focus') ?? 'body';
  renderer.setScissorTest(true);
  all.forEach(({ object, avatar }, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    renderer.setViewport(col * w, innerHeight - (row + 1) * h, w, h); renderer.setScissor(col * w, innerHeight - (row + 1) * h, w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    let far = 3.4, target = at.copy(object.position).setY(Number(q.get('y') ?? 0.45));
    if (avatar) {
      const scale = avatar.config.scale;
      const bone = { head: 'head', neck: 'neck1', back: 'spine2' }[focus];
      if (bone && avatar.bones[bone]) { avatar.bones[bone].getWorldPosition(target); far = scale * (focus === 'head' ? 0.85 : 1.2); if (focus === 'head') target.y += scale * 0.05; }
      else { avatar.bones.spine2.getWorldPosition(target); far = scale * 2.3; }
    }
    const d = new THREE.Vector3(...(dirs[view] ?? dirs.front)).normalize();
    camera.position.copy(target).addScaledVector(d, far / zoom); camera.lookAt(target);
    renderer.render(scene, camera);
  });
  renderer.setScissorTest(false);
}
const clock = new THREE.Clock();
const speed = Number(q.get('speed') ?? 0);
(function tick() {
  requestAnimationFrame(tick);
  const delta = Math.min(clock.getDelta(), 0.1);
  for (const thing of things) thing.userData.update?.(delta, speed);
  for (const avatar of avatars) { avatar.mixer?.update(delta); tickCosmetics(avatar, delta, speed); }
  frame();
  document.getElementById('tag').textContent = pending ? 'loading…' : 'ready';
}());
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
