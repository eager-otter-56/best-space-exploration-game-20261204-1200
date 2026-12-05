// config.js — tuning constants, the playfield layout and the planet-type table
// for STARLIGHT SURVEY. Everything the other modules need to agree on lives
// here: canvas size, panel geometry, ship physics, resource tuning and the
// nine world types with their colours, yields and flavour lines.

export const VIEW = {
  width: 1280,
  height: 720,
  // The star map occupies the left of the screen; the log panel owns the right.
  mapX: 16,
  mapY: 72,
  mapW: 920,
  mapH: 584,
  logX: 952,
  logW: 312,
  hudY: 8,
  hudH: 52,
  stripY: 664,
  stripH: 48,
};

// The system is centred in the map panel. The outermost orbit plus the
// largest planet, its state ring and its name label all fit inside the map
// panel with margin — the staged shots rely on this guarantee.
export const SYSTEM = {
  cx: 476,
  cy: 364,
  sunRadius: 30,
  orbitRadii: [52, 72, 92, 112, 132, 152, 172, 192, 212],
  beltInner: 137,
  beltOuter: 157,
  gateX: 884,
  gateY: 596,
  gateRadius: 20,
};

export const SHIP = {
  thrustAccel: 150,      // px/s^2 at full thrust
  thrustRampTime: 0.35,  // seconds for thrust to ease in
  rotateSpeed: 3.1,      // rad/s
  damping: 0.10,         // gentle exponential drift damping per second
  brakeDamping: 3.4,     // strong ease-out damping while BRAKE is held
  maxSpeedForScan: 55,   // px/s — you must be nearly parked to scan
  orbitReach: 48,        // px beyond a planet's disc that counts as "in orbit"
};

export const RULES = {
  startFuel: 100,
  startHull: 100,
  startProbes: 6,
  dataGoal: 100,
  thrustFuelPerSec: 1.7,
  brakeFuelPerSec: 0.7,
  landFuelCost: 4,
  scanSeconds: 1.2,
  secondsPerDay: 12,
  repairDataCost: 10,
  repairHullGain: 25,
  repairKitHullGain: 20,
  beltSafeSpeed: 90,
  beltDamagePerSec: 4,
};

export const COLORS = {
  space: '#070d24',
  spaceDeep: '#04081a',
  nebulaA: 'rgba(64, 44, 140, 0.20)',
  nebulaB: 'rgba(16, 92, 110, 0.16)',
  star: '#f4f7ff',
  panel: 'rgba(10, 18, 42, 0.92)',
  panelEdge: '#3d5a99',
  panelSoft: 'rgba(16, 28, 58, 0.88)',
  ink: '#eef3ff',
  inkDim: '#9db1d8',
  inkFaint: '#63779f',
  amber: '#ffb454',
  cyan: '#59d7ff',
  green: '#6dffa8',
  red: '#ff6d6d',
  fuel: '#ffc857',
  hull: '#6dffa8',
  probes: '#59d7ff',
  data: '#ff9df5',
  sunCore: '#fff3b0',
  sunGlow: 'rgba(255, 190, 64, 0.35)',
  gate: '#7dfcd4',
};

// One entry per world type. `base`/`shade`/`glow` drive the procedural
// surface painter in render.js; yield and danger ranges feed world.js.
export const PLANET_TYPES = {
  LAVA: {
    label: 'LAVA', base: '#8f2d1d', shade: '#5c170c', glow: '#ff7a3c',
    yieldMin: 12, yieldMax: 18, dangerMin: 4, dangerMax: 5,
    flavour: 'A cracked crust over a restless mantle.',
  },
  OCEAN: {
    label: 'OCEAN', base: '#1d6fb8', shade: '#0f4476', glow: '#7ecbff',
    yieldMin: 12, yieldMax: 19, dangerMin: 1, dangerMax: 2,
    flavour: 'One endless sea, breathing under twin moons.',
  },
  ICE: {
    label: 'ICE', base: '#bfe6f2', shade: '#7fb2cc', glow: '#e8fbff',
    yieldMin: 11, yieldMax: 16, dangerMin: 2, dangerMax: 3, scoopFuel: 25,
    flavour: 'Hydrogen ice fields, silent and bright.',
  },
  JUNGLE: {
    label: 'JUNGLE', base: '#2e8f4e', shade: '#17542c', glow: '#a5ff8a',
    yieldMin: 14, yieldMax: 21, dangerMin: 2, dangerMax: 4,
    flavour: 'Canopy seas that hum with unseen life.',
  },
  DESERT: {
    label: 'DESERT', base: '#d9a75a', shade: '#9c6f31', glow: '#ffe1a0',
    yieldMin: 10, yieldMax: 15, dangerMin: 1, dangerMax: 3,
    flavour: 'Dune oceans under a white, patient sun.',
  },
  CRYSTAL: {
    label: 'CRYSTAL', base: '#8a6fe8', shade: '#553a9e', glow: '#d3b8ff',
    yieldMin: 16, yieldMax: 23, dangerMin: 3, dangerMax: 4,
    flavour: 'Spire forests that ring like struck glass.',
  },
  GAS: {
    label: 'GAS GIANT', base: '#c97e4e', shade: '#8a4f27', glow: '#ffd9a8',
    yieldMin: 9, yieldMax: 14, dangerMin: 2, dangerMax: 3, scoopFuel: 35,
    flavour: 'Banded storms wider than whole worlds.',
  },
  RUINED: {
    label: 'RUINED', base: '#8d8d96', shade: '#55555e', glow: '#cfd2dd',
    yieldMin: 18, yieldMax: 26, dangerMin: 3, dangerMax: 5,
    flavour: 'Craters and dead cities, older than charts.',
  },
  ANOMALY: {
    label: 'ANOMALY', base: '#3fe0c5', shade: '#14705f', glow: '#b8fff2',
    yieldMin: 22, yieldMax: 30, dangerMin: 4, dangerMax: 5,
    flavour: 'It orbits slightly before it should.',
  },
};

export const TYPE_ORDER = [
  'LAVA', 'OCEAN', 'ICE', 'JUNGLE', 'DESERT', 'CRYSTAL', 'GAS', 'RUINED', 'ANOMALY',
];

export const NAME_PARTS = {
  first: ['VES', 'KOR', 'SOL', 'MERI', 'ORPHE', 'HALCY', 'TAN', 'ZE', 'AQU', 'CRY', 'NOV', 'THES'],
  second: ['PER', 'VAC', 'ENNE', 'IDIAN', 'EUS', 'ON', 'TAR', 'PHIR', 'AMAR', 'STAL', 'ARA', 'ION'],
};

export const GRADES = [
  { min: 9, name: 'MASTER SURVEYOR' },
  { min: 7, name: 'CHARTMAKER' },
  { min: 5, name: 'PATHFINDER' },
  { min: 3, name: 'WANDERER' },
  { min: 0, name: 'DRIFTER' },
];
