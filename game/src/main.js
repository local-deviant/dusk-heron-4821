// main.js — wires everything together: fixed-step loop, state machine,
// keyboard shortcuts, button clicks, engine sound, and the frozen ?shot=
// modes the screenshots are taken from.
import { CONFIG } from './config.js';
import { buildTrack } from './track.js';
import { createRace, updateRace, startCountdown, togglePause, playerSpeedKmh } from './race.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, getButtons } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CONFIG.viewWidth;
canvas.height = CONFIG.viewHeight;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 20261202);

const track = buildTrack(seed);
let race = createRace(track, seed);
const input = createInput();
input.attach(window);
const audio = createAudio();
const renderer = createRenderer(canvas);

let bestLap = 0;
let lastLight = -1;
let shotDone = false;

function newRace() {
  race = createRace(track, seed);
  window.__race = race;
}

function startRace() {
  audio.ensure();
  startCountdown(race);
  lastLight = -1;
}

function restart() {
  newRace();
  startRace();
}

function handlePressed(pressed) {
  if (pressed.has('Enter')) {
    if (race.state === 'title') startRace();
    else if (race.state === 'finished') restart();
  }
  if (pressed.has('KeyP')) {
    if (race.state === 'racing' || race.state === 'paused') togglePause(race);
  }
  if (pressed.has('KeyR')) {
    if (race.state !== 'title') restart();
  }
  if (pressed.has('KeyM')) {
    audio.ensure();
    audio.setMuted(!audio.isMuted());
  }
  if (pressed.has('Space') || pressed.has('Enter')) audio.ensure();
}

function handleClick() {
  const click = input.takeClick();
  if (!click) return;
  const rect = canvas.getBoundingClientRect();
  const x = ((click.x - rect.left) / rect.width) * CONFIG.viewWidth;
  const y = ((click.y - rect.top) / rect.height) * CONFIG.viewHeight;
  for (const b of getButtons()) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      if (b.id === 'start') startRace();
      else if (b.id === 'restart') restart();
    }
  }
}

// ---- shot mode: build the frozen scene once, render it, then stop. ----
if (shot) {
  applyShot(race, shot);
  if (race.state === 'finished' && race.standings) {
    const player = race.cars[0];
    if (player.lapTimes.length) bestLap = Math.min(...player.lapTimes);
  }
  renderer.snapTo(race);
  for (let i = 0; i < 5; i++) renderer.render(race, bestLap);
  document.title = `shot:${shot}`;
  shotDone = true;
}

// ---- live mode: fixed-step 60 Hz, render every animation frame. ----
const STEP = 1 / 60;
let acc = 0;
let last = performance.now();

function frame(now) {
  if (shotDone) return;
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  handlePressed(input.takePressed());
  handleClick();
  while (acc >= STEP) {
    acc -= STEP;
    if (race.state === 'countdown') {
      const prevLight = race.light;
      updateRace(race, STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false });
      if (race.light !== prevLight && race.light <= 3) {
        audio.ensure();
        audio.beep(race.light >= 3);
      }
    } else if (race.state === 'racing') {
      updateRace(race, STEP, input.driveInput());
      const player = race.cars[0];
      audio.updateEngine(Math.min(1, Math.abs(player.speed) / CONFIG.maxSpeed), player.drifting, true);
      if (player.onBoost) audio.boost();
      if (race.state === 'finished') {
        if (player.lapTimes.length) {
          const best = Math.min(...player.lapTimes);
          if (!bestLap || best < bestLap) bestLap = best;
        }
        audio.fanfare();
      }
    } else if (race.state === 'title') {
      // Idle camera drift on the title screen: the world stays alive behind it.
      race.raceTime += STEP;
    }
  }
  renderer.render(race, bestLap);
  lastLight = race.light;
}

if (!shotDone) requestAnimationFrame(frame);

// Exposed for the headless play-test: drive the game from the outside.
window.__race = race;
window.__restart = restart;
