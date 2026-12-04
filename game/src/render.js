// Rendering for STARLIGHT SURVEY: starfield, planets, ship, HUD, planet
// card, discovery log, banners, title and end screens. Canvas 2D only.
// Motion: banners slide in with ease-out-back, log entries slide in,
// card rows fill in a 50 ms stagger, buttons squash on press — the
// LottieFiles rules: entrances decelerate, exits accelerate, never linear.

import { VIEW, PALETTE, SHIP, MOTION } from './config.js';
import { planetPos } from './world.js';
import { easeOutCubic, easeOutBack, easeInCubic, atGate } from './state.js';
import { buttons } from './input.js';

const LOG_W = 296;
const LOG_X = VIEW.W - LOG_W - 14;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align, weight) {
  ctx.font = `${weight || 700} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function dangerColor(d) {
  if (d <= 1) return PALETTE.good;
  if (d <= 2) return '#a8d84e';
  if (d <= 3) return PALETTE.warn;
  return PALETTE.bad;
}

function statusLabel(p) {
  if (p.status === 'surveyed') return '✓ SURVEYED';
  if (p.status === 'scanned') return '◉ SCANNED';
  return '○ UNSCANNED';
}

// Deterministic surface speckles for a planet, from its index.
function speckles(p, n) {
  const out = [];
  let s = p.index * 7919 + 13;
  for (let i = 0; i < n; i++) {
    s = (s * 16807) % 2147483647;
    const a = (s / 2147483647) * Math.PI * 2;
    s = (s * 16807) % 2147483647;
    const r = (s / 2147483647) * 0.72;
    out.push({ a, r });
  }
  return out;
}

export function createCamera() {
  return { cx: 0, cy: 0, zoom: 0.55, targetZoom: 0.55 };
}

export function cameraFor(game, shot) {
  const cam = createCamera();
  if (shot === 'cover' || game.screen === 'title') {
    cam.cx = -40;
    cam.cy = 0;
    cam.zoom = 0.56;
    cam.targetZoom = 0.56;
  } else {
    cam.cx = game.ship.x;
    cam.cy = game.ship.y;
    cam.zoom = 0.62;
    cam.targetZoom = 0.62;
  }
  return cam;
}

function toScreen(cam, x, y) {
  return { x: VIEW.W / 2 + (x - cam.cx) * cam.zoom, y: VIEW.H / 2 + (y - cam.cy) * cam.zoom };
}

export function drawGame(ctx, game, input, cam, shot) {
  ctx.clearRect(0, 0, VIEW.W, VIEW.H);
  const shakeX = game.shake ? (Math.random() - 0.5) * game.shake * 14 : 0;
  const shakeY = game.shake ? (Math.random() - 0.5) * game.shake * 14 : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);

  drawSpace(ctx, game, cam);
  drawBelt(ctx, game, cam);
  drawGate(ctx, game, cam);
  drawPlanets(ctx, game, cam);
  drawParticles(ctx, game, cam);
  drawShip(ctx, game, cam);
  drawNavLine(ctx, game, cam);
  ctx.restore();

  // HUD and log stay up during play and on the title; the end screen is a
  // full opaque overlay of its own, so it draws neither.
  if (game.screen !== 'end') {
    drawHud(ctx, game);
    drawLog(ctx, game);
  }
  if (game.screen === 'play') drawPlanetCard(ctx, game, input);
  drawBanner(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game, input);
  if (game.paused && game.screen === 'play') drawPaused(ctx, input);
  if (game.screen === 'end') drawEnd(ctx, game, input);
}

function drawSpace(ctx, game, cam) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.H);
  g.addColorStop(0, PALETTE.spaceTop);
  g.addColorStop(1, PALETTE.spaceBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);

  // Nebula wash (ambient layer: slow, soft, never flat black).
  for (const n of game.system.nebulae) {
    const s = toScreen(cam, n.x, n.y);
    const r = n.r * cam.zoom;
    const rg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
    rg.addColorStop(0, n.color + Math.round(n.alpha * 255).toString(16).padStart(2, '0'));
    rg.addColorStop(1, n.color + '00');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stars with a slow sine twinkle.
  for (const st of game.system.stars) {
    const s = toScreen(cam, st.x, st.y);
    if (s.x < -4 || s.x > VIEW.W + 4 || s.y < -4 || s.y > VIEW.H + 4) continue;
    const tw = 0.55 + 0.45 * Math.sin(game.time * 1.3 + st.tw);
    ctx.globalAlpha = tw;
    ctx.fillStyle = st.warm ? '#ffe9b8' : PALETTE.starWhite;
    ctx.beginPath();
    ctx.arc(s.x, s.y, st.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The sun: glow + hot disc + flare ring.
  const sun = toScreen(cam, 0, 0);
  const sr = game.system.sun.radius * cam.zoom;
  const glow = ctx.createRadialGradient(sun.x, sun.y, sr * 0.4, sun.x, sun.y, sr * 3.2);
  glow.addColorStop(0, 'rgba(255, 190, 80, 0.55)');
  glow.addColorStop(1, 'rgba(255, 190, 80, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, sr * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(sun.x - sr * 0.25, sun.y - sr * 0.25, sr * 0.1, sun.x, sun.y, sr);
  core.addColorStop(0, '#fff6c9');
  core.addColorStop(0.6, '#ffb347');
  core.addColorStop(1, '#e07b1f');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, sr, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'SOL', sun.x, sun.y + sr + 22, 20, PALETTE.cream, 'center');
}

function drawBelt(ctx, game, cam) {
  ctx.save();
  ctx.strokeStyle = 'rgba(201, 162, 94, 0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 7]);
  ctx.beginPath();
  ctx.arc(VIEW.W / 2 - cam.cx * cam.zoom, VIEW.H / 2 - cam.cy * cam.zoom, 595 * cam.zoom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const rock of game.system.beltRocks) {
    const s = toScreen(cam, rock.x, rock.y);
    if (s.x < 0 || s.x > VIEW.W || s.y < 0 || s.y > VIEW.H) continue;
    ctx.fillStyle = '#c9a25e';
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(1, rock.r * cam.zoom * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Belt label: placed at a fixed world angle, drawn only where it clears
  // the HUD, the log panel and the frame edges.
  const beltAngle = Math.PI * 1.14;
  const beltLabel = toScreen(cam, Math.cos(beltAngle) * 595, Math.sin(beltAngle) * 595);
  if (beltLabel.x > 12 && beltLabel.x < LOG_X - 190 && beltLabel.y > 96 && beltLabel.y < VIEW.H - 110) {
    text(ctx, 'ASTEROID BELT — slow down', beltLabel.x, beltLabel.y, 15, '#c9a25e', 'center');
  }
}

function drawGate(ctx, game, cam) {
  const gate = game.system.gate;
  const s = toScreen(cam, gate.x, gate.y);
  const r = gate.radius * cam.zoom;
  ctx.save();
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -game.time * 24;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(77, 216, 230, 0.12)';
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  text(ctx, '⬢ JUMP GATE', s.x, s.y - r - 12, 19, PALETTE.cyan, 'center');
  text(ctx, 'HOME · R = REPAIR', s.x, s.y + r + 24, 15, PALETTE.creamDim, 'center');
}

function drawPlanets(ctx, game, cam) {
  for (const p of game.system.planets) {
    const pos = planetPos(p, game.time);
    const s = toScreen(cam, pos.x, pos.y);
    const r = p.radius * cam.zoom;

    // Orbit ring.
    ctx.save();
    ctx.strokeStyle = 'rgba(246, 234, 210, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(VIEW.W / 2 - cam.cx * cam.zoom, VIEW.H / 2 - cam.cy * cam.zoom, p.orbit * cam.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (s.x < -120 || s.x > VIEW.W + 120 || s.y < -120 || s.y > VIEW.H + 120) continue;

    // State ring: dashed grey = unscanned, coloured solid = scanned,
    // filled ring + check badge = surveyed.
    const ringR = r + 9;
    ctx.save();
    if (p.status === 'unscanned') {
      ctx.strokeStyle = 'rgba(200, 200, 200, 0.55)';
      ctx.setLineDash([5, 6]);
      ctx.lineWidth = 2;
    } else if (p.status === 'scanned') {
      ctx.strokeStyle = dangerColor(p.danger);
      ctx.lineWidth = 3;
    } else {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 4;
      ctx.fillStyle = p.color + '2e';
      ctx.beginPath();
      ctx.arc(s.x, s.y, ringR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(s.x, s.y, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Planet disc: gradient + surface speckles + atmosphere rim.
    const g = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.35, r * 0.1, s.x, s.y, r);
    g.addColorStop(0, p.color);
    g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (const sp of speckles(p, 7)) {
      const px = s.x + Math.cos(sp.a) * sp.r * r;
      const py = s.y + Math.sin(sp.a) * sp.r * r;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.5, r * 0.12), 0, Math.PI * 2);
      ctx.fill();
    }
    // Gas giant bands.
    if (p.type === 'GAS') {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = Math.max(2, r * 0.12);
      for (const off of [-0.45, 0.05, 0.5]) {
        ctx.beginPath();
        ctx.arc(s.x, s.y + r * off, r * 0.92, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = p.color;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Surveyed badge.
    if (p.status === 'surveyed') {
      ctx.fillStyle = PALETTE.good;
      ctx.beginPath();
      ctx.arc(s.x + r * 0.75, s.y - r * 0.75, 11, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, '✓', s.x + r * 0.75, s.y - r * 0.75 + 6, 15, '#06210f', 'center');
    }

    // Name label, always on, with a dark halo so overlapping labels stay
    // readable when two worlds drift close together.
    ctx.save();
    ctx.font = '700 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(4, 6, 26, 0.9)';
    ctx.lineWidth = 4;
    ctx.strokeText(p.name, s.x, s.y + r + 24);
    ctx.fillStyle = PALETTE.cream;
    ctx.fillText(p.name, s.x, s.y + r + 24);
    ctx.font = '700 14px "Trebuchet MS", Verdana, sans-serif';
    ctx.strokeText(`${p.type} · ${statusLabel(p)}`, s.x, s.y + r + 44);
    ctx.fillStyle = p.status === 'unscanned' ? '#9aa5b1' : dangerColor(p.danger);
    ctx.fillText(`${p.type} · ${statusLabel(p)}`, s.x, s.y + r + 44);
    ctx.restore();

    // Scan sweep ring while scanning.
    if (p.status === 'unscanned' && p.scanProgress > 0) {
      ctx.save();
      ctx.strokeStyle = PALETTE.cyan;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, ringR + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.scanProgress);
      ctx.stroke();
      ctx.restore();
      text(ctx, `SCANNING ${Math.round(p.scanProgress * 100)}%`, s.x, s.y - r - 18, 16, PALETTE.cyan, 'center');
    }
  }
}

function drawParticles(ctx, game, cam) {
  for (const pt of game.particles) {
    const s = toScreen(cam, pt.x, pt.y);
    ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawShip(ctx, game, cam) {
  const s = game.ship;
  const p = toScreen(cam, s.x, s.y);

  // Fading motion trail (secondary layer).
  if (s.trail.length > 1) {
    for (let i = 1; i < s.trail.length; i++) {
      const a = toScreen(cam, s.trail[i].x, s.trail[i].y);
      const b = toScreen(cam, s.trail[i - 1].x, s.trail[i - 1].y);
      ctx.strokeStyle = `rgba(255, 179, 71, ${0.5 * (1 - i / s.trail.length)})`;
      ctx.lineWidth = Math.max(1, 4 * (1 - i / s.trail.length));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Velocity vector.
  const speed = Math.hypot(s.vx, s.vy);
  if (speed > 12) {
    const vx = (s.vx / speed) * Math.min(70, speed * 0.35);
    const vy = (s.vy / speed) * Math.min(70, speed * 0.35);
    ctx.strokeStyle = 'rgba(77, 216, 230, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + vx, p.y + vy);
    ctx.stroke();
    ctx.fillStyle = 'rgba(77, 216, 230, 0.9)';
    ctx.beginPath();
    ctx.arc(p.x + vx, p.y + vy, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(s.angle);
  // Engine flame: pops with ease-out-back on thrust, flickers while on.
  const flame = s.flame * (0.85 + 0.3 * Math.sin(game.time * 31));
  if (flame > 0.03) {
    const fl = 16 + flame * 22;
    const fg = ctx.createLinearGradient(-10, 0, -10 - fl, 0);
    fg.addColorStop(0, '#fff6c9');
    fg.addColorStop(0.5, '#ffb347');
    fg.addColorStop(1, 'rgba(224, 123, 31, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-10 - fl, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept survey dart, cream with amber trim.
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.amberDeep;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, -10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.cyan;
  ctx.beginPath();
  ctx.arc(5, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  text(ctx, 'SV KESTREL', p.x, p.y + 30, 15, PALETTE.cream, 'center');
}

function drawNavLine(ctx, game, cam) {
  const t = game.navTarget;
  if (!t || game.screen !== 'play') return;
  const s = game.ship;
  const from = toScreen(cam, s.x, s.y);
  const to = toScreen(cam, t.x, t.y);
  // Dashed nav line + trajectory arc to the target.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2 - 46;
  ctx.quadraticCurveTo(mx, my, to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(to.x, to.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(to.x, to.y, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  const dist = Math.round(Math.hypot(t.x - s.x, t.y - s.y));
  const est = Math.max(1, Math.round(dist / 220));
  text(ctx, `${t.label || 'NAV TARGET'} · ${dist} u · FUEL EST. ~${est}`, to.x, to.y - 22, 16, PALETTE.amber, 'center');
}

// --- HUD ----------------------------------------------------------------

function hudPanel(ctx, x, y, w, label, value, frac, color) {
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, x, y, w, 62, 6);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, x + 12, y + 21, 15, '#6b5a35');
  text(ctx, value, x + 12, y + 50, 30, PALETTE.ink);
  if (frac !== null) {
    // Thin bar along the panel's bottom edge — never under the number.
    ctx.fillStyle = 'rgba(28, 36, 56, 0.18)';
    rr(ctx, x + 12, y + 55, w - 24, 5, 2);
    ctx.fill();
    ctx.fillStyle = color;
    rr(ctx, x + 12, y + 55, Math.max(8, (w - 24) * Math.min(1, Math.max(0, frac))), 5, 2);
    ctx.fill();
  }
}

function drawHud(ctx, game) {
  const y = 12;
  hudPanel(ctx, 12, y, 190, '⛽ FUEL', `${Math.ceil(game.fuel)}`, game.fuel / SHIP.startFuel, game.fuel < 25 ? PALETTE.bad : PALETTE.amber);
  hudPanel(ctx, 212, y, 190, '🛡 HULL', `${Math.ceil(game.hull)}%`, game.hull / 100, game.hull < 30 ? PALETTE.bad : PALETTE.good);
  hudPanel(ctx, 412, y, 150, '📡 PROBES', `${game.probes}`, null, PALETTE.cyan);
  hudPanel(ctx, 572, y, 190, '📊 DATA', `${game.data} / ${SHIP.goalData}`, game.data / SHIP.goalData, PALETTE.cyan);
  // Day + goal, top right above the log.
  ctx.fillStyle = '#0a1230';
  rr(ctx, LOG_X, y, LOG_W, 62, 6);
  ctx.fill();
  ctx.strokeStyle = PALETTE.logEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, `DAY ${game.day}`, LOG_X + 14, y + 26, 19, PALETTE.cream);
  text(ctx, game.data >= SHIP.goalData ? 'GOAL MET — RETURN TO GATE!' : `GOAL: LOG ${SHIP.goalData} DATA`, LOG_X + 14, y + 50, 16, game.data >= SHIP.goalData ? PALETTE.good : PALETTE.creamDim);
  // Gate repair hint: the jump gate patches hull for DATA.
  if (game.screen === 'play' && atGate(game) && game.hull < SHIP.startHull && game.data >= 10) {
    ctx.fillStyle = 'rgba(77, 216, 230, 0.92)';
    rr(ctx, VIEW.W / 2 - 250, 84, 500, 34, 6);
    ctx.fill();
    text(ctx, 'AT JUMP GATE — press R: +25 HULL for −10 DATA', VIEW.W / 2, 107, 18, '#06222b', 'center');
  }
}

function drawLog(ctx, game) {
  const x = LOG_X;
  const y = 88;
  const h = VIEW.H - y - 14;
  ctx.fillStyle = PALETTE.logBg;
  rr(ctx, x, y, LOG_W, h, 6);
  ctx.fill();
  ctx.strokeStyle = PALETTE.logEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, '📖 DISCOVERY LOG', x + 14, y + 28, 19, PALETTE.cream);
  ctx.strokeStyle = PALETTE.logEdge;
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 40);
  ctx.lineTo(x + LOG_W - 12, y + 40);
  ctx.stroke();
  let ly = y + 66;
  const entries = game.log.slice(0, 8);
  for (const e of entries) {
    // Entries slide in from the right with ease-out (motion: 220 ms).
    const slide = easeOutCubic(e.slide || 1);
    const off = (1 - slide) * 26;
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.65 * slide;
    text(ctx, `DAY ${e.day}`, x + 14 + off, ly, 13, PALETTE.amber);
    wrapText(ctx, e.text, x + 14 + off, ly + 18, LOG_W - 28, 15, PALETTE.cream);
    ctx.restore();
    ly += 62;
    if (ly > y + h - 20) break;
  }
  if (entries.length === 0) {
    text(ctx, 'No discoveries yet.', x + 14, y + 70, 15, PALETTE.creamDim);
  }
}

function wrapText(ctx, s, x, y, maxW, size, color) {
  ctx.font = `600 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  const words = s.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = w;
      yy += size + 5;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

// --- Planet card ----------------------------------------------------------

function drawButton(ctx, rect, label, enabled, hover, kind) {
  const press = rect.pressed || 0;
  const scale = 1 - 0.06 * press; // squash on press, settle back
  ctx.save();
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-(rect.x + rect.w / 2), -(rect.y + rect.h / 2));
  ctx.fillStyle = !enabled ? '#8a8a8a' : kind === 'danger' ? '#c0392b' : kind === 'accent' ? PALETTE.amberDeep : '#2f6fb2';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 6);
  ctx.fill();
  ctx.strokeStyle = hover && enabled ? '#ffffff' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 7, 18, '#ffffff', 'center');
  ctx.restore();
}

