// sound.js — pocket WebAudio bleeps for game events. Everything is wrapped
// so a browser without audio (or a headless one) simply stays silent.

let ctx = null;

function tone(freq, dur, type = "square", vol = 0.05, slide = 0) {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch (_) {
    /* silence is fine */
  }
}

const TUNES = {
  scan: () => tone(880, 0.09, "sine", 0.05, 320),
  probe: () => tone(520, 0.1, "square", 0.04, 140),
  land: () => tone(220, 0.16, "triangle", 0.06, -80),
  collect: () => { tone(990, 0.07, "sine", 0.06); setTimeout(() => tone(1320, 0.09, "sine", 0.05), 55); },
  hazard: () => tone(140, 0.2, "sawtooth", 0.06, -60),
  takeoff: () => tone(300, 0.18, "triangle", 0.06, 380),
  scoop: () => tone(440, 0.12, "sine", 0.05, 220),
  repair: () => tone(660, 0.1, "square", 0.04, 110),
  jump: () => tone(180, 0.3, "sawtooth", 0.045, 720),
  win: () => { tone(523, 0.14, "square", 0.05); setTimeout(() => tone(784, 0.14, "square", 0.05), 130); setTimeout(() => tone(1046, 0.22, "square", 0.05), 260); },
};

export function playEvents(events) {
  for (const e of events) if (TUNES[e]) TUNES[e]();
}
