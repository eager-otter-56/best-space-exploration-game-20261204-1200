// render.js — every pixel of STARLIGHT SURVEY: flight view, planet card,
// surface view, star map, end screen, HUD and the discovery log.
// Pure canvas drawing from state; it never changes the state it reads.

import { VIEW_W, VIEW_H, PLAY_W, LOG_X, LOG_W, PLANET_TYPES, GATE_REQUIREMENTS, WIN_DATA } from "./config.js";
import { makeRng } from "./random.js";
import { SYSTEM_CENTRE, BELT_INNER, BELT_OUTER, SURFACE_W, terrainHeight } from "./world.js";
import { currentSystem, surveyedInSystem, totalSurveyed, systemData, nearestPlanet, gateDistance } from "./state.js";

const FONT = "'Courier New', ui-monospace, monospace";
const INK = "#d9f6ff";
const DIM = "#7fa8bd";
const CYAN = "#53e6ff";
const GREEN = "#5dff9d";
const AMBER = "#ffc65c";
const RED = "#ff6a5e";
const PANEL = "rgba(10, 26, 44, 0.92)";
const EDGE = "rgba(83, 230, 255, 0.55)";

// A fixed starfield, generated once so it never shimmers between frames.
const STARS = (() => {
  const rng = makeRng(4242);
  return Array.from({ length: 170 }, () => ({ x: rng() * VIEW_W, y: rng() * VIEW_H, r: rng() * 1.4 + 0.3, a: 0.25 + rng() * 0.6 }));
})();

function txt(c, s, x, y, size, colour, align = "left", weight = "bold") {
  c.fillStyle = colour;
  c.font = weight + " " + size + "px " + FONT;
  c.textAlign = align;
  c.textBaseline = "alphabetic";
  c.fillText(s, x, y);
}

function panel(c, x, y, w, h, edge = EDGE) {
  c.fillStyle = PANEL;
  c.fillRect(x, y, w, h);
  c.strokeStyle = edge;
  c.lineWidth = 1.5;
  c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function wrap(c, s, maxW) {
  c.font = "11px " + FONT;   // measure with the exact font the lines are drawn in
  const words = s.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; }
    else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

// --- Planet portrait --------------------------------------------------------
// One painter used by the flight view, the card, the map and the catalog,
// so a world always looks like itself wherever it appears.

export function drawPlanetArt(c, planet, x, y, r) {
  const T = PLANET_TYPES[planet.type];
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = T.base;
  c.fill();
  c.clip();
  const rng = makeRng(planet.surfaceSeed);
  if (planet.type === "GAS") {
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i % 2 ? T.hi : T.lo;
      c.globalAlpha = 0.5;
      c.fillRect(x - r, y - r + (i * 2 * r) / 6, 2 * r, r / 4.2);
    }
    c.globalAlpha = 0.75;
    c.fillStyle = T.hi;
    c.beginPath(); c.ellipse(x + r * 0.3, y + r * 0.25, r * 0.34, r * 0.16, 0, 0, Math.PI * 2); c.fill();
  } else if (planet.type === "ANOMALY") {
    for (let i = 4; i >= 1; i--) {
      c.beginPath(); c.arc(x, y, (r * i) / 4.4, 0, Math.PI * 2);
      c.strokeStyle = i % 2 ? T.hi : CYAN; c.globalAlpha = 0.85; c.lineWidth = Math.max(1.5, r / 9); c.stroke();
    }
    c.globalAlpha = 1; c.fillStyle = "#ffffff";
    c.beginPath(); c.arc(x, y, Math.max(1.6, r / 8), 0, Math.PI * 2); c.fill();
  } else if (planet.type === "CRYSTAL") {
    c.fillStyle = T.hi; c.globalAlpha = 0.9;
    for (let i = 0; i < 7; i++) {
      const px = x + (rng() - 0.5) * r * 1.4, py = y + (rng() - 0.5) * r * 1.4, s = r * (0.22 + rng() * 0.3);
      c.beginPath(); c.moveTo(px, py - s); c.lineTo(px + s * 0.6, py + s * 0.6); c.lineTo(px - s * 0.6, py + s * 0.6); c.closePath(); c.fill();
    }
  } else if (planet.type === "LAVA") {
    c.strokeStyle = T.hi; c.globalAlpha = 0.95; c.lineWidth = Math.max(1.4, r / 10);
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      let px = x + (rng() - 0.5) * r * 1.5, py = y + (rng() - 0.5) * r * 1.5;
      c.moveTo(px, py);
      for (let k = 0; k < 3; k++) { px += (rng() - 0.5) * r * 0.8; py += (rng() - 0.5) * r * 0.8; c.lineTo(px, py); }
      c.stroke();
    }
  } else if (planet.type === "ICE") {
    c.fillStyle = "#ffffff"; c.globalAlpha = 0.9;
    c.beginPath(); c.ellipse(x, y - r * 0.72, r * 0.72, r * 0.34, 0, Math.PI, Math.PI * 2); c.fill();
    c.strokeStyle = T.lo; c.globalAlpha = 0.7; c.lineWidth = Math.max(1, r / 14);
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      const px = x + (rng() - 0.5) * r * 1.4;
      c.moveTo(px, y - r * 0.4); c.lineTo(px + (rng() - 0.5) * r * 0.5, y + r * 0.6); c.stroke();
    }
  } else if (planet.type === "RUINED") {
    for (let i = 0; i < 6; i++) {
      const px = x + (rng() - 0.5) * r * 1.4, py = y + (rng() - 0.5) * r * 1.4, cr = r * (0.14 + rng() * 0.2);
      c.globalAlpha = 0.8; c.fillStyle = T.lo;
      c.beginPath(); c.arc(px, py, cr, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 0.5; c.strokeStyle = T.hi; c.lineWidth = 1.2;
      c.beginPath(); c.arc(px, py, cr, Math.PI, Math.PI * 1.7); c.stroke();
    }
  } else {
    // OCEAN, JUNGLE, DESERT: soft blotches / dune arcs in the highlight tone.
    c.fillStyle = T.hi; c.globalAlpha = planet.type === "DESERT" ? 0.45 : 0.65;
    for (let i = 0; i < 7; i++) {
      const px = x + (rng() - 0.5) * r * 1.35, py = y + (rng() - 0.5) * r * 1.35;
      c.beginPath(); c.ellipse(px, py, r * (0.16 + rng() * 0.24), r * (0.1 + rng() * 0.14), rng() * 3, 0, Math.PI * 2); c.fill();
    }
  }
  c.restore();
  // limb shading + rim
  const grad = c.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.2, x, y, r);
  grad.addColorStop(0, "rgba(255,255,255,0.14)");
  grad.addColorStop(0.7, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(0,0,0,0.38)");
  c.fillStyle = grad;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = "rgba(220,245,255,0.35)";
  c.lineWidth = 1;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
}