function traitRow(ctx, x, y, label, value, fill, max) {
  text(ctx, label, x, y, 16, PALETTE.ink);
  const bx = x + 92;
  for (let i = 0; i < max; i++) {
    const filled = i < Math.round(value * fill);
    ctx.fillStyle = filled ? PALETTE.amberDeep : 'rgba(28, 36, 56, 0.18)';
    rr(ctx, bx + i * 26, y - 13, 22, 14, 3);
    ctx.fill();
  }
  text(ctx, fill === 0 ? '???' : `${Math.round(value * fill)}/${max}`, bx + max * 26 + 10, y, 15, '#6b5a35');
}

function drawPlanetCard(ctx, game, input) {
  const p = game.nearPlanet;
  if (!p) {
    buttons.scan = null;
    buttons.probe = null;
    buttons.land = null;
    buttons.repair = null;
    return;
  }
  const x = 12;
  const y = VIEW.H - 268;
  const w = 430;
  const h = 254;
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 3;
  ctx.stroke();

  const scanned = p.status !== 'unscanned';
  text(ctx, p.name, x + 16, y + 34, 26, PALETTE.ink);
  text(ctx, `${p.type} · DANGER ${'●'.repeat(p.danger)}${'○'.repeat(5 - p.danger)}`, x + 16, y + 60, 17, dangerColor(p.danger));
  text(ctx, statusLabel(p), x + w - 16, y + 34, 16, p.status === 'surveyed' ? PALETTE.good : '#6b5a35', 'right');

  if (!scanned) {
    text(ctx, 'Hold E or press SCAN to reveal this world.', x + 16, y + 96, 17, PALETTE.ink);
    const prog = p.scanProgress;
    ctx.fillStyle = 'rgba(28, 36, 56, 0.18)';
    rr(ctx, x + 16, y + 112, w - 32, 14, 7);
    ctx.fill();
    ctx.fillStyle = PALETTE.cyan;
    rr(ctx, x + 16, y + 112, Math.max(10, (w - 32) * prog), 14, 7);
    ctx.fill();
    const btn = { x: x + 16, y: y + 148, w: w - 32, h: 52 };
    buttons.scan = btn;
    drawButton(ctx, btn, game.scanning ? `SCANNING… ${Math.round(prog * 100)}%` : '🔍 SCAN  (E)', true, false, 'accent');
    buttons.probe = null;
    buttons.land = null;
    text(ctx, 'Scanning is free. Thrust is what burns fuel.', x + 16, y + 232, 15, '#6b5a35');
    return;
  }

  // Trait rows fill in stages: scan reveals, probe half-fills, landing fills.
  const fill = p.traitFill === 1 ? 0.34 : p.traitFill === 2 ? 0.67 : 1;
  text(ctx, p.blurb, x + 16, y + 88, 16, PALETTE.ink);
  traitRow(ctx, x + 16, y + 118, 'LIFE', p.traits.life, fill, 3);
  traitRow(ctx, x + 16, y + 144, 'ORE', p.traits.ore, fill, 3);
  traitRow(ctx, x + 16, y + 170, 'ANOMALY', p.traits.anomaly, fill, 3);
  text(ctx, `YIELD: ${p.data} DATA${p.type === 'GAS' || p.type === 'ICE' ? ' · +FUEL on landing' : ''}${p.type === 'RUINED' || p.type === 'ANOMALY' ? ' · RELIC BONUS' : ''}`, x + 16, y + 198, 16, PALETTE.ink);

  if (p.status === 'scanned') {
    const pb = { x: x + 16, y: y + 208, w: 190, h: 40 };
    const lb = { x: x + 224, y: y + 208, w: 190, h: 40 };
    buttons.probe = pb;
    buttons.land = lb;
    drawButton(ctx, pb, `📡 PROBE (1) +${Math.max(1, Math.round(p.data / 2))}`, game.probes > 0, false, '');
    drawButton(ctx, lb, `🚀 LAND (2) +${p.data}`, game.fuel >= 2, false, 'danger');
    buttons.scan = null;
  } else {
    text(ctx, `✓ Surveyed — logged ${p.dataLogged} DATA.`, x + 16, y + 226, 17, PALETTE.good);
    buttons.probe = null;
    buttons.land = null;
    buttons.scan = null;
  }
  buttons.repair = null;
}

