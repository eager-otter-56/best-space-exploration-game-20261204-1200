// render.js — every pixel of STARLIGHT SURVEY: the starfield and nebula,
// the sun, belt and gate, planets with procedural per-type surfaces and
// state rings, the ship with its trail/flame/vector, the HUD, the planet
// card, the discovery log, banners, and the cover / pause / end screens.
//
// Layout safety: planet name labels, the gate label, the belt caption and
// the ship label are collected as boxes and pushed apart before drawing, so
// staged screenshots never stack text on text.

import { COLORS, PLANET_TYPES, RULES, SYSTEM, VIEW } from './config.js';
import { makeRng } from './random.js';
import { planetPosition } from './world.js';
import { gradeFor, isSurveyed, traitReveal } from './state.js';

const TAU = Math.PI * 2;

// ---------- easing (motion feel: ramps, settles, ease-out-back pops) -------
export function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }
export function easeOutBack(x) {
  const c = 1.70158;
  const u = x - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}
export function clamp01(x) { return Math.max(0, Math.min(1, x)); }

// ---------- small canvas helpers -------------------------------------------
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = COLORS.panel) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

// ---------- label collision resolution -------------------------------------
// Boxes: {cx, y, w, h, draw()} — y is the top. Overlapping boxes are pushed
// down in reading order, then clamped back inside the map panel.
function resolveLabels(boxes) {
  const sorted = boxes.slice().sort((a, b) => a.y - b.y);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i];
        const b = sorted[j];
        const overlapX = Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 + 4;
        const overlapY = b.y < a.y + a.h + 2 && b.y + b.h > a.y;
        if (overlapX && overlapY) b.y = a.y + a.h + 3;
      }
    }
  }
  for (const box of sorted) {
    const maxY = VIEW.mapY + VIEW.mapH - box.h - 4;
    if (box.y > maxY) box.y = maxY;
    if (box.y < VIEW.mapY + 2) box.y = VIEW.mapY + 2;
  }
  return sorted;
}

