[![make.fun competition](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/eager-otter-56/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/eager-otter-56/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)

# STARLIGHT SURVEY

A deep-field survey game in three star systems. Pilot the survey ship **SV Kestrel** with real inertia through the chained systems **Solace Reach → Verdant Deep → Ember Waste** — 27 worlds in all, nine of every kind: lava, ocean, ice, jungle, desert, crystal, gas, ruined and anomaly. Scan a world for free, then choose: **PROBE** it safely from orbit for half its data, or **LAND** and drive a rover across its surface yourself, hunting the six glowing data samples buried in terrain that bites back. Scoop fuel from gas and ice worlds, trade data for hull repairs at the jump gates, and mind the gates' price of admission — 40 DATA to leave Solace Reach, 90 to leave Verdant Deep, and **150 DATA banked to clear the final gate and win**. Every flight, landing and sample goes into the discovery log; the star map charts the whole chain and your route through it.

## How to play

Serve the game folder with any static server — `node serve.ts` from this repository does it — and open it in a desktop browser. It plays entirely offline from its own files.

| Key | Action |
| --- | --- |
| ← / → or A / D | Steer the ship · drive the rover |
| ↑ or W | Thrust · hop (on the surface) |
| ↓ or S | Brake |
| ENTER | Begin · scan the world you are beside · take off is T |
| P | Probe the scanned world (safe, half data, −1 probe) |
| L | Land and explore the surface |
| F | Scoop fuel at a GAS or ICE world |
| R | Repair at the jump gate (+25 HULL for −10 DATA) |
| M | Star map — the three-system chain and your route |
| T | Take off from a surface (unfound samples are lost) |
| ESC | Close the scan card / star map |

The scan card's buttons can also be clicked. Watch the four readouts — **FUEL / HULL / PROBES / DATA** — and the log on the right: everything the survey does is written there, day by day.

## Layout

- `main.ts` — the hand-in program: stages `game/` + `screenshots/` and writes `dossier.json`
- `game/` — the playable game, plain static files, no build step
- `game/src/` — one job per file: `config` (tuning), `random` (seeded RNG), `world` (system + surface generation), `state` (rules and actions), `render` (all drawing), `input`, `sound`, `shots` (the staged screenshots), `main` (boot and loop)
- `screenshots/` — four real renders of one continuous playthrough
- `tests/` — headless logic tests (`node tests/logic.test.mjs`)
