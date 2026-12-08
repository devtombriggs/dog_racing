import * as THREE from 'three';

// A glow in place of a lamp (2026-12-08).  The effects that lit the road round a dog (Leo's lion, Grim's ghost-fire,
// Aztec's ancestors, Ralph's rockets, what Grim and Revenant wear) each used a real light.  Every time one came on or
// went off, or its dog went out of sight, the number of lights in the race changed, and three.js rebuilt every shader in
// it: the race stuck for half a second and more (Tom, 2026-12-08: "it seems to be sticking a bit").  A real light is
// also paid for by every pixel of the road and every dog, all race.
//
// This is a soft disc of coloured light that always faces the camera, drawn over what is behind it.  It takes the
// place of the lamp line for line: the same `intensity`, `position` and `dispose()`.
//
//   const lamp = glowLamp(0xffa520, 0, 16);     lamp.intensity = 9;     parent.add(lamp);     lamp.dispose();

let picture = null;
function glowPicture() {
  if (picture) return picture;
  const size = 64, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d'), fade = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  fade.addColorStop(0.6, 'rgba(255,255,255,0.14)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
  pen.fillStyle = fade; pen.fillRect(0, 0, size, size);
  picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  return picture;
}

/** colour, intensity and distance as a THREE.PointLight's (the fourth, its decay, is not needed) */
export function glowLamp(colour, intensity = 0, distance = 10) {
  const material = new THREE.SpriteMaterial({ map: glowPicture(), color: colour, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const glow = new THREE.Sprite(material);
  glow.scale.setScalar(distance * 0.55);
  glow.renderOrder = 3;
  glow.frustumCulled = false;
  let level = 0;
  Object.defineProperty(glow, 'intensity', {
    get: () => level,
    // (a lamp of 10 was a strong one: that is a glow at about a third)
    set: (value) => { level = value; material.opacity = Math.min(0.5, Math.max(0, value) * 0.032); },
  });
  glow.intensity = intensity;
  glow.dispose = () => material.dispose();
  return glow;
}
