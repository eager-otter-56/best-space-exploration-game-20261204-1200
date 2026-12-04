// Game state for STARLIGHT SURVEY: ship physics, resources, survey rules.
// Pure logic — no drawing, no DOM. Motion follows the LottieFiles
// principles: thrust eases in over a short ramp (anticipation -> action),
// braking decelerates hard then settles with a soft overshoot, and every
// feedback event (banner, log, card) enters with ease-out, never linear.

import { SHIP, SURVEY, BELT, MOTION } from './config.js';
import { planetPos, distance } from './world.js';

// Easing helpers (motion design: entrances decelerate, exits accelerate).
export function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
}
export function easeInCubic(t) {
  const c = Math.min(1, Math.max(0, t));
  return c * c * c;
}
export function easeOutBack(t) {
  const c = Math.min(1, Math.max(0, t));
  const s = 1.70158;
  return 1 + (s + 1) * Math.pow(c - 1, 3) + s * Math.pow(c - 1, 2);
}

export function createGame(system) {
  const first = system.planets[0];
  const p0 = planetPos(first, 0);
  // Spawn close to the first planet so the first scan comes fast.
  const spawnAngle = Math.atan2(p0.y, p0.x);
  const game = {
    system,
    screen: 'title', // title | play | end
    paused: false,
    time: 0,
    day: 1,
    ship: {
      x: Math.cos(spawnAngle) * (first.orbit - 150),
      y: Math.sin(spawnAngle) * (first.orbit - 150),
      vx: 0,
      vy: 0,
      angle: spawnAngle + Math.PI / 2,
      thrustLevel: 0, // 0..1, eases toward the target (motion ramp)
      flame: 0, // flame size 0..1, pops with ease-out-back
      trail: [],
    },
    fuel: SHIP.startFuel,
    hull: SHIP.startHull,
    probes: SHIP.startProbes,
    data: SHIP.startData,
    log: [],
    navTarget: null, // {x, y, label}
    nearPlanet: null,
    scanning: false,
    banner: null, // {title, sub, kind, t, dur}
    shake: 0,
    outcome: null, // complete | stranded | lost
    grade: null,
    particles: [],
    beltTick: 0,
    beltWarned: false,
    surveyedCount: 0,
    scannedCount: 0,
    gateRepairUsed: false,
    endedAt: 0,
  };
  addLog(game, 'SV Kestrel cleared the jump gate. Nine worlds await.');
  return game;
}

export function addLog(game, text) {
  game.log.unshift({ day: game.day, text, t: game.time, slide: 0 });
  if (game.log.length > 9) game.log.length = 9;
}

export function showBanner(game, title, sub, kind) {
  game.banner = { title, sub: sub || '', kind: kind || 'info', t: 0, dur: 3.2 };
}

function burst(game, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 140;
    game.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.6 + Math.random() * 0.7, t: 0, color, r: 2 + Math.random() * 3,
    });
  }
}

// --- Ship physics -------------------------------------------------------