function stateRing(c, planet, x, y, r) {
  c.save();
  c.lineWidth = 2;
  if (planet.surveyed) {
    c.strokeStyle = GREEN;
    c.beginPath(); c.arc(x, y, r + 5, 0, Math.PI * 2); c.stroke();
    txt(c, "✓", x + r + 6, y - r - 2, 15, GREEN, "left");
  } else if (planet.scanned) {
    c.strokeStyle = CYAN;
    c.beginPath(); c.arc(x, y, r + 5, 0, Math.PI * 2); c.stroke();
  } else {
    c.strokeStyle = "rgba(150,180,200,0.6)";
    c.setLineDash([4, 5]);
    c.beginPath(); c.arc(x, y, r + 5, 0, Math.PI * 2); c.stroke();
  }
  c.restore();
}

// --- Shared chrome: HUD + log ------------------------------------------------

function drawHUD(c, st) {
  const sys = currentSystem(st);
  const cells = [
    ["FUEL", String(Math.round(st.fuel)), INK],
    ["HULL", String(Math.round(st.hull)), st.hull <= 30 ? RED : INK],
    ["PROBES", String(st.probes), INK],
    ["DATA", st.data + " / " + WIN_DATA, AMBER],
    ["DAY", String(st.day), INK],
    ["SYSTEM", (st.systemIndex + 1) + "/3 · " + sys.name, CYAN],
  ];
  let x = 10;
  c.font = "bold 11px " + FONT;
  for (const [label, value, colour] of cells) {
    const w = label === "SYSTEM" ? 252 : 108;
    panel(c, x, 8, w, 46);
    txt(c, label, x + 10, 24, 10, DIM, "left");
    txt(c, value, x + 10, 46, 17, colour, "left");
    x += w + 8;
  }
  const need = GATE_REQUIREMENTS[st.systemIndex];
  txt(c, "OBJECTIVE", 1270, 24, 10, DIM, "right");
  txt(c, st.systemIndex === 2 ? "FINAL GATE — " + st.data + "/" + need + " DATA" : "GATE NEEDS " + need + " DATA", 1270, 46, 15, CYAN, "right");
}

