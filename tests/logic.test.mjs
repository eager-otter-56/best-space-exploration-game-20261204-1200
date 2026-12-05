// logic.test.mjs — headless rules tests for STARLIGHT SURVEY.
// Run: node tests/logic.test.mjs   (exit code 0 = all pass)

import assert from "node:assert/strict";
import { generateChain, generateSurface, terrainHeight } from "../game/src/world.js";
import { createGame, scanPlanet, probePlanet, scoopPlanet, startSurface, updateSurface, takeOff, tryJump, stepFlight, advanceDay, totalSurveyed, systemData } from "../game/src/state.js";
import { stageShot } from "../game/src/shots.js";
import { TYPE_KEYS, GATE_REQUIREMENTS, WIN_DATA } from "../game/src/config.js";

const SEED = 20261206;
let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log("ok " + passed + " - " + name);
}

function driveRoverTo(st, x) {
  const s = st.surface;
  s.rover.x = x;
  s.rover.y = terrainHeight(s, x) - 14;
  s.rover.vx = 0; s.rover.vy = 0; s.rover.grounded = true; s.rover.invuln = 0;
  updateSurface(st, {}, 0.016);
}

check("chain generation is deterministic, one of each type per system, 27 unique names", () => {
  const a = generateChain(SEED);
  const b = generateChain(SEED);
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
  const names = new Set();
  for (const sys of a) {
    assert.equal(sys.planets.length, 9);
    assert.deepEqual(sys.planets.map((p) => p.type).sort(), TYPE_KEYS.slice().sort());
    for (const p of sys.planets) { names.add(p.name); assert.ok(p.yieldData > 0 && p.danger >= 0); }
  }
  assert.equal(names.size, 27);
});

check("later systems are richer and more dangerous on average", () => {
  const chain = generateChain(SEED);
  const avg = (sys, k) => sys.planets.reduce((n, p) => n + p[k], 0) / 9;
  assert.ok(avg(chain[2], "yieldData") > avg(chain[0], "yieldData"));
  assert.ok(avg(chain[2], "danger") > avg(chain[0], "danger"));
});

check("probe needs a scan first, then pays half the yield for one probe", () => {
  const st = createGame(SEED);
  const p = st.systems[0].planets[0];
  assert.equal(probePlanet(st, p), false);
  assert.equal(scanPlanet(st, p), true);
  assert.equal(scanPlanet(st, p), false); // already scanned
  const before = st.data;
  assert.equal(probePlanet(st, p), true);
  assert.equal(st.probes, 4);
  assert.equal(st.data, before + Math.ceil(p.yieldData / 2));
  assert.equal(p.surveyed, true);
  assert.equal(probePlanet(st, p), false); // already surveyed
});

check("scoop works once, only on GAS and ICE", () => {
  const st = createGame(SEED);
  const gas = st.systems[0].planets.find((p) => p.type === "GAS");
  const lava = st.systems[0].planets.find((p) => p.type === "LAVA");
  st.fuel = 50;
  assert.equal(scoopPlanet(st, lava), false);
  assert.equal(scoopPlanet(st, gas), true);
  assert.equal(st.fuel, 68);
  assert.equal(scoopPlanet(st, gas), false);
});

check("surface: samples pay out up to exactly the yield, take-off banks and surveys", () => {
  const st = createGame(SEED);
  const p = st.systems[0].planets.find((pl) => pl.type === "CRYSTAL");
  assert.equal(startSurface(st, p), false); // not scanned yet
  scanPlanet(st, p);
  assert.equal(startSurface(st, p), true);
  assert.equal(st.mode, "surface");
  const surf = generateSurface(p);
  assert.equal(surf.samples.reduce((n, s) => n + s.value, 0), p.yieldData);
  const before = st.data;
  for (const sample of st.surface.samples) driveRoverTo(st, sample.x);
  assert.equal(st.surface.collected, st.surface.samples.length);
  assert.equal(st.data, before + p.yieldData);
  assert.equal(takeOff(st), true);
  assert.equal(st.mode, "flight");
  assert.equal(p.surveyed, true);
  assert.equal(startSurface(st, p), false); // surveyed worlds are done
});

check("surface samples carry distinct find names, dealt per type", () => {
  for (const type of ["CRYSTAL", "ICE", "RUINED"]) {
    const st = createGame(SEED);
    const p = st.systems.flatMap((s) => s.planets).find((pl) => pl.type === type);
    const surf = generateSurface(p);
    assert.equal(surf.samples.length, 6);
    assert.equal(new Set(surf.samples.map((s) => s.find)).size, 6);
    for (const s of surf.samples) assert.ok(typeof s.find === "string" && s.find.length > 2);
  }
});

check("sample log lines vary in wording, name the find, and keep totals exact", () => {
  const st = createGame(SEED);
  const p = st.systems[0].planets.find((pl) => pl.type === "CRYSTAL");
  scanPlanet(st, p);
  startSurface(st, p);
  const logBefore = st.log.length;
  for (const sample of st.surface.samples.slice(0, 3)) driveRoverTo(st, sample.x);
  const lines = st.log.slice(logBefore).map((e) => e.text).filter((t) => t.includes("DATA NOW"));
  assert.equal(lines.length, 3);
  assert.equal(new Set(lines).size, 3); // no two pickups worded alike
  lines.forEach((t, i) => {
    assert.ok(t.includes(st.surface.samples[i].find), "line names the find: " + t);
    assert.ok(t.includes("SAMPLE") || t.includes("/6"), "line keeps the pickup count: " + t);
  });
  const total = Number(lines[2].match(/DATA NOW (\d+)/)[1]);
  assert.equal(total, st.data);
});

