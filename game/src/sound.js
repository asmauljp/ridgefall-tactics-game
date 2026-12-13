// WebAudio sound effects, synthesized live: footsteps, bowstring, ember
// crackle, heal chime, fanfare. No audio files, nothing to download.
// The context is created on the first user gesture; M toggles mute.

let ctx = null;
let muted = false;

export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; return muted; }

function ensureCtx() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch (e) { ctx = null; }
  return ctx;
}

function tone(freq, dur, type, vol, slideTo, delay) {
  if (muted) return;
  const ac = ensureCtx(); if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol || 0.12, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol, filterFreq, delay) {
  if (muted) return;
  const ac = ensureCtx(); if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 22222;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data[i] = (seed / 0x3fffffff - 1) * (1 - i / len);
  }
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = filterFreq || 1200;
  const gain = ac.createGain(); gain.gain.value = vol || 0.1;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  step() { noise(0.05, 0.035, 500); },
  moveDone() { tone(440, 0.08, 'triangle', 0.05); },
  bow() { noise(0.16, 0.1, 3200); tone(900, 0.14, 'sine', 0.04, 300); },
  swing() { noise(0.12, 0.09, 1800); },
  fire() { noise(0.35, 0.13, 900); tone(180, 0.3, 'sawtooth', 0.05, 60); },
  hit() { noise(0.1, 0.14, 700); tone(140, 0.12, 'square', 0.07, 70); },
  miss() { noise(0.14, 0.06, 2600); },
  heal() { tone(784, 0.18, 'sine', 0.08); tone(1047, 0.24, 'sine', 0.08, null, 0.1); },
  death() { tone(320, 0.4, 'triangle', 0.1, 80); noise(0.25, 0.08, 600); },
  turn() { tone(523, 0.09, 'triangle', 0.05); },
  boon() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'triangle', 0.09, null, i * 0.11)); },
  fanfare() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.13)); },
  defeat() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.18)); },
};
