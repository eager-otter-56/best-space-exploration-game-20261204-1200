// world.js — builds the three seeded star systems and, on demand, the
// explorable surface of any planet. Pure data in, pure data out: no DOM,
// no globals, so the logic tests can generate worlds in Node.

import { makeRng, randInt, shuffled } from "./random.js";
import { SYSTEM_DEFS, TYPE_KEYS, NAME_HEADS, NAME_TAILS, SURFACE_SAMPLES, SAMPLE_FINDS } from "./config.js";

export const SYSTEM_CENTRE = { x: 486, y: 392 };
export const GATE_ORBIT = 302;
export const BELT_INNER = 218;
export const BELT_OUTER = 252;

function planetName(rng, head) {
  return head + NAME_TAILS[Math.floor(rng() * NAME_TAILS.length)];
}

// One system: a sun, nine planets (exactly one of each type, shuffled),
// an asteroid belt band and a jump gate parked on the outer orbit.
export function generateSystem(masterSeed, systemIndex, nameDeck) {
  const def = SYSTEM_DEFS[systemIndex];
  const rng = makeRng(masterSeed * 7919 + systemIndex * 104729 + 17);
  // Yield/danger base rolls come from a stream shared by all three systems,
  // so the per-system multipliers scale the same bases and later systems
  // are reliably richer and more dangerous, not just on average.
  const baseRng = makeRng(masterSeed * 7919 + 17);
  const types = shuffled(rng, TYPE_KEYS);
  const planets = [];
  for (let i = 0; i < 9; i++) {
    const type = types[i];
    const orbit = 96 + i * 24 + randInt(rng, -6, 6);
    const globalNo = systemIndex * 9 + i + 1;
    planets.push({
      id: globalNo,
      name: planetName(rng, nameDeck[systemIndex * 9 + i]) + "-" + globalNo,
      type,
      orbit,
      // Golden-angle spacing (plus a whisper of jitter) so neighbouring
      // worlds never stack up on the same bearing and swallow each
      // other's labels.
      angle: i * 2.399963 + (rng() - 0.5) * 0.3,
      speed: 0.008 + rng() * 0.02,
      radius: randInt(rng, 13, 22),
      traits: { life: randInt(rng, 0, 3), ore: randInt(rng, 0, 3), anomaly: randInt(rng, 0, 3) },
      yieldData: Math.round(randInt(baseRng, 10, 20) * def.yieldMul),
      danger: Math.min(92, Math.round(randInt(baseRng, 8, 58) * def.dangerMul)),
      surfaceSeed: Math.floor(rng() * 1e9),
      scanned: false,
      surveyed: false,
      scooped: false,
      x: 0, y: 0,
    });
  }
  const gateAngle = -0.7 + systemIndex * 0.35;
  return {
    index: systemIndex,
    name: def.name,
    sunColour: def.sun,
    sunGlow: def.glow,
    planets,
    gate: {
      x: SYSTEM_CENTRE.x + Math.cos(gateAngle) * GATE_ORBIT,
      y: SYSTEM_CENTRE.y + Math.sin(gateAngle) * GATE_ORBIT,
      angle: gateAngle,
    },
  };
}

// The whole chain, dealt from one shuffled deck of name heads so that all
// 27 world names differ.
export function generateChain(masterSeed) {
  const deckRng = makeRng(masterSeed * 31 + 7);
  const deck = shuffled(deckRng, NAME_HEADS);
  return SYSTEM_DEFS.map((_, i) => generateSystem(masterSeed, i, deck));
}

// Where a planet sits right now (planets drift very slowly; shots freeze it).
export function planetPosition(planet, time) {
  const a = planet.angle + planet.speed * time;
  return {
    x: SYSTEM_CENTRE.x + Math.cos(a) * planet.orbit,
    y: SYSTEM_CENTRE.y + Math.sin(a) * planet.orbit,
  };
}

// --- Surfaces -------------------------------------------------------------
// A surface is a 2600-unit strip of terrain defined by three sine layers,
// six DATA SAMPLE nodes whose values sum exactly to the planet's yield,
// and hazard features whose count and bite scale with the planet's danger.

export const SURFACE_W = 2600;
export const SURFACE_BASE = 520;   // canvas y of the mean ground line

export function generateSurface(planet) {
  const rng = makeRng(planet.surfaceSeed);
  const layers = [0, 1, 2].map(() => ({
    amp: 14 + rng() * 30,
    freq: 0.0016 + rng() * 0.0028,
    phase: rng() * Math.PI * 2,
  }));
  const per = Math.floor(planet.yieldData / SURFACE_SAMPLES);
  const rest = planet.yieldData - per * SURFACE_SAMPLES;
  const samples = [];
  for (let i = 0; i < SURFACE_SAMPLES; i++) {
    samples.push({
      x: 240 + i * 390 + Math.floor(rng() * 150),
      value: per + (i < rest ? 1 : 0),
      taken: false,
    });
  }
  const hazardCount = Math.min(5, 2 + Math.round(planet.danger / 26));
  const hazards = [];
  for (let i = 0; i < hazardCount; i++) {
    let x = 180 + rng() * (SURFACE_W - 360);
    for (const s of samples) if (Math.abs(s.x - x) < 110) x += 160;
    hazards.push({ x: Math.min(SURFACE_W - 140, x), hitDone: false });
  }
  // Each node is a different find from this type's table, dealt in a
  // seeded shuffle so no surface ever repeats itself in the log. Dealt
  // last, so naming a find never shifts the terrain, samples or hazards.
  const finds = shuffled(rng, SAMPLE_FINDS[planet.type].slice());
  samples.forEach((s, i) => { s.find = finds[i % finds.length]; });
  return {
    planetId: planet.id,
    layers,
    samples,
    hazards,
    hazardDamage: 4 + Math.round(planet.danger / 9),
  };
}

export function terrainHeight(surface, x) {
  let lift = 0;
  for (const L of surface.layers) lift += Math.sin(x * L.freq + L.phase) * L.amp;
  return SURFACE_BASE + lift;
}
