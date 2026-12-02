// tests/logic.mjs — Node tests for the race rules (no browser needed).
// Run: node tests/logic.mjs   (from the entry root)
// Covers: track shape + determinism, grid start, checkpoint/lap integrity
// (cutting the course never counts a lap), grass slowdown, drift scoring,
// boost pads, collisions, AI finishing laps, and the no-Math.random rule.
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../game/src/config.js';
import { buildTrack } from '../game/src/track.js';
import { makeCar, stepCar, forwardSpeed } from '../game/src/car.js';
import { aiInput } from '../game/src/ai.js';
import { createRace, updateRace, startCountdown } from '../game/src/race.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const STEP = 1 / 60;

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass++;
    console.log(`PASS  ${name}`);
  } else {
    fail++;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
function near(a, b, eps = 1e-9) {
  return Math.abs(a - b) <= eps;
}

// Drive every car with its AI (player included) for `seconds` of sim time.
function simulate(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const player = race.cars[0];
    const input = aiInput(race.ais[0], player, race.track, race.raceTime, player.progress);
    updateRace(race, STEP, input);
    if (race.state === 'finished') break;
  }
}

// ---------- 1. track ----------
const t1 = buildTrack(20261202);
const t2 = buildTrack(20261202);
check('track: 1400 centerline samples', t1.count === CONFIG.centerlineSamples, `got ${t1.count}`);
check('track: lap length positive', t1.lapLength > 2500, `got ${t1.lapLength.toFixed(0)}`);
check('track: 14 checkpoints', t1.checkpoints.length === 14, `got ${t1.checkpoints.length}`);
check('track: deterministic (same seed, same samples)', t1.samples.every((s, i) => near(s.x, t2.samples[i].x) && near(s.y, t2.samples[i].y)));
check('track: start line is sample 0', t1.start.x === t1.samples[0].x && t1.start.y === t1.samples[0].y);
check('track: 6 grid slots', t1.gridSlots.length === 6);
check('track: 2 boost pads', t1.boostPads.length === 2);
check('track: nearest() finds the line', t1.nearest(t1.samples[500].x, t1.samples[500].y, 500).index === 500);

// ---------- 2. race setup ----------
const race = createRace(t1, 20261202);
check('race: starts on title', race.state === 'title');
check('race: player starts P6 on the grid', race.cars[0].position === 6);
check('race: grid sits behind the line (progress < 0)', race.cars.every((c) => c.progress < 0), race.cars.map((c) => c.progress.toFixed(0)).join(','));
check('race: first checkpoint is #1', race.cars.every((c) => c.nextCheckpoint === 1));

// ---------- 3. cutting the course never counts a lap ----------
const cut = createRace(t1, 20261202);
startCountdown(cut);
cut.countdown = 0.01;
updateRace(cut, 0.02, { throttle: 0, brake: 0, steer: 0, handbrake: false });
// Teleport the player to just before the finish line with no checkpoints done.
const p = cut.cars[0];
p.progress = t1.count - 10;
p.lastProgress = p.progress;
p.sampleIndex = t1.count - 10;
p.lastSampleIndex = t1.count - 10;
p.x = t1.samples[t1.count - 10].x;
p.y = t1.samples[t1.count - 10].y;
p.vx = Math.cos(t1.samples[t1.count - 10].angle) * 300;
p.vy = Math.sin(t1.samples[t1.count - 10].angle) * 300;
updateRace(cut, STEP, { throttle: 1, brake: 0, steer: 0, handbrake: false });
check('anti-cut: crossing the line with no checkpoints does not count a lap', p.lap === 1 && p.nextCheckpoint === 1, `lap=${p.lap} cp=${p.nextCheckpoint}`);

// ---------- 4. grass slows the car ----------
// Step the physics directly with a forced ground reading, so the test
// measures the ground rule itself, not the steering.
function speedAfter(seconds, groundDist) {
  const tr = buildTrack(20261202);
  const car = makeCar(
    { name: 'TEST', short: 'T', color: '#fff', dark: '#000', skill: 1, player: true },
    0,
    { x: 0, y: 0, angle: 0 },
  );
  car.vx = 400;
  car.vy = 0;
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    stepCar(car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, STEP, { dist: groundDist, onBoostPad: false });
  }
  return forwardSpeed(car);
}
const onRoad = speedAfter(2, 0);
const onGrass = speedAfter(2, 110);
check('grass: much slower than asphalt after 2s full throttle', onGrass < onRoad * 0.6, `road=${onRoad.toFixed(0)} grass=${onGrass.toFixed(0)}`);

