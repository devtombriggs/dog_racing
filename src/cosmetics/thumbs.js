import * as THREE from 'three';
import { standalone } from './cosmetics.js';
import { TRAILS, SHAPES } from './trails.js';

// The pictures of things in the Shop and the Garage: each is the thing itself (cosmetics.js standalone), drawn once by the
// same three.js that draws it in the race and kept as a picture, so what is on the card is what the dog will wear.
// A trail has no shape of its own: its picture is a sweep of its sparks, drawn on a canvas.
//
//   thumb(id)            the picture if it has been made already (a data: address), else null
//   makeThumb(id)        a promise of it (they are made one a frame, so a shelf of eighty does not freeze the page)

const SIZE = 192, made = new Map(), waiting = new Map();
let stage = null, queue = [], running = false, idle = null;

function getStage() {
  if (stage) return stage;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.05, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a94b8, 1.9));
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.4); sun.position.set(3, 6, 5); scene.add(sun);
  stage = { renderer, scene, camera };
  return stage;
}
// (the drawing surface is given back when nothing has been asked for in a while: a browser allows only so many)
function restLater() {
  clearTimeout(idle);
  idle = setTimeout(() => { if (queue.length || !stage) return; stage.renderer.dispose(); stage.renderer.forceContextLoss?.(); stage = null; }, 4000);
}

const VIEW = { head: [0.55, 0.42, 1], neck: [0.3, 0.3, 1], back: [0.9, 0.45, -0.75], body: [0.9, 0.5, -0.6], ride: [0.8, 0.75, 0.9] };

function draw(id, slot) {
  const thing = standalone(id);
  if (!thing) return null;
  const { renderer, scene, camera } = getStage();
  scene.add(thing);
  // (things that move are shown moving: a cape flying, a scarf streaming)
  for (let i = 0; i < 30; i++) thing.userData.update?.(1 / 30, 11);
  thing.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(thing), centre = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2 || 1;
  const way = new THREE.Vector3(...(VIEW[slot] ?? VIEW.head)).normalize();
  camera.position.copy(centre).addScaledVector(way, radius / Math.sin(camera.fov * Math.PI / 360) * 1.02);
  camera.lookAt(centre);
  renderer.render(scene, camera);
  const picture = renderer.domElement.toDataURL('image/png');
  scene.remove(thing);
  thing.userData.dispose?.();
  restLater();
  return picture;
}

function drawTrail(id) {
  const style = TRAILS[id];
  if (!style) return null;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d'), glyph = document.createElement('canvas'); glyph.width = glyph.height = 64;
  let seed = [...id].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7) % 2147483647;
  const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const count = style.shape ? 16 : 46;
  for (let i = 0; i < count; i++) {
    // a sweep from the bottom left up to the right, as a skid throws them
    const t = i / count, x = 18 + t * 150 + (next() - 0.5) * 34, y = 160 - Math.sin(t * 2.3) * 120 + (next() - 0.5) * 40;
    const size = (style.shape ? 26 + next() * 22 : 5 + next() * 9) * (0.6 + t * 0.6), colour = `#${style.colours[Math.floor(next() * style.colours.length)].toString(16).padStart(6, '0')}`;
    ctx.globalAlpha = 0.55 + next() * 0.45;
    if (style.shape && SHAPES[style.shape]) {
      const g = glyph.getContext('2d'); g.clearRect(0, 0, 64, 64); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.strokeStyle = '#fff';
      SHAPES[style.shape](g, 64);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = colour; g.fillRect(0, 0, 64, 64);
      ctx.save(); ctx.translate(x, y); ctx.rotate((next() - 0.5) * 0.9); ctx.shadowColor = colour; ctx.shadowBlur = 8; ctx.drawImage(glyph, -size / 2, -size / 2, size, size); ctx.restore();
    } else {
      ctx.shadowColor = colour; ctx.shadowBlur = 12; ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  return canvas.toDataURL('image/png');
}

export const thumb = id => made.get(id) ?? null;

function work() {
  const job = queue.shift();
  if (!job) { running = false; return; }
  let picture = null;
  try { picture = job.slot === 'trail' ? drawTrail(job.id) : draw(job.id, job.slot); } catch (error) { console.warn(`[Shop] no picture of ${job.id}:`, error); }
  made.set(job.id, picture);
  waiting.delete(job.id);
  job.resolve(picture);
  requestAnimationFrame(work);
}

export function makeThumb(id, slot) {
  if (made.has(id)) return Promise.resolve(made.get(id));
  if (waiting.has(id)) return waiting.get(id);
  const promise = new Promise((resolve) => { queue.push({ id, slot, resolve }); });
  waiting.set(id, promise);
  if (!running) { running = true; requestAnimationFrame(work); }
  return promise;
}