// --- Banner / title / pause / end -----------------------------------------

function drawBanner(ctx, game) {
  const b = game.banner;
  if (!b) return;
  const t = Math.min(1, b.t / MOTION.bannerIn);
  // Ease-out-back entrance: overshoots a touch, then settles.
  const rise = easeOutBack(t);
  const alpha = Math.min(1, b.t / 0.12) * (b.t > b.dur - 0.4 ? Math.max(0, (b.dur - b.t) / 0.4) : 1);
  const w = 620;
  const h = 74;
  const x = (VIEW.W - w) / 2;
  const y = 92 - (1 - rise) * 26;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = b.kind === 'good' ? '#1e7a3c' : b.kind === 'bad' ? '#a83226' : '#1c3a6e';
  rr(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, b.title, VIEW.W / 2, y + 30, 24, '#ffffff', 'center');
  if (b.sub) text(ctx, b.sub, VIEW.W / 2, y + 58, 16, '#ffe9b8', 'center');
  ctx.restore();
}

function drawTitle(ctx, game, input) {
  // Title overlaid top-left on the living map; one compact how-to strip
  // along the bottom. The map IS the cover.
  ctx.fillStyle = 'rgba(4, 6, 26, 0.45)';
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  // Title block sits below the HUD bar so the big type never covers a
  // resource number.
  text(ctx, 'STARLIGHT', 48, 208, 84, PALETTE.cream, 'left', 900);
  text(ctx, 'SURVEY', 48, 286, 84, PALETTE.amber, 'left', 900);
  text(ctx, 'Nine worlds. One tank of fuel. Log everything.', 50, 326, 24, PALETTE.cream);
  text(ctx, 'Pilot SV Kestrel · scan worlds · probe or land · log 100 DATA · return home', 50, 358, 18, PALETTE.creamDim);

  const btn = { x: 48, y: 390, w: 300, h: 62 };
  buttons.start = btn;
  const hov = input.hover.x >= btn.x && input.hover.x <= btn.x + btn.w && input.hover.y >= btn.y && input.hover.y <= btn.y + btn.h;
  drawButton(ctx, btn, '▶  BEGIN SURVEY  (Enter)', true, hov, 'accent');

  // How-to strip along the bottom.
  ctx.fillStyle = '#0a1230';
  rr(ctx, 24, VIEW.H - 92, VIEW.W - 48, 68, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.logEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'W/↑ thrust · A/D rotate · S BRAKE · E scan (free) · 1 probe · 2 land · R gate repair · click = nav target · P pause', 48, VIEW.H - 52, 19, PALETTE.cream, 'left');
  text(ctx, 'FUEL / HULL / PROBES / DATA — log 100 DATA, then fly home to the jump gate.', 48, VIEW.H - 26, 16, PALETTE.creamDim, 'left');
}

