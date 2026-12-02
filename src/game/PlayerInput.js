import { onTouch, touchInput } from '../touch.js';

const GUARD_AFTER_MS = 1000;      // the item button held this long puts the item behind the dog (a shorter press just uses it)

const CONTROL_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Space', 'KeyE', 'ShiftLeft', 'ShiftRight', 'KeyK', 'KeyC', 'KeyQ', 'KeyB'
]);

// A controller, laid out like an Xbox 360 pad (the browser's "standard" gamepad mapping):
//   right trigger  go              left trigger  drift, held while going round a corner (as Team Sonic Racing);
//                                                otherwise brake / reverse
//   left stick or D-pad  steer     A  jump       X, B or the left bumper  use the item
//   right bumper  drift too (held)          Y  look behind (held)
const PAD = {
  go: 7, brake: 6, jump: 0, item: [2, 1, 4], drift: [6, 5], left: 14, right: 15, back: 3,
  triggerAt: 0.12,       // how far a trigger has to be pulled to count
  deadZone: 0.18,        // how far the stick has to move before it steers
};

/**
 * What a controller is asking for: { accelerate, brake, turn (1 = hard left, -1 = hard right, and
 * anything between from the stick), jump, item, drift }.  gamepad: one of navigator.getGamepads(), or null.
 */
export function readPad(gamepad) {
  const none = { accelerate: false, brake: false, turn: 0, jump: false, item: false, drift: false, back: false };
  if (!gamepad?.connected) return none;
  const pressed = index => { const b = gamepad.buttons[index]; return Boolean(b && (b.pressed || b.value > 0.5)); };
  const pulled = index => (gamepad.buttons[index]?.value ?? 0) > PAD.triggerAt || pressed(index);
  const x = gamepad.axes[0] ?? 0, tilt = Math.abs(x) <= PAD.deadZone ? 0 : Math.sign(x) * (Math.abs(x) - PAD.deadZone) / (1 - PAD.deadZone);
  const dpad = (pressed(PAD.left) ? 1 : 0) - (pressed(PAD.right) ? 1 : 0);
  return {
    accelerate: pulled(PAD.go), brake: pulled(PAD.brake),
    turn: dpad || (tilt ? Math.max(-1, Math.min(1, -tilt)) : 0),      // (stick to the left is a left turn)
    jump: pressed(PAD.jump), item: PAD.item.some(pressed), drift: PAD.drift.some(pulled), back: pressed(PAD.back),      // (while going, the go button wins over the brake: LocalDog)
  };
}

// The keyboard, mouse wheel, controller and (on a phone) the on-screen controls during a race: what is held, and
// when to jump or use an item.  On a phone the dog runs by itself: going is on unless Brake is held (touch.js)
export class PlayerInput {
  // element: the race canvas (scrolling down over it jumps)
  // racing(): the race is on and this player has not finished
  // accessible(): accessibility mode is on (Up jumps, Down uses the item)
  // device: what this player drives with: { type: 'keyboard' } or { type: 'pad', index } (split screen).
  //         Left out, it is the keyboard and whichever controller is plugged in.
  // onGuard(on): the item button has been held down for GUARD_AFTER_MS (the item goes behind the dog) or has come up again.
  // The item is used as the button comes up: a tap fires it from the front as before, and never shows it behind
  // (Tom, 2026-12-02: "if we click fire it goes behind first... hold for 1 second before it goes behind you")
  constructor({ element, racing, accessible, onJump, onUseItem, onGuard = () => {}, device = null }) {
    this.device = device;
    this.keys = {};
    this.goHeld = null;              // Go held down before GO: { code (a key) or pad: true, at } (the start boost: shared/kartFeel.js)
    this.gamepad = null;             // the controller itself, as of the last update(), for its rumble
    this.mirror = false;             // Mirror mode: left is right (Race.js)
    this.pad = readPad(null);        // what the controller is asking for, as of the last update()
    this.element = element;
    this.racing = racing;
    this.accessible = accessible;
    this.onJump = onJump;
    this.onUseItem = onUseItem;
    this.onGuard = onGuard;
    this.itemKey = null;             // the item key that is down
    this.itemDownAt = null;          // when the item button (a key or the controller's) went down
    this.guarding = false;           // it has been down long enough: the item is behind the dog

    window.addEventListener('blur', this.clear);
    // (the on-screen controls: not for a split-screen player, who has a controller or the keyboard)
    this.touch = onTouch && !device ? touchInput : null;
    if (this.touch) {
      this.touch.jump = () => { if (this.racing()) this.onJump(); };
      this.touch.useItem = () => { if (this.racing()) this.onUseItem(); };
    }
    if (device?.type === 'pad') return;                 // (a controller's player has no keys)
    element.addEventListener('wheel', this.#onWheel, { passive: false });
    window.addEventListener('keydown', this.#onKeyDown);
    window.addEventListener('keyup', this.#onKeyUp);
  }

  get accelerate() { return Boolean(this.keys.KeyW || this.keys.ArrowUp || this.pad.accelerate || (this.touch && !this.touch.brake)); }
  get brake() { return Boolean(this.keys.KeyS || this.keys.ArrowDown || this.pad.brake || this.touch?.brake); }
  // 1 = left, -1 = right (a controller's stick gives anything between)
  get turn() {
    const keys = (this.keys.KeyA || this.keys.ArrowLeft ? 1 : 0) - (this.keys.KeyD || this.keys.ArrowRight ? 1 : 0);
    return (keys || this.pad.turn || this.touch?.turn || 0) * (this.mirror ? -1 : 1);
  }

  // Held to look behind: Q or B, or Y on a controller
  get lookBack() { return Boolean(this.keys.KeyQ || this.keys.KeyB || this.pad.back); }

  // GO: when Go was pressed, if it is being held (null otherwise).  From now it is held like any key
  takeStart() {
    const held = this.goHeld;
    this.goHeld = null;
    if (!held) return null;
    if (held.code) this.keys[held.code] = true;
    return held.at;
  }

  // Shake the controller, where it can: strength 0 to 1, for ms milliseconds
  rumble(strength, ms) {
    try { this.gamepad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: Math.min(1, strength * 0.7) })?.catch?.(() => {}); } catch { /* no rumble */ }
  }

  // Held to drift through a corner: K (for a hand on WASD), C (for a hand on the arrows) or the right bumper
  get drift() { return Boolean(this.keys.KeyK || this.keys.KeyC || this.pad.drift || this.touch?.drift); }

  // Once a frame: read the controller (a browser has to be asked; it sends no events for buttons)
  update() {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()] : [];
    const mine = this.device?.type === 'keyboard' ? null
      : this.device?.type === 'pad' ? pads.find(pad => pad?.index === this.device.index) ?? null
        : pads.find(pad => pad?.connected && pad.mapping === 'standard') ?? pads.find(pad => pad?.connected) ?? null;
    // (the menu over the race is open: the controller is working that, not the dog)
    const menu = typeof document !== 'undefined' && document.querySelector('.pause-menu');
    const next = readPad(menu ? null : mine);
    const racing = this.racing();
    this.gamepad = mine;
    // (the countdown: Go pulled, and when; let go again, and it is forgotten)
    if (!racing) {
      if (next.accelerate && !this.goHeld) this.goHeld = { pad: true, at: performance.now() };
      else if (!next.accelerate && this.goHeld?.pad) this.goHeld = null;
    }
    if (racing && next.jump && !this.pad.jump) this.onJump();
    if (racing && next.item && !this.pad.item) this.itemDownAt ??= performance.now();
    if (racing && !next.item && this.pad.item && !this.itemKey) this.#itemUp();
    // (held for a second: behind the dog it goes)
    if (racing && this.itemDownAt !== null && !this.guarding && performance.now() - this.itemDownAt >= GUARD_AFTER_MS) { this.guarding = true; this.onGuard(true); }
    this.pad = racing ? next : { ...readPad(null), jump: next.jump, item: next.item };      // (held buttons do not fire again at GO)
  }