export function drawLog(c, st) {
  panel(c, LOG_X, 62, LOG_W, 650);
  txt(c, "DISCOVERY LOG", LOG_X + 14, 86, 14, CYAN, "left");
  c.strokeStyle = EDGE; c.lineWidth = 1;
  c.beginPath(); c.moveTo(LOG_X + 10, 96); c.lineTo(LOG_X + LOG_W - 10, 96); c.stroke();
  const entries = st.log.slice(-14);
  let y = 118;
  c.font = "11px " + FONT;
  for (const e of entries) {
    txt(c, "DAY " + e.day, LOG_X + 14, y, 10, AMBER, "left");
    y += 13;
    for (const line of wrap(c, e.text, LOG_W - 26)) {
      txt(c, line, LOG_X + 14, y, 11, INK, "left", "normal");
      y += 13;
    }
    y += 7;
    if (y > 690) break;
  }
}

function drawBanner(c, st) {
  if (!st.banner || st.time - st.banner.at > 4.5) return;
  const w = 560;
  panel(c, (PLAY_W - w) / 2, 66, w, 34, "rgba(93,255,157,0.7)");
  txt(c, st.banner.text, PLAY_W / 2, 89, 15, GREEN, "center");
}

function background(c) {
  const g = c.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, "#06121f");
  g.addColorStop(1, "#030a14");
  c.fillStyle = g;
  c.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const s of STARS) {
    c.globalAlpha = s.a;
    c.fillStyle = "#cfeaff";
    c.fillRect(s.x, s.y, s.r, s.r);
  }
  c.globalAlpha = 1;
}

// --- Flight view --------------------------------------------------------------

function layoutLabels(items) {
  // items: {x, y, w, h, dy} — resolve vertical overlaps by pushing down.
  const sorted = items.slice().sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1], cur = sorted[i];
    if (Math.abs(cur.x - prev.x) < (cur.w + prev.w) / 2 && cur.y < prev.y + prev.h + 3) {
      cur.dy += prev.y + prev.h + 3 - cur.y;
      cur.y = prev.y + prev.h + 3;
    }
  }
  return items;
}

