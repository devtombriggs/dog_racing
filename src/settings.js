// The player's own settings for how the game looks and feels (kept in this browser): picture quality, the camera, motion,
// the size of the readouts, and the developer's performance readout.  (Sound is src/audio/GameAudio.js; full screen and
// accessibility mode are the session's.)
//
//   import { settings, QUALITY } from './settings.js';
//   settings.state.quality;   settings.set({ quality: 'low' });   settings.subscribe(listener) -> stop listening

const KEY = 'zoomies.settings';

// Picture quality.  `scale`: how many drawn pixels to each pixel of the page, at most `dpr` of the screen's own (a phone's
// is 2 to 3: drawing them all is what costs).  `smooth`: anti-aliased edges (decided when a race is built).
// `effects`: the share of an effect's particles that are drawn.
export const QUALITY = {
  // (Low also draws no shadows: on a map with them the whole scene is drawn twice a frame.  Decided as a race loads)
  low: { name: 'Low', scale: 0.7, dpr: 1, smooth: false, effects: 0.5, shadows: false },
  medium: { name: 'Medium', scale: 1, dpr: 1, smooth: true, effects: 1 },
  // (glow: bright lights and effects bleed a little into the picture round them, src/game/RaceScene.js.  It is a second
  // pass over the whole picture, so only on the two higher settings, and the player can turn it off)
  high: { name: 'High', scale: 1, dpr: 1.5, smooth: true, effects: 1, glow: true },
  ultra: { name: 'Ultra', scale: 1, dpr: 2, smooth: true, effects: 1, glow: true },
};
export const CAMERA_DISTANCE = { min: 0.8, max: 1.4, step: 0.05 };
export const HUD_SCALE = { min: 0.8, max: 1.3, step: 0.05 };
export const CAMERA_HEIGHT = { min: 0.7, max: 1.5, step: 0.05 };
// how closely the camera keeps behind the dog: lower swings round more lazily, higher is locked on
export const CAMERA_FOLLOW = { min: 0.5, max: 2, step: 0.1 };

const reducedByDefault = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const DEFAULTS = () => ({ quality: 'medium', cameraDistance: 1, cameraHeight: 1, cameraFollow: 1, cameraShake: true, glow: true, reducedMotion: reducedByDefault(), hudScale: 1, showPerf: false });
const clamp = (n, { min, max }, fallback) => (Number.isFinite(Number(n)) ? Math.min(max, Math.max(min, Number(n))) : fallback);

/** Only what a setting may be (anything else in storage is ignored) */
export function cleanSettings(raw, defaults = DEFAULTS()) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    quality: QUALITY[r.quality] ? r.quality : defaults.quality,
    cameraDistance: clamp(r.cameraDistance, CAMERA_DISTANCE, defaults.cameraDistance),
    cameraHeight: clamp(r.cameraHeight, CAMERA_HEIGHT, defaults.cameraHeight),
    cameraFollow: clamp(r.cameraFollow, CAMERA_FOLLOW, defaults.cameraFollow),
    cameraShake: typeof r.cameraShake === 'boolean' ? r.cameraShake : defaults.cameraShake,
    glow: typeof r.glow === 'boolean' ? r.glow : defaults.glow,
    reducedMotion: typeof r.reducedMotion === 'boolean' ? r.reducedMotion : defaults.reducedMotion,
    hudScale: clamp(r.hudScale, HUD_SCALE, defaults.hudScale),
    showPerf: typeof r.showPerf === 'boolean' ? r.showPerf : defaults.showPerf,
  };
}

class Settings {
  #listeners = new Set();
  constructor() {
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* storage blocked, or not JSON */ }
    this.state = cleanSettings(stored);
    // (?perf=1 on the address shows the performance readout without changing what is kept)
    try { if (new URLSearchParams(window.location.search).get('perf') === '1') this.state.showPerf = true; } catch { /* no page */ }
    this.#apply();
  }
  subscribe = (listener) => { this.#listeners.add(listener); return () => this.#listeners.delete(listener); };
  getState = () => this.state;
  set(patch) {
    this.state = cleanSettings({ ...this.state, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* storage blocked */ }
    this.#apply();
    for (const listener of [...this.#listeners]) listener(this.state);
  }
  get quality() { return QUALITY[this.state.quality]; }
  /** How many drawn pixels to a pixel of the page, for the renderer */
  pixelRatio() {
    const q = this.quality, dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    return Math.min(dpr, q.dpr) * q.scale;
  }
  #apply() {
    try {
      const root = document.documentElement;
      root.style.setProperty('--hud-scale', String(this.state.hudScale));
      root.classList.toggle('reduced-motion', this.state.reducedMotion);
    } catch { /* no page (the tests) */ }
  }
}

export const settings = new Settings();
