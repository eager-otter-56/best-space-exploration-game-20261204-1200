// Tiny WebAudio bleeps for STARLIGHT SURVEY — no files, no network.
// Everything is synthesized at run time; the first user gesture starts it.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function blip(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.08, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(g).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  } catch {
    // Audio is decoration; never break the game for it.
  }
}

export const sfx = {
  thrust() { blip(90, 0.18, 'sawtooth', 0.03, 140); },
  scanTick() { blip(880, 0.07, 'square', 0.04); },
  scanDone() { blip(660, 0.12, 'sine', 0.09, 990); },
  probe() { blip(520, 0.2, 'sine', 0.08, 340); },
  land() { blip(220, 0.3, 'triangle', 0.1, 440); },
  hazard() { blip(160, 0.35, 'sawtooth', 0.1, 70); },
  win() { blip(523, 0.5, 'sine', 0.09, 784); },
  lose() { blip(330, 0.6, 'sine', 0.09, 110); },
  click() { blip(700, 0.06, 'square', 0.05); },
  gate() { blip(440, 0.25, 'sine', 0.08, 660); },
};