function drawFlight(c, st) {
  const sys = currentSystem(st);
  const cx = SYSTEM_CENTRE.x, cy = SYSTEM_CENTRE.y;
  // orbit rings + belt
  for (const p of sys.planets) {
    c.strokeStyle = "rgba(110,160,190,0.16)";
    c.lineWidth = 1;
    c.beginPath(); c.arc(cx, cy, p.orbit, 0, Math.PI * 2); c.stroke();
  }
  c.strokeStyle = "rgba(255,198,92,0.20)";
  c.lineWidth = BELT_OUTER - BELT_INNER;
  c.setLineDash([2, 9]);
  c.beginPath(); c.arc(cx, cy, (BELT_INNER + BELT_OUTER) / 2, 0, Math.PI * 2); c.stroke();
  c.setLineDash([]);
  txt(c, "ASTEROID BELT — SLOW IS SAFE", cx, cy - (BELT_INNER + BELT_OUTER) / 2 - 8, 10, "rgba(255,198,92,0.65)", "center");

  // sun
  const glow = c.createRadialGradient(cx, cy, 8, cx, cy, 92);
  glow.addColorStop(0, sys.sunGlow);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = glow;
  c.fillRect(cx - 92, cy - 92, 184, 184);
  c.fillStyle = sys.sunColour;
  c.beginPath(); c.arc(cx, cy, 34, 0, Math.PI * 2); c.fill();
  c.fillStyle = "rgba(255,255,255,0.55)";
  c.beginPath(); c.arc(cx - 9, cy - 9, 13, 0, Math.PI * 2); c.fill();

  // jump gate
  const g = sys.gate;
  c.save();
  c.strokeStyle = CYAN; c.lineWidth = 2.5; c.setLineDash([7, 6]);
  c.beginPath(); c.arc(g.x, g.y, 21, 0, Math.PI * 2); c.stroke();
  c.setLineDash([]);
  c.strokeStyle = "rgba(83,230,255,0.4)";
  c.beginPath(); c.arc(g.x, g.y, 27, 0, Math.PI * 2); c.stroke();
  c.restore();
  txt(c, "JUMP GATE", g.x, g.y + 42, 11, CYAN, "center");

  // planets + labels
  const labels = [];
  for (const p of sys.planets) {
    drawPlanetArt(c, p, p.x, p.y, p.radius);
    stateRing(c, p, p.x, p.y, p.radius);
    labels.push({ p, x: p.x, y: p.y + p.radius + 16, w: 110, h: 22, dy: 0 });
  }
  layoutLabels(labels);
  for (const L of labels) {
    txt(c, L.p.name, L.x, L.y + L.dy, 11, INK, "center");
    txt(c, L.p.type, L.x, L.y + L.dy + 11, 9, DIM, "center");
  }

  // nav line + ship
  const ship = st.ship;
  const near = nearestPlanet(st, 9999);
  c.save();
  c.strokeStyle = "rgba(83,230,255,0.35)";
  c.setLineDash([3, 7]);
  c.beginPath(); c.moveTo(ship.x, ship.y); c.lineTo(g.x, g.y); c.stroke();
  c.restore();
  // A soft halo and a half-again-as-large hull, so the protagonist
  // reads instantly at full size and still reads at thumbnail size.
  const halo = c.createRadialGradient(ship.x, ship.y, 2, ship.x, ship.y, 31);
  halo.addColorStop(0, "rgba(83,230,255,0.30)");
  halo.addColorStop(1, "rgba(83,230,255,0)");
  c.fillStyle = halo;
  c.beginPath(); c.arc(ship.x, ship.y, 31, 0, Math.PI * 2); c.fill();
  c.save();
  c.translate(ship.x, ship.y);
  c.rotate(ship.angle);
  c.scale(1.55, 1.55);
  if (ship.thrusting) {
    c.fillStyle = "#ff9a3c";
    c.beginPath(); c.moveTo(-10, 4); c.lineTo(-19 - Math.random() * 5, 0); c.lineTo(-10, -4); c.closePath(); c.fill();
  }
  c.fillStyle = CYAN;
  c.beginPath(); c.moveTo(13, 0); c.lineTo(-9, 8); c.lineTo(-5, 0); c.lineTo(-9, -8); c.closePath(); c.fill();
  c.fillStyle = "#ffffff";
  c.beginPath(); c.arc(3, 0, 2.6, 0, Math.PI * 2); c.fill();
  c.restore();
  txt(c, "SV KESTREL", ship.x, ship.y - 33, 10, CYAN, "center");
  void near;

  // prompts
  const hints = [];
  const np = nearestPlanet(st, 58);
  const gd = gateDistance(st);
  if (gd < 56) hints.push("ENTER — JUMP GATE (NEEDS " + GATE_REQUIREMENTS[st.systemIndex] + " DATA) · R — REPAIR +25 HULL / −10 DATA");
  else if (np) hints.push(np.surveyed ? np.name + " — SURVEYED" : "ENTER — SCAN " + np.name + (np.type === "GAS" || np.type === "ICE" ? " · F — SCOOP FUEL" : ""));
  else hints.push("← → STEER · ↑ THRUST · ↓ BRAKE · M — STAR MAP");
  txt(c, hints[0], 16, 700, 13, GREEN, "left");

  if (st.titleSplash) {
    panel(c, 24, 76, 348, 118);
    txt(c, "STARLIGHT SURVEY", 42, 116, 27, INK, "left");
    txt(c, "SV KESTREL · DEEP-FIELD CARTOGRAPHY", 42, 140, 11, CYAN, "left");
    txt(c, "THREE SYSTEMS. ONE TANK OF FUEL.", 42, 160, 11, DIM, "left");
    txt(c, "PRESS ENTER — BEGIN THE SURVEY", 42, 184, 12, GREEN, "left");
  }
  drawBanner(c, st);
}

// --- Planet card ----------------------------------------------------------------

function traitRow(c, label, value, x, y, colour) {
  txt(c, label, x, y + 4, 12, DIM, "left");
  for (let i = 0; i < 3; i++) {
    c.fillStyle = i < value ? colour : "rgba(120,150,170,0.25)";
    c.fillRect(x + 86 + i * 20, y - 6, 15, 11);
  }
  txt(c, value + "/3", x + 152, y + 4, 12, INK, "left");
}