  // The item button has come up: out from behind the dog if it was there, and used
  #itemUp() {
    this.itemDownAt = null;
    if (this.guarding) { this.guarding = false; this.onGuard(false); }
    this.onUseItem();
  }

  clear = () => {
    // (the window lost the keys, or the race stopped: nothing is held any more, and nothing is used)
    this.itemKey = null; this.itemDownAt = null;
    if (this.guarding) { this.guarding = false; this.onGuard(false); }
    Object.keys(this.keys).forEach(key => { this.keys[key] = false; });
    this.pad = { ...readPad(null), jump: this.pad.jump, item: this.pad.item };
  };

  #onKeyDown = (event) => {
    if (!CONTROL_KEYS.has(event.code)) return;
    event.preventDefault();
    if (!this.racing()) {
      // (the countdown: Go pressed, and when.  In accessibility mode the dog runs by itself: there is no Go)
      if ((event.code === 'KeyW' || event.code === 'ArrowUp') && !event.repeat && !this.accessible()) this.goHeld = { code: event.code, at: performance.now() };
      return;
    }

    this.keys[event.code] = true;
    const accessible = this.accessible();
    const jumpKey = event.code === 'Space' ||
      (accessible && (event.code === 'ArrowUp' || event.code === 'KeyW'));
    // Shift (or E) throws the ball, drops the chew toy or eats the golden bone;
    // in accessibility mode Down (or S) does too
    const itemKey = event.code === 'ShiftLeft' || event.code === 'ShiftRight' || event.code === 'KeyE' ||
      (accessible && (event.code === 'ArrowDown' || event.code === 'KeyS'));
    if (jumpKey && !event.repeat) this.onJump();
    if (itemKey && !event.repeat && !this.itemKey) { this.itemKey = event.code; this.itemDownAt ??= performance.now(); }
  };

  #onKeyUp = (event) => {
    if (!CONTROL_KEYS.has(event.code)) return;
    event.preventDefault();
    this.keys[event.code] = false;
    if (this.goHeld?.code === event.code) this.goHeld = null;
    // (the item is used as its button comes up: held down, it is behind the dog)
    if (this.itemKey === event.code) { this.itemKey = null; if (this.racing()) this.#itemUp(); else this.itemDownAt = null; }
  };

  #onWheel = (event) => {
    if (event.deltaY <= 0 || event.ctrlKey) return;
    event.preventDefault();
    this.onJump();
  };

  dispose() {
    if (this.touch) { this.touch.jump = () => {}; this.touch.useItem = () => {}; this.touch.release(); }
    window.removeEventListener('keydown', this.#onKeyDown);
    window.removeEventListener('keyup', this.#onKeyUp);
    window.removeEventListener('blur', this.clear);
    this.element.removeEventListener('wheel', this.#onWheel);
  }
}