// ---------- planet surfaces --------------------------------------------------
// One painter for map discs and catalog circles alike. All detail is derived
// from the planet's artSeed, so a world always looks like itself.
export function drawPlanetSurface(ctx, planet, x, y, r, t) {
  const spec = PLANET_TYPES[planet.type];
  const rng = makeRng(planet.artSeed);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = spec.base;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);

  if (planet.type === 'GAS') {
    const bands = 7;
    for (let i = 0; i < bands; i++) {
      const by = y - r + (i / bands) * r * 2;
      ctx.fillStyle = i % 2 ? spec.shade : spec.glow;
      ctx.globalAlpha = i % 2 ? 0.35 : 0.22;
      ctx.beginPath();
      ctx.moveTo(x - r, by);
      for (let px = -r; px <= r; px += 4) {
        ctx.lineTo(x + px, by + Math.sin(px * 0.08 + i * 2.1) * r * 0.05);
      }
      ctx.lineTo(x + r, by + (r * 2) / bands + 2);
      ctx.lineTo(x - r, by + (r * 2) / bands + 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#a83c1e';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.3, y + r * 0.25, r * 0.3, r * 0.16, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#ffe9c9';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    ctx.ellipse(x + r * 0.3, y + r * 0.25, r * 0.3, r * 0.16, 0, 0, TAU);
    ctx.stroke();
  } else if (planet.type === 'ICE') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(x, y - r * 0.88, r * 0.62, r * 0.3, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.9, r * 0.55, r * 0.26, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(110,160,190,0.8)';
    ctx.lineWidth = Math.max(1, r * 0.045);
    for (let i = 0; i < 5; i++) {
      const sx = x + rng.range(-r * 0.7, r * 0.7);
      const sy = y + rng.range(-r * 0.5, r * 0.5);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + rng.range(-r * 0.3, r * 0.3), sy + rng.range(r * 0.15, r * 0.4));
      ctx.lineTo(sx + rng.range(-r * 0.2, r * 0.45), sy + rng.range(r * 0.4, r * 0.65));
      ctx.stroke();
    }
  } else if (planet.type === 'LAVA') {
    ctx.fillStyle = spec.shade;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = 'rgba(20,6,3,0.55)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(x + rng.range(-r * 0.7, r * 0.7), y + rng.range(-r * 0.7, r * 0.7), rng.range(r * 0.16, r * 0.34), 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#ff9a3c';
    ctx.shadowColor = '#ff6a1e';
    ctx.shadowBlur = r * 0.3;
    ctx.lineWidth = Math.max(1.2, r * 0.06);
    for (let i = 0; i < 4; i++) {
      const sx = x + rng.range(-r * 0.8, r * 0.4);
      const sy = y + rng.range(-r * 0.8, r * 0.8);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + rng.range(r * 0.2, r * 0.5), sy + rng.range(-r * 0.2, r * 0.2));
      ctx.lineTo(sx + rng.range(r * 0.4, r * 0.8), sy + rng.range(r * 0.1, r * 0.45));
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else if (planet.type === 'OCEAN') {
    ctx.strokeStyle = 'rgba(190,230,255,0.5)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(x + rng.range(-r * 0.5, r * 0.5), y + rng.range(-r * 0.6, r * 0.6), rng.range(r * 0.2, r * 0.5), rng.range(0, 3), rng.range(3.4, 5.8));
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120,220,170,0.75)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.25, y - r * 0.15, r * 0.42, r * 0.27, 0.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.38, y - r * 0.3, r * 0.2, r * 0.1, 0.6, 0, TAU);
    ctx.fill();
  } else if (planet.type === 'JUNGLE') {
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(20,90,40,0.5)' : 'rgba(150,255,140,0.28)';
      ctx.beginPath();
      ctx.arc(x + rng.range(-r * 0.8, r * 0.8), y + rng.range(-r * 0.8, r * 0.8), rng.range(r * 0.1, r * 0.3), 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(220,255,200,0.35)';
    ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0.6, 2.4);
    ctx.stroke();
  } else if (planet.type === 'DESERT') {
    ctx.strokeStyle = 'rgba(120,78,32,0.55)';
    ctx.lineWidth = Math.max(1.2, r * 0.07);
    for (let i = 0; i < 5; i++) {
      const dy = -r * 0.6 + i * r * 0.3;
      ctx.beginPath();
      ctx.arc(x, y + dy + r * 0.35, r * (0.55 + i * 0.09), Math.PI * 1.08, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,240,200,0.3)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.4, r * 0.35, r * 0.14, -0.4, 0, TAU);
    ctx.fill();
  } else if (planet.type === 'CRYSTAL') {
    ctx.strokeStyle = 'rgba(230,215,255,0.55)';
    ctx.lineWidth = Math.max(1, r * 0.045);
    const points = 7;
    for (let i = 0; i < points; i++) {
      const a = (i / points) * TAU + rng.range(-0.2, 0.2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const a = rng.range(0, TAU);
      const px = x + Math.cos(a) * r * rng.range(0.85, 1.05);
      const py = y + Math.sin(a) * r * rng.range(0.85, 1.05);
      ctx.strokeStyle = '#f2e8ff';
      ctx.beginPath();
      ctx.moveTo(px, py - r * 0.16);
      ctx.lineTo(px, py + r * 0.16);
      ctx.moveTo(px - r * 0.16, py);
      ctx.lineTo(px + r * 0.16, py);
      ctx.stroke();
    }
  } else if (planet.type === 'RUINED') {
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(40,40,48,0.35)' : 'rgba(210,212,220,0.22)';
      ctx.beginPath();
      ctx.arc(x + rng.range(-r * 0.75, r * 0.75), y + rng.range(-r * 0.75, r * 0.75), rng.range(r * 0.12, r * 0.3), 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 4; i++) {
      const cxp = x + rng.range(-r * 0.6, r * 0.6);
      const cyp = y + rng.range(-r * 0.6, r * 0.6);
      const cr = rng.range(r * 0.14, r * 0.26);
      ctx.fillStyle = 'rgba(28,28,34,0.6)';
      ctx.beginPath(); ctx.arc(cxp, cyp, cr, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(230,232,240,0.6)';
      ctx.lineWidth = Math.max(1, r * 0.045);
      ctx.beginPath(); ctx.arc(cxp, cyp, cr, Math.PI * 1.05, Math.PI * 1.7); ctx.stroke();
    }
  } else if (planet.type === 'ANOMALY') {
    for (let i = 4; i >= 1; i--) {
      ctx.strokeStyle = i % 2 ? 'rgba(184,255,242,0.65)' : 'rgba(20,112,95,0.8)';
      ctx.lineWidth = Math.max(1.2, r * 0.11);
      ctx.beginPath();
      ctx.arc(x, y, (r * i) / 4.6, t * 0.7 + i, t * 0.7 + i + 4.4);
      ctx.stroke();
    }
    ctx.fillStyle = '#eafffa';
    ctx.beginPath(); ctx.arc(x, y, r * 0.14, 0, TAU); ctx.fill();
  }

  // Shared shading: light from the top-left, terminator at the bottom-right.
  ctx.globalAlpha = 1;
  const shade = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.2, x, y, r * 1.25);
  shade.addColorStop(0, 'rgba(255,255,255,0.20)');
  shade.addColorStop(0.55, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,10,0.42)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  ctx.strokeStyle = 'rgba(220,235,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

function dangerColor(danger) {
  if (danger <= 2) return COLORS.green;
  if (danger === 3) return COLORS.amber;
  return COLORS.red;
}

function drawStateRing(ctx, planet, x, y) {
  const r = planet.radius + 9;
  ctx.save();
  if (planet.state === 'unseen') {
    ctx.strokeStyle = 'rgba(157,177,216,0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 6]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  } else if (planet.state === 'scanned') {
    ctx.strokeStyle = dangerColor(planet.danger);
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  } else {
    ctx.strokeStyle = PLANET_TYPES[planet.type].glow;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
    const bx = x + r * 0.72;
    const by = y - r * 0.72;
    ctx.fillStyle = COLORS.green;
    ctx.beginPath(); ctx.arc(bx, by, 8, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#06280f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - 4, by);
    ctx.lineTo(bx - 1, by + 3.4);
    ctx.lineTo(bx + 4.4, by - 3.4);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- the star map -----------------------------------------------------

function drawBackground(ctx, game, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, COLORS.space);
  grad.addColorStop(1, COLORS.spaceDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Nebula washes, fixed per seed.
  const rng = makeRng(game.seed * 7 + 3);
  for (let i = 0; i < 5; i++) {
    const nx = rng.range(80, 860);
    const ny = rng.range(90, 640);
    const nr = rng.range(120, 260);
    const neb = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
    neb.addColorStop(0, i % 2 ? COLORS.nebulaA : COLORS.nebulaB);
    neb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = neb;
    ctx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
  }
  for (const star of game.system.stars) {
    ctx.globalAlpha = 0.35 + star.tw * 0.4 * (0.7 + 0.3 * Math.sin(t * 1.7 + star.x));
    ctx.fillStyle = COLORS.star;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSunAndOrbits(ctx, t) {
  const { cx, cy } = SYSTEM;
  ctx.strokeStyle = 'rgba(120,150,220,0.20)';
  ctx.lineWidth = 1;
  for (const radius of SYSTEM.orbitRadii) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.stroke();
  }
  // Belt band.
  ctx.strokeStyle = 'rgba(190,160,110,0.13)';
  ctx.lineWidth = SYSTEM.beltOuter - SYSTEM.beltInner;
  ctx.beginPath();
  ctx.arc(cx, cy, (SYSTEM.beltInner + SYSTEM.beltOuter) / 2, 0, TAU);
  ctx.stroke();

  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, SYSTEM.sunRadius * 3.4);
  glow.addColorStop(0, COLORS.sunGlow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 110, cy - 110, 220, 220);
  const core = ctx.createRadialGradient(cx - 8, cy - 8, 2, cx, cy, SYSTEM.sunRadius);
  core.addColorStop(0, '#fffbe8');
  core.addColorStop(0.6, COLORS.sunCore);
  core.addColorStop(1, '#ffb454');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, SYSTEM.sunRadius + Math.sin(t * 2) * 1.2, 0, TAU);
  ctx.fill();
}

function drawGate(ctx, game, t) {
  const gate = game.system.gate;
  ctx.save();
  ctx.translate(gate.x, gate.y);
  ctx.strokeStyle = COLORS.gate;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -t * 18;
  ctx.beginPath(); ctx.arc(0, 0, gate.radius + 6, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 2.4);
  ctx.beginPath(); ctx.arc(0, 0, gate.radius - 4, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.gate;
  ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill();
  ctx.restore();
  if (game.data >= RULES.dataGoal) {
    ctx.fillStyle = COLORS.gate;
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('READY — FLY IN!', gate.x, gate.y - gate.radius - 16);
  }
}

function drawShip(ctx, game, t) {
  const ship = game.ship;
  // Fading motion trail.
  if (ship.trail.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < ship.trail.length; i++) {
      const a = ship.trail[i - 1];
      const b = ship.trail[i];
      ctx.strokeStyle = `rgba(89,215,255,${(i / ship.trail.length) * 0.4})`;
      ctx.lineWidth = 1 + (i / ship.trail.length) * 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Velocity vector.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 12) {
    ctx.strokeStyle = 'rgba(109,255,168,0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(ship.x + ship.vx * 0.45, ship.y + ship.vy * 0.45);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  // Engine flame, length eased by thrust power and flickering.
  if (ship.thrustPower > 0.03) {
    const len = (9 + 15 * ship.thrustPower) * (0.85 + 0.25 * Math.sin(t * 42));
    const flame = ctx.createLinearGradient(-10, 0, -10 - len, 0);
    flame.addColorStop(0, 'rgba(255,230,150,0.95)');
    flame.addColorStop(0.4, 'rgba(255,140,60,0.8)');
    flame.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-10, -4.5);
    ctx.lineTo(-10 - len, 0);
    ctx.lineTo(-10, 4.5);
    ctx.closePath();
    ctx.fill();
  }
  if (ship.braking) {
    ctx.fillStyle = 'rgba(140,230,255,0.8)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(8, side * 6);
      ctx.lineTo(14, side * 9);
      ctx.lineTo(7, side * 10);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Hull: a sleek survey dart.
  ctx.fillStyle = '#dfe9ff';
  ctx.strokeStyle = '#5f7fb8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-4, -8);
  ctx.lineTo(-11, -4);
  ctx.lineTo(-11, 4);
  ctx.lineTo(-4, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.cyan;
  ctx.beginPath();
  ctx.arc(4, 0, 3.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = COLORS.amber;
  ctx.fillRect(-10, -1.4, 7, 2.8);
  ctx.restore();
}

function drawNav(ctx, game) {
  if (!game.nav || game.screen !== 'play') return;
  const ship = game.ship;
  const { x: tx, y: ty } = game.nav;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 24) return;
  const mx = ship.x + dx / 2 - dy * 0.08;
  const my = ship.y + dy / 2 + dx * 0.08;
  ctx.save();
  ctx.strokeStyle = 'rgba(89,215,255,0.75)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.quadraticCurveTo(mx, my, tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 2;
  const s = 8;
  ctx.beginPath();
  ctx.moveTo(tx - s, ty - s); ctx.lineTo(tx + s, ty + s);
  ctx.moveTo(tx + s, ty - s); ctx.lineTo(tx - s, ty + s);
  ctx.stroke();
  const fuelEst = Math.max(1, Math.round(dist * 0.02));
  ctx.font = 'bold 12px Verdana, sans-serif';
  const label = `NAV ${Math.round(dist)}m · FUEL ~${fuelEst}`;
  const w = ctx.measureText(label).width + 14;
  const lx = Math.max(VIEW.mapX + 4, Math.min(tx - w / 2, VIEW.mapX + VIEW.mapW - w - 4));
  const ly = Math.max(VIEW.mapY + 4, ty - 34);
  ctx.fillStyle = 'rgba(8,16,38,0.9)';
  roundRect(ctx, lx, ly, w, 20, 5);
  ctx.fill();
  ctx.fillStyle = COLORS.cyan;
  ctx.textAlign = 'center';
  ctx.fillText(label, lx + w / 2, ly + 14.5);
  ctx.restore();
}

function drawLandingFx(ctx, game, t) {
  if (!game.fx) return;
  const planet = game.system.planets[game.fx.planetId];
  if (!planet) return;
  const pos = planetPosition(planet);
  const ping = game.fx.pingT;
  for (const offset of [0, 0.35]) {
    const p = ping - offset;
    if (p < 0 || p > 1) continue;
    ctx.strokeStyle = `rgba(255,215,109,${0.85 * (1 - p)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.radius + 8 + p * 52, 0, TAU);
    ctx.stroke();
  }
  // Pulsing target reticle: four brackets breathing around the world.
  const rr = planet.radius + 13 + Math.sin(t * 5) * 2;
  ctx.strokeStyle = '#ffd76d';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4 + t * 0.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, rr, a - 0.32, a + 0.32);
    ctx.stroke();
  }
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    const lifeLeft = 1 - p.life / p.maxLife;
    ctx.globalAlpha = Math.max(0, lifeLeft);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + lifeLeft * 0.5), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- HUD, log, card, banner, strip ------------------------------------

const LOG_KIND_COLORS = {
  intro: COLORS.amber, info: COLORS.inkDim, scan: COLORS.cyan,
  probe: COLORS.cyan, land: COLORS.green, danger: COLORS.red,
  fuel: COLORS.fuel, find: '#ffd76d', repair: COLORS.green,
};

function drawHud(ctx, game) {
  const y = VIEW.hudY;
  const boxes = [
    { x: 16, w: 200 }, { x: 222, w: 200 }, { x: 428, w: 130 },
    { x: 564, w: 190 }, { x: 760, w: 176 },
  ];
  for (const b of boxes) panel(ctx, b.x, y, b.w, VIEW.hudH, COLORS.panelSoft);
  ctx.textAlign = 'left';

  // FUEL with bar.
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('FUEL', 28, y + 17);
  ctx.font = 'bold 21px Verdana, sans-serif';
  ctx.fillStyle = game.fuel < 25 ? COLORS.red : COLORS.fuel;
  ctx.fillText(String(Math.ceil(game.fuel)), 28, y + 42);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, 84, y + 28, 120, 10, 5); ctx.fill();
  ctx.fillStyle = game.fuel < 25 ? COLORS.red : COLORS.fuel;
  roundRect(ctx, 84, y + 28, Math.max(4, 120 * clamp01(game.fuel / 140)), 10, 5); ctx.fill();

  // HULL with bar.
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('HULL', 234, y + 17);
  ctx.font = 'bold 21px Verdana, sans-serif';
  ctx.fillStyle = game.hull < 30 ? COLORS.red : COLORS.hull;
  ctx.fillText(Math.ceil(game.hull) + '%', 234, y + 42);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, 300, y + 28, 110, 10, 5); ctx.fill();
  ctx.fillStyle = game.hull < 30 ? COLORS.red : COLORS.hull;
  roundRect(ctx, 300, y + 28, Math.max(4, 110 * clamp01(game.hull / 100)), 10, 5); ctx.fill();

  // PROBES as pips.
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('PROBES', 440, y + 17);
  for (let i = 0; i < RULES.startProbes; i++) {
    ctx.fillStyle = i < game.probes ? COLORS.probes : 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.arc(448 + i * 17, y + 35, 6, 0, TAU);
    ctx.fill();
  }

  // DATA, the goal figure.
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('DATA — GOAL 100', 576, y + 17);
  ctx.font = 'bold 24px Verdana, sans-serif';
  ctx.fillStyle = COLORS.data;
  ctx.fillText(String(game.data), 576, y + 44);
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('/ 100', 576 + ctx.measureText(String(game.data)).width + 34, y + 44);

  // DAY + worlds surveyed.
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('DAY', 772, y + 17);
  ctx.font = 'bold 21px Verdana, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(String(game.day), 772, y + 42);
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  const surveyed = game.system.planets.filter(isSurveyed).length;
  ctx.fillText(`WORLDS ${surveyed}/9`, 828, y + 41);
}

function drawLog(ctx, game) {
  const x = VIEW.logX;
  panel(ctx, x, 8, VIEW.logW, 704);
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillStyle = COLORS.amber;
  ctx.fillText('DISCOVERY LOG', x + 16, 36);
  ctx.strokeStyle = 'rgba(61,90,153,0.6)';
  ctx.beginPath(); ctx.moveTo(x + 16, 46); ctx.lineTo(x + VIEW.logW - 16, 46); ctx.stroke();

  let cy = 62;
  const entries = game.log.slice().reverse();
  ctx.font = '12.5px Verdana, sans-serif';
  for (const entry of entries) {
    const lines = wrapText(ctx, entry.text, VIEW.logW - 78);
    const blockH = Math.max(20, lines.length * 16) + 10;
    if (cy + blockH > 700) break;
    ctx.font = 'bold 10.5px Verdana, sans-serif';
    ctx.fillStyle = LOG_KIND_COLORS[entry.kind] || COLORS.inkDim;
    ctx.fillText('DAY ' + entry.day, x + 16, cy + 12);
    ctx.font = '12.5px Verdana, sans-serif';
    ctx.fillStyle = COLORS.ink;
    lines.forEach((line, i) => ctx.fillText(line, x + 66, cy + 12 + i * 16));
    cy += blockH;
    ctx.strokeStyle = 'rgba(61,90,153,0.25)';
    ctx.beginPath(); ctx.moveTo(x + 16, cy - 2); ctx.lineTo(x + VIEW.logW - 16, cy - 2); ctx.stroke();
    cy += 4;
  }
}

let cardKey = null;
let cardStart = 0;

function traitRow(ctx, x, y, label, value, reveal, progress) {
  ctx.font = 'bold 11.5px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 4);
  const filled = value === 0 ? 0 : Math.max(1, Math.round(value * reveal));
  for (let i = 0; i < 3; i++) {
    const sx = x + 74 + i * 46;
    const w = 38 * clamp01(progress);
    ctx.strokeStyle = 'rgba(157,177,216,0.5)';
    ctx.lineWidth = 1;
    roundRect(ctx, sx, y - 6, 38, 12, 4);
    ctx.stroke();
    if (i < filled && w > 2) {
      ctx.fillStyle = COLORS.cyan;
      roundRect(ctx, sx, y - 6, w, 12, 4);
      ctx.fill();
    }
  }
  ctx.fillStyle = COLORS.inkFaint;
  ctx.font = '10.5px Verdana, sans-serif';
  if (reveal === 0) ctx.fillText('— — —', x + 74, y + 4);
}

function drawCard(ctx, game, t) {
  const planet = game.nearPlanet;
  if (!planet || game.screen !== 'play') { cardKey = null; return; }
  if (cardKey !== planet.id) { cardKey = planet.id; cardStart = t; }
  const spec = PLANET_TYPES[planet.type];
  const x = 16;
  const y = 388;
  const w = 332;
  const h = 268;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';

  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(planet.name, x + 16, y + 30);
  ctx.fillStyle = spec.glow;
  roundRect(ctx, x + w - 118, y + 12, 102, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#0a1226';
  ctx.font = 'bold 11.5px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(spec.label, x + w - 67, y + 27);
  ctx.textAlign = 'left';

  ctx.font = 'italic 12.5px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  wrapText(ctx, planet.flavour, w - 32).slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, x + 16, y + 56 + i * 16);
  });

  if (planet.state === 'unseen') {
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillStyle = COLORS.amber;
    ctx.fillText('UNSCANNED WORLD', x + 16, y + 108);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillStyle = COLORS.ink;
    wrapText(ctx, 'Slow below 55 m/s inside the ring, then hold E to scan. Scanning is free — only flying burns fuel.', w - 32)
      .forEach((line, i) => ctx.fillText(line, x + 16, y + 134 + i * 18));
    if (game.scanProgress > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      roundRect(ctx, x + 16, y + 208, w - 32, 14, 7); ctx.fill();
      ctx.fillStyle = COLORS.cyan;
      roundRect(ctx, x + 16, y + 208, (w - 32) * game.scanProgress, 14, 7); ctx.fill();
    }
    return;
  }

  const reveal = traitReveal(planet);
  const rows = [
    ['LIFE', planet.traits.life],
    ['ORE', planet.traits.ore],
    ['ANOMALY', planet.traits.anomaly],
  ];
  rows.forEach(([label, value], i) => {
    const progress = easeOutCubic(clamp01((t - cardStart - i * 0.13) / 0.3));
    traitRow(ctx, x + 16, y + 104 + i * 26, label, value, reveal, progress);
  });

  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('YIELD', x + 16, y + 190);
  ctx.fillStyle = COLORS.data;
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText(planet.dataYield + ' DATA', x + 74, y + 191);
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('DANGER', x + 196, y + 190);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < planet.danger ? dangerColor(planet.danger) : 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.arc(x + 262 + i * 13, y + 185, 4.5, 0, TAU);
    ctx.fill();
  }

  // Action buttons.
  const by = y + h - 46;
  const drawButton = (bx, bw, label, action, enabled, color) => {
    ctx.globalAlpha = enabled ? 1 : 0.35;
    ctx.fillStyle = 'rgba(20,36,72,0.95)';
    roundRect(ctx, bx, by, bw, 34, 8);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    roundRect(ctx, bx, by, bw, 34, 8);
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = 'bold 12.5px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx + bw / 2, by + 22);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
    if (enabled) game.buttons.push({ x: bx, y: by, w: bw, h: 34, action });
  };

  if (planet.state === 'scanned') {
    drawButton(x + 16, 96, '1 · PROBE', 'probe', game.probes > 0, COLORS.probes);
    drawButton(x + 120, 96, '2 · LAND', 'land', game.fuel >= RULES.landFuelCost, COLORS.green);
    if (planet.scoopFuel) {
      drawButton(x + 224, 92, '3 · SCOOP', 'scoop', !planet.scooped, COLORS.fuel);
    } else if (planet.scooped) {
      ctx.font = '10.5px Verdana, sans-serif';
      ctx.fillStyle = COLORS.inkFaint;
      ctx.fillText('Scooped ✓', x + 232, by + 21);
    }
  } else {
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillStyle = COLORS.green;
    const note = planet.state === 'landed' ? 'SURVEYED ✓ — full data banked.' : 'SURVEYED ✓ — probe data banked.';
    ctx.fillText(note, x + 16, by + 22);
    if (planet.scoopFuel && !planet.scooped) {
      drawButton(x + 224, 92, '3 · SCOOP', 'scoop', true, COLORS.fuel);
    }
  }
}

function drawBanner(ctx, game) {
  const banner = game.banner;
  if (!banner) return;
  const scale = easeOutBack(clamp01(banner.t / 0.35));
  const fade = banner.t > banner.ttl - 0.5 ? clamp01((banner.ttl - banner.t) / 0.5) : 1;
  const w = 500;
  const h = 58;
  const cx = SYSTEM.cx;
  const cy = 102;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.globalAlpha = fade;
  ctx.fillStyle = banner.tone === 'bad' ? 'rgba(70,16,20,0.94)' : banner.tone === 'info' ? 'rgba(10,34,58,0.94)' : 'rgba(12,52,30,0.94)';
  roundRect(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = banner.tone === 'bad' ? COLORS.red : banner.tone === 'info' ? COLORS.cyan : COLORS.green;
  ctx.lineWidth = 2;
  roundRect(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.fillText(banner.title, 0, -4);
  ctx.font = '12.5px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText(banner.sub, 0, 17);
  ctx.restore();
}

function drawStrip(ctx, game) {
  panel(ctx, VIEW.mapX, VIEW.stripY, VIEW.mapW, VIEW.stripH, COLORS.panelSoft);
  ctx.textAlign = 'left';
  let prompt = 'Click the map to set a NAV target. Fly, scan, survey — then bring 100 DATA home.';
  const planet = game.nearPlanet;
  if (game.atGate && game.data >= RULES.dataGoal) prompt = 'You have the data — drift into the gate ring to jump home!';
  else if (game.atGate && game.hull < 100 && game.data >= RULES.repairDataCost) prompt = 'At the gate: press R to patch +25% HULL for 10 DATA.';
  else if (planet && planet.state === 'unseen') prompt = `In orbit of ${planet.name}: slow down and hold E to SCAN (free).`;
  else if (planet && planet.state === 'scanned') prompt = `${planet.name} scanned: [1] PROBE for the safe half, or [2] LAND for all of it.`;
  else if (planet && planet.scoopFuel && !planet.scooped) prompt = `${planet.name} can refuel you: press [3] to SCOOP ${planet.scoopFuel} FUEL.`;
  else if (planet) prompt = `${planet.name} is surveyed. The next world awaits.`;
  ctx.font = 'bold 13.5px Verdana, sans-serif';
  ctx.fillStyle = COLORS.amber;
  ctx.fillText(prompt, VIEW.mapX + 16, VIEW.stripY + 21);
  ctx.font = '11px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkFaint;
  ctx.fillText('W thrust · S brake · A/D steer · E scan · 1 probe · 2 land · 3 scoop · R repair · P pause', VIEW.mapX + 16, VIEW.stripY + 39);
  if (game.atGate && game.hull < 100 && game.data >= RULES.repairDataCost && game.screen === 'play') {
    const bw = 150;
    const bx = VIEW.mapX + VIEW.mapW - bw - 12;
    const by = VIEW.stripY + 8;
    ctx.fillStyle = 'rgba(20,52,36,0.95)';
    roundRect(ctx, bx, by, bw, 32, 8); ctx.fill();
    ctx.strokeStyle = COLORS.green;
    roundRect(ctx, bx, by, bw, 32, 8); ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('R · PATCH HULL', bx + bw / 2, by + 21);
    ctx.textAlign = 'left';
    game.buttons.push({ x: bx, y: by, w: bw, h: 32, action: 'repair' });
  }
}

// ---------- cover and end screens ---------------------------------------------

function drawCover(ctx, game, t) {
  // Title block in its own clear zone, top-left over empty space, with a
  // soft backdrop so no planet or label can ever fight it.
  const x = 28;
  const y = 88;
  const w = 402;
  const h = 128;
  ctx.fillStyle = 'rgba(6,10,28,0.78)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(89,215,255,0.5)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 37px Verdana, sans-serif';
  ctx.fillText('STARLIGHT', x + 20, y + 48);
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('SURVEY', x + 232, y + 48);
  ctx.font = '13.5px Verdana, sans-serif';
  ctx.fillStyle = COLORS.amber;
  ctx.fillText('Nine worlds. One tank of fuel. Log everything.', x + 20, y + 76);
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('Probe the safe half — or land, and take it all.', x + 20, y + 100);

  // Launch prompt, pulsing, low in the map where the system is sparse.
  const pulse = 0.75 + 0.25 * Math.sin(t * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = 'rgba(10,26,50,0.92)';
  const pw = 360;
  const px = 36;
  const py = 556;
  roundRect(ctx, px, py, pw, 40, 9);
  ctx.fill();
  ctx.strokeStyle = COLORS.amber;
  roundRect(ctx, px, py, pw, 40, 9);
  ctx.stroke();
  ctx.fillStyle = COLORS.amber;
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▶  CLICK OR PRESS ENTER TO LAUNCH', px + pw / 2, py + 26);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  game.buttons.push({ x: px, y: py, w: pw, h: 40, action: 'start' });

  // One compact how-to strip along the bottom of the map.
  panel(ctx, VIEW.mapX, VIEW.stripY, VIEW.mapW, VIEW.stripH, COLORS.panelSoft);
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.fillText('FLY  W thrust · S brake · A/D steer      SCAN  hold E (free)      PROBE  [1] safe half      LAND  [2] all of it, hazard and all', VIEW.mapX + 16, VIEW.stripY + 20);
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText('SCOOP gas & ice worlds for fuel · Cross the belt SLOW · Bank 100 DATA and return to the JUMP GATE', VIEW.mapX + 16, VIEW.stripY + 38);
}

const END_TITLES = {
  won: { title: 'SURVEY COMPLETE', color: COLORS.green, sub: 'The Kestrel jumps home, hold full of new worlds.' },
  stranded: { title: 'STRANDED', color: COLORS.amber, sub: 'Tanks dry, beacon lit. The log below is what the rescue ship will find.' },
  lost: { title: 'SHIP LOST', color: COLORS.red, sub: 'The Kestrel breaks up — but every logged world stays on the chart.' },
};

function drawEnd(ctx, game) {
  const info = END_TITLES[game.screen];
  ctx.fillStyle = '#04081a';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = info.color;
  ctx.font = 'bold 40px Verdana, sans-serif';
  ctx.fillText(info.title, VIEW.width / 2, 66);
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillStyle = COLORS.inkDim;
  ctx.fillText(info.sub, VIEW.width / 2, 94);

  // Catalog grid: 3×3, the same surface painter as the map.
  const cellW = 252;
  const cellH = 126;
  const gap = 14;
  const gridW = cellW * 3 + gap * 2;
  const gx = (VIEW.width - gridW) / 2;
  const gy = 116;
  const planets = game.system.planets.slice().sort((a, b) => a.orbitRadius - b.orbitRadius);
  planets.forEach((planet, i) => {
    const cx = gx + (i % 3) * (cellW + gap);
    const cyy = gy + Math.floor(i / 3) * (cellH + gap);
    panel(ctx, cx, cyy, cellW, cellH, COLORS.panelSoft);
    drawPlanetSurface(ctx, planet, cx + 46, cyy + 52, 30, 1.2);
    ctx.textAlign = 'left';
    ctx.font = 'bold 14.5px Verdana, sans-serif';
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(planet.name, cx + 88, cyy + 34);
    ctx.font = '11.5px Verdana, sans-serif';
    ctx.fillStyle = PLANET_TYPES[planet.type].glow;
    ctx.fillText(planet.typeLabel, cx + 88, cyy + 54);
    const stamp = planet.state === 'landed' ? 'SURVEYED ✓' : planet.state === 'probed' ? 'PROBED ✓' : planet.state === 'scanned' ? 'SCANNED' : 'UNSEEN';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.fillStyle = planet.state === 'landed' || planet.state === 'probed' ? COLORS.green : planet.state === 'scanned' ? COLORS.cyan : COLORS.inkFaint;
    ctx.fillText(stamp, cx + 88, cyy + 78);
    if (planet.dataBanked > 0) {
      ctx.fillStyle = COLORS.data;
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.fillText('+' + planet.dataBanked + ' DATA', cx + 88, cyy + 100);
    }
    if (planet.scooped) {
      ctx.fillStyle = COLORS.fuel;
      ctx.font = '11px Verdana, sans-serif';
      ctx.fillText('FUEL SCOOPED', cx + 160, cyy + 100);
    }
  });

  const surveyed = game.system.planets.filter(isSurveyed).length;
  ctx.textAlign = 'center';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(
    `DATA ${game.data}   ·   FUEL ${Math.ceil(game.fuel)}   ·   HULL ${Math.ceil(game.hull)}%   ·   WORLDS SURVEYED ${surveyed}/9   ·   ${game.day} DAYS`,
    VIEW.width / 2, gy + cellH * 3 + gap * 2 + 36,
  );
  ctx.font = 'bold 21px Verdana, sans-serif';
  ctx.fillStyle = COLORS.amber;
  ctx.fillText('GRADE: ' + gradeFor(surveyed), VIEW.width / 2, gy + cellH * 3 + gap * 2 + 68);

  const bw = 250;
  const bx = VIEW.width / 2 - bw / 2;
  const by = VIEW.height - 52;
  ctx.fillStyle = 'rgba(20,36,72,0.95)';
  roundRect(ctx, bx, by, bw, 36, 9); ctx.fill();
  ctx.strokeStyle = COLORS.cyan;
  roundRect(ctx, bx, by, bw, 36, 9); ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText('↻  FLY AGAIN — ENTER', VIEW.width / 2, by + 24);
  ctx.textAlign = 'left';
  game.buttons.push({ x: bx, y: by, w: bw, h: 36, action: 'restart' });
}

// ---------- the frame ---------------------------------------------------------

export function render(ctx, game, t) {
  game.buttons = [];
  ctx.save();
  if (game.shake > 0) {
    ctx.translate(Math.sin(t * 81) * 5 * game.shake, Math.cos(t * 69) * 4 * game.shake);
  }
  drawBackground(ctx, game, t);
  drawSunAndOrbits(ctx, t);

  // Belt rocks.
  for (const rock of game.system.rocks) {
    const rx = SYSTEM.cx + Math.cos(rock.angle) * rock.radius;
    const ry = SYSTEM.cy + Math.sin(rock.angle) * rock.radius;
    ctx.fillStyle = `rgba(178,164,140,${rock.shade})`;
    ctx.beginPath();
    ctx.arc(rx, ry, rock.size, 0, TAU);
    ctx.fill();
  }

  drawGate(ctx, game, t);

  // Planets, then their labels (collision-resolved as a group).
  const labelBoxes = [];
  ctx.font = 'bold 12.5px Verdana, sans-serif';
  for (const planet of game.system.planets) {
    const pos = planetPosition(planet);
    drawPlanetSurface(ctx, planet, pos.x, pos.y, planet.radius, t);
    drawStateRing(ctx, planet, pos.x, pos.y);
    const nameW = ctx.measureText(planet.name).width;
    ctx.font = '10px Verdana, sans-serif';
    const typeW = ctx.measureText(planet.typeLabel).width;
    ctx.font = 'bold 12.5px Verdana, sans-serif';
    const labelW = Math.max(nameW, typeW) + 12;
    // Prefer the label below the disc; if that box would cover a neighbour
    // world (or the sun), flip it above the disc instead.
    const boxHitsDisc = (top) => {
      const left = pos.x - labelW / 2;
      const right = pos.x + labelW / 2;
      const discs = game.system.planets
        .filter((other) => other !== planet)
        .map((other) => ({ ...planetPosition(other), r: other.radius }));
      discs.push({ x: SYSTEM.cx, y: SYSTEM.cy, r: SYSTEM.sunRadius + 2 });
      return discs.some((d) => {
        const nx = Math.max(left, Math.min(d.x, right));
        const ny = Math.max(top, Math.min(d.y, top + 30));
        return Math.hypot(d.x - nx, d.y - ny) < d.r + 1;
      });
    };
    const belowY = pos.y + planet.radius + 13;
    const aboveY = pos.y - planet.radius - 43;
    const labelY = !boxHitsDisc(belowY) ? belowY : !boxHitsDisc(aboveY) ? aboveY : belowY;
    labelBoxes.push({
      cx: pos.x,
      y: labelY,
      w: labelW,
      h: 30,
      draw: (box) => {
        ctx.fillStyle = 'rgba(5,9,24,0.72)';
        roundRect(ctx, box.cx - box.w / 2, box.y, box.w, box.h, 5);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.font = 'bold 12.5px Verdana, sans-serif';
        ctx.fillStyle = COLORS.ink;
        ctx.fillText(planet.name, box.cx, box.y + 14);
        ctx.font = '10px Verdana, sans-serif';
        ctx.fillStyle = PLANET_TYPES[planet.type].glow;
        ctx.fillText(planet.typeLabel, box.cx, box.y + 27);
        ctx.textAlign = 'left';
      },
    });
  }

  // Belt caption: score every spot around the ring by its clearance from
  // the nearest world (disc + label allowance), the gate and the ship, and
  // draw it at the best spot — it is not part of the label cascade.
  const beltMid = (SYSTEM.beltInner + SYSTEM.beltOuter) / 2;
  ctx.font = 'bold 10.5px Verdana, sans-serif';
  const beltText = 'ASTEROID BELT — SLOW IS SAFE';
  const beltW = ctx.measureText(beltText).width + 12;
  let beltCx = SYSTEM.cx;
  let beltCy = SYSTEM.cy + beltMid;
  let bestScore = -Infinity;
  // UI panels the caption must also keep clear of (title/prompt on the
  // cover, the planet card during play).
  const uiRects = [];
  if (game.screen === 'cover') {
    uiRects.push({ x: 20, y: 80, w: 418, h: 144 }, { x: 28, y: 548, w: 376, h: 56 });
  }
  if (game.screen === 'play' && game.nearPlanet) {
    uiRects.push({ x: 8, y: 380, w: 348, h: 284 });
  }
  // The caption is a wide box, so clearance is measured box-to-shape: the
  // gap between the caption box and each disc / label box / UI panel.
  const boxGapToRect = (cxTry, cyTry, r) => {
    const dx = Math.max(r.x - (cxTry + beltW / 2), (cxTry - beltW / 2) - (r.x + r.w));
    const dy = Math.max(r.y - (cyTry + 8), (cyTry - 8) - (r.y + r.h));
    if (dx > 0 && dy > 0) return Math.hypot(dx, dy);
    return Math.max(dx, dy); // negative when the boxes overlap
  };
  const boxGapToCircle = (cxTry, cyTry, px, py, pr) => {
    const nx = Math.max(cxTry - beltW / 2, Math.min(px, cxTry + beltW / 2));
    const ny = Math.max(cyTry - 8, Math.min(py, cyTry + 8));
    return Math.hypot(px - nx, py - ny) - pr;
  };
  for (let deg = 0; deg < 360; deg += 5) {
    const cxTry = SYSTEM.cx + Math.cos(deg * (Math.PI / 180)) * beltMid;
    const cyTry = SYSTEM.cy + Math.sin(deg * (Math.PI / 180)) * beltMid;
    let score = Math.min(
      boxGapToCircle(cxTry, cyTry, game.system.gate.x, game.system.gate.y, game.system.gate.radius + 8),
      boxGapToCircle(cxTry, cyTry, game.ship.x, game.ship.y, 20),
    );
    for (const rect of uiRects) score = Math.min(score, boxGapToRect(cxTry, cyTry, rect));
    for (const planet of game.system.planets) {
      const pos = planetPosition(planet);
      score = Math.min(score, boxGapToCircle(cxTry, cyTry, pos.x, pos.y, planet.radius + 3));
      // Both possible label homes (below or flipped above) count as busy.
      score = Math.min(score, boxGapToRect(cxTry, cyTry, { x: pos.x - 58, y: pos.y + planet.radius + 11, w: 116, h: 34 }));
      score = Math.min(score, boxGapToRect(cxTry, cyTry, { x: pos.x - 58, y: pos.y - planet.radius - 45, w: 116, h: 34 }));
    }
    if (score > bestScore) { bestScore = score; beltCx = cxTry; beltCy = cyTry; }
  }
  ctx.fillStyle = 'rgba(5,9,24,0.66)';
  roundRect(ctx, beltCx - beltW / 2, beltCy - 8, beltW, 16, 4);
  ctx.fill();
  ctx.font = 'bold 10.5px Verdana, sans-serif';
  ctx.fillStyle = '#d8c49a';
  ctx.textAlign = 'center';
  ctx.fillText(beltText, beltCx, beltCy + 4);
  ctx.textAlign = 'left';

  // Gate label.
  const gate = game.system.gate;
  ctx.font = 'bold 11.5px Verdana, sans-serif';
  const gateW = ctx.measureText('JUMP GATE').width + 12;
  labelBoxes.push({
    cx: gate.x,
    y: gate.y + gate.radius + 12,
    w: gateW,
    h: 16,
    draw: (box) => {
      ctx.fillStyle = 'rgba(5,9,24,0.72)';
      roundRect(ctx, box.cx - box.w / 2, box.y, box.w, box.h, 4);
      ctx.fill();
      ctx.font = 'bold 11.5px Verdana, sans-serif';
      ctx.fillStyle = COLORS.gate;
      ctx.textAlign = 'center';
      ctx.fillText('JUMP GATE', box.cx, box.y + 12.5);
      ctx.textAlign = 'left';
    },
  });

  // Ship label.
  ctx.font = 'bold 11px Verdana, sans-serif';
  const shipW = ctx.measureText('SV KESTREL').width + 12;
  labelBoxes.push({
    cx: game.ship.x,
    y: game.ship.y + 18,
    w: shipW,
    h: 16,
    draw: (box) => {
      ctx.fillStyle = 'rgba(5,9,24,0.72)';
      roundRect(ctx, box.cx - box.w / 2, box.y, box.w, box.h, 4);
      ctx.fill();
      ctx.font = 'bold 11px Verdana, sans-serif';
      ctx.fillStyle = COLORS.cyan;
      ctx.textAlign = 'center';
      ctx.fillText('SV KESTREL', box.cx, box.y + 12.5);
      ctx.textAlign = 'left';
    },
  });

  for (const box of resolveLabels(labelBoxes)) box.draw(box);

  drawNav(ctx, game);
  drawLandingFx(ctx, game, t);
  drawParticles(ctx, game);
  drawShip(ctx, game, t);

  // Scan progress ring.
  if (game.screen === 'play' && game.scanProgress > 0 && game.nearPlanet) {
    const pos = planetPosition(game.nearPlanet);
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, game.nearPlanet.radius + 17, -Math.PI / 2, -Math.PI / 2 + game.scanProgress * TAU);
    ctx.stroke();
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.fillStyle = COLORS.cyan;
    ctx.textAlign = 'center';
    ctx.fillText('SCANNING…', pos.x, pos.y - game.nearPlanet.radius - 24);
    ctx.textAlign = 'left';
  }

  ctx.restore();

  if (game.screen === 'cover') {
    drawLog(ctx, game);
    drawCover(ctx, game, t);
  } else if (game.screen === 'play') {
    drawHud(ctx, game);
    drawLog(ctx, game);
    drawCard(ctx, game, t);
    drawStrip(ctx, game);
    drawBanner(ctx, game);
    if (game.paused) {
      ctx.fillStyle = 'rgba(4,8,20,0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = COLORS.ink;
      ctx.font = 'bold 34px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', SYSTEM.cx, SYSTEM.cy);
      ctx.textAlign = 'left';
    }
  } else {
    drawEnd(ctx, game);
  }
}
