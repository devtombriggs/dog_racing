import * as THREE from 'three';
import { settings } from '../settings.js';

const SMOOTHNESS = 6;
const LOOK = { ahead: 2.6, intoBend: 1.6 };      // metres the camera looks up the road at full pace, and into a bend at full lock
const JOLT = { sway: 0.32 };                    // metres the camera is thrown by the hardest knock

// The camera behind the player's dog
export class ChaseCamera {
  // target: the dog's group.  A small dog gets a closer, lower camera so it is not lost on screen.
  // heading(): the way the dog is travelling (radians), which the camera sits behind; by default the way the group
  // faces.  (In a drift the dog's nose and its travel part company: the camera follows the travel, so it does not
  // swing out sideways)
  // view: { closer, look } (touch.js phoneView): on a phone the camera is nearer the dog and looks further up the road
  // confine(place, dog): moves `place` (where the camera is, or is going) to somewhere it may be: indoors, inside the walls
  constructor(camera, target, config, heading = null, view = null, confine = null) {
    this.confine = confine;
    this.view = view;
    this.camera = camera;
    this.target = target;
    this.heading = heading ?? (() => target.rotation.y);
    this.turn = new THREE.Quaternion();
    this.offset = new THREE.Vector3(...(config.cameraOffset || [0, 4, -8])).multiplyScalar(view?.closer ?? 1);
    this.lookHeight = (config.cameraLookHeight ?? 1.5) + (view?.look ?? 0);
    // how many times further back than usual (and higher): Nacho, grown to a giant, has to fit in the picture.  Set `reach`;
    // the camera eases to it
    this.reach = 1; this.reached = 1;
    this.rear = false;       // looking behind: the camera is in front of the dog, looking back past it
    // What the dog is doing, for the camera to answer (2026-12-08; set each frame by the race, all optional):
    //   pace    0 standing to 1 flat out, and beyond in a boost: the camera looks further up the road the faster it goes
    //   turning how hard it is turning, -1 right to 1 left: the camera looks a little into the bend
    this.pace = 0; this.turning = 0;
    this.ahead = 0; this.lean = 0;      // (eased)
    this.jolt = 0; this.joltAt = 0;     // a knock: how hard (0 to 1), and how long ago (seconds)
    this.dip = 0;                       // a landing: the camera sinks this far (m) and comes back

    this.snap();
    camera.lookAt(target.position.x, target.position.y + this.lookHeight, target.position.z);
  }

