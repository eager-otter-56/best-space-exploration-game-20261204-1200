// world.js — generates one seeded star system: a sun, nine typed planets on
// slow orbits, an asteroid belt and the jump gate. Pure data: positions are
// derived from each planet's angle, which state.js advances over time.

import { NAME_PARTS, PLANET_TYPES, SYSTEM, TYPE_ORDER } from './config.js';

// Planet disc sizes by type — the gas giant is the big one, anomaly the odd
// small one. Sizes stay modest so neighbouring orbits never collide.
const TYPE_SIZE = {
  LAVA: 17, OCEAN: 19, ICE: 16, JUNGLE: 20, DESERT: 18,
  CRYSTAL: 17, GAS: 26, RUINED: 18, ANOMALY: 14,
};

function buildName(rng, used) {
  for (let tries = 0; tries < 40; tries++) {
    const name = rng.pick(NAME_PARTS.first) + rng.pick(NAME_PARTS.second) + '-' + rng.int(1, 9);
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = 'KESTREL-' + rng.int(10, 99);
  used.add(fallback);
  return fallback;
}

export function generateSystem(rng) {
  const types = rng.shuffle(TYPE_ORDER);
  const usedNames = new Set();
  const planets = types.map((typeKey, i) => {
    const spec = PLANET_TYPES[typeKey];
    return {
      id: i,
      name: buildName(rng, usedNames),
      type: typeKey,
      typeLabel: spec.label,
      flavour: spec.flavour,
      orbitRadius: SYSTEM.orbitRadii[i],
      angle: rng.range(0, Math.PI * 2),
      orbitSpeed: rng.range(0.004, 0.011) * (i % 2 === 0 ? 1 : -1),
      radius: TYPE_SIZE[typeKey],
      // Surface-painting seed: the painter derives bands, caps, cracks and
      // craters from this so a world looks the same on the map and in the
      // end-screen catalog.
      artSeed: rng.int(1, 999999),
      dataYield: rng.int(spec.yieldMin, spec.yieldMax),
      danger: rng.int(spec.dangerMin, spec.dangerMax),
      scoopFuel: spec.scoopFuel || 0,
      traits: {
        life: rng.int(0, 3),
        ore: rng.int(0, 3),
        anomaly: rng.int(0, 3),
      },
      // Survey progression: unseen -> scanned -> probed | landed.
      state: 'unseen',
      scooped: false,
      dataBanked: 0,
    };
  });

  // A sparse ring of belt rocks, fixed for the whole run.
  const rocks = [];
  const rockCount = 90;
  for (let i = 0; i < rockCount; i++) {
    rocks.push({
      angle: (i / rockCount) * Math.PI * 2 + rng.range(-0.03, 0.03),
      radius: rng.range(SYSTEM.beltInner, SYSTEM.beltOuter),
      size: rng.range(1.2, 3.2),
      shade: rng.range(0.35, 0.8),
    });
  }

  // Background stars, fixed per seed.
  const stars = [];
  for (let i = 0; i < 170; i++) {
    stars.push({
      x: rng.range(0, 1280),
      y: rng.range(0, 720),
      r: rng.range(0.5, 1.7),
      tw: rng.range(0.3, 1),
    });
  }

  return {
    planets,
    rocks,
    stars,
    gate: { x: SYSTEM.gateX, y: SYSTEM.gateY, radius: SYSTEM.gateRadius },
  };
}

export function planetPosition(planet) {
  return {
    x: SYSTEM.cx + Math.cos(planet.angle) * planet.orbitRadius,
    y: SYSTEM.cy + Math.sin(planet.angle) * planet.orbitRadius,
  };
}

export function advanceOrbits(system, dt) {
  for (const planet of system.planets) planet.angle += planet.orbitSpeed * dt;
}
