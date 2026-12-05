// main.js — boots STARLIGHT SURVEY, runs the frame loop, and turns key
// presses into the actions state.js defines. In shot mode (?shot=cover
// etc.) it stages one deterministic playthrough moment and holds it.

import { createGame, stepFlight, updateSurface, scanPlanet, probePlanet, scoopPlanet, startSurface, takeOff, repairAtGate, tryJump, nearestPlanet, gateDistance, setBanner } from "./state.js";
import { drawGame } from "./render.js";
import { createInput, heldAsControls } from "./input.js";
import { playEvents } from "./sound.js";
import { stageShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shotName = params.get("shot");
const seedParam = Number.parseInt(params.get("seed") || "", 10);
const DEFAULT_SEED = 20261206;

const input = createInput();
let state;

function drainEvents() {
  if (state.events.length) {
    playEvents(state.events.slice());
    state.events.length = 0;
  }
}

function openCard(planet) {
  scanPlanet(state, planet);
  state.cardPlanet = planet;
  state.mode = "card";
}

function handlePresses() {
  const p = (n) => input.wasPressed(n);
  if (state.mode === "title") {
    if (p("enter")) { state.titleSplash = false; state.mode = "flight"; }
    return;
  }
  if (state.mode === "flight") {
    if (p("enter")) {
      if (gateDistance(state) < 56) {
        const r = tryJump(state);
        if (!r.ok) state.events.push("hazard");
      } else {
        const near = nearestPlanet(state, 58);
        if (near) openCard(near);
      }
    }
    if (p("scoop")) {
      const near = nearestPlanet(state, 58);
      if (near) scoopPlanet(state, near);
    }
    if (p("repair") && gateDistance(state) < 72) repairAtGate(state);
    if (p("map")) state.mode = "map";
    return;
  }
  if (state.mode === "card") {
    const planet = state.cardPlanet;
    if (p("esc")) state.mode = "flight";
    else if (p("probe") && planet) {
      if (probePlanet(state, planet)) { setBanner(state, "PROBE COMPLETE — " + planet.name); state.mode = "flight"; }
    } else if (p("land") && planet) {
      startSurface(state, planet);
    }
    return;
  }
  if (state.mode === "surface") {
    if (p("takeoff") || p("enter")) takeOff(state);
    return;
  }
  if (state.mode === "map") {
    if (p("map") || p("esc")) state.mode = "flight";
    return;
  }
  if (state.mode === "end") {
    if (p("enter")) state = createGame((Date.now() % 90000) + 1000);
  }
}

// Mouse support for the card's two big buttons and the title splash.
canvas.addEventListener("click", (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
  const my = (e.clientY - rect.top) * (canvas.height / rect.height);
  if (state.mode === "title") { state.titleSplash = false; state.mode = "flight"; return; }
  if (state.mode !== "card" || !state.cardPlanet) return;
  const planet = state.cardPlanet;
  if (mx >= 138 && mx <= 834 && my >= 400 && my <= 456) {
    if (probePlanet(state, planet)) { setBanner(state, "PROBE COMPLETE — " + planet.name); state.mode = "flight"; }
  } else if (mx >= 138 && mx <= 834 && my >= 468 && my <= 524) {
    startSurface(state, planet);
  }
  drainEvents();
});

if (shotName) {
  state = stageShot(shotName, Number.isFinite(seedParam) ? seedParam : DEFAULT_SEED);
  drawGame(ctx, state);
  document.body.dataset.shotReady = "1";
  const freeze = () => { drawGame(ctx, state); requestAnimationFrame(freeze); };
  requestAnimationFrame(freeze);
} else {
  state = createGame(Number.isFinite(seedParam) ? seedParam : (Date.now() % 90000) + 1000);
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    handlePresses();
    const controls = heldAsControls(input);
    if (state.mode === "surface") updateSurface(state, controls, dt);
    else if (state.mode !== "end") stepFlight(state, controls, dt);
    drainEvents();
    input.drain();
    drawGame(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