function drawCard(c, st) {
  drawFlight(c, st);
  c.fillStyle = "rgba(2,8,16,0.55)";
  c.fillRect(0, 62, PLAY_W, VIEW_H - 62);
  const p = st.cardPlanet;
  if (!p) return;
  const T = PLANET_TYPES[p.type];
  const x = 116, y = 108, w = 740, h = 520;
  panel(c, x, y, w, h);
  txt(c, "PLANETARY SCAN — " + p.name, x + 22, y + 34, 15, CYAN, "left");
  drawPlanetArt(c, p, x + 92, y + 128, 62);
  txt(c, T.label, x + 178, y + 104, 21, INK, "left");
  txt(c, "ORBIT " + Math.round(p.orbit) + " · RADIUS " + p.radius + " · SYSTEM " + (st.systemIndex + 1) + "/3", x + 178, y + 128, 12, DIM, "left");
  txt(c, p.surveyed ? "STATUS — SURVEYED ✓" : "STATUS — SCANNED, UNSURVEYED", x + 178, y + 156, 13, p.surveyed ? GREEN : AMBER, "left");
  traitRow(c, "LIFE", p.traits.life, x + 178, y + 196, GREEN);
  traitRow(c, "ORE", p.traits.ore, x + 178, y + 226, AMBER);
  traitRow(c, "ANOMALY", p.traits.anomaly, x + 178, y + 256, "#ff5cd0");
  txt(c, "YIELD", x + 470, y + 200, 12, DIM, "left");
  txt(c, p.yieldData + " DATA", x + 470, y + 226, 21, AMBER, "left");
  txt(c, "DANGER", x + 470, y + 256, 12, DIM, "left");
  c.fillStyle = "rgba(120,150,170,0.25)";
  c.fillRect(x + 540, y + 246, 130, 10);
  c.fillStyle = p.danger > 50 ? RED : AMBER;
  c.fillRect(x + 540, y + 246, 130 * (p.danger / 100), 10);
  txt(c, p.danger + "%", x + 678, y + 256, 13, INK, "left");

  if (p.surveyed) {
    panel(c, x + 22, y + 300, w - 44, 62, "rgba(93,255,157,0.6)");
    txt(c, "SURVEYED — +" + (p.gain || 0) + " DATA BANKED FROM THIS WORLD", x + w / 2, y + 338, 16, GREEN, "center");
  } else {
    const probeGain = Math.ceil(p.yieldData / 2);
    panel(c, x + 22, y + 292, w - 44, 56, st.probes > 0 ? EDGE : "rgba(120,150,170,0.4)");
    txt(c, st.probes > 0 ? "PROBE — −1 PROBE · +" + probeGain + " DATA · SAFE" : "PROBE — NO PROBES LEFT", x + w / 2, y + 327, 17, st.probes > 0 ? CYAN : DIM, "center");
    panel(c, x + 22, y + 360, w - 44, 56, "rgba(255,198,92,0.65)");
    txt(c, "LAND — EXPLORE SURFACE · UP TO +" + p.yieldData + " DATA · DANGER " + p.danger + "%", x + w / 2, y + 395, 17, AMBER, "center");
  }
  txt(c, "P — PROBE · L — LAND · ESC — CLOSE", x + w / 2, y + h - 22, 12, DIM, "center");
}

// --- Surface view ---------------------------------------------------------------

const HAZARD_NAMES = { LAVA: "VENT", OCEAN: "VENT", ICE: "SPIKE FIELD", JUNGLE: "THORN PIT", DESERT: "SINK SAND", CRYSTAL: "SHARD FIELD", GAS: "GAS POCKET", RUINED: "COLLAPSED RUIN", ANOMALY: "RIFT" };

function drawHazard(c, type, x, groundY) {
  const T = PLANET_TYPES[type];
  c.save();
  c.fillStyle = T.lo;
  c.strokeStyle = "#ff6a5e";
  if (type === "ICE" || type === "CRYSTAL") {
    c.fillStyle = T.hi;
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(x + i * 13 - 8, groundY);
      c.lineTo(x + i * 13, groundY - 30 - Math.abs(i) * -8);
      c.lineTo(x + i * 13 + 8, groundY);
      c.closePath(); c.fill();
    }
  } else if (type === "RUINED") {
    c.fillStyle = T.hi; c.globalAlpha = 0.8;
    c.fillRect(x - 16, groundY - 22, 9, 22);
    c.fillRect(x + 2, groundY - 32, 9, 32);
    c.fillRect(x + 14, groundY - 14, 8, 14);
  } else {
    c.beginPath();
    c.moveTo(x - 20, groundY); c.lineTo(x - 6, groundY - 16); c.lineTo(x + 6, groundY - 16); c.lineTo(x + 20, groundY);
    c.closePath(); c.fillStyle = T.lo; c.fill();
    c.fillStyle = "#ff7a33";
    c.beginPath(); c.ellipse(x, groundY - 16, 7, 3.5, 0, 0, Math.PI * 2); c.fill();
  }
  c.restore();
  txt(c, "⚠", x, groundY - 42, 14, RED, "center");
}

