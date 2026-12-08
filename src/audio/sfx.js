import { gameAudio } from './GameAudio.js';

// The race's short sounds (Tom, 2026-12-02): a boost, a perfect start, a slipstream building, a hit, gaining or losing
// a place, the final lap.  They are made here, as they are played, by the browser's own synthesiser (Web Audio): there
// are no sound files to load.  They follow the mute button and the Effects slider (GameAudio.js).
//
//   sfx.play('boost');           // one of the names in SOUNDS
//   sfx.wind(0.6);               // the slipstream's rushing air: 0 (silent) to 1, set every frame

let context = null, master = null, windGain = null, windOn = false;

function audio() {
  if (context) return context;
  try {
    const Maker = window.AudioContext || window.webkitAudioContext;
    if (!Maker) return null;
    context = new Maker();
    master = context.createGain();
    master.connect(context.destination);
  } catch { context = null; }
  return context;
}

const level = () => (gameAudio.muted ? 0 : gameAudio.volume.effects * (gameAudio.volume.master ?? 1) * 0.5);
// (the surroundings have a slider of their own: their sounds go through `around`, not `master`)
const levelAround = () => (gameAudio.muted ? 0 : (gameAudio.volume.ambience ?? 1) * (gameAudio.volume.master ?? 1) * 0.5);
let around = null;
function aroundOut(ac) {
  if (!around) { around = ac.createGain(); around.gain.value = 0; around.connect(ac.destination); }
  around.gain.value = levelAround();
  return around;
}
// No more than this many sounds may start in a tenth of a second (six dogs hit at once is one bang, not six)
const CROWD = { most: 5, within: 100 };
const started = [];
function tooMany() {
  const now = performance.now();
  while (started.length && now - started[0] > CROWD.within) started.shift();
  if (started.length >= CROWD.most) return true;
  started.push(now);
  return false;
}

// One note: a wave that slides from one pitch to another and dies away
function tone(ac, { type = 'sine', from, to = from, at = 0, seconds = 0.2, gain = 0.3, attack = 0.008 }) {
  const start = ac.currentTime + at, osc = ac.createOscillator(), amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp); amp.connect(master);
  osc.start(start); osc.stop(start + seconds + 0.02);
}

let noiseBuffer = null;
function noiseSource(ac) {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = ac.createBufferSource();
  source.buffer = noiseBuffer; source.loop = true;
  return source;
}

// A rush of air: filtered noise that sweeps and dies away
function whoosh(ac, { from = 400, to = 2400, at = 0, seconds = 0.5, gain = 0.25, q = 1.2 }) {
  const start = ac.currentTime + at, source = noiseSource(ac), filter = ac.createBiquadFilter(), amp = ac.createGain();
  filter.type = 'bandpass'; filter.Q.value = q;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + seconds * 0.25);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  source.connect(filter); filter.connect(amp); amp.connect(master);
  source.start(start); source.stop(start + seconds + 0.05);
}

