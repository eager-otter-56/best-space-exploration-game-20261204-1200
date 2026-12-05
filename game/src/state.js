// state.js — the whole game as data plus the rules that change it: ship
// physics with inertia, fuel/hull/probe/data bookkeeping, scanning, the
// probe-vs-land gamble, fuel scooping, gate repair, the discovery log and
// the win/lose endings. No drawing and no DOM live here.

import { GRADES, RULES, SHIP, SYSTEM } from './config.js';
import { makeRng } from './random.js';
import { advanceOrbits, generateSystem, planetPosition } from './world.js';
import { sfx } from './sound.js';

export function createGame(seed) {
  const rng = makeRng(seed);
  const system = generateSystem(rng);
  const game = {
    seed,
    rng,
    system,
    screen: 'cover', // cover | play | won | stranded | lost
    paused: false,
    elapsed: 0,
    day: 1,
    fuel: RULES.startFuel,
    hull: RULES.startHull,
    probes: RULES.startProbes,
    data: 0,
    ship: {
      x: system.gate.x - 74,
      y: system.gate.y - 46,
      vx: 0,
      vy: 0,
      angle: Math.atan2(SYSTEM.cy - (system.gate.y - 46), SYSTEM.cx - (system.gate.x - 74)),
      thrustPower: 0,
      braking: false,
      trail: [],
    },
    nav: null, // {x, y, planetId?}
    scanProgress: 0,
    nearPlanet: null,
    atGate: false,
    banner: null,
    particles: [],
    fx: null, // {planetId, pingT} — landing reticle + ping, set by land()
    shake: 0,
    beltCooldown: 0,
    log: [],
    sounds: [],
    buttons: [],
    surveyedCount: 0,
  };
  addLog(game, 'SV Kestrel cleared the jump gate. Nine worlds await.', 'intro');
  return game;
}

export function addLog(game, text, kind = 'info') {
  game.log.push({ day: game.day, text, kind });
  if (game.log.length > 40) game.log.shift();
}

export function startRun(game) {
  if (game.screen === 'cover') {
    game.screen = 'play';
    addLog(game, 'Survey begun. First world on the scope.', 'info');
  }
}

export function speedOf(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

export function traitReveal(planet) {
  if (planet.state === 'scanned') return 0.34;
  if (planet.state === 'probed') return 0.67;
  if (planet.state === 'landed') return 1;
  return 0;
}

export function isSurveyed(planet) {
  return planet.state === 'probed' || planet.state === 'landed';
}

export function gradeFor(surveyed) {
  for (const grade of GRADES) if (surveyed >= grade.min) return grade.name;
  return 'DRIFTER';
}

function setBanner(game, title, sub, tone = 'good') {
  game.banner = { title, sub, tone, t: 0, ttl: 2.6 };
}

function burst(game, x, y, color, count = 16, power = 60) {
  for (let i = 0; i < count; i++) {
    const a = game.rng.range(0, Math.PI * 2);
    const v = game.rng.range(power * 0.3, power);
    game.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0,
      maxLife: game.rng.range(0.5, 1.1),
      size: game.rng.range(1.5, 3.4),
      color,
    });
  }
}

function findNearPlanet(game) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of game.system.planets) {
    const pos = planetPosition(planet);
    const d = Math.hypot(game.ship.x - pos.x, game.ship.y - pos.y);
    if (d < planet.radius + SHIP.orbitReach && d < bestDist) {
      best = planet;
      bestDist = d;
    }
  }
  return best;
}

export function doProbe(game) {
  const planet = game.nearPlanet;
  if (!planet || planet.state !== 'scanned' || game.probes <= 0) return;
  game.probes -= 1;
  const gain = Math.max(1, Math.floor(planet.dataYield / 2));
  planet.state = 'probed';
  planet.dataBanked = gain;
  game.data += gain;
  game.surveyedCount += 1;
  const pos = planetPosition(planet);
  burst(game, pos.x, pos.y, '#59d7ff', 12, 45);
  addLog(game, `Probe away to ${planet.name}: partial survey, +${gain} DATA.`, 'probe');
  setBanner(game, 'PROBE AWAY', `${planet.name}  +${gain} DATA — the safe half.`, 'info');
  sfx.probe();
}