function drawSurface(c, st) {
  const s = st.surface;
  const p = s.planet;
  const T = PLANET_TYPES[p.type];
  // sky
  const g = c.createLinearGradient(0, 62, 0, VIEW_H);
  g.addColorStop(0, T.sky);
  g.addColorStop(1, "#04090f");
  c.fillStyle = g;
  c.fillRect(0, 62, PLAY_W, VIEW_H - 62);
  for (const star of STARS) if (star.x < PLAY_W && star.y > 62 && star.y < 300) {
    c.globalAlpha = star.a * 0.8; c.fillStyle = "#cfeaff"; c.fillRect(star.x, star.y, star.r, star.r);
  }
  c.globalAlpha = 1;
  // a banded giant hangs in the sky of every world
  c.globalAlpha = 0.85;
  c.beginPath(); c.arc(800, 170, 54, 0, Math.PI * 2); c.fillStyle = T.base; c.fill();
  c.globalAlpha = 0.6; c.strokeStyle = T.hi; c.lineWidth = 5;
  c.beginPath(); c.ellipse(800, 170, 86, 20, -0.25, 0, Math.PI * 2); c.stroke();
  c.globalAlpha = 1;

  // Surface camera: a zoomed window that follows the rover, so the
  // terrain, rover, samples and hazards read large instead of hugging
  // the bottom of the frame as a thin strip. Render-only — the surface
  // physics and the state camera (s.camX) are untouched; everything
  // below is drawn in world coordinates under the zoom transform and
  // clipped to the play area so nothing spills onto the HUD or log.
  const ZOOM = 1.75;
  const viewW = PLAY_W / ZOOM;
  const viewX = Math.max(0, Math.min(SURFACE_W - viewW, s.rover.x - viewW * 0.32));
  const viewY = terrainHeight(s, s.rover.x) - 268;   // the ground under the rover lands mid-frame
  const floorY = viewY + VIEW_H / ZOOM + 60;

  c.save();
  c.beginPath(); c.rect(0, 62, PLAY_W, VIEW_H - 62); c.clip();
  c.translate(-viewX * ZOOM, -viewY * ZOOM);
  c.scale(ZOOM, ZOOM);
  // terrain
  c.beginPath();
  c.moveTo(viewX - 12, floorY);
  for (let wx = viewX - 12; wx <= viewX + viewW + 12; wx += 4) c.lineTo(wx, terrainHeight(s, wx));
  c.lineTo(viewX + viewW + 12, floorY);
  c.closePath();
  c.fillStyle = T.ground;
  c.fill();
  c.strokeStyle = T.hi; c.lineWidth = 1.2;
  c.beginPath();
  for (let wx = viewX - 12; wx <= viewX + viewW + 12; wx += 4) {
    const y = terrainHeight(s, wx);
    if (wx === viewX - 12) c.moveTo(wx, y); else c.lineTo(wx, y);
  }
  c.stroke();

  for (const hz of s.hazards) {
    if (hz.x < viewX - 60 || hz.x > viewX + viewW + 60) continue;
    if (!hz.hitDone) drawHazard(c, p.type, hz.x, terrainHeight(s, hz.x));
  }
  // samples
  for (const sample of s.samples) {
    if (sample.x < viewX - 40 || sample.x > viewX + viewW + 40) continue;
    const sy = terrainHeight(s, sample.x) - 30;
    c.save();
    if (sample.taken) {
      c.globalAlpha = 0.25;
      c.strokeStyle = DIM;
      c.beginPath(); c.arc(sample.x, sy, 7, 0, Math.PI * 2); c.stroke();
      txt(c, "✓", sample.x, sy + 4, 11, DIM, "center");
    } else {
      const pulse = 1 + Math.sin(st.time * 4 + sample.x) * 0.15;
      c.fillStyle = AMBER;
      c.shadowColor = AMBER; c.shadowBlur = 14;
      c.translate(sample.x, sy); c.rotate(Math.PI / 4); c.scale(pulse, pulse);
      c.fillRect(-7, -7, 14, 14);
    }
    c.restore();
    txt(c, "+" + sample.value, sample.x, sy - 18, 11, sample.taken ? DIM : AMBER, "center");
  }
  // rover
  const r = s.rover;
  c.save();
  if (!(r.invuln > 0 && Math.floor(st.time * 10) % 2 === 0)) {
    c.fillStyle = "#e8f6ff";
    c.fillRect(r.x - 13, r.y - 12, 26, 9);
    c.fillStyle = CYAN;
    c.fillRect(r.x + 2, r.y - 20, 4, 9);
    c.beginPath(); c.arc(r.x + 4, r.y - 22, 2.6, 0, Math.PI * 2); c.fillStyle = AMBER; c.fill();
    c.fillStyle = "#22384c";
    c.beginPath(); c.arc(r.x - 8, r.y - 1, 4.4, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(r.x + 8, r.y - 1, 4.4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#9fd8ef"; c.lineWidth = 1.4;
    c.beginPath(); c.arc(r.x - 8, r.y - 1, 4.4, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(r.x + 8, r.y - 1, 4.4, 0, Math.PI * 2); c.stroke();
  }
  c.restore();
  c.restore();

  // header + readouts
  panel(c, 16, 70, 620, 40);
  txt(c, "SURFACE — " + p.name + " · " + T.label + " · DANGER " + p.danger + "%", 28, 96, 15, CYAN, "left");
  panel(c, 16, 118, 380, 38, "rgba(255,198,92,0.6)");
  txt(c, "SAMPLES " + s.collected + "/" + s.samples.length + " · +" + s.gained + " DATA", 28, 143, 15, AMBER, "left");
  txt(c, "HAZARDS: " + HAZARD_NAMES[p.type] + " — HULL −" + s.hazardDamage + " ON CONTACT", 16, 678, 12, RED, "left");
  txt(c, "← → DRIVE · ↑ HOP · T — TAKE OFF (UNFOUND SAMPLES ARE LOST)", 16, 700, 13, GREEN, "left");
  drawBanner(c, st);
}

// --- Star map -------------------------------------------------------------------

function drawMap(c, st) {
  panel(c, 40, 70, 1200, 84);
  txt(c, "THE CHAIN — 3 SYSTEMS · 27 WORLDS", 60, 96, 13, CYAN, "left");
  const boxW = 330;
  for (let i = 0; i < 3; i++) {
    const bx = 60 + i * (boxW + 56);
    const active = i === st.systemIndex;
    panel(c, bx, 106, boxW, 38, active ? "rgba(93,255,157,0.85)" : EDGE);
    txt(c, "SYSTEM " + (i + 1) + " — " + st.systems[i].name, bx + 12, 130, 14, active ? GREEN : INK, "left");
    txt(c, surveyedInSystem(st, i) + "/9", bx + boxW - 12, 130, 14, DIM, "right");
  }
  // Gate tolls in the gaps, drawn after the boxes so nothing paints over them.
  for (let i = 0; i < 2; i++) {
    const gx = 60 + i * (boxW + 56) + boxW + 28;
    txt(c, "≥" + GATE_REQUIREMENTS[i] + " ▸", gx, 130, 12, AMBER, "center");
  }
  txt(c, "STAR MAP — " + currentSystem(st).name + " · DATA " + st.data + "/" + WIN_DATA + " · " + totalSurveyed(st) + " OF 27 SURVEYED", 640, 182, 16, INK, "center");

  const sys = currentSystem(st);
  const ccx = 640, ccy = 428;
  const scale = 0.82;
  for (const p of sys.planets) {
    c.strokeStyle = "rgba(110,160,190,0.16)";
    c.beginPath(); c.arc(ccx, ccy, p.orbit * scale, 0, Math.PI * 2); c.stroke();
  }
  // route: ship -> surveyed worlds in order -> gate
  const pts = [{ x: st.ship.x, y: st.ship.y }];
  for (const p of sys.planets) if (p.surveyed) pts.push({ x: p.x, y: p.y });
  pts.push({ x: sys.gate.x, y: sys.gate.y });
  c.save();
  c.strokeStyle = "rgba(93,255,157,0.65)";
  c.setLineDash([5, 6]); c.lineWidth = 1.6;
  c.beginPath();
  pts.forEach((pt, i) => {
    const mx = ccx + (pt.x - SYSTEM_CENTRE.x) * scale, my = ccy + (pt.y - SYSTEM_CENTRE.y) * scale;
    if (i === 0) c.moveTo(mx, my); else c.lineTo(mx, my);
  });
  c.stroke();
  c.restore();
  c.fillStyle = sys.sunColour;
  c.beginPath(); c.arc(ccx, ccy, 20, 0, Math.PI * 2); c.fill();
  const mapLabels = [];
  for (const p of sys.planets) {
    const mx = ccx + (p.x - SYSTEM_CENTRE.x) * scale, my = ccy + (p.y - SYSTEM_CENTRE.y) * scale;
    drawPlanetArt(c, p, mx, my, Math.max(9, p.radius * scale));
    stateRing(c, p, mx, my, Math.max(9, p.radius * scale));
    mapLabels.push({ p, x: mx, y: my + p.radius * scale + 15, w: 104, h: 12, dy: 0 });
  }
  layoutLabels(mapLabels);
  for (const L of mapLabels) txt(c, L.p.name, L.x, L.y + L.dy, 10, INK, "center");
  const gx = ccx + (sys.gate.x - SYSTEM_CENTRE.x) * scale, gy = ccy + (sys.gate.y - SYSTEM_CENTRE.y) * scale;
  c.strokeStyle = CYAN; c.lineWidth = 2; c.setLineDash([5, 5]);
  c.beginPath(); c.arc(gx, gy, 15, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  txt(c, "GATE", gx, gy + 30, 10, CYAN, "center");
  txt(c, "M — CLOSE STAR MAP", 640, 706, 12, DIM, "center");
}

// --- End screen -------------------------------------------------------------------

function drawEnd(c, st) {
  const win = st.outcome === "win";
  const title = win ? "SURVEY COMPLETE — FINAL GATE CLEARED" : st.outcome === "stranded" ? "STRANDED — TANKS DRY" : "SHIP LOST";
  txt(c, title, 640, 108, 30, win ? GREEN : RED, "center");
  txt(c, "DATA " + st.data + "/" + WIN_DATA + " · DAYS " + st.day + " · HULL " + Math.round(st.hull) + " · FUEL " + Math.round(st.fuel) + " · PROBES LEFT " + st.probes + " · " + totalSurveyed(st) + " OF 27 WORLDS SURVEYED",
    640, 138, 15, INK, "center");
  let y = 152;
  for (let i = 0; i < 3; i++) {
    const surveyed = st.systems[i].planets.filter((p) => p.surveyed);
    const uncharted = st.systems[i].planets.filter((p) => !p.surveyed);
    txt(c, "SYSTEM " + (i + 1) + " — " + st.systems[i].name + " · +" + systemData(st, i) + " DATA · " + surveyed.length + "/9 SURVEYED", 44, y + 16, 14, CYAN, "left");
    y += 24;
    // Surveyed worlds keep their full cards.
    surveyed.forEach((p, j) => {
      const col = j % 4, row = Math.floor(j / 4);
      const bx = 44 + col * 302, by = y + row * 76;
      panel(c, bx, by, 290, 72);
      drawPlanetArt(c, p, bx + 34, by + 36, 21);
      txt(c, p.name, bx + 64, by + 26, 13, INK, "left");
      txt(c, PLANET_TYPES[p.type].label + " · +" + (p.gain || 0) + " DATA", bx + 64, by + 45, 11, DIM, "left");
      txt(c, "SURVEYED ✓", bx + 64, by + 62, 10, GREEN, "left");
    });
    if (surveyed.length) y += Math.ceil(surveyed.length / 4) * 76;
    // Every world not yet surveyed still appears — a dimmed, compact
    // chip with muted art, so the catalog covers all 27 worlds.
    uncharted.forEach((p, j) => {
      const col = j % 5, row = Math.floor(j / 5);
      const bx = 44 + col * 240, by = y + row * 34;
      panel(c, bx, by, 232, 28, "rgba(120,150,170,0.35)");
      c.save();
      c.globalAlpha = 0.45;
      drawPlanetArt(c, p, bx + 16, by + 14, 10);
      c.restore();
      c.fillStyle = "rgba(6,12,20,0.35)";
      c.beginPath(); c.arc(bx + 16, by + 14, 10, 0, Math.PI * 2); c.fill();
      txt(c, p.name, bx + 33, by + 12, 11, "#9db8c6", "left");
      txt(c, PLANET_TYPES[p.type].label + " · UNCHARTED", bx + 33, by + 24, 9, DIM, "left");
    });
    if (uncharted.length) y += Math.ceil(uncharted.length / 5) * 34;
    y += 6;
  }
  txt(c, "ENTER — FLY A NEW SURVEY", 640, 712, 13, GREEN, "center");
}

// --- Dispatch ---------------------------------------------------------------------

export function drawGame(c, st) {
  background(c);
  if (st.mode === "map") {
    drawHUD(c, st);
    drawMap(c, st);
    return;
  }
  if (st.mode === "end") {
    drawEnd(c, st);
    return;
  }
  drawHUD(c, st);
  if (st.mode === "surface") drawSurface(c, st);
  else if (st.mode === "card") drawCard(c, st);
  else drawFlight(c, st);
  drawLog(c, st);
}