export function stepShip(game, input, dt) {
  const s = game.ship;
  if (input.left) s.angle -= SHIP.turnRate * dt;
  if (input.right) s.angle += SHIP.turnRate * dt;

  // Thrust ramps up over MOTION.thrustRamp (ease-out): anticipation, then
  // full power. Releasing thrust lets the flame die with ease-in.
  const wantThrust = input.thrust ? 1 : 0;
  const ramp = dt / MOTION.thrustRamp;
  s.thrustLevel += (wantThrust - s.thrustLevel) * Math.min(1, ramp * 2.2);
  if (s.thrustLevel < 0.01) s.thrustLevel = 0;
  if (s.thrustLevel > 1) s.thrustLevel = 1;
  const accel = SHIP.thrustAccel * easeOutCubic(s.thrustLevel);
  s.flame += (s.thrustLevel - s.flame) * Math.min(1, dt * 14);

  if (input.thrust && game.fuel > 0) {
    s.vx += Math.cos(s.angle) * accel * dt;
    s.vy += Math.sin(s.angle) * accel * dt;
    game.fuel = Math.max(0, game.fuel - SHIP.thrustFuel * dt);
  }

  if (input.brake) {
    // Retro-thrusters: hard decel with an ease-in-out settle — the ship
    // stops decisively, then the velocity eases to zero without snapping.
    const speed = Math.hypot(s.vx, s.vy);
    if (speed > 1) {
      const dec = Math.min(speed, SHIP.brakeAccel * dt);
      s.vx -= (s.vx / speed) * dec;
      s.vy -= (s.vy / speed) * dec;
      game.fuel = Math.max(0, game.fuel - SHIP.brakeFuel * dt);
    }
  }

  // Gentle damping: the ship drifts, it never drives like a car. With the
  // tank dry the drift dies out faster, so a stranding actually arrives.
  const dampRate = game.fuel <= 0 ? 0.6 : SHIP.damping;
  const damp = Math.max(0, 1 - dampRate * dt);
  s.vx *= damp;
  s.vy *= damp;
  const speed = Math.hypot(s.vx, s.vy);
  if (speed > SHIP.maxSpeed) {
    s.vx = (s.vx / speed) * SHIP.maxSpeed;
    s.vy = (s.vy / speed) * SHIP.maxSpeed;
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;

  // Soft world edge: the map pushes back instead of ending the run.
  const r = Math.hypot(s.x, s.y);
  if (r > game.system.worldRadius) {
    s.x *= game.system.worldRadius / r;
    s.y *= game.system.worldRadius / r;
    s.vx *= 0.4;
    s.vy *= 0.4;
  }

  // Motion trail: fading positions, newest first.
  s.trail.unshift({ x: s.x, y: s.y, t: 0 });
  if (s.trail.length > 26) s.trail.length = 26;
  for (const p of s.trail) p.t += dt;
}

// --- Survey rules -------------------------------------------------------

export function nearestPlanetInRange(game) {
  const s = game.ship;
  let best = null;
  let bestD = Infinity;
  for (const p of game.system.planets) {
    const pos = planetPos(p, game.time);
    const d = distance(s.x, s.y, pos.x, pos.y) - p.radius;
    if (d < SURVEY.scanRange && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function atGate(game) {
  const s = game.ship;
  return distance(s.x, s.y, game.system.gate.x, game.system.gate.y) < game.system.gate.radius + 70;
}

export function stepSurvey(game, input, dt) {
  const s = game.ship;
  // Nearest planet in scan range.
  game.nearPlanet = nearestPlanetInRange(game);

  // Scanning: hold E (free — no fuel). Progress fills, then the card opens.
  const p = game.nearPlanet;
  if (p && input.scan && p.status === 'unscanned') {
    game.scanning = true;
    p.scanProgress += dt / SURVEY.scanTime;
    if (p.scanProgress >= 1) {
      p.scanProgress = 1;
      p.status = 'scanned';
      p.traitFill = 1;
      game.scannedCount++;
      const pos = planetPos(p, game.time);
      burst(game, pos.x, pos.y, p.color, 14);
      addLog(game, `Scanned ${p.name} — ${p.type}. DATA ${p.data}, DANGER ${p.danger}/5.`);
      showBanner(game, `SCANNED: ${p.name}`, `${p.type} · ${p.blurb}`, 'info');
    }
  } else {
    game.scanning = false;
  }

  // Asteroid belt: crossing fast rattles the hull, crossing slow is safe.
  const rr = Math.hypot(s.x, s.y);
  const speed = Math.hypot(s.vx, s.vy);
  if (rr > BELT.inner && rr < BELT.outer) {
    if (speed > BELT.fastSpeed) {
      game.beltTick -= dt;
      if (game.beltTick <= 0) {
        game.beltTick = BELT.tick;
        game.hull = Math.max(0, game.hull - BELT.damage);
        game.shake = 0.5;
        if (!game.beltWarned) {
          game.beltWarned = true;
          addLog(game, 'Asteroid belt! Slow down — rocks are chewing the hull.');
        }
        burst(game, s.x, s.y, '#c9a25e', 6);
      }
    }
  } else {
    game.beltWarned = false;
  }

  // Days tick by.
  const newDay = 1 + Math.floor(game.time / SURVEY.daySeconds);
  if (newDay !== game.day) {
    game.day = newDay;
  }

  // Win: 100 DATA logged and back at the jump gate.
  if (game.data >= SHIP.goalData && atGate(game) && !game.outcome) {
    endGame(game, 'complete');
  }
  // Lose: stranded (no fuel, drifting) or hull gone.
  if (game.fuel <= 0 && speed < 4 && !game.outcome) {
    endGame(game, 'stranded');
  }
  if (game.hull <= 0 && !game.outcome) {
    endGame(game, 'lost');
  }
}

export function sendProbe(game) {
  const p = game.nearPlanet;
  if (!p || p.status !== 'scanned' || game.probes <= 0 || game.outcome) return false;
  game.probes--;
  const gain = Math.max(1, Math.round(p.data * SURVEY.probeDataFrac));
  p.dataLogged += gain;
  game.data += gain;
  p.status = 'surveyed';
  p.traitFill = 2;
  game.surveyedCount++;
  const pos = planetPos(p, game.time);
  burst(game, pos.x, pos.y, '#4dd8e6', 18);
  addLog(game, `Probe on ${p.name}: +${gain} DATA. Safe, clean, half the story.`);
  showBanner(game, `PROBE: ${p.name}`, `+${gain} DATA · probe away, no risk`, 'good');
  return true;
}

export function landSurvey(game) {
  const p = game.nearPlanet;
  if (!p || p.status !== 'scanned' || game.outcome) return false;
  if (game.fuel < SURVEY.landFuel) return false;
  game.fuel = Math.max(0, game.fuel - SURVEY.landFuel);
  let gain = p.data;
  let extra = '';
  // Informed gamble: the revealed DANGER rating sets the odds.
  const hazardRoll = Math.random();
  const hazardChance = p.danger * 0.09; // danger 5 -> 45% bite
  const pos = planetPos(p, game.time);
  if (hazardRoll < hazardChance) {
    const dmg = 6 + p.danger * 3;
    game.hull = Math.max(0, game.hull - dmg);
    game.shake = 0.7;
    extra = ` Hazard bit back: −${dmg} HULL.`;
    burst(game, pos.x, pos.y, '#ff5d4d', 22);
    addLog(game, `Landed on ${p.name}: +${gain} DATA, but the ${p.type.toLowerCase()} hazard hit −${dmg} HULL.`);
    showBanner(game, `LANDED: ${p.name} — HAZARD!`, `+${gain} DATA · −${dmg} HULL`, 'bad');
  } else {
    // Good landing: relic jackpots on RUINED / ANOMALY, fuel on GAS / ICE,
    // and sometimes a repair kit in the wreckage.
    if (p.type === 'RUINED' || p.type === 'ANOMALY') {
      const bonus = SURVEY.relicBonusMin + Math.floor(Math.random() * (SURVEY.relicBonusMax - SURVEY.relicBonusMin + 1));
      gain += bonus;
      extra = ` Relic cache! +${bonus} DATA.`;
    }
    if (p.type === 'GAS' || p.type === 'ICE') {
      game.fuel = Math.min(SHIP.startFuel, game.fuel + SURVEY.gasFuel);
      extra += ` Scooped +${SURVEY.gasFuel} FUEL.`;
    }
    if (Math.random() < 0.3 && game.hull < SHIP.startHull) {
      game.hull = Math.min(SHIP.startHull, game.hull + SURVEY.kitHull);
      extra += ` Found a REPAIR KIT: +${SURVEY.kitHull} HULL.`;
    }
    burst(game, pos.x, pos.y, p.color, 26);
    addLog(game, `Landed on ${p.name}: +${gain} DATA.${extra}`);
    showBanner(game, `LANDED: ${p.name}`, `+${gain} DATA${extra}`, 'good');
  }
  p.dataLogged += gain;
  game.data += gain;
  p.status = 'surveyed';
  p.traitFill = 3;
  game.surveyedCount++;
  return true;
}

export function repairAtGate(game) {
  if (!atGate(game) || game.data < SURVEY.gateRepairData || game.hull >= SHIP.startHull || game.outcome) return false;
  game.data -= SURVEY.gateRepairData;
  game.hull = Math.min(SHIP.startHull, game.hull + SURVEY.gateRepairHull);
  addLog(game, `Jump gate patched the hull: +${SURVEY.gateRepairHull} HULL for −${SURVEY.gateRepairData} DATA.`);
  showBanner(game, 'GATE REPAIR', `+${SURVEY.gateRepairHull} HULL · −${SURVEY.gateRepairData} DATA`, 'good');
  return true;
}

export function endGame(game, outcome) {
  game.outcome = outcome;
  game.screen = 'end';
  game.endedAt = game.time;
  if (outcome === 'complete') {
    game.grade = gradeForOutcome(game);
    addLog(game, `SURVEY COMPLETE — ${game.data} DATA logged. The Kestrel comes home.`);
    showBanner(game, 'SURVEY COMPLETE', `${game.data} DATA · ${game.grade}`, 'good');
  } else if (outcome === 'stranded') {
    addLog(game, 'Fuel gone. The Kestrel drifts, silent, among the stars.');
  } else {
    addLog(game, 'Hull failure. The Kestrel is lost — the catalog survives.');
  }
}

function gradeForOutcome(game) {
  const days = game.day;
  if (game.data >= 100 && days <= 6) return 'MASTER SURVEYOR';
  if (game.data >= 100 && days <= 10) return 'STAR CARTOGRAPHER';
  if (game.data >= 100) return 'SEASONED SCOUT';
  return 'DRIFTER';
}

// One frame of the live game.
export function stepGame(game, input, dt) {
  if (game.screen !== 'play' || game.paused || game.outcome) return;
  game.time += dt;
  stepShip(game, input, dt);
  stepSurvey(game, input, dt);
  if (game.banner) {
    game.banner.t += dt;
    if (game.banner.t > game.banner.dur) game.banner = null;
  }
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 1.4);
  for (const pt of game.particles) {
    pt.t += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  game.particles = game.particles.filter((pt) => pt.t < pt.life);
  for (const entry of game.log) entry.slide = Math.min(1, entry.slide + dt / MOTION.logSlide);
}
