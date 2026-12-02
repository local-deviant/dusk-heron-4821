// ai.js — rival drivers. Each one chases a point on the racing line ahead of
// it, brakes for the corner it can see coming, and runs a touch faster when
// behind the player and a touch slower when far ahead, so the field stays
// close for a whole race instead of spreading out.
import { CONFIG } from './config.js';

export function makeAiState(driver) {
  return {
    driver,
    // Small per-driver wobble so no two rivals drive the identical line.
    lineOffset: (driver.skill - 1) * 260,
    wobble: 0,
    wobblePhase: driver.short.charCodeAt(0) * 1.7,
  };
}

// Curvature ahead: how sharply the track bends over the next stretch.
// Returns 0 on a straight, up to ~1 in the hairpin.
function curvatureAhead(track, index, ahead) {
  const a0 = track.sampleAt(index).angle;
  const a1 = track.sampleAt(index + ahead).angle;
  let d = a1 - a0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.min(1, Math.abs(d) / 1.1);
}

export function aiInput(ai, car, track, raceTime, playerProgress) {
  const cfg = CONFIG;
  const spd = Math.hypot(car.vx, car.vy);
  const look = cfg.aiLookaheadBase + spd * cfg.aiLookaheadPerSpeed;
  const ahead = Math.max(6, Math.round(look / (track.lapLength / track.count)));

  // Off the road: forget the racing line, aim at the nearest point of it
  // and lift, so the car rejoins instead of ploughing across the grass.
  if (car.offTrack) {
    const near = track.sampleAt(car.sampleIndex);
    const want = Math.atan2(near.y - car.y, near.x - car.x);
    let steer = angleDelta(car.angle, want) / 0.6;
    steer = Math.max(-1, Math.min(1, steer));
    return {
      throttle: spd < cfg.grassMaxSpeed * 0.8 ? 0.6 : 0,
      brake: spd > cfg.grassMaxSpeed ? 0.4 : 0,
      steer,
      handbrake: false,
    };
  }

  const target = track.sampleAt(car.sampleIndex + ahead);

  // Aim slightly inside the corner: offset toward the inside of the bend.
  const bend = curvatureAhead(track, car.sampleIndex, ahead);
  const inside = bend > 0.25 ? Math.sign(angleDelta(track.sampleAt(car.sampleIndex).angle, track.sampleAt(car.sampleIndex + ahead).angle)) : 0;
  const wobble = Math.sin(raceTime * 0.7 + ai.wobblePhase) * 6;
  const off = ai.lineOffset + inside * -14 * bend + wobble;
  const tx = target.x + Math.cos(target.angle + Math.PI / 2) * off;
  const ty = target.y + Math.sin(target.angle + Math.PI / 2) * off;

  const want = Math.atan2(ty - car.y, tx - car.x);
  let steer = angleDelta(car.angle, want) / 0.6;
  steer = Math.max(-1, Math.min(1, steer));

  // Target speed: full pace on straights, slower the sharper the corner.
  // Read the corner early (further ahead) so the car brakes before it,
  // not in it. Skill scales the corner speed; rubber-band keeps the pack
  // together.
  const corner = curvatureAhead(track, car.sampleIndex, Math.round(ahead * 2.2));
  let targetSpeed = cfg.maxSpeed * (1 - 0.7 * corner) * (0.9 + ai.driver.skill * 0.1);
  const gap = playerProgress - car.progress;
  if (gap > 300) targetSpeed *= 1 + cfg.aiRubberBand; // behind: push
  else if (gap < -600) targetSpeed *= 1 - cfg.aiRubberBand * 0.7; // far ahead: ease off

  const input = { throttle: 0, brake: 0, steer, handbrake: false };
  if (spd < targetSpeed) input.throttle = 1;
  else if (spd > targetSpeed + 40) input.brake = 0.7;
  else input.throttle = 0.35;
  // Hairpin: lift and trail-brake instead of ploughing on.
  if (corner > 0.75 && spd > 300) input.brake = Math.max(input.brake, 0.5);
  return input;
}

export function angleDelta(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
