// Synthesised rink audio: granite clacks, ice rumble that tracks stone
// speed, brush swishes while sweeping, and a warm golden-hour chord pad.
// No audio files — everything is WebAudio oscillators and filtered noise.

export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumbleGain = null;
    this.sweepGain = null;
    this.musicTimer = null;
    this.chordStep = 0;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    this.rumbleGain = this.noiseLoop(320, 'lowpass');
    this.sweepGain = this.noiseLoop(2400, 'bandpass');
    this.startMusic();
  }

  noiseLoop(freq, type) {
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    return gain;
  }

  setRumble(level) {
    if (!this.ctx || this.muted) return;
    this.rumbleGain.gain.setTargetAtTime(Math.min(0.5, level), this.ctx.currentTime, 0.08);
  }

  setSweep(level) {
    if (!this.ctx || this.muted) return;
    this.sweepGain.gain.setTargetAtTime(Math.min(0.34, level), this.ctx.currentTime, 0.05);
  }

  clack(strength) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    for (const [freq, gain, decay] of [[2100, 0.5, 0.07], [3400, 0.28, 0.045], [950, 0.35, 0.11]]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * (0.94 + Math.random() * 0.12), t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain * strength, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + decay + 0.02);
    }
  }

  release() {
    this.tone(392, 0.16, 0.12, 'triangle');
    this.tone(587, 0.2, 0.08, 'triangle', 0.07);
  }

  score(points) {
    const base = [523, 659, 784, 1047];
    for (let i = 0; i <= Math.min(3, points); i++) {
      this.tone(base[i], 0.34, 0.14, 'triangle', i * 0.11);
    }
  }

  tone(freq, dur, gain, type = 'sine', delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // Slow sunset pad: Cmaj9 → Am9 → Fmaj9 → G6, one chord every 6 seconds.
  startMusic() {
    const chords = [
      [261.6, 329.6, 493.9, 587.3],
      [220.0, 261.6, 392.0, 493.9],
      [174.6, 220.0, 329.6, 392.0],
      [196.0, 246.9, 329.6, 440.0],
    ];
    const playChord = () => {
      if (!this.muted && this.ctx) {
        for (const freq of chords[this.chordStep % chords.length]) {
          this.tone(freq, 6.4, 0.028, 'sine');
          this.tone(freq * 2, 6.4, 0.008, 'triangle');
        }
      }
      this.chordStep++;
    };
    playChord();
    this.musicTimer = setInterval(playChord, 6000);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      this.rumbleGain.gain.value = 0;
      this.sweepGain.gain.value = 0;
    }
    return this.muted;
  }
}
