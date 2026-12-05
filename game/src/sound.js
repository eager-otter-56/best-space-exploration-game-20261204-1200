// sound.js — tiny WebAudio bleeps, synthesised on the fly. No audio files,
// no network. Everything is guarded so a browser without audio (or a
// headless screenshot run) simply stays silent.

let ctx = null;

function audio() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

function blip(freqA, freqB, seconds, type = 'square', gainPeak = 0.05) {
  const ac = audio();
  if (!ac) return;
  try {
    if (ac.state === 'suspended') ac.resume();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const now = ac.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqB), now + seconds);
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  } catch {
    // Silence is always acceptable.
  }
}

export const sfx = {
  thrust: () => {},
  scanDone: () => { blip(620, 1240, 0.16, 'sine', 0.06); },
  probe: () => { blip(880, 660, 0.12, 'square', 0.04); },
  land: () => { blip(220, 440, 0.22, 'triangle', 0.07); },
  scoop: () => { blip(330, 990, 0.25, 'sine', 0.05); },
  hurt: () => { blip(300, 70, 0.3, 'sawtooth', 0.07); },
  repair: () => { blip(520, 780, 0.18, 'triangle', 0.05); },
  win: () => { blip(523, 1046, 0.4, 'triangle', 0.06); },
  lose: () => { blip(392, 98, 0.5, 'triangle', 0.06); },
  click: () => { blip(700, 700, 0.05, 'square', 0.03); },
};
