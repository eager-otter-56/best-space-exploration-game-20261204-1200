// Staged deterministic scenes for screenshots (?shot=cover|play|event|end).
// Each builds a fixed game state from a fixed seed so the four screenshots
// are real renders of the game's own code, reproducible shot to shot.

import { generateSystem, planetPos } from './world.js';
import { createGame, addLog, showBanner } from './state.js';
import { SHIP } from './config.js';

function placeShipNear(game, planetIndex, dist) {
  const p = game.system.planets[planetIndex];
  const pos = planetPos(p, game.time);
  const a = Math.atan2(pos.y, pos.x);
  // Ship on the OUTSIDE of the planet (away from the sun), so it never
  // sits on top of SOL in the frame.
  game.ship.x = pos.x + Math.cos(a) * (p.radius + dist);
  game.ship.y = pos.y + Math.sin(a) * (p.radius + dist);
  game.ship.angle = a - Math.PI / 2;
  game.ship.vx = -Math.sin(a) * 40;
  game.ship.vy = Math.cos(a) * 40;
  game.ship.flame = 0.9;
  game.ship.thrustLevel = 0.8;
  return p;
}

// Pick a time when the nine worlds are spread around the system, so planet
// labels stop colliding in the frame. Deterministic: same seed, same time.
// frameCheck (optional) scores a planet's screen position: each planet
// landing in a bad zone (HUD band, log panel, how-to strip, off-frame)
// costs a slice of the spread score.
function bestSpreadTime(system, lo, hi, frameCheck) {
  let bestT = lo;
  let bestScore = -Infinity;
  for (let t = lo; t <= hi; t += 20) {
    const angles = system.planets
      .map((p) => {
        const a = p.angle + p.orbitSpeed * t;
        return ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      })
      .sort((a, b) => a - b);
    let minGap = Infinity;
    for (let i = 0; i < angles.length; i++) {
      let gap = angles[(i + 1) % angles.length] - angles[i];
      if (gap < 0) gap += Math.PI * 2;
      minGap = Math.min(minGap, gap);
    }
    let score = minGap;
    if (frameCheck) {
      let bad = 0;
      for (const p of system.planets) {
        const a = p.angle + p.orbitSpeed * t;
        const wx = Math.cos(a) * p.orbit;
        const wy = Math.sin(a) * p.orbit;
        bad += frameCheck(wx, wy);
      }
      score -= 0.25 * bad;
    }
    if (score > bestScore) {
      bestScore = score;
      bestT = t;
    }
  }
  return bestT;
}

// Cover camera: centred on (-40, 0) at zoom 0.56. A planet counts as badly
// framed when its disc would sit under the HUD, the log panel, the how-to
// strip, or off the frame entirely — and doubly so under the big title
// block (x 30..580, y 120..470), where its label would be unreadable.
function coverFramePenalty(wx, wy) {
  const sx = 640 + (wx + 40) * 0.56;
  const sy = 360 + wy * 0.56;
  if (sx >= 30 && sx <= 580 && sy >= 120 && sy <= 470) return 2;
  if (sx < 0 || sx > 1280 || sy < 0 || sy > 720) return 1;
  if (sy < 95) return 1;
  if (sx > 950) return 1;
  if (sy > 615) return 1;
  return 0;
}

function seedTrail(game) {
  const s = game.ship;
  s.trail = [];
  for (let i = 0; i < 20; i++) {
    s.trail.push({ x: s.x - s.vx * i * 0.03, y: s.y - s.vy * i * 0.03, t: i * 0.03 });
  }
}

function scanPlanet(game, p) {
  p.status = 'scanned';
  p.traitFill = 1;
  p.scanProgress = 1;
  game.scannedCount++;
}

function surveyPlanet(game, p, logged) {
  p.status = 'surveyed';
  p.traitFill = 3;
  p.dataLogged = logged;
  game.surveyedCount++;
  game.data += logged;
}

