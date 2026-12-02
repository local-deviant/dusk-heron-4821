// shots.js — frozen, deterministic setups for the four screenshots.
// ?shot=start  grid + first countdown light
// ?shot=race   mid-pack battle on the esses, HUD full
// ?shot=drift  player sliding through the hairpin, smoke + DRIFT popup
// ?shot=finish results screen after a full race
// Every shot is built only from the seeded race + the autopilot, so the same
// shot renders byte-identical every time it is taken.
import { CONFIG } from './config.js';
import { updateRace, startCountdown, scoreCar } from './race.js';
import { aiInput } from './ai.js';

const STEP = 1 / 60;

function autopilotStep(race, dt) {
  const player = race.cars[0];
  const input = aiInput(race.ais[0], player, race.track, race.raceTime, player.progress);
  updateRace(race, dt, input);
}

function simulate(race, seconds, stopWhen) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    autopilotStep(race, STEP);
    if (stopWhen && stopWhen(race)) return true;
    if (race.state === 'finished') return true;
  }
  return false;
}

export function applyShot(race, shot) {
  if (shot === 'start') {
    startCountdown(race);
    race.countdown = CONFIG.countdownSeconds - 1;
    race.light = 1;
    return;
  }
  startCountdown(race);
  race.countdown = 0.01;
  updateRace(race, 0.02, { throttle: 0, brake: 0, steer: 0, handbrake: false });

  if (shot === 'race') {
    simulate(race, 26, (r) => r.cars[0].progress > r.track.count * 0.55);
    return;
  }
  if (shot === 'drift') {
    // Drive to the hairpin (the tightest bend, ~40% round the lap), then
    // hold the handbrake through it so the car slides with smoke.
    simulate(race, 40, (r) => r.cars[0].sampleIndex > 560 && r.cars[0].sampleIndex < 640);
    const player = race.cars[0];
    for (let i = 0; i < 30; i++) {
      updateRace(race, STEP, { throttle: 0.8, brake: 0, steer: -1, handbrake: true });
    }
    race.popups.push({
      x: player.x,
      y: player.y - 46,
      text: `DRIFT +${Math.max(60, player.bankedDrift || 120)}`,
      color: '#ffd23e',
      life: 1.4,
    });
    return;
  }
  if (shot === 'finish') {
    simulate(race, 400, (r) => r.state === 'finished');
    if (race.state !== 'finished') {
      // Autopilot did not finish in the cap: force the results screen with
      // the standings as they stand, so the shot still renders.
      race.state = 'finished';
      const order = [...race.cars].sort((a, b) => b.progress - a.progress);
      race.standings = order.map((car, idx) => ({
        position: idx + 1,
        name: car.driver.name,
        color: car.driver.color,
        time: car.lapTimes.length ? race.raceTime : null,
        bestLap: car.lapTimes.length ? Math.min(...car.lapTimes) : null,
        laps: Math.min(car.lap, CONFIG.laps),
        score: scoreCar(car, idx + 1),
      }));
    }
    return;
  }
}
