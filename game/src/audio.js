// audio.js — every sound is synthesised with WebAudio: no audio files.
// The engine is a sawtooth through a low-pass filter, pitched by speed;
// everything else is a short envelope on an oscillator or filtered noise.
// Noise comes from the seeded RNG, so the audio path stays deterministic too.
import { mulberry32 } from './random.js';
export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      // Engine: sawtooth + lowpass, always running once started.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      // Skid: looped noise through a band-pass.
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      const noise = mulberry32(424242);
      for (let i = 0; i < len; i++) data[i] = noise() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSrc.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!started || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq) {
    if (!started || muted) return;
    const t0 = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    const noise = mulberry32(1337 + len);
    for (let i = 0; i < len; i++) data[i] = (noise() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq || 1200;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  return {
    ensure,
    setMuted(m) {
      muted = m;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    // Called every frame while racing: speed 0..1, drifting bool.
    updateEngine(speed01, drifting, racing) {
      if (!started) return;
      const target = racing ? 0.05 + speed01 * 0.11 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speed01 * 165, ctx.currentTime, 0.08);
      engineFilter.frequency.setTargetAtTime(380 + speed01 * 1400, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, ctx.currentTime, 0.06);
    },
    beep(final) {
      if (final) {
        tone(880, 0.5, 'sine', 0.3);
        tone(1320, 0.5, 'sine', 0.15, 0.02);
      } else {
        tone(440, 0.16, 'square', 0.18);
      }
    },
    lapChime() {
      tone(660, 0.14, 'sine', 0.25);
      tone(990, 0.22, 'sine', 0.25, 0.12);
    },
    overtake() {
      tone(1200, 0.09, 'sine', 0.2, 0, 1600);
    },
    bump() {
      noiseBurst(0.12, 0.25, 500);
    },
    boost() {
      noiseBurst(0.5, 0.18, 2400);
      tone(220, 0.5, 'sawtooth', 0.1, 0, 660);
    },
    fanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => tone(f, 0.34, 'triangle', 0.28, i * 0.13));
      tone(1319, 0.6, 'triangle', 0.25, 0.55);
    },
  };
}
