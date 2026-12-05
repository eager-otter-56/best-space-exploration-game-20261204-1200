// shots.js — staged, deterministic scenes for the four screenshots
// (?shot=cover|play|event|end). Each scene hand-places every planet's angle
// so all nine worlds and their labels sit inside the map panel with margin,
// writes a discovery log whose days run in order and whose events match the
// visible planet states and HUD numbers, and parks the ship somewhere its
// label touches nothing. The live game never uses this file.

import { SYSTEM } from './config.js';
import { makeRng } from './random.js';
import { planetPosition } from './world.js';

const DEG = Math.PI / 180;

function setAngles(game, degreesByOrbit) {
  game.system.planets.forEach((planet, i) => {
    if (degreesByOrbit[i] !== undefined) planet.angle = degreesByOrbit[i] * DEG;
  });
}

function byType(game, type) {
  return game.system.planets.find((p) => p.type === type);
}

function placeShip(game, x, y, angleDeg, trailDirDeg) {
  const ship = game.ship;
  ship.x = x;
  ship.y = y;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = angleDeg * DEG;
  ship.trail = [];
  const back = (trailDirDeg + 180) * DEG;
  for (let i = 10; i >= 1; i--) {
    ship.trail.push({ x: x + Math.cos(back) * i * 4, y: y + Math.sin(back) * i * 4 });
  }
}

function shipBeside(game, planet, gap, angleDeg) {
  const pos = planetPosition(planet);
  placeShip(game, pos.x + planet.radius + gap, pos.y - 14, angleDeg, angleDeg);
  game.nearPlanet = planet;
  game.nav = null;
}

function logLine(game, day, text, kind) {
  game.log.push({ day, text, kind });
}

// --- COVER: the whole system on show, title in its own clear zone ---------
function stageCover(game) {
  // Angles chosen so no disc or label enters the title zone (top-left) and
  // every world stays inside the map panel.
  setAngles(game, [200, 20, 160, 65, 300, 35, 190, 80, 285]);
  game.log = [];
  logLine(game, 1, 'SV Kestrel cleared the jump gate. Nine worlds await.', 'intro');
  logLine(game, 1, 'Systems check: all decks green.', 'info');
  logLine(game, 1, 'Nine worlds charted. The survey is yours to fly.', 'info');
  // Ship mid-right, aimed at the jungle world, nav line drawn to it.
  const target = byType(game, 'JUNGLE');
  const tp = planetPosition(target);
  placeShip(game, 716, 238, 118, 118);
  game.nav = { x: tp.x, y: tp.y, planetId: target.id };
  game.day = 1;
}

// --- PLAY: mid-run, orbiting the jungle world with its card open ----------
function stagePlay(game) {
  game.screen = 'play';
  setAngles(game, [140, 170, 205, 80, 262, 200, 30, 225, 105]);
  const jungle = byType(game, 'JUNGLE');
  const ocean = byType(game, 'OCEAN');
  const crystal = byType(game, 'CRYSTAL');
  const ice = byType(game, 'ICE');
  jungle.angle = -38 * DEG;

  ocean.state = 'probed';
  ocean.dataBanked = Math.max(1, Math.floor(ocean.dataYield / 2));
  ocean.scooped = false;
  crystal.state = 'landed';
  crystal.dataBanked = crystal.dataYield;
  ice.state = 'scanned';
  ice.scooped = true;
  jungle.state = 'scanned';
  game.surveyedCount = 2;

  game.data = ocean.dataBanked + crystal.dataYield;
  game.probes = 5;
  game.fuel = 93;
  game.hull = 100;
  game.elapsed = 50;
  game.day = 5;

  game.log = [];
  logLine(game, 1, 'SV Kestrel cleared the jump gate. Nine worlds await.', 'intro');
  logLine(game, 2, `Scanned ${ocean.name}: ${ocean.typeLabel}, yield ${ocean.dataYield} DATA, danger ${ocean.danger}/5.`, 'scan');
  logLine(game, 2, `Probe away to ${ocean.name}: partial survey, +${ocean.dataBanked} DATA.`, 'probe');
  logLine(game, 3, `Landed on ${crystal.name}: full survey, +${crystal.dataYield} DATA.`, 'land');
  logLine(game, 4, `Scooped ${ice.name}: +${ice.scoopFuel} FUEL from the ice.`, 'fuel');
  logLine(game, 5, `Scanned ${jungle.name}: ${jungle.typeLabel}, yield ${jungle.dataYield} DATA, danger ${jungle.danger}/5.`, 'scan');

  shipBeside(game, jungle, 34, -30);
  const gate = game.system.gate;
  game.nav = { x: gate.x, y: gate.y };
}

