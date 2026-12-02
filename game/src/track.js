// track.js — the Comet Ring: a closed Catmull-Rom loop, densely sampled so the
// game can ask "where on the track is this car?" every frame.
// A car's progress is its nearest sample index; laps are counted in race.js
// from checkpoints laid along the samples, so cutting a corner can never
// fake a lap.
import { CONFIG } from './config.js';
import { mulberry32, randInt } from './random.js';

// One Catmull-Rom segment between p1 and p2, with p0/p3 as neighbours.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(seed = 20261202) {
  const pts = CONFIG.trackPoints;
  const n = pts.length;
  const per = Math.floor(CONFIG.centerlineSamples / n);
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      raw.push(catmullRom(p0, p1, p2, p3, j / per));
    }
  }
  // Tangents + cumulative distance. Build a fresh array: reading the raw
  // points while writing objects into the same array would corrupt the
  // last sample (its neighbour is already an object, not a point).
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    samples.push({ x: a[0], y: a[1], angle: Math.atan2(dy, dx), dist: total });
    total += len;
  }
  const count = samples.length;
  const lapLength = total;

  // Checkpoints: one every checkpointEvery samples, always including sample 0.
  const checkpoints = [];
  for (let i = 0; i < count; i += CONFIG.checkpointEvery) checkpoints.push(i);

  // Boost pads: two stretches of road, one on the main straight just past the
  // start line, one on the back straight. Stored as sample ranges.
  const boostPads = [
    { from: 60, to: 110, label: 'BOOST' },
    { from: Math.floor(count * 0.52), to: Math.floor(count * 0.52) + 50, label: 'BOOST' },
  ];

  // Decor: seeded, placed off the road, never inside the track corridor.
  const rng = mulberry32(seed);
  const decor = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  const margin = 130;
  const bounds = { minX: minX - margin, minY: minY - margin, maxX: maxX + margin, maxY: maxY + margin };
  for (let i = 0; i < count; i += 18) {
    const s = samples[i];
    const side = rng() < 0.5 ? -1 : 1;
    const off = 95 + rng() * 190;
    const nx = Math.cos(s.angle + Math.PI / 2) * side * off;
    const ny = Math.sin(s.angle + Math.PI / 2) * side * off;
    const x = s.x + nx;
    const y = s.y + ny;
    if (x < bounds.minX + 20 || x > bounds.maxX - 20 || y < bounds.minY + 20 || y > bounds.maxY - 20) continue;
    const roll = rng();
    if (roll < 0.55) decor.push({ kind: 'tree', x, y, r: 9 + rng() * 9 });
    else if (roll < 0.8) decor.push({ kind: 'bush', x, y, r: 5 + rng() * 5 });
    else decor.push({ kind: 'flower', x, y, r: 3 + rng() * 2, hue: randInt(rng, 0, 5) });
  }
  // Grandstands beside the straights + tyre stacks guarding the hairpin,
  // placed from the track itself so they survive any rescale of the ring.
  function offsetPoint(sampleIndex, lateral) {
    const s = samples[sampleIndex];
    return {
      x: s.x + Math.cos(s.angle + Math.PI / 2) * lateral,
      y: s.y + Math.sin(s.angle + Math.PI / 2) * lateral,
      angle: s.angle,
    };
  }
  const gsA = offsetPoint(220, 165);
  decor.push({ kind: 'grandstand', x: gsA.x, y: gsA.y, w: 220, h: 46, angle: gsA.angle });
  const gsB = offsetPoint(760, -165);
  decor.push({ kind: 'grandstand', x: gsB.x, y: gsB.y, w: 180, h: 40, angle: gsB.angle });
  const hairpin = offsetPoint(560, 95);
  for (let k = 0; k < 5; k++) {
    decor.push({ kind: 'tyres', x: hairpin.x + k * 26, y: hairpin.y + (k % 2) * 24, r: 11 });
  }

  // Start pose: sample 0, facing along the track. Grid slots sit behind the
  // line in two columns, 34 units apart along the track, 24 across.
  const start = samples[0];
  const gridSlots = [];
  for (let slot = 0; slot < CONFIG.racers; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -1 : 1;
    const back = samples[(count - 26 - row * 34 + count) % count];
    const lx = Math.cos(back.angle + Math.PI / 2) * col * 22;
    const ly = Math.sin(back.angle + Math.PI / 2) * col * 22;
    gridSlots.push({ x: back.x + lx, y: back.y + ly, angle: back.angle });
  }

  // Nearest sample to (x, y). Cars move continuously, so search a window
  // around the last known index first; fall back to a full scan.
  function nearest(x, y, hint = -1) {
    let best = -1;
    let bestD = Infinity;
    const consider = (i) => {
      const s = samples[i];
      const dx = s.x - x;
      const dy = s.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    };
    if (hint >= 0) {
      const W = 60;
      for (let k = -W; k <= W; k++) consider((hint + k + count) % count);
      if (bestD < 200 * 200) {
        const s = samples[best];
        return { index: best, dist: Math.sqrt(bestD), lateral: lateralOf(s, x, y) };
      }
    }
    for (let i = 0; i < count; i++) consider(i);
    const s = samples[best];
    return { index: best, dist: Math.sqrt(bestD), lateral: lateralOf(s, x, y) };
  }

  function lateralOf(s, x, y) {
    // Signed distance from the centerline: positive = left of travel.
    const dx = x - s.x;
    const dy = y - s.y;
    return dx * -Math.sin(s.angle) + dy * Math.cos(s.angle);
  }

  function sampleAt(index) {
    return samples[((index % count) + count) % count];
  }

  return {
    samples,
    count,
    lapLength,
    checkpoints,
    boostPads,
    decor,
    bounds,
    start,
    gridSlots,
    nearest,
    sampleAt,
    lateralOf,
  };
}