const SOUNDS = {
  // out of a skid, off a start, out of a slipstream: air and a rising note
  boost(ac) { whoosh(ac, { from: 500, to: 3200, seconds: 0.45, gain: 0.22 }); tone(ac, { type: 'triangle', from: 330, to: 660, seconds: 0.22, gain: 0.12 }); },
  bigBoost(ac) {
    whoosh(ac, { from: 300, to: 4200, seconds: 0.7, gain: 0.3 });
    for (const [i, f] of [392, 523, 659, 784].entries()) tone(ac, { type: 'triangle', from: f, at: i * 0.055, seconds: 0.2, gain: 0.13 });
  },
  // the slipstream lets go: a longer rush
  slipstream(ac) { whoosh(ac, { from: 700, to: 5000, seconds: 0.9, gain: 0.28, q: 0.8 }); tone(ac, { type: 'sine', from: 520, to: 1040, seconds: 0.35, gain: 0.1 }); },
  // held Go too early: paws scrabbling, going nowhere
  stall(ac) { for (let i = 0; i < 5; i++) whoosh(ac, { from: 900, to: 500, at: i * 0.11, seconds: 0.1, gain: 0.16, q: 3 }); tone(ac, { type: 'sawtooth', from: 180, to: 90, seconds: 0.5, gain: 0.07 }); },
  // the skid has earned its boost
  driftReady(ac) { tone(ac, { type: 'square', from: 880, to: 1320, seconds: 0.09, gain: 0.06 }); tone(ac, { type: 'sine', from: 1760, at: 0.05, seconds: 0.12, gain: 0.07 }); },
  hit(ac) { tone(ac, { type: 'sawtooth', from: 420, to: 70, seconds: 0.38, gain: 0.2 }); whoosh(ac, { from: 2000, to: 300, seconds: 0.25, gain: 0.2 }); },
  wall(ac) { tone(ac, { type: 'sine', from: 140, to: 55, seconds: 0.16, gain: 0.3 }); whoosh(ac, { from: 700, to: 250, seconds: 0.12, gain: 0.14 }); },
  item(ac) { for (const [i, f] of [660, 880, 1175].entries()) tone(ac, { type: 'square', from: f, at: i * 0.06, seconds: 0.09, gain: 0.06 }); },
  placeUp(ac) { tone(ac, { type: 'triangle', from: 660, seconds: 0.09, gain: 0.13 }); tone(ac, { type: 'triangle', from: 990, at: 0.08, seconds: 0.16, gain: 0.13 }); },
  placeDown(ac) { tone(ac, { type: 'triangle', from: 520, seconds: 0.09, gain: 0.1 }); tone(ac, { type: 'triangle', from: 390, at: 0.08, seconds: 0.18, gain: 0.1 }); },
  finalLap(ac) {
    for (const [i, f] of [523, 523, 523, 784].entries()) tone(ac, { type: 'square', from: f, at: i * 0.13, seconds: i === 3 ? 0.45 : 0.1, gain: 0.09 });
    for (const [i, f] of [262, 262, 262, 392].entries()) tone(ac, { type: 'triangle', from: f, at: i * 0.13, seconds: i === 3 ? 0.45 : 0.1, gain: 0.12 });
  },
  finish(ac) { for (const [i, f] of [523, 659, 784, 1047, 1319].entries()) tone(ac, { type: 'triangle', from: f, at: i * 0.09, seconds: i === 4 ? 0.6 : 0.14, gain: 0.13 }); },
  // off the ground, back on it, and a spin in the air
  jump(ac) { tone(ac, { type: 'sine', from: 260, to: 520, seconds: 0.13, gain: 0.07 }); },
  land(ac) { tone(ac, { type: 'sine', from: 120, to: 60, seconds: 0.12, gain: 0.16 }); whoosh(ac, { from: 500, to: 180, seconds: 0.1, gain: 0.08 }); },
  trick(ac) { for (const [i, f] of [660, 880, 1320].entries()) tone(ac, { type: 'triangle', from: f, to: f * 1.2, at: i * 0.07, seconds: 0.1, gain: 0.08 }); whoosh(ac, { from: 900, to: 2600, seconds: 0.3, gain: 0.1 }); },
  // a special begins: a rising chord with air under it
  special(ac) {
    whoosh(ac, { from: 250, to: 3600, seconds: 0.6, gain: 0.18 });
    for (const [i, f] of [262, 330, 392, 523].entries()) tone(ac, { type: 'sawtooth', from: f, to: f * 2, at: i * 0.03, seconds: 0.4, gain: 0.045 });
  },
  // out of Last Dog Standing; and the two ways a race ends
  knockedOut(ac) { for (const [i, f] of [392, 330, 262, 196].entries()) tone(ac, { type: 'square', from: f, at: i * 0.11, seconds: 0.16, gain: 0.07 }); },
  win(ac) { for (const [i, f] of [523, 659, 784, 1047, 784, 1047, 1319].entries()) tone(ac, { type: 'triangle', from: f, at: i * 0.1, seconds: i === 6 ? 0.8 : 0.13, gain: 0.13 }); },
  lose(ac) { for (const [i, f] of [392, 370, 349, 262].entries()) tone(ac, { type: 'triangle', from: f, at: i * 0.16, seconds: i === 3 ? 0.6 : 0.18, gain: 0.1 }); },
  coin(ac) { tone(ac, { type: 'square', from: 988, seconds: 0.06, gain: 0.05 }); tone(ac, { type: 'square', from: 1319, at: 0.06, seconds: 0.22, gain: 0.05 }); },
  buy(ac) { for (const [i, f] of [988, 1319].entries()) tone(ac, { type: 'square', from: f, at: i * 0.08, seconds: i ? 0.4 : 0.08, gain: 0.07 }); },
};