function drawPaused(ctx, input) {
  ctx.fillStyle = 'rgba(4, 6, 26, 0.6)';
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  text(ctx, '⏸ PAUSED', VIEW.W / 2, VIEW.H / 2 - 10, 48, PALETTE.cream, 'center');
  text(ctx, 'Press P to resume · N to restart the run', VIEW.W / 2, VIEW.H / 2 + 34, 20, PALETTE.creamDim, 'center');
}

function drawEnd(ctx, game, input) {
  // Fully opaque overlay: the catalog is the whole screen, and map labels
  // must not bleed through the stats line.
  ctx.fillStyle = '#04061a';
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  const win = game.outcome === 'complete';
  const title = win ? 'SURVEY COMPLETE' : game.outcome === 'stranded' ? 'STRANDED' : 'SHIP LOST';
  const sub = win
    ? `${game.data} DATA logged in ${game.day} days · ${game.grade || ''}`
    : game.outcome === 'stranded'
      ? 'Out of fuel, adrift among the stars.'
      : 'Hull failure — the catalog survives.';
  text(ctx, title, VIEW.W / 2, 96, 52, win ? PALETTE.good : PALETTE.bad, 'center');
  text(ctx, sub, VIEW.W / 2, 132, 21, PALETTE.cream, 'center');

  // Catalog grid: all 9 worlds with their stamps.
  const cols = 3;
  const cw = 250;
  const ch = 128;
  const gx = (VIEW.W - cols * cw - 2 * 18) / 2;
  const gy = 168;
  game.system.planets.forEach((p, i) => {
    const cx = gx + (i % cols) * (cw + 18);
    const cy = gy + Math.floor(i / cols) * (ch + 14);
    ctx.fillStyle = 'rgba(246, 234, 210, 0.94)';
    rr(ctx, cx, cy, cw, ch, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Mini planet disc.
    const g = ctx.createRadialGradient(cx + 34, cy + 40, 4, cx + 34, cy + 40, 30);
    g.addColorStop(0, p.color);
    g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx + 34, cy + 40, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx + 34, cy + 40, 32, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, p.name, cx + 74, cy + 32, 20, PALETTE.ink);
    text(ctx, p.type, cx + 74, cy + 56, 15, '#6b5a35');
    const stamp = p.status === 'surveyed' ? '✓ SURVEYED' : p.status === 'scanned' ? '◉ SCANNED' : '○ NOT FOUND';
    text(ctx, stamp, cx + 74, cy + 80, 15, p.status === 'surveyed' ? PALETTE.good : p.status === 'scanned' ? PALETTE.warn : '#9aa5b1');
    text(ctx, p.dataLogged > 0 ? `+${p.dataLogged} DATA` : '—', cx + 74, cy + 104, 15, PALETTE.ink);
  });

  const statsY = gy + 3 * ch + 2 * 14 + 34;
  text(ctx, `DATA ${game.data} / 100   ·   FUEL ${Math.ceil(game.fuel)}   ·   HULL ${Math.ceil(game.hull)}%   ·   WORLDS SURVEYED ${game.surveyedCount} / 9   ·   DAYS ${game.day}`, VIEW.W / 2, statsY, 20, PALETTE.cream, 'center');
  const btn = { x: VIEW.W / 2 - 160, y: statsY + 22, w: 320, h: 56 };
  buttons.again = btn;
  const hov = input.hover.x >= btn.x && input.hover.x <= btn.x + btn.w && input.hover.y >= btn.y && input.hover.y <= btn.y + btn.h;
  drawButton(ctx, btn, '↻  SURVEY AGAIN  (N)', true, hov, 'accent');
}
