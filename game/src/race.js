// race.js — the race itself: countdown, laps, positions, timing, collisions.
// A lap only counts when every checkpoint was passed in order (progress is
// measured on the centerline, so cutting a corner never fakes a lap).
import { CONFIG, DRIVERS } from './config.js';
import { makeCar, stepCar, forwardSpeed } from './car.js';
import { makeAiState, aiInput } from './ai.js';

export function createRace(track, seed) {
  // Grid order: the player starts last (P6) so the first lap is a fight
  // forward. Driver i takes grid slot (last - i): the front row is slots 0-1.
  const cars = DRIVERS.map((d, i) => makeCar(d, i, track.gridSlots[CONFIG.racers - 1 - i]));
  const ais = DRIVERS.map((d) => makeAiState(d));
  // The grid sits just behind the start line, so lap-1 progress starts
  // negative: crossing the line (progress 0) begins the lap for real.
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    const near = track.nearest(car.x, car.y);
    car.sampleIndex = near.index;
    car.lastSampleIndex = near.index;
    car.progress = near.index > track.count / 2 ? near.index - track.count : near.index;
    car.lastProgress = car.progress;
    car.progressPeak = car.progress;
    car.nextCheckpoint = 1;
    car.position = CONFIG.racers - i;
  }
  return {
    track,
    cars,
    ais,
    state: 'title',
    countdown: 0,
    light: 0,
    raceTime: 0,
    winner: null,
    particles: [],
    popups: [],
    bestLap: 0,
    playerBestLap: 0,
    message: '',
    messageTimer: 0,
    seed,
  };
}

export function startCountdown(race) {
  race.state = 'countdown';
  race.countdown = CONFIG.countdownSeconds;
  race.light = 0;
  race.raceTime = 0;
}

export function togglePause(race) {
  if (race.state === 'racing') race.state = 'paused';
  else if (race.state === 'paused') race.state = 'racing';
}

function addPopup(race, x, y, text, color) {
  race.popups.push({ x, y, text, color: color || '#ffd23e', life: 1.4 });
}

function spawnSmoke(race, car) {
  if (car.smokeTimer > 0) return;
  car.smokeTimer = 0.05;
  const bx = car.x - Math.cos(car.angle) * 12;
  const by = car.y - Math.sin(car.angle) * 12;
  race.particles.push({
    x: bx,
    y: by,
    vx: -car.vx * 0.08,
    vy: -car.vy * 0.08,
    life: 0.7,
    maxLife: 0.7,
    size: 7,
    kind: 'smoke',
  });
}

function resolveCollisions(race) {
  const cars = race.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CONFIG.carRadius * 1.7;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Scrub a little speed off both, like a real rub.
        a.vx *= 0.985;
        a.vy *= 0.985;
        b.vx *= 0.985;
        b.vy *= 0.985;
      }
    }
  }
}

function onBoostPad(track, sampleIndex) {
  for (const pad of track.boostPads) {
    if (sampleIndex >= pad.from && sampleIndex <= pad.to) return true;
  }
  return false;
}

