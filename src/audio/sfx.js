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

const level = () => (gameAudio.muted ? 0 : gameAudio.volume.effects * 0.5);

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
  coin(ac) { tone(ac, { type: 'square', from: 988, seconds: 0.06, gain: 0.05 }); tone(ac, { type: 'square', from: 1319, at: 0.06, seconds: 0.22, gain: 0.05 }); },
  buy(ac) { for (const [i, f] of [988, 1319].entries()) tone(ac, { type: 'square', from: f, at: i * 0.08, seconds: i ? 0.4 : 0.08, gain: 0.07 }); },
};

export const sfx = {
  /** name: one of SOUNDS.  Silent (and harmless) where the browser has no Web Audio, or before the first key or click */
  play(name) {
    const ac = audio(), volume = level();
    if (!ac || !SOUNDS[name] || volume <= 0) return;
    try {
      if (ac.state === 'suspended') ac.resume();
      master.gain.value = volume;
      SOUNDS[name](ac);
    } catch { /* no sound: the race goes on */ }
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
