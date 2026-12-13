// Emberfall Tactics — tiny WebAudio synth: UI ticks, steel, bows, fire and a soft
// plucked-string loop. No audio files, nothing fetched; sound starts on first input
// (browser autoplay rules) and M toggles it.
let ctx = null;
let muted = false;
let musicTimer = null;
let step = 0;
// A slow minor pentatonic figure, plucked one note at a time under the battle.
const MELODY = [220, 0, 261.63, 329.63, 0, 261.63, 196, 0, 220, 0, 293.66, 349.23, 329.63, 0, 261.63, 0];

export function ensureAudio() {
  // Only ever create/resume inside a real user gesture, so the console stays clean
  // (and headless self-tests make no sound at all).
  if (navigator.userActivation && !navigator.userActivation.isActive
      && !navigator.userActivation.hasBeenActive) return;
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  if (ctx && !musicTimer) {
    musicTimer = setInterval(() => {
      if (muted || !ctx) return;
      const freq = MELODY[step++ % MELODY.length];
      if (freq) pluck(freq, 0.05, 1.6);
    }, 620);
  }
}

export function toggleMute() { muted = !muted; return muted; }
export const isMuted = () => muted;

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function pluck(freq, gain, dur) {
  tone(freq, dur, 'triangle', gain);
  tone(freq * 2, dur * 0.4, 'sine', gain * 0.35);
}

function noise(dur, gain, filterFreq) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t);
}

export const sfx = {
  select: () => tone(660, 0.07, 'sine', 0.06),
  move: () => noise(0.12, 0.05, 500),
  cancel: () => tone(330, 0.08, 'sine', 0.05),
  sword: () => { noise(0.16, 0.14, 2600); tone(180, 0.12, 'square', 0.04, 90); },
  bow: () => tone(900, 0.16, 'sine', 0.07, 300),
  fire: () => { noise(0.35, 0.12, 800); tone(140, 0.3, 'sawtooth', 0.05, 60); },
  heal: () => { pluck(523.25, 0.08, 0.8); setTimeout(() => pluck(783.99, 0.08, 1), 120); },
  miss: () => noise(0.1, 0.05, 1800),
  death: () => tone(220, 0.5, 'triangle', 0.1, 55),
  levelup: () => [523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => pluck(f, 0.09, 0.9), i * 110)),
  turn: () => { pluck(392, 0.07, 0.7); setTimeout(() => pluck(587.33, 0.07, 0.9), 130); },
  victory: () => [392, 523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => pluck(f, 0.1, 1.4), i * 160)),
  defeat: () => [329.63, 261.63, 196].forEach((f, i) => setTimeout(() => pluck(f, 0.1, 1.4), i * 220)),
};