export function updateRace(race, dt, playerInput) {
  if (race.state === 'countdown') {
    race.countdown -= dt;
    race.light = Math.min(3, CONFIG.countdownSeconds - Math.ceil(race.countdown));
    if (race.countdown <= 0) {
      race.state = 'racing';
      race.light = 3;
      race.raceTime = 0;
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }
  if (race.state !== 'racing') return;
  race.raceTime += dt;

  const player = race.cars[0];
  const playerProgress = player.progress;

  for (let i = 0; i < race.cars.length; i++) {
    const car = race.cars[i];
    if (car.finished) continue;
    const input = i === 0 ? playerInput : aiInput(race.ais[i], car, race.track, race.raceTime, playerProgress);
    const near = race.track.nearest(car.x, car.y, car.sampleIndex);
    car.sampleIndex = near.index;
    const ground = { dist: near.dist, onBoostPad: onBoostPad(race.track, near.index) };
    stepCar(car, input, dt, ground);
    if (car.drifting && car.smokeTimer <= 0) spawnSmoke(race, car);
    if (car.drifting) {
      // Tyre marks: two short dark strokes at the rear wheels, fading slowly.
      const bx = car.x - Math.cos(car.angle) * 12;
      const by = car.y - Math.sin(car.angle) * 12;
      const px = Math.cos(car.angle + Math.PI / 2);
      const py = Math.sin(car.angle + Math.PI / 2);
      for (const side of [-7, 7]) {
        race.particles.push({
          x: bx + px * side,
          y: by + py * side,
          vx: 0,
          vy: 0,
          life: 2.5,
          maxLife: 2.5,
          size: 5,
          kind: 'skid',
          angle: car.angle,
        });
      }
    }
    if (car.offTrack && Math.abs(car.speed) > 120 && car.smokeTimer <= 0) {
      car.smokeTimer = 0.09;
      race.particles.push({
        x: car.x, y: car.y, vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: 6, kind: 'dust',
      });
    }
    // Unwrapped progress along the centerline (handles the start-line wrap).
    let delta = car.sampleIndex - car.lastSampleIndex;
    if (car.lastSampleIndex === undefined) delta = 0;
    if (delta > race.track.count / 2) delta -= race.track.count;
    if (delta < -race.track.count / 2) delta += race.track.count;
    car.lastSampleIndex = car.sampleIndex;
    const prevProgress = car.progress;
    car.progress += delta;
    // Wrong way: the car's best progress is falling behind it.
    if (car.progress > car.progressPeak) car.progressPeak = car.progress;
    car.wrongWay = car.progress < car.progressPeak - 30;

    // Checkpoints in order: nextCheckpoint k is crossed when the unwrapped
    // progress passes its sample position on the current lap. After the last
    // checkpoint the finish line itself (lapBase + count) completes the lap.
    const cpCount = race.track.checkpoints.length;
    const lapBase = (car.lap - 1) * race.track.count;
    const cpProgress =
      car.nextCheckpoint >= cpCount
        ? lapBase + race.track.count
        : lapBase + race.track.checkpoints[car.nextCheckpoint];
    if (prevProgress < cpProgress && car.progress >= cpProgress) {
      car.nextCheckpoint++;
      if (car.nextCheckpoint > cpCount) {
        // Full lap of checkpoints: the lap counts.
        const lapTime = race.raceTime - car.lapStart;
        car.lapTimes.push(lapTime);
        car.lapStart = race.raceTime;
        car.lap++;
        car.nextCheckpoint = 1;
        if (i === 0) {
          race.bestLap = race.bestLap === 0 ? lapTime : Math.min(race.bestLap, lapTime);
          addPopup(race, car.x, car.y - 40, `LAP ${car.lap - 1}  ${lapTime.toFixed(2)}s`, '#7dff9b');
          if (car.lap > CONFIG.laps) {
            car.finished = true;
            car.finishTime = race.raceTime;
            finishRace(race);
          }
        } else if (car.lap > CONFIG.laps) {
          car.finished = true;
          car.finishTime = race.raceTime;
        }
      }
    }
    // Drift banked points pop up for the player.
    if (i === 0 && car.justBanked) {
      addPopup(race, car.x, car.y - 40, `DRIFT +${car.justBanked}`, '#ffd23e');
      car.justBanked = 0;
    }
  }

  resolveCollisions(race);

  // Positions: finished cars first (by finish time), then by progress.
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  const prevPos = player.position;
  order.forEach((car, idx) => {
    car.position = idx + 1;
  });
  if (player.position < prevPos) {
    addPopup(race, player.x, player.y - 40, `P${player.position}  OVERTAKE +${CONFIG.overtakePoints}`, '#7dff9b');
    player.bankedDrift = (player.bankedDrift || 0) + CONFIG.overtakePoints;
  }

  // Particles + popups age.
  for (const p of race.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
  for (const p of race.popups) p.life -= dt;
  race.popups = race.popups.filter((p) => p.life > 0);
  if (race.messageTimer > 0) race.messageTimer -= dt;
}

function finishRace(race) {
  race.state = 'finished';
  const player = race.cars[0];
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  race.standings = order.map((car, idx) => ({
    position: idx + 1,
    name: car.driver.name,
    color: car.driver.color,
    time: car.finished ? car.finishTime : null,
    bestLap: car.lapTimes.length ? Math.min(...car.lapTimes) : null,
    laps: Math.min(car.lap, CONFIG.laps),
    score: scoreCar(car, idx + 1),
  }));
  race.winner = order[0];
  player.finalPosition = player.position;
}

export function scoreCar(car, position) {
  let score = CONFIG.positionPoints[position - 1] || 0;
  score += car.bankedDrift || 0;
  if (car.lapTimes.length) {
    const best = Math.min(...car.lapTimes);
    score += Math.max(0, Math.round((95 - best) * 4));
  }
  return score;
}

export function playerSpeedKmh(race) {
  return Math.abs(forwardSpeed(race.cars[0])) * CONFIG.speedKmh;
}
