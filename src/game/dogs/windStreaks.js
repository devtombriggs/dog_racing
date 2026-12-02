import * as THREE from 'three';

// Wind lines streaming back past a dog: the slipstream as it builds (faint, and only after it has been in another dog's
// wake for a while: shared/kartFeel.js), the slipstream's boost, and any other boost (the "speed lines").
// Thin lines of light, drawn round the dog and flying backwards; nothing at all at strength 0.
//
//   const wind = createWindStreaks(scene);
//   each frame: wind.update(delta, { group, yaw, size, strength (0 to 1), colour (hex), speed (m/s) });
//   wind.dispose();

const COUNT = 46;

export function createWindStreaks(scene) {
  const positions = new Float32Array(COUNT * 6), colours = new Float32Array(COUNT * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false; lines.visible = false;
  scene.add(lines);

  // each streak: where round the dog it is (angle, how far out), how far along (ahead to behind), how long, how bright
  const streaks = Array.from({ length: COUNT }, () => ({ angle: 0, out: 0, along: 0, long: 0, life: 0, bright: 0 }));
  const tint = new THREE.Color();
  let shown = 0;
  const renew = (s, anywhere) => {
    s.angle = Math.random() * Math.PI * 2;
    s.out = 0.75 + Math.random() * 1.1;
    s.along = anywhere ? 3.5 - Math.random() * 7 : 3.5 + Math.random() * 1.5;
    s.long = 0.7 + Math.random() * 1.5;
    s.bright = 0.35 + Math.random() * 0.65;
  };
  streaks.forEach(s => renew(s, true));

  return {
    update(delta, { group, yaw, size = 1, strength = 0, colour = 0xffffff, speed = 18 }) {
      // (eased, so that it comes and goes rather than switching)
      shown += (strength - shown) * (1 - Math.exp(-(strength > shown ? 5 : 9) * delta));
      if (shown < 0.01) { lines.visible = false; shown = strength > 0 ? shown : 0; return; }
      lines.visible = true;
      tint.set(colour);
      const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
      const at = group.position, reach = 0.55 + 0.45 * size, back = (18 + speed * 0.8) * delta;
      for (let i = 0; i < COUNT; i++) {
        const s = streaks[i];
        s.along -= back;
        if (s.along < -4.5) renew(s, false);
        // (only as many as its strength calls for: a faint slipstream is a few lines, a boost all of them)
        const lit = i < COUNT * Math.min(1, 0.25 + shown) ? 1 : 0;
        const side = Math.cos(s.angle) * s.out * reach, up = 0.25 + Math.abs(Math.sin(s.angle)) * s.out * reach * 0.9;
        const fade = Math.min(1, (3.5 - s.along) / 1.5) * Math.min(1, (s.along + 4.5) / 2);
        const light = lit * shown * s.bright * Math.max(0, fade);
        const k = i * 6;
        for (const [n, along] of [[0, s.along], [3, s.along - s.long * (0.6 + shown * 0.8)]]) {
          positions[k + n] = at.x + fx * along + lx * side;
          positions[k + n + 1] = at.y + up;
          positions[k + n + 2] = at.z + fz * along + lz * side;
          const head = n === 0 ? light : 0;      // (bright at its head, fading to nothing at its tail)
          colours[k + n] = tint.r * head; colours[k + n + 1] = tint.g * head; colours[k + n + 2] = tint.b * head;
        }
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
    dispose() { scene.remove(lines); geometry.dispose(); material.dispose(); },
  };
}
