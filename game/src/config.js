// STARLIGHT SURVEY — tuning, palette, planet-type table.
// One job: every number the rest of the game reads, in one place.

export const VIEW = { W: 1280, H: 720 };

// Palette: deep navy space, saturated planet colours, cream/amber HUD.
export const PALETTE = {
  spaceTop: '#0a1230',
  spaceBottom: '#04061a',
  starWhite: '#ffffff',
  cream: '#f6ead2',
  creamDim: '#d9c9a3',
  amber: '#ffb347',
  amberDeep: '#e07b1f',
  ink: '#1c2438',
  panel: 'rgba(246, 234, 210, 0.96)',
  panelEdge: '#8a6d3b',
  good: '#4ecb71',
  warn: '#ffb347',
  bad: '#ff5d4d',
  cyan: '#4dd8e6',
  logBg: '#0a1230',
  logEdge: '#3d5a80',
};

// Motion personality (LottieFiles principles): Energetic ship, Corporate UI.
// Signature easing: ease-out cubic for entrances, ease-in for exits.
// Duration palette: quick 120ms / standard 250ms / slow 500ms.
export const MOTION = {
  quick: 0.12,
  standard: 0.25,
  slow: 0.5,
  thrustRamp: 0.35, // seconds for thrust to ease from 0 to full (anticipation -> action)
  brakeSettle: 0.45, // seconds for the ship to settle after braking (follow-through)
  bannerIn: 0.28,
  logSlide: 0.22,
  cardStagger: 0.05,
};

// Ship + flight tuning. Fuel is generous at the start; the squeeze comes
// from routing and refuelling at gas / ice worlds, not from the first scan.
export const SHIP = {
  radius: 13,
  turnRate: 3.4, // rad / s
  thrustAccel: 165, // world units / s^2 at full thrust
  damping: 0.10, // gentle velocity decay per second (drift, not a car)
  brakeAccel: 300, // retro-thrusters kill velocity fast, then settle softly
  maxSpeed: 300,
  thrustFuel: 0.85, // fuel per second of thrust
  brakeFuel: 0.25,
  landFuel: 2, // fuel burned by a landing attempt
  startFuel: 100,
  startHull: 100,
  startProbes: 6,
  startData: 0,
  goalData: 100,
};

export const SURVEY = {
  scanRange: 105, // extra reach beyond a planet's radius to start a scan
  scanTime: 1.15, // seconds of holding E / SCAN to reveal the card
  probeDataFrac: 0.5, // probe yields half the planet's DATA
  gateRepairHull: 25, // +HULL at the jump gate
  gateRepairData: 10, // -DATA cost for the gate repair
  kitHull: 20, // REPAIR KIT found on some landings
  gasFuel: 26, // FUEL scooped at a gas giant / ice world landing
  relicBonusMin: 10, // extra DATA on a RUINED / ANOMALY landing
  relicBonusMax: 20,
  daySeconds: 20, // one survey day per 20 s of flight
};

// Asteroid belt: a band between two orbits. Crossing fast rattles the hull;
// crossing slow is safe.
export const BELT = { inner: 545, outer: 645, fastSpeed: 150, damage: 3, tick: 0.6 };

// Planet types: colour, size range, base DATA, danger 0-5, flavour.
export const PLANET_TYPES = {
  LAVA: { color: '#ff6b35', dark: '#a83208', size: [30, 40], data: [10, 14], danger: 4, blurb: 'Rivers of molten rock. Hot, loud, rich.' },
  OCEAN: { color: '#2f9df4', dark: '#0d4d8a', size: [34, 44], data: [10, 14], danger: 1, blurb: 'One endless sea under a kind sun.' },
  ICE: { color: '#bfe9ff', dark: '#5f9dbd', size: [30, 40], data: [8, 12], danger: 2, blurb: 'Frozen hydrogen seas. Scoop fuel here.' },
  JUNGLE: { color: '#3ddc5f', dark: '#146c2e', size: [36, 46], data: [12, 16], danger: 2, blurb: 'Canopy from pole to pole. Something sings.' },
  DESERT: { color: '#e8b64c', dark: '#9a6b1d', size: [32, 42], data: [8, 12], danger: 2, blurb: 'Dunes like a frozen ocean. Dry and patient.' },
  CRYSTAL: { color: '#c77dff', dark: '#6d28a8', size: [30, 40], data: [12, 16], danger: 3, blurb: 'Spires that hum in the dark. Sharp and bright.' },
  GAS: { color: '#f4a261', dark: '#a85b1e', size: [52, 64], data: [8, 12], danger: 3, blurb: 'A banded giant. Skim its clouds for fuel.' },
  RUINED: { color: '#9aa5b1', dark: '#4a5568', size: [30, 40], data: [14, 18], danger: 4, blurb: 'Dead cities under grey dust. Who built them?' },
  ANOMALY: { color: '#ff4d8d', dark: '#8a1042', size: [26, 34], data: [16, 22], danger: 5, blurb: 'It should not be here. The readings lie.' },
};

export const TYPE_ORDER = ['LAVA', 'OCEAN', 'ICE', 'JUNGLE', 'DESERT', 'CRYSTAL', 'GAS', 'RUINED', 'ANOMALY'];

export const PLANET_NAMES = [
  'VESPER', 'KESTREL', 'HALCYON', 'BRAVO', 'MERIDIAN', 'SOLENNE', 'TALLOW',
  'ORPHEUS', 'NADIR', 'CINDER', 'AURELIA', 'BALTHAZAR', 'CORVO', 'DAPHNE',
  'EMBER', 'FATHOM', 'GLINT', 'HAVEN', 'IONA', 'JUNIPER', 'KORVAC', 'LYRA',
];

export const GRADES = [
  [100, 'MASTER SURVEYOR'],
  [80, 'STAR CARTOGRAPHER'],
  [60, 'SEASONED SCOUT'],
  [40, 'ROOKIE SURVEYOR'],
  [0, 'DRIFTER'],
];

export function gradeFor(data) {
  for (const [min, name] of GRADES) if (data >= min) return name;
  return 'DRIFTER';
}
