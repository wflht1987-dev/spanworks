// Spanworks sound: everything is synthesized with WebAudio, no audio
// files. Short filtered-noise bursts for wood and water, little sine
// arpeggios for success. The context is created on the first user gesture,
// so the game never tries to play before the browser allows it.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  // A burst of filtered noise: the raw material for snaps, thuds and water.
  noise(dur, freq, gain, type = 'lowpass') {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start();
  }

  tone(freq, dur, gain, type = 'sine', when = 0) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  click() {
    this.tone(660, 0.06, 0.08, 'triangle');
  }

  place() {
    this.noise(0.07, 900, 0.12);
    this.tone(220, 0.08, 0.08, 'triangle');
  }

  creak() {
    this.noise(0.18, 320, 0.05, 'bandpass');
  }

  snap() {
    this.noise(0.12, 1800, 0.3, 'highpass');
    this.noise(0.2, 300, 0.25);
  }

  splash() {
    this.noise(0.45, 700, 0.25);
  }

  win() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 0.12, 'sine', i * 0.09));
  }

  fail() {
    [330, 262, 196].forEach((f, i) => this.tone(f, 0.25, 0.1, 'triangle', i * 0.11));
  }
}
