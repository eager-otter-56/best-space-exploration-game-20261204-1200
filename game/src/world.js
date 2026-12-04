// System generation for STARLIGHT SURVEY: sun, 9 typed planets on slow
// orbits, a jump gate at the map edge, an asteroid belt, stars and nebulae.
// Everything here is pure data from a seed — no drawing, no input.

import { makeRng } from './random.js';
import { PLANET_TYPES, TYPE_ORDER, PLANET_NAMES, BELT } from './config.js';

const ORBIT_MIN = 185;
const ORBIT_MAX = 985;
const SUN_RADIUS = 72;

export function generateSystem(seed) {
  const rng = makeRng(seed);

  // Starfield and nebula wash: fixed per seed so the map reads the same
  // every time a run is replayed.
  const stars = [];
  for (let i = 0; i < 340; i++) {
    stars.push({
      x: rng.range(-1150, 1150),
      y: rng.range(-1150, 1150),
      r: rng.range(0.5, 2.1),
      tw: rng.range(0, Math.PI * 2),
      warm: rng.chance(0.25),
    });
  }
  const nebulae = [];
  const nebColors = ['#274b8f', '#6d2f7a', '#1f6f6b', '#8a3b2e'];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rng.range(-950, 950),
      y: rng.range(-950, 950),
      r: rng.range(220, 420),
      color: nebColors[i % nebColors.length],
      alpha: rng.range(0.10, 0.2),
    });
  }

  // Nine planets, one of each type, shuffled onto nine orbits.
  const types = [...TYPE_ORDER];
  for (let i = types.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [types[i], types[j]] = [types[j], types[i]];
  }
  const names = [...PLANET_NAMES];
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }

  const planets = types.map((type, i) => {
    const def = PLANET_TYPES[type];
    const orbit = ORBIT_MIN + ((ORBIT_MAX - ORBIT_MIN) * i) / 8 + rng.range(-14, 14);
    const angle = rng.range(0, Math.PI * 2);
    const data = rng.int(def.data[0], def.data[1]);
    // Hidden traits, revealed in stages: scan shows the rows, probe fills
    // them halfway, landing fills them fully.
    const traits = {
      life: type === 'JUNGLE' || type === 'OCEAN' ? rng.int(2, 3) : rng.int(0, 2),
      ore: type === 'CRYSTAL' || type === 'LAVA' || type === 'RUINED' ? rng.int(2, 3) : rng.int(0, 2),
      anomaly: type === 'ANOMALY' || type === 'RUINED' ? rng.int(2, 3) : rng.int(0, 1),
    };
    return {
      index: i,
      name: `${names[i]}-${i + 1}`,
      type,
      color: def.color,
      dark: def.dark,
      radius: rng.int(def.size[0], def.size[1]),
      orbit,
      angle,
      orbitSpeed: (rng.range(0.008, 0.02) * (rng.chance(0.85) ? 1 : -1)),
      data,
      danger: def.danger,
      traits,
      blurb: def.blurb,
      // Survey state, filled by state.js as the player works.
      status: 'unscanned', // unscanned | scanned | surveyed
      scanProgress: 0,
      traitFill: 0, // 0 hidden, 1 scanned rows, 2 probe half, 3 landing full
      dataLogged: 0,
    };
  });

  // The jump gate: home beacon at the map edge, opposite the first planet.
  const gateAngle = planets[0].angle + Math.PI;
  const gate = {
    x: Math.cos(gateAngle) * 1080,
    y: Math.sin(gateAngle) * 1080,
    radius: 46,
    angle: gateAngle,
  };

  // Asteroid belt: a band of rocks between two orbits.
  const beltRocks = [];
  for (let i = 0; i < 90; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(BELT.inner, BELT.outer);
    beltRocks.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, r: rng.range(2, 7), a });
  }

  return {
    seed,
    sun: { x: 0, y: 0, radius: SUN_RADIUS },
    planets,
    gate,
    beltRocks,
    stars,
    nebulae,
    worldRadius: 1150,
  };
}

// Current world position of a planet on its orbit.
export function planetPos(planet, time) {
  const a = planet.angle + planet.orbitSpeed * time;
  return { x: Math.cos(a) * planet.orbit, y: Math.sin(a) * planet.orbit };
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
