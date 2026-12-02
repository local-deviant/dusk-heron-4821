// render.js — everything the eye sees: track, cars, particles, HUD, minimap,
// title / countdown / results screens. All drawing is canvas 2D; the HUD is
// drawn in screen space so it never covers the road awkwardly.
import { CONFIG, PALETTE } from './config.js';
import { playerSpeedKmh } from './race.js';

const W = CONFIG.viewWidth;
const H = CONFIG.viewHeight;

let buttons = [];
export function getButtons() {
  return buttons;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudBg;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
}

function text(ctx, s, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const cam = { x: 0, y: 0, zoom: CONFIG.cameraZoom };

  function follow(race, dt) {
    const p = race.cars[0];
    const look = 60;
    const tx = p.x + Math.cos(p.angle) * look;
    const ty = p.y + Math.sin(p.angle) * look;
    const k = 1 - Math.pow(0.001, dt);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  // Jump the camera onto the player at once: frozen ?shot= scenes must be
  // framed on the car, not mid-lerp from the title screen.
  function snapTo(race) {
    const p = race.cars[0];
    cam.x = p.x + Math.cos(p.angle) * 60;
    cam.y = p.y + Math.sin(p.angle) * 60;
  }

  function drawTrack(race) {
    const track = race.track;
    const b = track.bounds;
    // Grass.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(b.minX - 200, b.minY - 200, b.maxX - b.minX + 400, b.maxY - b.minY + 400);
    // Mow stripes for texture.
    ctx.fillStyle = PALETTE.grassLight;
    for (let y = b.minY; y < b.maxY; y += 120) {
      ctx.fillRect(b.minX - 200, y, b.maxX - b.minX + 400, 60);
    }
    // Decor under the road.
    for (const d of track.decor) {
      if (d.kind === 'tree') {
        ctx.fillStyle = PALETTE.tree;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.treeTop;
        ctx.beginPath();
        ctx.arc(d.x - d.r * 0.25, d.y - d.r * 0.25, d.r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'bush') {
        ctx.fillStyle = PALETTE.grassDark;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'flower') {
        const hues = ['#ff6b9d', '#ffd23e', '#ffffff', '#c77dff', '#ff9f43', '#7dff9b'];
        ctx.fillStyle = hues[d.hue % hues.length];
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'grandstand') {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.angle);
        ctx.fillStyle = PALETTE.grandstand;
        rr(ctx, -d.w / 2, -d.h / 2, d.w, d.h, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        for (let i = -2; i <= 2; i++) ctx.fillRect(i * (d.w / 5) - 4, -d.h / 2 + 4, 8, d.h - 8);
        ctx.restore();
      } else if (d.kind === 'tyres') {
        ctx.fillStyle = '#1c1c1e';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3a3a3e';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Asphalt: one wide stroke along the centerline.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= track.count; i++) {
      const s = track.samples[i % track.count];
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = CONFIG.trackHalfWidth * 2 + 10;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = CONFIG.trackHalfWidth * 2;
    ctx.stroke();
    // Curbs: alternating red/white dashes on both edges.
    const edge = CONFIG.trackHalfWidth;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < track.count; i += 46) {
        const s = track.samples[i];
        const s2 = track.samples[(i + 23) % track.count];
        const nx = Math.cos(s.angle + Math.PI / 2) * side;
        const ny = Math.sin(s.angle + Math.PI / 2) * side;
        ctx.beginPath();
        ctx.moveTo(s.x + nx * edge, s.y + ny * edge);
        ctx.lineTo(s2.x + nx * edge, s2.y + ny * edge);
        ctx.strokeStyle = (i / 46) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
        ctx.lineWidth = 7;
        ctx.stroke();
      }
    }
    // Centre dashed line.
    ctx.beginPath();
    for (let i = 0; i <= track.count; i++) {
      const s = track.samples[i % track.count];
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = 'rgba(232,230,223,0.5)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Boost pads.
    for (const pad of track.boostPads) {
      for (let i = pad.from; i < pad.to; i += 8) {
        const s = track.samples[i];
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.fillStyle = 'rgba(25,194,255,0.55)';
        ctx.fillRect(-4, -edge + 4, 8, edge * 2 - 8);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('»', 0, 5);
        ctx.restore();
      }
    }
    // Start/finish: checkered line across the road at sample 0.
    const s0 = track.samples[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(s0.angle);
    const sq = 9;
    for (let r = -5; r < 5; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
        ctx.fillRect(c * sq - sq, r * sq, sq, sq);
      }
    }
    ctx.restore();
    // Gantry posts at the line.
    ctx.fillStyle = '#22242a';
    ctx.fillRect(s0.x - 4, s0.y - edge - 26, 8, 22);
    ctx.fillRect(s0.x - 4, s0.y + edge + 4, 8, 22);
  }

  function drawSkidsAndParticles(race) {
    for (const p of race.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(210,210,205,${0.45 * a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(201,176,120,${0.5 * a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - a * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'skid') {
        ctx.strokeStyle = `rgba(20,20,22,${0.55 * a})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(p.angle) * 9, p.y - Math.sin(p.angle) * 9);
        ctx.lineTo(p.x + Math.cos(p.angle) * 9, p.y + Math.sin(p.angle) * 9);
        ctx.stroke();
      }
    }
  }

  function drawCar(car) {
    const L = CONFIG.carLength;
    const Wd = CONFIG.carWidth;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 4, L * 0.62, Wd * 0.62, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Body: silhouette differs by driver accent stripe.
    ctx.fillStyle = car.driver.dark;
    rr(ctx, -L / 2 - 1, -Wd / 2 - 1, L + 2, Wd + 2, 5);
    ctx.fill();
    ctx.fillStyle = car.driver.color;
    rr(ctx, -L / 2, -Wd / 2, L, Wd, 5);
    ctx.fill();
    // Nose + windshield + roof.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(L / 2 - 7, -Wd / 2 + 3, 4, Wd - 6);
    ctx.fillStyle = 'rgba(10,14,24,0.85)';
    rr(ctx, -2, -Wd / 2 + 3, 9, Wd - 6, 2);
    ctx.fill();
    ctx.fillStyle = car.driver.dark;
    ctx.fillRect(-L / 2 + 3, -Wd / 2 + 2, 5, Wd - 4);
    // Wheels.
    ctx.fillStyle = '#111';
    ctx.fillRect(-L / 2 + 2, -Wd / 2 - 2, 7, 4);
    ctx.fillRect(-L / 2 + 2, Wd / 2 - 2, 7, 4);
    ctx.fillRect(L / 2 - 9, -Wd / 2 - 2, 7, 4);
    ctx.fillRect(L / 2 - 9, Wd / 2 - 2, 7, 4);
    ctx.restore();
    // Tag above the car.
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = car.slot === 0 ? '#ffffff' : 'rgba(255,255,255,0.85)';
    ctx.fillText(`P${car.position}`, car.x, car.y - Wd - 8);
    if (car.slot === 0) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(car.x, car.y, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawPopups(race) {
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const p of race.popups) {
      const a = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.fillText(p.text, p.x, p.y - (1.4 - p.life) * 30);
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(race, x, y, w, h) {
    const track = race.track;
    const b = track.bounds;
    const sx = w / (b.maxX - b.minX);
    const sy = h / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x + (w - (b.maxX - b.minX) * s) / 2;
    const oy = y + (h - (b.maxY - b.minY) * s) / 2;
    panel(ctx, x - 6, y - 6, w + 12, h + 12);
    ctx.beginPath();
    for (let i = 0; i <= track.count; i += 8) {
      const sm = track.samples[i % track.count];
      const px = ox + (sm.x - b.minX) * s;
      const py = oy + (sm.y - b.minY) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = '#9aa0aa';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Finish tick.
    const s0 = track.samples[0];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + (s0.x - b.minX) * s - 3, oy + (s0.y - b.minY) * s - 3, 6, 6);
    for (const car of race.cars) {
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(ox + (car.x - b.minX) * s, oy + (car.y - b.minY) * s, car.slot === 0 ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawHud(race) {
    const player = race.cars[0];
    const kmh = Math.round(playerSpeedKmh(race));
    // Position.
    panel(ctx, 16, 14, 132, 74);
    text(ctx, `P${player.position}/6`, 30, 62, 'bold 44px system-ui, sans-serif', PALETTE.hudText);
    text(ctx, player.driver.name, 30, 80, 'bold 11px system-ui, sans-serif', PALETTE.hudAccent);
    // Lap + time, top centre.
    panel(ctx, W / 2 - 130, 14, 260, 74);
    text(ctx, `LAP ${Math.min(player.lap, CONFIG.laps)}/${CONFIG.laps}`, W / 2, 52, 'bold 34px system-ui, sans-serif', PALETTE.hudText, 'center');
    text(ctx, fmtTime(race.raceTime), W / 2, 78, 'bold 16px system-ui, sans-serif', PALETTE.hudAccent, 'center');
    // Minimap, top right.
    drawMinimap(race, W - 232, 20, 200, 118);
    text(ctx, 'COMET RING', W - 132, 160, 'bold 12px system-ui, sans-serif', PALETTE.hudText, 'center');
    // Speed, bottom right.
    panel(ctx, W - 196, H - 108, 180, 92);
    text(ctx, `${kmh}`, W - 106, H - 38, 'bold 52px system-ui, sans-serif', PALETTE.hudText, 'center');
    text(ctx, 'km/h', W - 106, H - 18, 'bold 13px system-ui, sans-serif', PALETTE.hudAccent, 'center');
    // Boost bar under the speed.
    const boostFrac = player.boostTimer > 0 ? 1 : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(W - 186, H - 116, 160, 6);
    if (player.boostTimer > 0 || player.onBoost) {
      ctx.fillStyle = PALETTE.boostPad;
      ctx.fillRect(W - 186, H - 116, 160, 6);
    }
    // Lap times, bottom left.
    panel(ctx, 16, H - 108, 240, 92);
    const lastLap = player.lapTimes.length ? player.lapTimes[player.lapTimes.length - 1] : null;
    text(ctx, `LAST  ${fmtTime(lastLap)}`, 30, H - 72, 'bold 15px system-ui, sans-serif', PALETTE.hudText);
    text(ctx, `BEST  ${fmtTime(race.bestLap || null)}`, 30, H - 46, 'bold 15px system-ui, sans-serif', PALETTE.hudText);
    text(ctx, `DRIFT  +${player.bankedDrift || 0}`, 30, H - 22, 'bold 15px system-ui, sans-serif', PALETTE.hudAccent);
    // Drift indicator while sliding.
    if (player.drifting) {
      text(ctx, 'DRIFT!', W / 2, H - 130, 'bold 30px system-ui, sans-serif', PALETTE.hudAccent, 'center');
    }
    // Wrong way.
    if (player.wrongWay) {
      text(ctx, '⚠ WRONG WAY — TURN AROUND', W / 2, 130, 'bold 26px system-ui, sans-serif', '#ff5b4d', 'center');
    }
    if (race.state === 'paused') {
      ctx.fillStyle = 'rgba(8,12,20,0.55)';
      ctx.fillRect(0, 0, W, H);
      text(ctx, 'PAUSED', W / 2, H / 2 - 10, 'bold 64px system-ui, sans-serif', PALETTE.hudText, 'center');
      text(ctx, 'P to resume · R to restart', W / 2, H / 2 + 34, 'bold 18px system-ui, sans-serif', PALETTE.hudAccent, 'center');
    }
  }

  function drawCountdown(race) {
    const cx = W / 2;
    const cy = 210;
    ctx.fillStyle = 'rgba(8,12,20,0.8)';
    rr(ctx, cx - 150, cy - 44, 300, 88, 12);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const lit = race.light > i;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(cx - 96 + i * 96, cy, 30, 0, Math.PI * 2);
      ctx.fill();
    }
    if (race.light >= 3) {
      text(ctx, 'GO!', cx, cy + 130, 'bold 72px system-ui, sans-serif', '#7dff9b', 'center');
    }
  }

  function drawTitle(race, bestLap) {
    buttons = [];
    ctx.fillStyle = 'rgba(8,12,20,0.62)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'COMET RING', W / 2, 190, 'bold 92px system-ui, sans-serif', PALETTE.hudText, 'center');
    text(ctx, 'GRAND PRIX', W / 2, 250, 'bold 44px system-ui, sans-serif', PALETTE.hudAccent, 'center');
    text(ctx, 'Six cars. Three laps. One comet-shaped circuit. Beat the pack.', W / 2, 300, 'bold 19px system-ui, sans-serif', '#cfd3da', 'center');
    // Roster.
    let y = 350;
    text(ctx, 'THE GRID', W / 2, y, 'bold 15px system-ui, sans-serif', PALETTE.hudAccent, 'center');
    y += 30;
    for (const d of race.cars.map((c) => c.driver)) {
      ctx.fillStyle = d.color;
      ctx.fillRect(W / 2 - 190, y - 14, 16, 16);
      text(ctx, `${d.name}${d.player ? '  (YOU)' : ''}`, W / 2 - 164, y, 'bold 16px system-ui, sans-serif', PALETTE.hudText);
      y += 26;
    }
    text(ctx, 'WASD / Arrows — drive · SPACE — drift · P — pause · M — mute · R — restart', W / 2, 600, 'bold 16px system-ui, sans-serif', '#cfd3da', 'center');
    if (bestLap) text(ctx, `Session best lap: ${fmtTime(bestLap)}`, W / 2, 630, 'bold 16px system-ui, sans-serif', PALETTE.hudAccent, 'center');
    // Start button.
    const bw = 320;
    const bh = 58;
    const bx = W / 2 - bw / 2;
    const by = 660;
    ctx.fillStyle = PALETTE.hudAccent;
    rr(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    text(ctx, 'START RACE  (Enter)', W / 2, by + 38, 'bold 22px system-ui, sans-serif', '#111111', 'center');
    buttons.push({ id: 'start', x: bx, y: by, w: bw, h: bh });
  }

  function drawResults(race) {
    buttons = [];
    const player = race.cars[0];
    ctx.fillStyle = 'rgba(8,12,20,0.72)';
    ctx.fillRect(0, 0, W, H);
    const title = player.position === 1 ? 'YOU WIN!' : `FINISHED  P${player.position}`;
    text(ctx, title, W / 2, 120, 'bold 64px system-ui, sans-serif', player.position === 1 ? PALETTE.hudAccent : PALETTE.hudText, 'center');
    text(ctx, `Comet Ring · 3 laps · ${fmtTime(race.raceTime)}`, W / 2, 160, 'bold 18px system-ui, sans-serif', '#cfd3da', 'center');
    // Standings table.
    let y = 220;
    text(ctx, 'POS', W / 2 - 300, y, 'bold 15px system-ui, sans-serif', PALETTE.hudAccent);
    text(ctx, 'DRIVER', W / 2 - 240, y, 'bold 15px system-ui, sans-serif', PALETTE.hudAccent);
    text(ctx, 'BEST LAP', W / 2 + 60, y, 'bold 15px system-ui, sans-serif', PALETTE.hudAccent);
    text(ctx, 'SCORE', W / 2 + 210, y, 'bold 15px system-ui, sans-serif', PALETTE.hudAccent);
    y += 34;
    for (const row of race.standings) {
      ctx.fillStyle = row.color;
      ctx.fillRect(W / 2 - 300, y - 15, 16, 16);
      text(ctx, `P${row.position}`, W / 2 - 272, y, 'bold 17px system-ui, sans-serif', PALETTE.hudText);
      text(ctx, row.name, W / 2 - 240, y, 'bold 17px system-ui, sans-serif', row.position === player.position ? PALETTE.hudAccent : PALETTE.hudText);
      text(ctx, fmtTime(row.bestLap), W / 2 + 60, y, 'bold 17px system-ui, sans-serif', PALETTE.hudText);
      text(ctx, `${row.score}`, W / 2 + 210, y, 'bold 17px system-ui, sans-serif', PALETTE.hudText);
      y += 32;
    }
    y += 16;
    const score = race.standings.find((r) => r.position === player.position)?.score ?? 0;
    text(ctx, `YOUR SCORE  ${score}`, W / 2, y, 'bold 24px system-ui, sans-serif', PALETTE.hudAccent, 'center');
    // Restart button.
    const bw = 320;
    const bh = 58;
    const bx = W / 2 - bw / 2;
    const by = y + 30;
    ctx.fillStyle = PALETTE.hudAccent;
    rr(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    text(ctx, 'RACE AGAIN  (R)', W / 2, by + 38, 'bold 22px system-ui, sans-serif', '#111111', 'center');
    buttons.push({ id: 'restart', x: bx, y: by, w: bw, h: bh });
  }

  function render(race, bestLap) {
    ctx.clearRect(0, 0, W, H);
    if (race.state === 'title') follow(race, 0.016);
    else follow(race, 0.016);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    drawTrack(race);
    drawSkidsAndParticles(race);
    // Cars behind first so the leader draws on top in a pack.
    const order = [...race.cars].sort((a, b) => a.position - b.position);
    for (const car of order) drawCar(car);
    drawPopups(race);
    ctx.restore();

    if (race.state === 'title') drawTitle(race, bestLap);
    else if (race.state === 'countdown') {
      drawHud(race);
      drawCountdown(race);
    } else if (race.state === 'finished') drawResults(race);
    else drawHud(race);
  }

  return { render, follow, snapTo };
}
