// car.js — one car, player or AI: the same physics for everyone.
// Velocity is a vector, so a drifting car slides sideways while its nose
// points into the corner; grip bleeds the sideways part away.
import { CONFIG } from './config.js';

export function makeCar(driver, slot, pose) {
  return {
    slot,
    driver,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    drifting: false,
    driftTime: 0,
    driftScore: 0,
    bankedDrift: 0,
    justBanked: 0,
    lastSampleIndex: 0,
    progressPeak: 0,
    offTrack: false,
    onBoost: false,
    boostTimer: 0,
    boostCooldown: 0,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStart: 0,
    // Race progress, maintained by race.js.
    sampleIndex: 0,
    progress: 0,
    checkpoint: 0,
    lap: 1,
    position: slot + 1,
    wrongWay: false,
    lastProgress: 0,
    // Rendering helpers.
    smokeTimer: 0,
    skidLeft: 0,
    skidRight: 0,
  };
}

export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

export function stepCar(car, input, dt, ground) {
  const cfg = CONFIG;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let speed = forwardSpeed(car);

  // Ground first: it decides the drag and the speed cap below.
  car.offTrack = ground.dist > cfg.trackHalfWidth;

  // --- longitudinal forces ---
  let accel = 0;
  if (input.throttle > 0) accel += cfg.engineAccel * input.throttle;
  if (input.brake > 0) {
    if (speed > 20) accel -= cfg.brakeAccel * input.brake;
    else accel -= cfg.reverseAccel * input.brake;
  }
  if (car.boostTimer > 0) {
    accel += cfg.boostAccel;
    car.boostTimer -= dt;
  }
  const boosting = car.boostTimer > 0;
  const top = boosting ? cfg.boostMaxSpeed : cfg.maxSpeed;
  const topReverse = -cfg.maxReverseSpeed;
  // Drag grows with speed; grass drags much harder and caps the pace.
  const drag = car.offTrack ? cfg.grassDrag : cfg.drag;
  accel -= speed * drag * 0.12;

  car.vx += fx * accel * dt;
  car.vy += fy * accel * dt;

  // --- steering (less bite at high speed, more while drifting) ---
  const spd = Math.hypot(car.vx, car.vy);
  const steerAuthority = cfg.steerRate * (1 - cfg.steerAtSpeed * Math.min(1, spd / cfg.maxSpeed));
  const wantDrift = input.handbrake && spd > cfg.driftMinSpeed && Math.abs(input.steer) > 0.2;
  const steerGain = wantDrift ? steerAuthority * cfg.driftSteerBoost : steerAuthority;
  car.angle += input.steer * steerGain * dt * Math.sign(speed >= 0 ? 1 : -1) * Math.min(1, Math.abs(speed) / 60 + 0.25);
  car.steer = input.steer;

  // --- grip: split velocity into forward/lateral, bleed the lateral part.
  // Normal grip kills sideways slide fast; drifting keeps it alive.
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  const fwd = car.vx * nx + car.vy * ny;
  let lat = car.vx * -ny + car.vy * nx;
  const grip = wantDrift ? cfg.driftGripLoss * 8 : 8;
  lat *= Math.max(0, 1 - grip * dt);
  car.vx = nx * fwd + -ny * lat;
  car.vy = ny * fwd + nx * lat;

  // --- clamp top speed (and the grass cap, which bites harder) ---
  const nx2 = Math.cos(car.angle);
  const ny2 = Math.sin(car.angle);
  const fwd2 = forwardSpeed(car);
  if (fwd2 > top) {
    const excess = fwd2 - top;
    car.vx -= nx2 * excess * 0.9;
    car.vy -= ny2 * excess * 0.9;
  } else if (fwd2 < topReverse) {
    const excess = topReverse - fwd2;
    car.vx += nx2 * excess * 0.9;
    car.vy += ny2 * excess * 0.9;
  }
  if (car.offTrack) {
    const fwd3 = forwardSpeed(car);
    if (fwd3 > cfg.grassMaxSpeed) {
      const excess = fwd3 - cfg.grassMaxSpeed;
      car.vx -= nx2 * excess;
      car.vy -= ny2 * excess;
    }
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = forwardSpeed(car);

  // --- boost pads fire ---
  car.onBoost = false;
  if (ground.onBoostPad && car.boostCooldown <= 0 && car.speed > 60) {
    car.boostTimer = cfg.boostSeconds;
    car.boostCooldown = 4;
    car.onBoost = true;
  }
  if (car.boostCooldown > 0) car.boostCooldown -= dt;

  // --- drift scoring ---
  const lateralSpeed = Math.abs(lat);
  const wasDrifting = car.drifting;
  car.drifting = wantDrift && lateralSpeed > 60 && spd > cfg.driftMinSpeed;
  if (car.drifting) {
    car.driftTime += dt;
    car.driftScore += cfg.driftScorePerSecond * dt;
  } else if (wasDrifting && car.driftTime > 0.35) {
    // Drift ended: bank the points in whole chunks of driftPopupEvery.
    const banked = Math.floor(car.driftScore / cfg.driftPopupEvery) * cfg.driftPopupEvery;
    car.bankedDrift = (car.bankedDrift || 0) + banked;
    car.driftScore = 0;
    car.driftTime = 0;
    car.justBanked = banked;
  } else if (!car.drifting) {
    car.driftScore = 0;
    car.driftTime = 0;
  }
  car.smokeTimer -= dt;
  return car;
}