export function doLand(game) {
  const planet = game.nearPlanet;
  if (!planet || planet.state !== 'scanned' || game.fuel < RULES.landFuelCost) return;
  game.fuel -= RULES.landFuelCost;
  planet.state = 'landed';
  planet.dataBanked = planet.dataYield;
  game.data += planet.dataYield;
  game.surveyedCount += 1;
  const pos = planetPosition(planet);
  game.fx = { planetId: planet.id, pingT: 0 };
  burst(game, pos.x, pos.y, '#ffd76d', 22, 75);

  // The informed gamble: danger drives both the chance and the size of a bite.
  const biteChance = 0.18 + planet.danger * 0.11;
  if (game.rng.chance(biteChance)) {
    const damage = game.rng.int(4, 5 + planet.danger * 2);
    game.hull -= damage;
    game.shake = 0.55;
    addLog(game, `Landed on ${planet.name}: ${planet.typeLabel} hazard! Hull -${damage}%. +${planet.dataYield} DATA.`, 'danger');
    setBanner(game, 'ROUGH LANDING', `${planet.name} bit back — hull -${damage}%.  +${planet.dataYield} DATA.`, 'bad');
    sfx.hurt();
  } else if (game.rng.chance(0.3)) {
    game.hull = Math.min(RULES.startHull, game.hull + RULES.repairKitHullGain);
    addLog(game, `Landed on ${planet.name}: full survey +${planet.dataYield} DATA. Found a REPAIR KIT, hull +${RULES.repairKitHullGain}%.`, 'find');
    setBanner(game, 'REPAIR KIT FOUND', `${planet.name}  +${planet.dataYield} DATA, hull patched.`, 'good');
    sfx.land();
  } else {
    addLog(game, `Landed on ${planet.name}: full survey, +${planet.dataYield} DATA.`, 'land');
    setBanner(game, 'SURVEY COMPLETE', `${planet.name}  +${planet.dataYield} DATA.`, 'good');
    sfx.land();
  }
  checkEndings(game);
}

export function doScoop(game) {
  const planet = game.nearPlanet;
  if (!planet || planet.state === 'unseen' || !planet.scoopFuel || planet.scooped) return;
  planet.scooped = true;
  game.fuel = Math.min(140, game.fuel + planet.scoopFuel);
  const pos = planetPosition(planet);
  burst(game, pos.x, pos.y, '#ffc857', 14, 40);
  addLog(game, `Scooped ${planet.name}: +${planet.scoopFuel} FUEL from the ${planet.typeLabel.toLowerCase()}.`, 'fuel');
  setBanner(game, 'FUEL SCOOPED', `${planet.name}  +${planet.scoopFuel} FUEL.`, 'info');
  sfx.scoop();
}

export function doRepair(game) {
  if (!game.atGate || game.data < RULES.repairDataCost || game.hull >= RULES.startHull) return;
  game.data -= RULES.repairDataCost;
  game.hull = Math.min(RULES.startHull, game.hull + RULES.repairHullGain);
  addLog(game, `Gate crew patched the hull: +${RULES.repairHullGain}% for ${RULES.repairDataCost} DATA.`, 'repair');
  setBanner(game, 'HULL PATCHED', `+${RULES.repairHullGain}% HULL  −${RULES.repairDataCost} DATA.`, 'good');
  sfx.repair();
}

function checkEndings(game) {
  if (game.screen !== 'play') return;
  if (game.hull <= 0) {
    game.hull = 0;
    game.screen = 'lost';
    addLog(game, 'Hull failure. The Kestrel breaks up, silent.', 'danger');
    sfx.lose();
  } else if (game.fuel <= 0) {
    game.fuel = 0;
    game.screen = 'stranded';
    addLog(game, 'Tanks dry. The Kestrel drifts, beacon lit.', 'danger');
    sfx.lose();
  }
}

