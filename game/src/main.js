// Boot + loop for STARLIGHT SURVEY. Wires input, state and rendering
// together, owns the screens, and exposes a small debug handle
// (window.__game) so the game can be driven and verified headlessly.

import { generateSystem } from './world.js';
import { runSeed } from './random.js';
import {
  createGame, stepGame, sendProbe, landSurvey, repairAtGate, addLog,
} from './state.js';
import { drawGame, cameraFor, createCamera } from './render.js';
import { createInput, bindInput, hitButton, buttons, clearEdgeActions } from './input.js';
import { sfx, ensureAudio, toggleMute } from './sound.js';
import { stageShot } from './shots.js';
import { VIEW } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '0') || runSeed();

let game;
let cam = createCamera();
if (shot && ['cover', 'play', 'event', 'end'].includes(shot)) {
  game = stageShot(shot, seed || 7);
  cam = cameraFor(game, shot);
} else {
  game = createGame(generateSystem(seed));
  cam = cameraFor(game, null);
}

const input = createInput();
bindInput(input, canvas, {
  onClick(x, y) {
    ensureAudio();
  },
});

// Debug / headless-test handle: state, input and the action functions.
window.__game = { game, input, sendProbe, landSurvey, repairAtGate, stepGame };

let last = performance.now();
let thrustSfxAt = 0;
let scanHoldUntil = 0; // mouse click on SCAN holds the scan for a while

function handleClickActions() {
  const c = input.click;
  if (!c) return;
  if (game.screen === 'title' && hitButton(buttons.start, c.x, c.y)) {
    startGame();
    return;
  }
  if (game.screen === 'end' && hitButton(buttons.again, c.x, c.y)) {
    restart();
    return;
  }
  if (game.screen !== 'play') return;
  if (hitButton(buttons.scan, c.x, c.y)) {
    input.scan = true;
    scanHoldUntil = performance.now() + 2500;
    sfx.click();
    return;
  }
  if (hitButton(buttons.probe, c.x, c.y)) {
    if (sendProbe(game)) sfx.probe();
    return;
  }
  if (hitButton(buttons.land, c.x, c.y)) {
    if (landSurvey(game)) sfx.land();
    return;
  }
  // Otherwise the click sets a NAV TARGET (mouse = autopilot heading).
  const world = screenToWorld(cam, c.x, c.y);
  const nearest = nearestPlanetAt(world.x, world.y);
  game.navTarget = nearest
    ? { x: nearest.pos.x, y: nearest.pos.y, label: nearest.p.name }
    : { x: world.x, y: world.y, label: 'NAV TARGET' };
  sfx.click();
}

function screenToWorld(camera, x, y) {
  return {
    x: camera.cx + (x - VIEW.W / 2) / camera.zoom,
    y: camera.cy + (y - VIEW.H / 2) / camera.zoom,
  };
}

function nearestPlanetAt(x, y) {
  let best = null;
  let bestD = 130;
  for (const p of game.system.planets) {
    const dx = x - p.posX;
    const dy = y - p.posY;
    const d = Math.hypot(dx, dy);
    if (d < bestD) {
      bestD = d;
      best = { p, pos: { x: p.posX, y: p.posY } };
    }
  }
  return best;
}

function startGame() {
  game.screen = 'play';
  addLog(game, 'Survey started. First world dead ahead — scan it.');
  sfx.gate();
}

function restart() {
  const fresh = createGame(generateSystem(runSeed()));
  Object.assign(game, fresh);
  game.screen = 'play';
  cam = cameraFor(game, null);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // Edge actions from keyboard.
  if (input.start) {
    if (game.screen === 'title') startGame();
    else if (game.screen === 'end') restart();
  }
  if (input.restart && game.screen !== 'title') restart();
  if (input.pause && game.screen === 'play') {
    game.paused = !game.paused;
    sfx.click();
  }
  if (input.mute) toggleMute();
  if (input.probe && sendProbe(game)) sfx.probe();
  if (input.land && landSurvey(game)) sfx.land();
  if (input.repair && repairAtGate(game)) sfx.gate();
  handleClickActions();
  clearEdgeActions(input);

  // Live play only advances when playing and unpaused.
  if (!shot) {
    if (game.screen === 'play' && !game.paused) {
      const before = game.nearPlanet && game.nearPlanet.status;
      // A mouse click on SCAN counts as holding the key for a short while.
      const liveInput = { ...input, scan: input.scan || now < scanHoldUntil };
      stepGame(game, liveInput, dt);
      if (input.thrust && now - thrustSfxAt > 260) {
        thrustSfxAt = now;
        sfx.thrust();
      }
      if (game.nearPlanet && game.nearPlanet.status === 'scanned' && before === 'unscanned') sfx.scanDone();
      if (game.outcome === 'complete') sfx.win();
      else if (game.outcome) sfx.lose();
    }
    // Camera follows the ship with a gentle ease (never a snap cut).
    const tx = game.screen === 'title' ? -40 : game.ship.x;
    const ty = game.screen === 'title' ? 0 : game.ship.y;
    const tz = game.screen === 'title' ? 0.56 : 0.62;
    cam.cx += (tx - cam.cx) * Math.min(1, dt * 3);
    cam.cy += (ty - cam.cy) * Math.min(1, dt * 3);
    cam.zoom += (tz - cam.zoom) * Math.min(1, dt * 3);
  } else {
    // Staged shots hold their camera still for a clean render.
    cam = cameraFor(game, shot);
  }

  // Planet world positions, refreshed for click targeting.
  for (const p of game.system.planets) {
    const pos = planetPosNow(p);
    p.posX = pos.x;
    p.posY = pos.y;
  }

  // Button press animation settles back over ~200 ms.
  for (const key of Object.keys(buttons)) {
    const b = buttons[key];
    if (b && b.pressed) b.pressed = Math.max(0, b.pressed - dt / 0.2);
  }

  drawGame(ctx, game, input, cam, shot);
  updateStatus();
  requestAnimationFrame(frame);
}

function planetPosNow(p) {
  const a = p.angle + p.orbitSpeed * game.time;
  return { x: Math.cos(a) * p.orbit, y: Math.sin(a) * p.orbit };
}

function updateStatus() {
  if (!statusLine) return;
  const screen = game.screen === 'title'
    ? 'STARLIGHT SURVEY — press Enter to begin'
    : game.screen === 'end'
      ? game.outcome === 'complete' ? 'SURVEY COMPLETE' : game.outcome === 'stranded' ? 'STRANDED' : 'SHIP LOST'
      : game.paused
        ? 'Paused — P to resume'
        : `Day ${game.day} · FUEL ${Math.ceil(game.fuel)} · HULL ${Math.ceil(game.hull)}% · PROBES ${game.probes} · DATA ${game.data}/100`;
  statusLine.textContent = screen;
}

requestAnimationFrame(frame);