// ---------- 5. drift banks points ----------
{
  const tr = buildTrack(20261202);
  const r = createRace(tr, 20261202);
  const car = r.cars[0];
  const s = tr.samples[300];
  car.x = s.x;
  car.y = s.y;
  car.angle = s.angle;
  car.vx = Math.cos(s.angle) * 420;
  car.vy = Math.sin(s.angle) * 420;
  car.sampleIndex = 300;
  car.lastSampleIndex = 300;
  for (let i = 0; i < 90; i++) {
    const near = tr.nearest(car.x, car.y, car.sampleIndex);
    car.sampleIndex = near.index;
    stepCar(car, { throttle: 0.6, brake: 0, steer: -1, handbrake: true }, STEP, { dist: near.dist, onBoostPad: false });
  }
  const wasDrifting = car.drifting || car.driftScore > 0 || car.driftTime > 0;
  // Release the handbrake so the drift banks.
  for (let i = 0; i < 30; i++) {
    const near = tr.nearest(car.x, car.y, car.sampleIndex);
    car.sampleIndex = near.index;
    stepCar(car, { throttle: 0.5, brake: 0, steer: 0, handbrake: false }, STEP, { dist: near.dist, onBoostPad: false });
  }
  check('drift: sliding banks points', (car.bankedDrift || 0) > 0, `wasDrifting=${wasDrifting} banked=${car.bankedDrift || 0}`);
}

// ---------- 6. boost pad fires ----------
{
  const tr = buildTrack(20261202);
  const r = createRace(tr, 20261202);
  const car = r.cars[0];
  const pad = tr.boostPads[0];
  const s = tr.samples[pad.from + 2];
  car.x = s.x;
  car.y = s.y;
  car.angle = s.angle;
  car.vx = Math.cos(s.angle) * 200;
  car.vy = Math.sin(s.angle) * 200;
  car.sampleIndex = pad.from + 2;
  car.lastSampleIndex = pad.from + 2;
  stepCar(car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, STEP, { dist: 0, onBoostPad: true });
  check('boost: pad triggers a boost', car.boostTimer > 0 && car.onBoost, `timer=${car.boostTimer.toFixed(2)}`);
}

// ---------- 7. collisions separate cars ----------
{
  const tr = buildTrack(20261202);
  const r = createRace(tr, 20261202);
  startCountdown(r);
  r.countdown = 0.01;
  updateRace(r, 0.02, { throttle: 0, brake: 0, steer: 0, handbrake: false });
  const a = r.cars[0];
  const b = r.cars[1];
  b.x = a.x + 5;
  b.y = a.y;
  const before = Math.hypot(b.x - a.x, b.y - a.y);
  updateRace(r, STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false });
  const after = Math.hypot(b.x - a.x, b.y - a.y);
  check('collision: overlapping cars are pushed apart', after > before, `before=${before.toFixed(1)} after=${after.toFixed(1)}`);
}

// ---------- 8. AI finishes laps, deterministically ----------
{
  const r1 = createRace(buildTrack(20261202), 20261202);
  startCountdown(r1);
  r1.countdown = 0.01;
  updateRace(r1, 0.02, { throttle: 0, brake: 0, steer: 0, handbrake: false });
  simulate(r1, 120);
  const laps1 = r1.cars.map((c) => c.lap);
  check('AI: every car completes at least one lap in 120s', r1.cars.every((c) => c.lap >= 2), `laps=${laps1.join(',')}`);
  check('AI: leader is well into lap 2+', Math.max(...laps1) >= 2);
  const r2 = createRace(buildTrack(20261202), 20261202);
  startCountdown(r2);
  r2.countdown = 0.01;
  updateRace(r2, 0.02, { throttle: 0, brake: 0, steer: 0, handbrake: false });
  simulate(r2, 120);
  check(
    'determinism: same seed, same progress after 120s',
    r1.cars.every((c, i) => near(c.progress, r2.cars[i].progress, 0.001)),
    r1.cars.map((c, i) => `${c.progress.toFixed(1)} vs ${r2.cars[i].progress.toFixed(1)}`).join(' '),
  );
  // Field stays close: leader to last gap under 1.5 laps.
  const progs = r1.cars.map((c) => c.progress);
  const gap = Math.max(...progs) - Math.min(...progs);
  check('AI: field stays close (gap < 1.5 laps)', gap < t1.count * 1.5, `gap=${gap.toFixed(0)} samples`);
}

// ---------- 9. no Math.random / Date.now in game sources ----------
{
  const srcDir = join(ROOT, 'game', 'src');
  const bad = [];
  for (const f of readdirSync(srcDir)) {
    const text = readFileSync(join(srcDir, f), 'utf8');
    if (/Math\.random|Date\.now/.test(text)) bad.push(f);
  }
  const html = readFileSync(join(ROOT, 'game', 'index.html'), 'utf8');
  check('hygiene: no Math.random / Date.now in game/src', bad.length === 0, bad.join(','));
  // A data: URI passes the gate wherever it stands (the favicon's SVG
  // namespace is inside one), so strip data: URIs before checking.
  const netRe = /https?:\/\/|fetch\(|WebSocket|localStorage|eval\(|new Function/;
  const stripData = (s) => s.replace(/data:[^"]*/g, '');
  const netBad = readdirSync(srcDir).some((f) => netRe.test(stripData(readFileSync(join(srcDir, f), 'utf8'))));
  check('hygiene: no network/fetch/localStorage/eval in game', !netRe.test(stripData(html)) && !netBad);
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
