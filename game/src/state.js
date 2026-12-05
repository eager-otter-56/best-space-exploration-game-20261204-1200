// state.js — the whole rules core of STARLIGHT SURVEY: game state, the
// discovery log, and every action a player (or the shot stager, or the
// tests) can take. No DOM in here; rendering and input live elsewhere.

import { generateChain, generateSurface, planetPosition, terrainHeight, SYSTEM_CENTRE, BELT_INNER, BELT_OUTER } from "./world.js";
import { START, FUEL_MAX, HULL_MAX, GATE_REQUIREMENTS, WIN_DATA, SCOOP_FUEL, REPAIR_HULL, REPAIR_COST, DAY_SECONDS } from "./config.js";

export function createGame(seed) {
  const state = {
    seed,
    mode: "title",           // title | flight | card | surface | map | end
    outcome: null,           // null | win | lost | stranded
    titleSplash: true,
    day: 1,
    dayClock: 0,
    time: 0,
    fuel: START.fuel,
    hull: START.hull,
    probes: START.probes,
    data: START.data,
    systemIndex: 0,
    systems: generateChain(seed),
    ship: { x: SYSTEM_CENTRE.x - 215, y: SYSTEM_CENTRE.y + 70, vx: 0, vy: 0, angle: -0.5, thrusting: false },
    cardPlanet: null,
    surface: null,
    log: [],
    banner: null,
    events: [],
    impactCd: 0,
  };
  logLine(state, "SURVEY LAUNCHED — CHART 27 WORLDS ACROSS 3 SYSTEMS, BRING " + WIN_DATA + " DATA HOME");
  return state;
}

export function currentSystem(state) {
  return state.systems[state.systemIndex];
}

