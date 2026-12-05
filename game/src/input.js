// input.js — keyboard and mouse for STARLIGHT SURVEY. Held keys feed the
// physics in state.js; taps fire actions (probe / land / scoop / repair /
// pause / start / restart); clicks first try the on-screen buttons the
// renderer registered, and otherwise drop a nav target on the star map.

import { VIEW } from './config.js';
import { doLand, doProbe, doRepair, doScoop, startRun } from './state.js';
import { sfx } from './sound.js';

export function createInput(canvas, game, handlers) {
  const held = { left: false, right: false, thrust: false, brake: false, scan: false };

  const keyMap = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'thrust', KeyW: 'thrust',
    ArrowDown: 'brake', KeyS: 'brake',
    KeyE: 'scan',
  };

  window.addEventListener('keydown', (event) => {
    const slot = keyMap[event.code];
    if (slot) {
      held[slot] = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Enter' || event.code === 'Space') {
      if (game.screen === 'cover') { startRun(game); sfx.click(); }
      else if (game.screen !== 'play') handlers.onRestart();
      event.preventDefault();
    } else if (event.code === 'Digit1') doProbe(game);
    else if (event.code === 'Digit2') doLand(game);
    else if (event.code === 'Digit3') doScoop(game);
    else if (event.code === 'KeyR') doRepair(game);
    else if (event.code === 'KeyP' && game.screen === 'play') game.paused = !game.paused;
  });

  window.addEventListener('keyup', (event) => {
    const slot = keyMap[event.code];
    if (slot) {
      held[slot] = false;
      event.preventDefault();
    }
  });

  function toGameCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  canvas.addEventListener('mousedown', (event) => {
    const { x, y } = toGameCoords(event);
    // Buttons the renderer laid out last frame get first claim on the click.
    for (const button of game.buttons) {
      if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
        runAction(game, button.action, handlers);
        return;
      }
    }
    if (game.screen === 'cover') { startRun(game); sfx.click(); return; }
    if (game.screen !== 'play') { handlers.onRestart(); return; }
    if (x < VIEW.logX - 8) {
      game.nav = { x, y };
      sfx.click();
    }
  });

  return held;
}

export function runAction(game, action, handlers) {
  if (action === 'start') { startRun(game); sfx.click(); }
  else if (action === 'restart') handlers.onRestart();
  else if (action === 'probe') doProbe(game);
  else if (action === 'land') doLand(game);
  else if (action === 'scoop') doScoop(game);
  else if (action === 'repair') doRepair(game);
  else if (action === 'scan') { /* scanning is hold-to-charge; the button is a hint */ }
}
