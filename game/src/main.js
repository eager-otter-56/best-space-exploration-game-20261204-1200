// main.js — boot and the frame loop for STARLIGHT SURVEY. Reads ?seed= and
// ?shot= from the URL, builds the game, binds input, and each frame advances
// the state (live play only — staged scenes stay frozen) and renders.

import { VIEW } from './config.js';
import { createInput } from './input.js';
import { render } from './render.js';
import { createGame, update } from './state.js';
import { stageScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isInteger(seedParam) && seedParam > 0 ? seedParam : 7;
const shot = params.get('shot');

const game = createGame(seed);
const staged = shot ? stageScene(game, shot) : false;

const handlers = {
  onRestart: () => {
    const fresh = createGame((game.seed + 1) % 100000);
    Object.assign(game, fresh);
  },
};

const held = createInput(canvas, game, handlers);

// Exposed for automated playtests and curious pilots alike.
window.__starlight = { game, stageScene };

let last = performance.now();
let statusClock = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!staged) update(game, held, dt);
  render(ctx, game, now / 1000);

  statusClock += dt;
  if (statusClock > 0.5 && status) {
    statusClock = 0;
    status.textContent =
      `Day ${game.day}. Fuel ${Math.ceil(game.fuel)}, hull ${Math.ceil(game.hull)} percent, ` +
      `${game.probes} probes, ${game.data} of 100 data. Screen: ${game.screen}.`;
  }
  requestAnimationFrame(frame);
}

canvas.width = VIEW.width;
canvas.height = VIEW.height;
requestAnimationFrame(frame);
