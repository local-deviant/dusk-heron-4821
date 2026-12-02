// config.js — every tunable number of COMET RING GRAND PRIX in one place.
// Physics are in world units (1 unit = 1 px at zoom 1) and seconds.
// Speeds are px/s; the HUD converts to km/h with SPEED_KMH.
export const CONFIG = {
  // ---- race ----
  laps: 3,
  racers: 6,
  countdownSeconds: 3,
  // ---- track ----
  // Control points of the Comet Ring centerline. The ring spans about
  // 2300x1060 world units, so a lap takes ~17 seconds at race pace and the
  // three-lap race runs about a minute.
  trackPoints: [
    [-385, 845], [175, 965], [735, 945], [1295, 885], [1695, 685],
    [1815, 325], [1575, 45], [1135, -95], [735, 5], [455, 225],
    [175, 85], [-185, -35], [-425, 165], [-485, 505],
  ],
  trackHalfWidth: 46,
  grassSlowRadius: 66,
  centerlineSamples: 1400,
  checkpointEvery: 100,
  // ---- car physics ----
  carLength: 30,
  carWidth: 16,
  carRadius: 15,
  engineAccel: 340,
  brakeAccel: 520,
  reverseAccel: 220,
  maxSpeed: 560,
  maxReverseSpeed: 140,
  drag: 0.55,
  grassDrag: 2.4,
  grassMaxSpeed: 190,
  steerRate: 2.9,
  steerAtSpeed: 0.55,
  driftSteerBoost: 1.55,
  driftMinSpeed: 300,
  driftGripLoss: 0.35,
  driftScorePerSecond: 140,
  boostAccel: 620,
  boostMaxSpeed: 720,
  boostSeconds: 1.6,
  // ---- scoring ----
  overtakePoints: 25,
  driftPopupEvery: 60,
  lapBonus: 200,
  positionPoints: [1000, 700, 500, 350, 250, 150],
  bestLapBonus: 150,
  // ---- AI ----
  aiLookaheadBase: 90,
  aiLookaheadPerSpeed: 0.35,
  aiRubberBand: 0.09,
  // ---- presentation ----
  viewWidth: 1280,
  viewHeight: 800,
  cameraZoom: 1.0,
  speedKmh: 0.55,
};

// One driver per grid slot: name, colour, silhouette accent, skill.
// Skill 1.0 is the reference pace; higher is faster into corners.
export const DRIVERS = [
  { name: 'VERMILION COMET', short: 'YOU', color: '#e8392e', dark: '#8f130c', skill: 1.0, player: true },
  { name: 'AZURE BOLT', short: 'AZR', color: '#2e7de8', dark: '#0d3f8f', skill: 1.02, player: false },
  { name: 'GOLDEN WASP', short: 'WSP', color: '#f2b705', dark: '#8f6a00', skill: 0.99, player: false },
  { name: 'EMERALD VIPER', short: 'VIP', color: '#1fae5f', dark: '#0a5c30', skill: 0.97, player: false },
  { name: 'VIOLET PHANTOM', short: 'PHN', color: '#8b46e8', dark: '#451584', skill: 1.0, player: false },
  { name: 'IVORY GHOST', short: 'GST', color: '#e8e6df', dark: '#7d7a70', skill: 0.95, player: false },
];

export const PALETTE = {
  grass: '#2e7d32',
  grassDark: '#276b2b',
  grassLight: '#318536',
  asphalt: '#33363b',
  asphaltEdge: '#22242a',
  curbRed: '#d43a2f',
  curbWhite: '#f2ede4',
  lineWhite: '#e8e6df',
  lineYellow: '#f2c200',
  sand: '#c9b078',
  grandstand: '#5b4a8a',
  tree: '#1d5c26',
  treeTop: '#2f8f3a',
  water: '#2f6fb2',
  hudBg: 'rgba(8, 12, 20, 0.72)',
  hudText: '#f5f2e8',
  hudAccent: '#ffd23e',
  boostPad: '#19c2ff',
};