check("surface: a hazard costs the listed hull damage, once", () => {
  const st = createGame(SEED);
  const p = st.systems[0].planets[1];
  scanPlanet(st, p);
  startSurface(st, p);
  const hz = st.surface.hazards[0];
  const hullBefore = st.hull;
  driveRoverTo(st, hz.x);
  assert.equal(st.hull, hullBefore - st.surface.hazardDamage);
  driveRoverTo(st, hz.x + 300);
  driveRoverTo(st, hz.x);
  assert.equal(st.hull, hullBefore - st.surface.hazardDamage); // spent hazard stays spent
});

check("gate: locked below the requirement, jumps above it, final gate wins at 150", () => {
  const st = createGame(SEED);
  st.data = GATE_REQUIREMENTS[0] - 1;
  assert.deepEqual(tryJump(st), { ok: false, need: GATE_REQUIREMENTS[0] });
  assert.equal(st.systemIndex, 0);
  st.data = GATE_REQUIREMENTS[0];
  assert.equal(tryJump(st).ok, true);
  assert.equal(st.systemIndex, 1);
  st.data = GATE_REQUIREMENTS[1];
  assert.equal(tryJump(st).ok, true);
  assert.equal(st.systemIndex, 2);
  st.data = WIN_DATA - 1;
  assert.equal(tryJump(st).ok, false);
  st.data = WIN_DATA;
  assert.equal(tryJump(st).ok, true);
  assert.equal(st.outcome, "win");
  assert.equal(st.mode, "end");
});

check("ship is lost when the sun eats the last of the hull", () => {
  const st = createGame(SEED);
  st.mode = "flight";
  st.hull = 5;
  st.ship.x = 486; st.ship.y = 392; st.ship.vx = 0; st.ship.vy = 0;
  stepFlight(st, {}, 1);
  assert.equal(st.outcome, "lost");
  assert.equal(st.mode, "end");
});

check("stranded when the tanks are dry with no scoop in reach", () => {
  const st = createGame(SEED);
  st.mode = "flight";
  for (const sys of st.systems) for (const p of sys.planets) if (p.type === "GAS" || p.type === "ICE") p.scooped = true;
  st.fuel = 0;
  st.ship.x = 300; st.ship.y = 200; st.ship.vx = 0; st.ship.vy = 0;
  stepFlight(st, {}, 0.1);
  assert.equal(st.outcome, "stranded");
});

check("log days never go backwards across a mixed action sequence", () => {
  const st = createGame(SEED);
  const sys = st.systems[0];
  scanPlanet(st, sys.planets[0]);
  advanceDay(st);
  probePlanet(st, sys.planets[0]);
  advanceDay(st); advanceDay(st);
  scanPlanet(st, sys.planets[1]);
  const days = st.log.map((e) => e.day);
  for (let i = 1; i < days.length; i++) assert.ok(days[i] >= days[i - 1]);
  assert.equal(st.log[0].day, 1);
});

check("staged shots: one lineage, consistent systems, numbers that only grow", () => {
  const cover = stageShot("cover", SEED);
  const surface = stageShot("surface", SEED);
  const map = stageShot("map", SEED);
  const end = stageShot("end", SEED);

  const namesOf = (st) => st.systems.map((s) => s.planets.map((p) => p.name + ":" + p.type).join(",")).join("|");
  assert.equal(namesOf(cover), namesOf(surface));
  assert.equal(namesOf(cover), namesOf(map));
  assert.equal(namesOf(cover), namesOf(end));

  assert.equal(cover.mode, "flight");
  assert.equal(cover.titleSplash, true);
  assert.ok(cover.data > 0 && cover.data < GATE_REQUIREMENTS[0] + 30);
  assert.equal(cover.day, 3);

  assert.equal(surface.mode, "surface");
  assert.equal(surface.surface.planet.type, "CRYSTAL");
  assert.equal(surface.surface.collected, 3);
  assert.ok(surface.data > cover.data);

  assert.equal(map.mode, "map");
  assert.equal(map.systemIndex, 1);
  assert.ok(totalSurveyed(map) >= 10, "map shot surveyed " + totalSurveyed(map));
  assert.ok(map.data < WIN_DATA, "map shot should still be short of the win line, at " + map.data);
  assert.ok(map.data >= GATE_REQUIREMENTS[0]);

  assert.equal(end.mode, "end");
  assert.equal(end.outcome, "win");
  assert.ok(end.data >= WIN_DATA);
  assert.ok(systemData(end, 0) > 0 && systemData(end, 2) > 0);
  assert.ok(cover.data <= surface.data && surface.data <= map.data && map.data <= end.data);
});

console.log("\n" + passed + "/" + passed + " logic tests passed");
