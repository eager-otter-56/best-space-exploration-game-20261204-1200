// Keyboard + mouse input for STARLIGHT SURVEY.
// Keys: A/D or arrows rotate, W/up thrust, S/down BRAKE, E hold to scan,
// 1 probe, 2 land, R gate repair, P pause, M mute, Enter start/restart.
// Mouse click sets a NAV TARGET; clicks on canvas buttons press them.
// render.js publishes the current button rectangles here each frame.

import { sfx } from './sound.js';

export const buttons = {
  scan: null,
  probe: null,
  land: null,
  start: null,
  again: null,
  repair: null,
};

export function createInput() {
  return {
    left: false,
    right: false,
    thrust: false,
    brake: false,
    scan: false,
    // Edge-triggered actions, consumed by main.js each frame.
    probe: false,
    land: false,
    repair: false,
    pause: false,
    start: false,
    restart: false,
    mute: false,
    click: null, // {x, y} in canvas pixels, consumed by main.js
    hover: { x: 0, y: 0 },
  };
}

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'thrust', KeyW: 'thrust',
  ArrowDown: 'brake', KeyS: 'brake',
  KeyE: 'scan',
};

export function bindInput(input, canvas, callbacks) {
  const onDown = (e) => {
    if (e.repeat) return;
    const held = KEYMAP[e.code];
    if (held) {
      input[held] = true;
      e.preventDefault();
      return;
    }
    if (e.code === 'Digit1') input.probe = true;
    else if (e.code === 'Digit2') input.land = true;
    else if (e.code === 'KeyR') input.repair = true;
    else if (e.code === 'KeyP') input.pause = true;
    else if (e.code === 'KeyM') input.mute = true;
    else if (e.code === 'Enter' || e.code === 'Space') input.start = true;
    else if (e.code === 'KeyN') input.restart = true;
  };
  const onUp = (e) => {
    const held = KEYMAP[e.code];
    if (held) input[held] = false;
  };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.hover.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.hover.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (canvas.width / r.width);
    const y = (e.clientY - r.top) * (canvas.height / r.height);
    input.click = { x, y };
    if (callbacks && callbacks.onClick) callbacks.onClick(x, y);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function hitButton(rect, x, y) {
  return rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function pressButton(name) {
  const rect = buttons[name];
  if (!rect) return false;
  // Button press micro-interaction: quick squash, then settle.
  rect.pressed = 1;
  return true;
}

export function clearEdgeActions(input) {
  input.probe = false;
  input.land = false;
  input.repair = false;
  input.pause = false;
  input.start = false;
  input.restart = false;
  input.mute = false;
  input.click = null;
}
