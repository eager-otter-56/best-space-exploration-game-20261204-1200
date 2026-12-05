// shots.js — stages the four screenshots as ONE continuous playthrough.
// Each shot function replays the same deterministic lineage from a fresh
// game on the master seed, stopping at its moment, so planet names, system
// order and every number agree across all four images. All staging goes
// through the real state.js actions — nothing is faked.

import { createGame, scanPlanet, probePlanet, startSurface, updateSurface, takeOff, tryJump, advanceDay, stepFlight, totalSurveyed } from "./state.js";
import { terrainHeight, planetPosition } from "./world.js";
import { GATE_REQUIREMENTS, WIN_DATA } from "./config.js";

function syncPositions(st) {
  stepFlight(st, {}, 0);
}

// Teleport-drive the rover onto a sample and let the real collection
// check in updateSurface pick it up.
function driveToSample(st, sample) {
  const s = st.surface;
  s.rover.x = sample.x;
  s.rover.y = terrainHeight(s, sample.x) - 14;
  s.rover.vx = 0; s.rover.vy = 0; s.rover.grounded = true;
  updateSurface(st, {}, 0.016);
}

// Land on a world and gather the first `count` samples (all of them by
// default), staying down — the caller decides when to take off.
function landAndGather(st, planet, count) {
  scanPlanet(st, planet);
  if (!startSurface(st, planet)) return false;
  const s = st.surface;
  const n = count === undefined ? s.samples.length : count;
  for (let i = 0; i < n; i++) driveToSample(st, s.samples[i]);
  return true;
}

function surfaceSurvey(st, planet) {
  if (landAndGather(st, planet)) takeOff(st);
}

// Days 1-3 in Solace Reach: probe one world, fully work a second from its
// surface. The crystal world is deliberately left untouched — it stars in
// the surface screenshot.
function playOpening(st) {
  const sys = st.systems[0];
  const crystal = sys.planets.find((p) => p.type === "CRYSTAL");
  const others = sys.planets.filter((p) => p !== crystal);
  // Day 1 is paperwork: two quick orbital probes of the nearest worlds.
  scanPlanet(st, others[0]);
  probePlanet(st, others[0]);
  scanPlanet(st, others[1]);
  probePlanet(st, others[1]);
  advanceDay(st);
  surfaceSurvey(st, others[2]);
  advanceDay(st);
  return { crystal };
}

function topUpBySurface(st, planets, until) {
  for (const p of planets) {
    if (until()) break;
    if (!p.surveyed) { surfaceSurvey(st, p); advanceDay(st); }
  }
}

// The full lineage up to the star-map moment: opening, the crystal world
// worked end to end, Solace Reach topped up to its gate requirement, the
// jump, and a working start in Verdant Deep.
function playToStarMap(st) {
  const { crystal } = playOpening(st);
  advanceDay(st);
  surfaceSurvey(st, crystal);
  topUpBySurface(st, st.systems[0].planets, () => st.data >= GATE_REQUIREMENTS[0]);
  syncPositions(st);
  tryJump(st);
  syncPositions(st);   // Verdant Deep's worlds get their positions before anyone lands
  const sys2 = st.systems[1];
  let leg = 0;
  for (const p of sys2.planets) {
    if (totalSurveyed(st) >= 11 || st.data >= 138) break;
    if (p.surveyed) continue;
    // Mostly probes out here (cheap, quick), every third world worked
    // properly from its surface.
    if (leg % 3 === 2) surfaceSurvey(st, p);
    else { scanPlanet(st, p); probePlanet(st, p); }
    leg += 1;
    advanceDay(st);
  }
  // Park the Kestrel beside the last world worked, so the map's route
  // line starts somewhere sensible.
  const worked = sys2.planets.filter((p) => p.surveyed);
  if (worked.length) {
    const last = worked[worked.length - 1];
    st.ship.x = last.x + last.radius + 34;
    st.ship.y = last.y - 10;
  }
  syncPositions(st);
}

export function stageShot(name, seed) {
  const st = createGame(seed);
  st.titleSplash = false;
  syncPositions(st);

  if (name === "cover") {
    playOpening(st);
    st.mode = "flight";
    st.titleSplash = true;
    st.ship.x = 786; st.ship.y = 268; st.ship.vx = 26; st.ship.vy = -9;
    st.ship.angle = -0.35; st.ship.thrusting = true;
    // Let the system drift to the first moment where every world is clear
    // of the title panel, the log, the belt caption, the ship and the gate.
    const sys = st.systems[0];
    for (let t = 0; t <= 1800; t += 2) {
      const clear = sys.planets.every((p) => {
        const pos = planetPosition(p, t);
        // The belt caption is a wide, short strip of text — test the disc
        // against its rectangle, not its centre point.
        const hitsCaption = pos.x + p.radius > 389 && pos.x - p.radius < 583 && pos.y + p.radius > 130 && pos.y - p.radius < 164;
        return !(
          (pos.x - p.radius < 384 && pos.y - p.radius < 206) ||          // title panel
          pos.x + p.radius > 968 ||                                       // log panel
          pos.y - p.radius < 64 || pos.y + p.radius + 30 > 708 ||         // HUD / bottom strip
          hitsCaption ||
          Math.hypot(pos.x - st.ship.x, pos.y - st.ship.y) < 64 ||       // the Kestrel (halo + label)
          Math.hypot(pos.x - sys.gate.x, pos.y - sys.gate.y) < 58         // the gate
        );
      });
      if (clear) {
        st.time = t;
        for (const p of sys.planets) {
          const pos = planetPosition(p, t);
          p.x = pos.x; p.y = pos.y;
        }
        break;
      }
    }
    return st;
  }

  if (name === "surface") {
    const { crystal } = playOpening(st);
    advanceDay(st);
    landAndGather(st, crystal, 3);
    return st;   // mode is "surface", rover parked by the third sample
  }

  if (name === "map") {
    playToStarMap(st);
    st.mode = "map";
    return st;
  }

  if (name === "end") {
    playToStarMap(st);
    st.mode = "flight";
    topUpBySurface(st, st.systems[1].planets, () => st.data >= GATE_REQUIREMENTS[1]);
    syncPositions(st);
    tryJump(st);
    // Always work at least two Ember Waste worlds before the final gate,
    // even when the DATA line is already met.
    let worked = 0;
    for (const p of st.systems[2].planets) {
      if (worked >= 2 && st.data >= WIN_DATA) break;
      if (!p.surveyed) { surfaceSurvey(st, p); advanceDay(st); worked += 1; }
    }
    syncPositions(st);
    tryJump(st);
    return st;   // outcome "win", mode "end"
  }

  return st;
}