// --- EVENT: the moment of a rough landing on the crystal world ------------
function stageEvent(game) {
  game.screen = 'play';
  setAngles(game, [30, 105, 320, 140, 260, 60, 200, 100, 340]);
  const crystal = byType(game, 'CRYSTAL');
  const ocean = byType(game, 'OCEAN');
  const ice = byType(game, 'ICE');
  crystal.angle = 215 * DEG;

  ocean.state = 'probed';
  ocean.dataBanked = Math.max(1, Math.floor(ocean.dataYield / 2));
  ice.state = 'scanned';
  ice.scooped = true;
  crystal.state = 'landed';
  crystal.dataBanked = crystal.dataYield;
  game.surveyedCount = 2;

  game.data = ocean.dataBanked + crystal.dataYield;
  game.probes = 5;
  game.fuel = 78;
  game.hull = 84;
  game.elapsed = 62;
  game.day = 6;

  game.log = [];
  logLine(game, 1, 'SV Kestrel cleared the jump gate. Nine worlds await.', 'intro');
  logLine(game, 2, `Scanned ${ocean.name}: ${ocean.typeLabel}, yield ${ocean.dataYield} DATA, danger ${ocean.danger}/5.`, 'scan');
  logLine(game, 3, `Probe away to ${ocean.name}: partial survey, +${ocean.dataBanked} DATA.`, 'probe');
  logLine(game, 4, `Scooped ${ice.name}: +${ice.scoopFuel} FUEL from the ice.`, 'fuel');
  logLine(game, 5, `Scanned ${crystal.name}: ${crystal.typeLabel}, yield ${crystal.dataYield} DATA, danger ${crystal.danger}/5.`, 'scan');
  logLine(game, 6, `Landed on ${crystal.name}: CRYSTAL hazard! Hull -16%. +${crystal.dataYield} DATA.`, 'danger');

  game.banner = { title: 'ROUGH LANDING', sub: `${crystal.name} bit back — hull -16%.  +${crystal.dataYield} DATA.`, tone: 'bad', t: 0.5, ttl: 99 };
  game.fx = { planetId: crystal.id, pingT: 0.45 };

  // Deterministic sparkles frozen mid-burst around the landed world.
  const pos = planetPosition(crystal);
  const fxRng = makeRng(99);
  game.particles = [];
  for (let i = 0; i < 16; i++) {
    const a = fxRng.range(0, Math.PI * 2);
    const d = fxRng.range(crystal.radius + 4, crystal.radius + 30);
    game.particles.push({
      x: pos.x + Math.cos(a) * d,
      y: pos.y + Math.sin(a) * d,
      vx: 0, vy: 0,
      life: 0.3, maxLife: 1,
      size: fxRng.range(1.8, 3.6),
      color: '#ffd76d',
    });
  }
  shipBeside(game, crystal, 36, -140);
}

// --- END: survey complete, the catalog grid -------------------------------
function stageEnd(game) {
  const landedTypes = ['JUNGLE', 'CRYSTAL', 'OCEAN', 'RUINED'];
  const probedTypes = ['ICE', 'DESERT'];
  const scannedTypes = ['LAVA', 'GAS'];
  for (const type of landedTypes) {
    const p = byType(game, type);
    p.state = 'landed';
    p.dataBanked = p.dataYield;
  }
  for (const type of probedTypes) {
    const p = byType(game, type);
    p.state = 'probed';
    p.dataBanked = Math.max(1, Math.floor(p.dataYield / 2));
  }
  for (const type of scannedTypes) byType(game, type).state = 'scanned';
  const ice = byType(game, 'ICE');
  ice.scooped = true;

  // Top the total up to a winning score on the ruined world's relic cache,
  // so the per-world +DATA numbers and the totals line agree exactly.
  let total = game.system.planets.reduce((sum, p) => sum + p.dataBanked, 0);
  if (total < 112) byType(game, 'RUINED').dataBanked += 112 - total;
  total = game.system.planets.reduce((sum, p) => sum + p.dataBanked, 0);

  game.data = total;
  game.surveyedCount = 6;
  game.fuel = 37;
  game.hull = 84;
  game.probes = 4;
  game.elapsed = 98;
  game.day = 9;
  game.screen = 'won';
}

export function stageScene(game, name) {
  if (name === 'cover') stageCover(game);
  else if (name === 'play') stagePlay(game);
  else if (name === 'event') stageEvent(game);
  else if (name === 'end') stageEnd(game);
  else return false;
  return true;
}

export { SYSTEM };