// ---------- the surroundings (their own slider: GameAudio's `ambience`)
let air = null, stride = 0, birdIn = 6;
// what each kind of ground sounds like under a paw: where the thump sits, how sharp it is, how long, how loud
const FOOTING = {
  road: { type: 'bandpass', at: 1100, q: 1.6, seconds: 0.035, gain: 0.05 },
  grass: { type: 'lowpass', at: 520, q: 0.7, seconds: 0.05, gain: 0.06 },
  snow: { type: 'bandpass', at: 2600, q: 0.9, seconds: 0.07, gain: 0.045 },      // a soft crunch
  sand: { type: 'lowpass', at: 900, q: 0.5, seconds: 0.08, gain: 0.04 },
  mud: { type: 'lowpass', at: 300, q: 2.5, seconds: 0.09, gain: 0.075 },         // a squelch
  water: { type: 'highpass', at: 1800, q: 0.7, seconds: 0.11, gain: 0.05 },      // a splash
};
function pawStep(ac, out, footing, loud) {
  const ground = FOOTING[footing] ?? FOOTING.road, start = ac.currentTime;
  const source = noiseSource(ac), filter = ac.createBiquadFilter(), amp = ac.createGain();
  filter.type = ground.type; filter.frequency.value = ground.at * (0.9 + Math.random() * 0.2); filter.Q.value = ground.q;
  amp.gain.setValueAtTime(ground.gain * loud, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + ground.seconds);
  source.connect(filter); filter.connect(amp); amp.connect(out);
  source.start(start, Math.random()); source.stop(start + ground.seconds + 0.02);
}
function birdSong(ac, out) {
  const notes = 2 + Math.floor(Math.random() * 4), base = 2200 + Math.random() * 1600;
  for (let i = 0; i < notes; i++) {
    const start = ac.currentTime + i * (0.09 + Math.random() * 0.05), osc = ac.createOscillator(), amp = ac.createGain();
    const from = base * (0.9 + Math.random() * 0.3);
    osc.type = 'sine'; osc.frequency.setValueAtTime(from, start); osc.frequency.exponentialRampToValueAtTime(from * (Math.random() < 0.5 ? 1.25 : 0.8), start + 0.07);
    amp.gain.setValueAtTime(0.0001, start); amp.gain.exponentialRampToValueAtTime(0.018, start + 0.01); amp.gain.exponentialRampToValueAtTime(0.0001, start + 0.08);
    osc.connect(amp); amp.connect(out); osc.start(start); osc.stop(start + 0.1);
  }
}
/** Which ground a map's road is (the rest are a hard road), and whether it is out of doors */
export const MAP_SOUND = {
  wendover: { footing: 'grass', outdoors: true }, yorkshire_dales: { footing: 'grass', outdoors: true }, monkey_jungle: { footing: 'grass', outdoors: true },
  farmyard: { footing: 'mud', outdoors: true }, mud_park: { footing: 'mud', outdoors: true }, frostpeak: { footing: 'snow', outdoors: true },
  desert_dunes: { footing: 'sand', outdoors: true }, modbury_heights: { footing: 'road', outdoors: true }, bypass_dash: { footing: 'road', outdoors: true },
  boneyard: { footing: 'sand', outdoors: false }, water_park: { footing: 'road', outdoors: true },
};

export const sfx = {
  /** name: one of SOUNDS.  Silent (and harmless) where the browser has no Web Audio, or before the first key or click */
  play(name) {
    const ac = audio(), volume = level();
    if (!ac || !SOUNDS[name] || volume <= 0 || tooMany()) return;
    try {
      if (ac.state === 'suspended') ac.resume();
      master.gain.value = volume;
      SOUNDS[name](ac);
    } catch { /* no sound: the race goes on */ }
  },
  /**
   * The surroundings, every frame of a race (2026-12-08): the air past the dog's ears, louder and higher the faster it
   * goes; its paws on the ground, quicker with its pace, and sounding of what it is running on; and, out of doors, a bird
   * now and then.
   *   pace     0 (standing) to 1 (flat out) and beyond in a boost
   *   footing  'road' | 'grass' | 'snow' | 'sand' | 'mud' | 'water' | null (in the air: no paws)
   *   outdoors birds are heard
   */
  surroundings(delta, { pace = 0, footing = null, outdoors = false } = {}) {
    const ac = audio();
    if (!ac || ac.state === 'suspended') return;
    try {
      const out = aroundOut(ac);
      if (!air) {
        const source = noiseSource(ac), filter = ac.createBiquadFilter(), gain = ac.createGain();
        filter.type = 'bandpass'; filter.Q.value = 0.5; filter.frequency.value = 500; gain.gain.value = 0;
        source.connect(filter); filter.connect(gain); gain.connect(out); source.start();
        air = { filter, gain };
      }
      const rush = Math.max(0, Math.min(1.5, pace));
      air.gain.gain.setTargetAtTime(0.012 + 0.075 * rush * rush, ac.currentTime, 0.2);
      air.filter.frequency.setTargetAtTime(380 + 900 * rush, ac.currentTime, 0.2);
      // paws: four to a stride, so a patter; none in the air or standing
      if (footing && pace > 0.08) {
        stride += delta * (3 + 8 * Math.min(1.2, pace));
        if (stride >= 1) { stride %= 1; pawStep(ac, out, footing, Math.min(1, 0.4 + pace * 0.6)); }
      }
      // a bird: every eight to twenty seconds
      if (outdoors) {
        birdIn -= delta;
        if (birdIn <= 0) { birdIn = 8 + Math.random() * 12; birdSong(ac, out); }
      }
    } catch { /* no sound */ }
  },
  /** The race is over, or left: the surroundings fall silent */
  quiet() {
    try { if (air && context) air.gain.gain.setTargetAtTime(0, context.currentTime, 0.1); } catch { /* no sound */ }
    stride = 0;
  },
  /** The slipstream's air, while it builds: amount 0 to 1, every frame (0 lets it die away) */
  wind(amount) {
    const ac = audio();
    if (!ac) return;
    try {
      if (!windOn) {
        if (amount <= 0) return;
        const source = noiseSource(ac), filter = ac.createBiquadFilter();
        filter.type = 'bandpass'; filter.frequency.value = 1500; filter.Q.value = 0.6;
        windGain = ac.createGain(); windGain.gain.value = 0;
        source.connect(filter); filter.connect(windGain); windGain.connect(master);
        source.start(); windOn = true;
      }
      master.gain.value = level();
      windGain.gain.setTargetAtTime(Math.max(0, Math.min(1, amount)) * 0.16, ac.currentTime, 0.12);
    } catch { /* no sound */ }
  },
};