export function logLine(state, text) {
  state.log.push({ day: state.day, text });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export function setBanner(state, text) {
  state.banner = { text, at: state.time };
}

export function advanceDay(state) {
  state.day += 1;
  state.dayClock = 0;
}

export function surveyedInSystem(state, sysIdx) {
  return state.systems[sysIdx].planets.filter((p) => p.surveyed).length;
}

export function totalSurveyed(state) {
  return state.systems.reduce((n, _, i) => n + surveyedInSystem(state, i), 0);
}

export function systemData(state, sysIdx) {
  return state.systems[sysIdx].planets.reduce((n, p) => n + (p.gain || 0), 0);
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function nearestPlanet(state, maxDist) {
  const sys = currentSystem(state);
  let best = null, bestD = maxDist;
  for (const p of sys.planets) {
    const d = dist(state.ship.x, state.ship.y, p.x, p.y) - p.radius;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function gateDistance(state) {
  const g = currentSystem(state).gate;
  return dist(state.ship.x, state.ship.y, g.x, g.y);
}

// --- Survey actions ---------------------------------------------------------

export function scanPlanet(state, planet) {
  if (planet.scanned || planet.surveyed) return false;
  planet.scanned = true;
  logLine(state, "SCANNED " + planet.name + " (" + planet.type + ") — YIELD " + planet.yieldData + " DATA · DANGER " + planet.danger + "%");
  state.events.push("scan");
  return true;
}

export function probePlanet(state, planet) {
  if (!planet.scanned || planet.surveyed || state.probes <= 0) return false;
  state.probes -= 1;
  const gain = Math.ceil(planet.yieldData / 2);
  planet.gain = gain;
  planet.surveyed = true;
  state.data += gain;
  logLine(state, "PROBE " + planet.name + " — +" + gain + " DATA (SAFE) · DATA NOW " + state.data);
  state.events.push("probe");
  return true;
}

export function scoopPlanet(state, planet) {
  if (planet.scooped || (planet.type !== "GAS" && planet.type !== "ICE")) return false;
  planet.scooped = true;
  state.fuel = Math.min(FUEL_MAX, state.fuel + SCOOP_FUEL);
  logLine(state, "SCOOPED " + planet.name + " (" + planet.type + ") — FUEL +" + SCOOP_FUEL + " (NOW " + Math.round(state.fuel) + ")");
  state.events.push("scoop");
  return true;
}

// --- Surface mode -----------------------------------------------------------

export function startSurface(state, planet) {
  if (!planet.scanned || planet.surveyed || state.mode === "surface") return false;
  const surf = generateSurface(planet);
  state.surface = {
    ...surf,
    planet,
    rover: { x: 120, y: 0, vx: 0, vy: 0, grounded: true, invuln: 0 },
    gained: 0,
    collected: 0,
    camX: 0,
  };
  state.surface.rover.y = terrainHeight(state.surface, 120) - 14;
  state.mode = "surface";
  logLine(state, "LANDED ON " + planet.name + " (" + planet.type + ") — " + surf.samples.length + " SAMPLES BURIED OUT THERE");
  state.events.push("land");
  return true;
}

// One line per sample would read like a spreadsheet, so the log names
// what the rover actually found (sample.find, dealt per surface) and
// rotates its phrasing by pickup order. Every number in the line —
// index, yield, running total — is the real one.
const SAMPLE_PHRASES = [
  (f, p, i, n, v, t) => "RECOVERED " + f + " ON " + p + " — SAMPLE " + i + "/" + n + " · +" + v + " DATA · DATA NOW " + t,
  (f, p, i, n, v, t) => f + " BAGGED ON " + p + " — " + i + "/" + n + " · +" + v + " DATA · DATA NOW " + t,
  (f, p, i, n, v, t) => f + " CUT ON " + p + " — " + i + "/" + n + " · +" + v + " DATA · DATA NOW " + t,
  (f, p, i, n, v, t) => "SAMPLE " + i + "/" + n + ": " + f + " LOGGED FROM " + p + " · +" + v + " DATA · DATA NOW " + t,
  (f, p, i, n, v, t) => f + " SECURED ON " + p + " — " + i + "/" + n + " · +" + v + " DATA · DATA NOW " + t,
  (f, p, i, n, v, t) => f + " CRATED ON " + p + " — " + i + "/" + n + " · +" + v + " DATA · DATA NOW " + t,
];

export function updateSurface(state, input, dt) {
  const s = state.surface;
  if (!s || state.mode !== "surface") return;
  const r = s.rover;
  const ACCEL = 950, MAXV = 235, GRAV = 1500, JUMP = 640;
  if (input.left) r.vx -= ACCEL * dt;
  if (input.right) r.vx += ACCEL * dt;
  if (!input.left && !input.right) r.vx *= Math.pow(0.0015, dt);
  r.vx = Math.max(-MAXV, Math.min(MAXV, r.vx));
  r.x += r.vx * dt;
  if (r.x < 40) { r.x = 40; r.vx = 0; }
  if (r.x > 2560) { r.x = 2560; r.vx = 0; }
  const ground = terrainHeight(s, r.x) - 14;
  if (input.up && r.grounded) { r.vy = -JUMP; r.grounded = false; }
  if (!r.grounded) {
    r.vy += GRAV * dt;
    r.y += r.vy * dt;
    if (r.y >= ground) { r.y = ground; r.vy = 0; r.grounded = true; }
  } else {
    r.y = ground;
  }
  if (r.invuln > 0) r.invuln -= dt;

  for (const sample of s.samples) {
    if (!sample.taken && Math.abs(r.x - sample.x) < 30 && Math.abs(r.y - (terrainHeight(s, sample.x) - 14)) < 46) {
      sample.taken = true;
      s.collected += 1;
      s.gained += sample.value;
      s.planet.gain = (s.planet.gain || 0) + sample.value;
      state.data += sample.value;
      logLine(state, SAMPLE_PHRASES[(s.collected - 1) % SAMPLE_PHRASES.length](sample.find, s.planet.name, s.collected, s.samples.length, sample.value, state.data));
      state.events.push("collect");
    }
  }
  for (const hz of s.hazards) {
    if (!hz.hitDone && r.invuln <= 0 && Math.abs(r.x - hz.x) < 32 && r.grounded) {
      hz.hitDone = true;
      r.invuln = 1.2;
      r.vx = (r.x < hz.x ? -1 : 1) * 190;
      state.hull -= s.hazardDamage;
      logLine(state, "HAZARD ON " + s.planet.name + " — HULL −" + s.hazardDamage + " (NOW " + Math.max(0, Math.round(state.hull)) + ")");
      state.events.push("hazard");
      if (state.hull <= 0) {
        state.hull = 0;
        state.outcome = "lost";
        state.mode = "end";
        logLine(state, "ROVER WRECKED ON " + s.planet.name + " — SHIP LOST");
      }
    }
  }
  s.camX = Math.max(0, Math.min(2600 - 940, r.x - 420));
}

export function takeOff(state) {
  const s = state.surface;
  if (!s || state.mode !== "surface") return false;
  const planet = s.planet;
  planet.surveyed = true;
  logLine(state, "TOOK OFF FROM " + planet.name + " — " + s.collected + "/" + s.samples.length + " SAMPLES, +" + s.gained + " DATA BANKED");
  state.events.push("takeoff");
  state.surface = null;
  state.mode = "flight";
  state.ship.x = planet.x + planet.radius + 30;
  state.ship.y = planet.y;
  state.ship.vx = 40; state.ship.vy = -18;
  return true;
}

// --- Gate -------------------------------------------------------------------

export function repairAtGate(state) {
  if (state.data < REPAIR_COST || state.hull >= HULL_MAX) return false;
  state.data -= REPAIR_COST;
  state.hull = Math.min(HULL_MAX, state.hull + REPAIR_HULL);
  logLine(state, "GATE REPAIR — HULL +" + REPAIR_HULL + " FOR −" + REPAIR_COST + " DATA");
  state.events.push("repair");
  return true;
}

// Returns { ok } or { ok:false, need } when the DATA requirement is not met.
export function tryJump(state) {
  const need = GATE_REQUIREMENTS[state.systemIndex];
  if (state.data < need) {
    setBanner(state, "GATE LOCKED — NEED " + (need - state.data) + " MORE DATA");
    return { ok: false, need };
  }
  if (state.systemIndex === state.systems.length - 1) {
    state.outcome = "win";
    state.mode = "end";
    logLine(state, "FINAL GATE CLEARED — " + state.data + " DATA BROUGHT HOME");
    state.events.push("win");
    return { ok: true };
  }
  const from = currentSystem(state).name;
  state.systemIndex += 1;
  advanceDay(state);
  state.ship.x = SYSTEM_CENTRE.x - 215;
  state.ship.y = SYSTEM_CENTRE.y + 70;
  state.ship.vx = 0; state.ship.vy = 0;
  logLine(state, "JUMPED " + from + " → " + currentSystem(state).name + " (SYSTEM " + (state.systemIndex + 1) + "/3)");
  state.events.push("jump");
  return { ok: true };
}

// --- Flight -----------------------------------------------------------------

export function stepFlight(state, input, dt) {
  if (state.mode !== "flight" && state.mode !== "title" && state.mode !== "card" && state.mode !== "map") return;
  state.time += dt;
  state.dayClock += dt;
  while (state.dayClock >= DAY_SECONDS) { state.day += 1; state.dayClock -= DAY_SECONDS; }
  if (state.impactCd > 0) state.impactCd -= dt;

  const sys = currentSystem(state);
  for (const p of sys.planets) {
    const pos = planetPosition(p, state.time);
    p.x = pos.x; p.y = pos.y;
  }

  const ship = state.ship;
  if (state.mode === "flight") {
    const ROT = 2.6, THRUST = 150;
    if (input.left) ship.angle -= ROT * dt;
    if (input.right) ship.angle += ROT * dt;
    ship.thrusting = !!(input.up && state.fuel > 0);
    if (ship.thrusting) {
      ship.vx += Math.cos(ship.angle) * THRUST * dt;
      ship.vy += Math.sin(ship.angle) * THRUST * dt;
      state.fuel = Math.max(0, state.fuel - 5.5 * dt);
    }
    if (input.down) { ship.vx *= Math.pow(0.12, dt); ship.vy *= Math.pow(0.12, dt); }
  } else {
    ship.thrusting = false;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(18, Math.min(954, ship.x));
  ship.y = Math.max(66, Math.min(702, ship.y));

  const speed = Math.hypot(ship.vx, ship.vy);
  const sunD = dist(ship.x, ship.y, SYSTEM_CENTRE.x, SYSTEM_CENTRE.y);
  if (sunD < 88) state.hull -= 7 * dt;
  if (sunD > BELT_INNER && sunD < BELT_OUTER && speed > 130) state.hull -= 5 * dt;

  for (const p of sys.planets) {
    const d = dist(ship.x, ship.y, p.x, p.y);
    if (d < p.radius + 9) {
      const nx = (ship.x - p.x) / (d || 1), ny = (ship.y - p.y) / (d || 1);
      ship.x = p.x + nx * (p.radius + 9);
      ship.y = p.y + ny * (p.radius + 9);
      if (speed > 170 && state.impactCd <= 0) {
        state.hull -= 3;
        state.impactCd = 0.8;
        logLine(state, "HULL SCRAPE ON " + p.name + " — HULL −3");
      }
      ship.vx *= 0.4; ship.vy *= 0.4;
    }
  }

  if (state.hull <= 0) {
    state.hull = 0;
    state.outcome = "lost";
    state.mode = "end";
    logLine(state, "HULL GONE — SHIP LOST IN " + sys.name);
    return;
  }
  if (state.fuel <= 0 && speed < 5) {
    const rescue = sys.planets.some((p) => (p.type === "GAS" || p.type === "ICE") && !p.scooped && dist(ship.x, ship.y, p.x, p.y) - p.radius < 110);
    if (!rescue) {
      state.outcome = "stranded";
      state.mode = "end";
      logLine(state, "TANKS DRY, NO SCOOP IN REACH — STRANDED IN " + sys.name);
    }
  }
}
