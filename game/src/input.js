// input.js — keyboard state for the game: a held set for continuous keys
// (steering, thrust, driving) and a pressed set for one-shot actions
// (scan, jump, take off), drained once per frame by main.js.

export function createInput() {
  const held = new Set();
  const pressed = new Set();
  const MAP = {
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
    ArrowUp: "up", KeyW: "up",
    ArrowDown: "down", KeyS: "down",
    Enter: "enter", Escape: "esc",
    KeyP: "probe", KeyL: "land", KeyF: "scoop",
    KeyR: "repair", KeyM: "map", KeyT: "takeoff",
  };
  function onKey(e, isDown) {
    const name = MAP[e.code];
    if (!name) return;
    e.preventDefault();
    if (isDown) {
      if (!held.has(name)) pressed.add(name);
      held.add(name);
    } else {
      held.delete(name);
    }
  }
  const down = (e) => onKey(e, true);
  const up = (e) => onKey(e, false);
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  return {
    held,
    wasPressed(name) { return pressed.has(name); },
    drain() { pressed.clear(); },
    destroy() {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    },
  };
}

// The continuous-control view step functions expect.
export function heldAsControls(input) {
  return {
    left: input.held.has("left"),
    right: input.held.has("right"),
    up: input.held.has("up"),
    down: input.held.has("down"),
  };
}
