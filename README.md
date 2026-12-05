# Starlight Survey — a nine-world space exploration game

[![Competition](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/eager-otter-56/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/eager-otter-56/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

An original space exploration game for the make.fun bounty
[Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

**Nine worlds. One tank of fuel. Log everything.**

Pilot the survey ship **SV Kestrel** — a real inertia ship: it drifts,
ramps up its thrust, and needs its retro-brakes to stop. One seeded star
system holds nine worlds (lava, ocean, ice, jungle, desert, crystal, a gas
giant, a ruined world and an anomaly), each with its own procedurally
painted surface, traits, data yield and danger rating. Fly into a world's
orbit ring, slow down and **scan** it (scanning is free), then make the
call: **probe** it for the safe half of its data, or **land** for all of
it — hazards, repair kits and all. Scoop fuel from gas giants and ice
worlds, cross the asteroid belt *slowly*, patch your hull at the jump
gate, and bring **100 DATA** home. Every scan, landing, scoop and mishap
lands in the discovery log, and every ending — triumph, stranded or lost —
closes with the catalog of what you found.

## How to play

Open `game/index.html` from any static file server in desktop Chrome
(`node serve.ts` serves it on http://localhost:8080). No install, no network.

- **W / ↑** thrust · **S / ↓** brake · **A/D / ←/→** steer · **P** pause
- **Click** the map to set a nav target (distance + fuel estimate shown)
- **Hold E** in a planet's ring, slow, to scan
- **1** probe · **2** land · **3** scoop fuel · **R** patch hull at the gate
- Bank **100 DATA** and fly into the jump gate to win. Empty tanks leave
  you **stranded**; a broken hull leaves you **lost**.

## Hand in

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library. Node 22, standard
library only.

## License

MIT
