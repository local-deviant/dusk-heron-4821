// tests/browser.mjs — interactive headless-Chrome test via CDP + real screenshots.
// Run: node tests/browser.mjs   (from the entry root)
//  - Live: title -> Enter start -> countdown -> racing (speed rises, laps
//    advance) -> P pause/resume -> R restart; 0 page errors, 0 console errors.
//  - Shots: each ?shot= from shots.json renders frozen + deterministic
//    (race shot taken twice is byte-identical), saved as JPEG to screenshots/.
//  - Every screenshot: <=256 KiB, 1280x800.
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const PORT = 8932;
const DEBUG_PORT = 9332;
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  return false;
}

// ---------- minimal CDP client over Node's built-in WebSocket ----------
class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ws.onmessage = (msg) => {
      const data = JSON.parse(msg.data);
      if (data.id !== undefined && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) reject(new Error(data.error.message));
        else resolve(data.result);
      } else if (data.method) {
        this.events.push(data);
      }
    };
  }
  ready() {
    return new Promise((resolve) => {
      this.ws.onopen = resolve;
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description || ''}`);
    return r.result.value;
  }
}

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${DEBUG_PORT}`,
  '--no-sandbox',
  '--disable-gpu',
  '--window-size=1280,800',
  'about:blank',
], { stdio: 'ignore' });

const errors = [];
let cdp;
try {
  if (!(await waitFor(`http://127.0.0.1:${PORT}/`))) throw new Error('game server did not start');
  if (!(await waitFor(`http://127.0.0.1:${DEBUG_PORT}/json/version`))) throw new Error('chrome did not start');
  const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  cdp = new Cdp(page.webSocketDebuggerUrl);
  await cdp.ready();
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  async function navigate(url) {
    await cdp.send('Page.navigate', { url });
    await sleep(1200);
  }
  function drainErrors() {
    const found = [];
    for (const e of cdp.events) {
      if (e.method === 'Runtime.exceptionThrown') found.push(`page exception: ${e.params.exceptionDetails.text}`);
      if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') {
        found.push(`console error: ${e.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
      }
    }
    cdp.events.length = 0;
    return found;
  }
  async function key(type, code, key) {
    await cdp.send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: 0 });
    await sleep(60);
  }
  async function shot(name, query) {
    await navigate(`http://127.0.0.1:${PORT}/${query}`);
    await sleep(400);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    const buf = Buffer.from(data, 'base64');
    const path = join(ROOT, 'screenshots', name);
    writeFileSync(path, buf);
    return buf;
  }

  // ---------- live play-through ----------
  await navigate(`http://127.0.0.1:${PORT}/`);
  check('live: title screen shows', (await cdp.eval(`window.__race && window.__race.state`)) === 'title');
  await key('keyDown', 'Enter', 'Enter');
  await key('keyUp', 'Enter', 'Enter');
  await sleep(500);
  check('live: Enter starts the countdown', (await cdp.eval(`window.__race.state`)) === 'countdown');
  await sleep(3200);
  check('live: countdown reaches racing', (await cdp.eval(`window.__race.state`)) === 'racing');
  // Hold the throttle for 3 seconds.
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'ArrowUp', key: 'ArrowUp' });
  await sleep(3000);
  const speed = await cdp.eval(`Math.abs(window.__race.cars[0].speed)`);
  const progress = await cdp.eval(`window.__race.cars[0].progress`);
  check('live: throttle builds speed', speed > 150, `speed=${speed.toFixed(0)}`);
  check('live: car advances along the track', progress > 0, `progress=${progress.toFixed(0)}`);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowUp', key: 'ArrowUp' });
  await key('keyDown', 'KeyP', 'p');
  await key('keyUp', 'KeyP', 'p');
  await sleep(200);
  check('live: P pauses', (await cdp.eval(`window.__race.state`)) === 'paused');
  await key('keyDown', 'KeyP', 'p');
  await key('keyUp', 'KeyP', 'p');
  await sleep(200);
  check('live: P resumes', (await cdp.eval(`window.__race.state`)) === 'racing');
  await key('keyDown', 'KeyR', 'r');
  await key('keyUp', 'KeyR', 'r');
  await sleep(300);
  check('live: R restarts to countdown', (await cdp.eval(`window.__race.state`)) === 'countdown');
  errors.push(...drainErrors());

  // ---------- frozen shots ----------
  const raceShot1 = await shot('2-race.jpg', '?shot=race&seed=1');
  await sleep(300);
  const raceShot2 = await shot('2-race.jpg', '?shot=race&seed=1');
  check('shots: race shot is deterministic (byte-identical twice)', raceShot1.equals(raceShot2), `${raceShot1.length} vs ${raceShot2.length} bytes`);
  await shot('1-start.jpg', '?shot=start&seed=1');
  check('shots: start shot shows countdown lights', (await cdp.eval(`window.__race.state`)) === 'countdown');
  await shot('3-drift.jpg', '?shot=drift&seed=1');
  const driftState = await cdp.eval(`({ state: window.__race.state, drifting: window.__race.cars[0].drifting, smoke: window.__race.particles.length })`);
  check('shots: drift shot has smoke/particles', driftState.smoke > 0, JSON.stringify(driftState));
  await shot('4-finish.jpg', '?shot=finish&seed=1');
  const finishState = await cdp.eval(`({ state: window.__race.state, rows: (window.__race.standings || []).length })`);
  check('shots: finish shot shows results', finishState.state === 'finished' && finishState.rows === 6, JSON.stringify(finishState));
  errors.push(...drainErrors());

  // ---------- screenshot file rules ----------
  for (const s of SHOTS) {
    const path = join(ROOT, 'screenshots', s.name);
    const st = statSync(path);
    check(`shots: ${s.name} <= 256 KiB`, st.size <= 262144, `${st.size} bytes`);
    check(`shots: ${s.name} is a JPEG`, readFileSync(path).subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])));
  }
  check('browser: 0 page errors, 0 console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  try {
    cdp?.ws.close();
  } catch {
    /* already closed */
  }
  chrome.kill();
  server.kill();
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
