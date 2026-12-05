// config.js — every tuning number and lookup table for STARLIGHT SURVEY.
// Nothing in here runs; it only declares. Other modules import what they need.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const PLAY_W = 972;            // flight/surface area; the log takes the rest
export const LOG_X = 980;
export const LOG_W = VIEW_W - LOG_X;

// The chain of systems, in the order the jump gates link them.
export const SYSTEM_DEFS = [
  { name: "SOLACE REACH",  sun: "#ffd76a", glow: "rgba(255,190,80,0.30)",  yieldMul: 1.0,  dangerMul: 1.0 },
  { name: "VERDANT DEEP",  sun: "#8ff2c0", glow: "rgba(90,230,170,0.26)",  yieldMul: 1.35, dangerMul: 1.2 },
  { name: "EMBER WASTE",   sun: "#ff9a5c", glow: "rgba(255,110,60,0.30)",  yieldMul: 1.8,  dangerMul: 1.45 },
];

// DATA banked needed to fire each system's gate. The last one is the win line.
export const GATE_REQUIREMENTS = [40, 90, 150];
export const WIN_DATA = GATE_REQUIREMENTS[GATE_REQUIREMENTS.length - 1];

export const START = { fuel: 100, hull: 100, probes: 5, data: 0 };
export const FUEL_MAX = 100;
export const HULL_MAX = 100;

export const SCOOP_FUEL = 18;         // one scoop per GAS / ICE world
export const REPAIR_HULL = 25;        // gate-side repair trade
export const REPAIR_COST = 10;        // ... paid in DATA
export const SURFACE_SAMPLES = 6;     // data nodes scattered on every surface

export const DAY_SECONDS = 18;        // flight seconds that make one survey day

// Planet types. colour pairs drive both the orbital portrait and the surface.
export const PLANET_TYPES = {
  LAVA:    { label: "LAVA WORLD",    base: "#7e2413", hi: "#ff7a33", lo: "#3d0f06", sky: "#2a0d08", ground: "#571d0e" },
  OCEAN:   { label: "OCEAN WORLD",   base: "#175d8f", hi: "#5cc8ff", lo: "#0a2c47", sky: "#0a2438", ground: "#0e3a5c" },
  ICE:     { label: "ICE WORLD",     base: "#bfe6f2", hi: "#ffffff", lo: "#5f96ad", sky: "#16283a", ground: "#7fb2c9" },
  JUNGLE:  { label: "JUNGLE WORLD",  base: "#1f7a3d", hi: "#69e58a", lo: "#0c3a1c", sky: "#0d2a16", ground: "#14512a" },
  DESERT:  { label: "DESERT WORLD",  base: "#c99a4a", hi: "#f4d488", lo: "#7a551f", sky: "#2e2110", ground: "#96682c" },
  CRYSTAL: { label: "CRYSTAL WORLD", base: "#5b2a86", hi: "#d88fff", lo: "#2a1247", sky: "#1d0f38", ground: "#3c1c63" },
  GAS:     { label: "GAS WORLD",     base: "#b07a3f", hi: "#ffd9a0", lo: "#6e451c", sky: "#2a1c0c", ground: "#7d5226" },
  RUINED:  { label: "RUINED WORLD",  base: "#6d6a63", hi: "#b8b2a4", lo: "#33312c", sky: "#1e1e24", ground: "#45423b" },
  ANOMALY: { label: "ANOMALY WORLD", base: "#27304f", hi: "#ff5cd0", lo: "#101527", sky: "#140f2e", ground: "#1d2542" },
};
export const TYPE_KEYS = Object.keys(PLANET_TYPES);

// What a surface sample actually turns out to be, per planet type. Six
// names per type — one for each node on a surface — so the discovery log
// can say what the rover found instead of repeating itself.
export const SAMPLE_FINDS = {
  LAVA:    ["MAGMA GLASS", "OBSIDIAN SHARD", "SULFUR BLOOM", "BASALT COLUMN", "VENT MINERAL CRUST", "EMBER COAL SEAM"],
  OCEAN:   ["TIDE-POOL SPECIMEN", "PLANKTON BLOOM", "SHELL BED CLUSTER", "KELP FROND", "PEARL NODULE", "BRINE SAMPLE"],
  ICE:     ["ICE CORE", "FROZEN ALGAE MAT", "GLACIAL BUBBLE SAMPLE", "PERMAFROST CUTTING", "BRINE POCKET", "SNOWPACK ISOTOPES"],
  JUNGLE:  ["FOSSIL BED", "SPORE SAMPLE", "CANOPY RESIN", "ORCHID SPECIMEN", "PEAT CORE", "AMBER NODULE"],
  DESERT:  ["DUNE GLASS", "FOSSIL BED", "METEOR FRAGMENT", "SALT CRUST", "OIL SHALE CUTTING", "PETRIFIED ROOT"],
  CRYSTAL: ["CRYSTAL SHARD CLUSTER", "PRISM FRAGMENT", "GEODE HEART", "LATTICE BLOOM", "QUARTZ VEIN", "REFRACTION CORE"],
  GAS:     ["GAS CONDENSATE", "AEROGEL PLUME", "STORM-CELL SAMPLE", "HYDROCARBON ICE", "PLASMA FILAMENT", "CLOUD DEW CRYSTAL"],
  RUINED:  ["RUIN FRAGMENT", "ETCHED TABLET", "DATA SLATE", "ALLOY SHARD", "RELIC CASING", "SIGNAL COIL"],
  ANOMALY: ["RIFT SHARD", "ECHO STONE", "PHASE CRYSTAL", "GRAVITY KNOT", "DARK GLASS", "SIGNAL GHOST"],
};

// Name fragments, combined per system so all 27 worlds have distinct names.
export const NAME_HEADS = ["HESPER", "FENR", "BRYN", "ESKAR", "CINDER", "IRID", "GLOAM", "DULM", "AQUAL", "VESV", "KORV", "THESEN", "TANAM", "ORPH", "MERID", "HALCY", "SOLEN", "VORP", "QUEL", "ANDR", "BELTH", "CYGN", "DORV", "ELAND", "FYR", "GALV", "HYDR"];
export const NAME_TAILS = ["ON", "ISA", "AR", "OVA", "ATH", "IS", "ARIS", "ERE", "UNE"];

export const KEYS_HINT = "← → STEER · ↑ THRUST · ↓ BRAKE · ENTER SCAN · M MAP";