export function stageShot(shot, seed) {
  const system = generateSystem(seed);
  const game = createGame(system);
  game.screen = 'play';
  game.log = [];

  if (shot === 'cover') {
    // Title over the whole living map: sun, 9 labelled worlds, belt, gate.
    // Worlds spread out, ship parked in open space with a trail arcing
    // toward the sun — never on top of SOL.
    game.screen = 'title';
    game.time = bestSpreadTime(system, 0, 720, coverFramePenalty);
    game.ship.x = -560;
    game.ship.y = 380;
    game.ship.vx = 55;
    game.ship.vy = -30;
    game.ship.angle = Math.atan2(-380, 560);
    game.ship.flame = 0.85;
    game.ship.thrustLevel = 0.8;
    seedTrail(game);
    addLog(game, 'SV Kestrel cleared the jump gate. Nine worlds await.');
    return game;
  }

  if (shot === 'play') {
    // Mid-run: in orbit of a vivid JUNGLE world, card open, log full,
    // nav line drawn to the next world.
    game.time = bestSpreadTime(system, 100, 600);
    game.day = 4;
    game.fuel = 71;
    game.hull = 88;
    game.probes = 4;
    game.data = 34;
    const jungle = system.planets.findIndex((p) => p.type === 'JUNGLE');
    const ocean = system.planets.findIndex((p) => p.type === 'OCEAN');
    const crystal = system.planets.findIndex((p) => p.type === 'CRYSTAL');
    surveyPlanet(game, system.planets[ocean], 12);
    surveyPlanet(game, system.planets[crystal], 14);
    game.data = 26;
    const p = placeShipNear(game, jungle, 60);
    scanPlanet(game, p);
    game.nearPlanet = p;
    game.data = 34;
    const next = planetPos(system.planets[system.planets.findIndex((q) => q.type === 'GAS')], game.time);
    game.navTarget = { x: next.x, y: next.y, label: 'GAS GIANT — SCOOP FUEL' };
    seedTrail(game);
    addLog(game, 'Landed on AURELIA-3: crystal spires, +14 DATA.');
    addLog(game, 'Probe on MERIDIAN-5: +6 DATA. Safe, clean, half the story.');
    addLog(game, 'Scanned HALCYON-2 — JUNGLE. DATA 14, DANGER 2/5.');
    addLog(game, 'Scooped fuel at the gas giant. Tank full again.');
    addLog(game, 'SV Kestrel cleared the jump gate. Nine worlds await.');
    return game;
  }

  if (shot === 'event') {
    // LAND SURVEY result moment: banner up, particles flying, log updating.
    game.time = bestSpreadTime(system, 100, 600);
    game.day = 6;
    game.fuel = 58;
    game.hull = 76;
    game.probes = 3;
    const crystal = system.planets.findIndex((p) => p.type === 'CRYSTAL');
    const ocean = system.planets.findIndex((p) => p.type === 'OCEAN');
    surveyPlanet(game, system.planets[ocean], 12);
    const p = placeShipNear(game, crystal, 30);
    scanPlanet(game, p);
    game.nearPlanet = p;
    // Stage the landing outcome deterministically: a good landing with a
    // crystal-spire find, as the banner shows.
    p.status = 'surveyed';
    p.traitFill = 3;
    p.dataLogged = 16;
    game.data += 16;
    game.surveyedCount++;
    game.data = 44;
    showBanner(game, 'LANDED: ' + p.name, '+16 DATA · Crystal spires hum in the dark', 'good');
    game.banner.t = 0.1;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const sp = 50 + (i % 5) * 22;
      const pos = planetPos(p, game.time);
      game.particles.push({
        x: pos.x, y: pos.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 1.1, t: 0.25, color: p.color, r: 2 + (i % 3),
      });
    }
    seedTrail(game);
    addLog(game, 'Landed on ' + p.name + ': +16 DATA. Crystal spires hum in the dark.');
    addLog(game, 'Probe on MERIDIAN-5: +6 DATA. Safe, clean, half the story.');
    addLog(game, 'Scanned ' + p.name + ' — CRYSTAL. DATA 16, DANGER 3/5.');
    addLog(game, 'SV Kestrel cleared the jump gate. Nine worlds await.');
    return game;
  }

  // shot === 'end': SURVEY COMPLETE with the full catalog grid.
  game.time = 560;
  game.day = 9;
  game.fuel = 22;
  game.hull = 64;
  game.probes = 1;
  game.data = 0;
  system.planets.forEach((p, i) => {
    if (i < 7) {
      surveyPlanet(game, p, p.data);
    } else {
      scanPlanet(game, p);
    }
  });
  game.data = 104;
  game.screen = 'end';
  game.outcome = 'complete';
  game.grade = 'STAR CARTOGRAPHER';
  game.ship.x = system.gate.x - 120;
  game.ship.y = system.gate.y;
  addLog(game, 'SURVEY COMPLETE — 104 DATA logged. The Kestrel comes home.');
  addLog(game, 'Landed on the last world: +18 DATA. Relic cache!');
  return game;
}