  #place() {
    this.turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, this.heading());
    // (the player's own camera distance and height, src/settings.js: further back is higher too)
    const offset = this.offset.clone().multiplyScalar(this.reached * settings.state.cameraDistance);
    offset.y *= settings.state.cameraHeight;
    if (this.rear) offset.z = -offset.z;
    return this.target.position.clone().add(offset.applyQuaternion(this.turn));
  }

  // Another dog to sit behind (watching the rest of the race once home: Race.js), or the player's own again
  follow(target, config, heading = null) {
    this.target = target;
    this.heading = heading ?? (() => target.rotation.y);
    this.offset.set(...(config.cameraOffset || [0, 4, -8])).multiplyScalar(this.view?.closer ?? 1);
    this.lookHeight = (config.cameraLookHeight ?? 1.5) + (this.view?.look ?? 0);
    this.snap();
  }

  // Straight to its place behind the dog (a respawn can be far away)
  snap() {
    const place = this.#place();
    this.confine?.(place, this.target.position);
    this.camera.position.copy(place);
  }

  // Widen or narrow the view towards `fov` (wider when boosted or flying)
  easeFov(fov, delta) {
    const camera = this.camera;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-8 * delta));
      camera.updateProjectionMatrix();
    }
  }

  // rigid: stay locked behind the dog (while it is fired through the air) instead of easing after it
  update(delta, rigid, rear = false) {
    if (rear !== this.rear) { this.rear = rear; this.snap(); }
    this.reached += (this.reach - this.reached) * (1 - Math.exp(-5 * delta));
    const place = this.#place();
    this.confine?.(place, this.target.position);
    // (how closely it follows is the player's to set: src/settings.js `cameraFollow`)
    if (rigid) this.camera.position.copy(place);
    else this.camera.position.lerp(place, 1 - Math.exp(-SMOOTHNESS * settings.state.cameraFollow * delta));
    // (and where it has got to on the way there: easing round a corner must not take it through the wall either)
    this.confine?.(this.camera.position, this.target.position);

    const lookTarget = this.target.position.clone();
    lookTarget.y += this.lookHeight * this.reached;
    // Up the road, and a little into the bend: the faster the dog, the further ahead of it the camera looks
    const calm = settings.state.reducedMotion;
    this.ahead += ((rear ? 0 : Math.min(1.3, this.pace) * LOOK.ahead) - this.ahead) * (1 - Math.exp(-3 * delta));
    this.lean += ((rear || calm ? 0 : this.turning * LOOK.intoBend * Math.min(1, this.pace)) - this.lean) * (1 - Math.exp(-4 * delta));
    if (this.ahead > 0.01 || Math.abs(this.lean) > 0.01) {
      const yaw = this.heading(), sin = Math.sin(yaw), cos = Math.cos(yaw);
      // (forward is +z turned by the heading; left of it is +x turned by the heading)
      lookTarget.x += sin * this.ahead + cos * this.lean;
      lookTarget.z += cos * this.ahead - sin * this.lean;
    }
    // A landing: down a little and back up.  A knock: a short shake that dies away.  (Neither with reduced motion, nor the
    // shake with camera shake off)
    if (this.dip > 0.001) { this.dip *= Math.exp(-9 * delta); if (!calm) { this.camera.position.y -= this.dip; lookTarget.y -= this.dip * 0.5; } }
    if (this.jolt > 0.001) {
      this.joltAt += delta;
      const left = this.jolt * Math.exp(-7 * this.joltAt);
      if (left < 0.004) this.jolt = 0;
      else if (!calm && settings.state.cameraShake) {
        this.camera.position.x += Math.sin(this.joltAt * 61) * left * JOLT.sway;
        this.camera.position.y += Math.sin(this.joltAt * 47 + 1.3) * left * JOLT.sway * 0.7;
      }
    }
    this.camera.lookAt(lookTarget);
  }

  /** A knock (0 to 1): hit by something, into a wall.  The hardest one going is the one felt. */
  knock(strength) { if (strength >= this.jolt * Math.exp(-7 * this.joltAt)) { this.jolt = Math.min(1, strength); this.joltAt = 0; } }
  /** Down from a jump: how fast it was falling (m/s) */
  land(fallSpeed) { this.dip = Math.max(this.dip, Math.min(0.45, Math.max(0, fallSpeed - 4) * 0.04));
  }
}

// Indoors the camera stays inside the walls (Tom, 2026-11-26: on the inside maps "you can see inside the walls, shouldn't be
// able to do this at any time").  track.enclosed: the sections with walls to the ceiling either side (Kombu's House, the Vets,
// the Pet Mall).  From the dog back towards where the camera wants to be, the camera goes as far as the last place that is
// still in the same room as the dog: inside the walls, and just behind it round the lap (not in the room next door).
const WALL_CLEAR = 0.7;       // metres the camera keeps from a wall
export function confineToWalls(track) {
  if (!track?.enclosed || !track.query) return null;
  const L = track.length, lapGap = (s, s0) => ((((s - s0) % L) + L * 1.5) % L) - L / 2;
  return (place, dog) => {
    const here = track.query(dog.x, dog.z, -1, dog.y);
    if (!track.enclosed.includes(here.section)) return;
    const dx = place.x - dog.x, dz = place.z - dog.z, far = Math.hypot(dx, dz);
    if (far < 0.05) return;
    const steps = Math.max(4, Math.ceil(far / 0.6));
    let reach = 0;
    for (let k = 1; k <= steps; k++) {
      const f = k / steps, q = track.query(dog.x + dx * f, dog.z + dz * f, here.index, dog.y);
      const inside = Math.abs(q.lateral) <= q.halfWidth - WALL_CLEAR && Math.abs(lapGap(q.s, here.s)) <= far * f * 1.6 + 3 && !q.blocked;
      if (!inside) break;
      reach = f;
    }
    if (reach < 1) {
      // nearer the dog, and a little lower with it, so that the dog is still in the picture
      place.x = dog.x + dx * reach; place.z = dog.z + dz * reach;
      place.y = dog.y + (place.y - dog.y) * (0.55 + 0.45 * reach);
    }
    // and under the roof, where the track says how high it is there (track.headroom: the glass of Modbury's Seabed Tunnel)
    if (track.headroom) {
      const q = track.query(place.x, place.z, here.index, dog.y), roof = q.trackY + track.headroom(q) - 1.2;      // (clear of the ribs)
      if (place.y > roof) place.y = Math.max(roof, dog.y + 1);
    }
  };
}