export function update(game, input, dt) {
  if (game.screen !== 'play' || game.paused) return;
  game.elapsed += dt;
  game.day = 1 + Math.floor(game.elapsed / RULES.secondsPerDay);
  advanceOrbits(game.system, dt);

  const ship = game.ship;

  // --- flight: rotate, thrust with an ease-in ramp, brake with ease-out ---
  if (input.left) ship.angle -= SHIP.rotateSpeed * dt;
  if (input.right) ship.angle += SHIP.rotateSpeed * dt;

  const thrusting = input.thrust && game.fuel > 0;
  if (thrusting) {
    ship.thrustPower = Math.min(1, ship.thrustPower + dt / SHIP.thrustRampTime);
    const ease = ship.thrustPower * ship.thrustPower * (3 - 2 * ship.thrustPower);
    ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * ease * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * ease * dt;
    game.fuel -= RULES.thrustFuelPerSec * dt;
  } else {
    ship.thrustPower = Math.max(0, ship.thrustPower - dt / 0.12);
  }

  ship.braking = Boolean(input.brake);
  if (ship.braking && game.fuel > 0) {
    const damp = Math.exp(-SHIP.brakeDamping * dt);
    ship.vx *= damp;
    ship.vy *= damp;
    game.fuel -= RULES.brakeFuelPerSec * dt;
    if (speedOf(ship) < 2) { ship.vx = 0; ship.vy = 0; }
  } else {
    const damp = Math.exp(-SHIP.damping * dt);
    ship.vx *= damp;
    ship.vy *= damp;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(20, Math.min(1244, ship.x));
  ship.y = Math.max(70, Math.min(700, ship.y));

  // Motion trail for the renderer's fading ribbon.
  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > 26) ship.trail.shift();

  // --- context: nearest planet and the gate ---
  game.nearPlanet = findNearPlanet(game);
  const gate = game.system.gate;
  game.atGate = Math.hypot(ship.x - gate.x, ship.y - gate.y) < gate.radius + 30;

  // --- scanning: hold E near an unseen world, slow and close ---
  const planet = game.nearPlanet;
  if (planet && planet.state === 'unseen' && input.scan && speedOf(ship) < SHIP.maxSpeedForScan) {
    game.scanProgress += dt / RULES.scanSeconds;
    if (game.scanProgress >= 1) {
      planet.state = 'scanned';
      game.scanProgress = 0;
      addLog(game, `Scanned ${planet.name}: ${planet.typeLabel}, yield ${planet.dataYield} DATA, danger ${planet.danger}/5.`, 'scan');
      setBanner(game, 'SCAN COMPLETE', `${planet.name} — ${planet.typeLabel}. Probe it safe, or land for all of it.`, 'info');
      sfx.scanDone();
    }
  } else {
    game.scanProgress = Math.max(0, game.scanProgress - dt * 2);
  }

  // --- asteroid belt: fast crossings rattle the hull, slow ones are safe ---
  game.beltCooldown = Math.max(0, game.beltCooldown - dt);
  const distSun = Math.hypot(ship.x - SYSTEM.cx, ship.y - SYSTEM.cy);
  if (distSun > SYSTEM.beltInner - 4 && distSun < SYSTEM.beltOuter + 4 && speedOf(ship) > RULES.beltSafeSpeed) {
    game.hull -= RULES.beltDamagePerSec * dt;
    game.shake = Math.max(game.shake, 0.18);
    if (game.beltCooldown === 0) {
      addLog(game, 'Asteroid belt crossed too fast — hull rattled.', 'danger');
      game.beltCooldown = 4;
    }
  }

  // --- particles, banner, landing fx, shake decay ---
  for (const p of game.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
    p.vy *= 0.98;
  }
  game.particles = game.particles.filter((p) => p.life < p.maxLife);
  if (game.banner) {
    game.banner.t += dt;
    if (game.banner.t > game.banner.ttl) game.banner = null;
  }
  if (game.fx) {
    game.fx.pingT += dt / 1.4;
    if (game.fx.pingT > 1) game.fx = null;
  }
  game.shake = Math.max(0, game.shake - dt);

  // --- the gate is the way home ---
  if (game.atGate && game.data >= RULES.dataGoal) {
    game.screen = 'won';
    addLog(game, `Jump gate reached with ${game.data} DATA. The survey is complete.`, 'find');
    sfx.win();
    return;
  }
  checkEndings(game);
}
