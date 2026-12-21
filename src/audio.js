// All sound is synthesized with the Web Audio API: no files to download, works offline.

class Sound {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('rr_muted') === '1';
    this.engines = [];
    this.ambient = null;
    this.lastCoin = 0;
  }

  // must be called from a user gesture (browsers block audio until then)
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('rr_muted', m ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  // ---------- engines ----------
  startEngines(n, pans) {
    this.stopEngines();
    if (!this.ctx) return;
    const c = this.ctx;
    for (let i = 0; i < n; i++) {
      const o1 = c.createOscillator(); o1.type = 'sawtooth';
      const o2 = c.createOscillator(); o2.type = 'square';
      const lfo = c.createOscillator(); lfo.frequency.value = 18;
      const lfoGain = c.createGain(); lfoGain.gain.value = 6;
      lfo.connect(lfoGain); lfoGain.connect(o1.frequency);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 2;
      const g = c.createGain(); g.gain.value = 0;
      const sub = c.createGain(); sub.gain.value = 0.5;
      const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
      if (pan.pan) pan.pan.value = pans?.[i] ?? 0;
      o1.connect(f); o2.connect(sub).connect(f); f.connect(g).connect(pan).connect(this.master);
      o1.start(); o2.start(); lfo.start();
      this.engines.push({ o1, o2, lfo, f, g, base: 38 + i * 7 });
    }
  }

  engine(i, rpm, throttle, volume = 1) {
    const e = this.engines[i];
    if (!e) return;
    const t = this.ctx.currentTime;
    const fr = e.base + rpm * 120 + throttle * 12;
    e.o1.frequency.setTargetAtTime(fr, t, 0.06);
    e.o2.frequency.setTargetAtTime(fr * 0.5, t, 0.06);
    e.lfo.frequency.setTargetAtTime(10 + rpm * 30, t, 0.1);
    e.f.frequency.setTargetAtTime(300 + rpm * 1200 + throttle * 900, t, 0.08);
    e.g.gain.setTargetAtTime((0.05 + throttle * 0.07 + rpm * 0.03) * volume, t, 0.08);
  }

  stopEngines() {
    for (const e of this.engines) {
      try { e.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); e.o1.stop(this.ctx.currentTime + 0.3); e.o2.stop(this.ctx.currentTime + 0.3); e.lfo.stop(this.ctx.currentTime + 0.3); } catch { /* already stopped */ }
    }
    this.engines = [];
  }

  // ---------- helpers ----------
  tone(freq, dur, { type = 'sine', vol = 0.2, at = 0, slide = 0 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  noiseHit(dur, { freq = 800, type = 'lowpass', vol = 0.4, at = 0, q = 1, sweep = 0 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // ---------- effects ----------
  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'coin': {
        const now = performance.now();
        const step = now - this.lastCoin < 300 ? 1.12 : 1;
        this.lastCoin = now;
        this.tone(1320 * step, 0.09, { type: 'square', vol: 0.06 });
        this.tone(1760 * step, 0.16, { type: 'square', vol: 0.06, at: 0.06 });
        break;
      }
      case 'fuel': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, { type: 'triangle', vol: 0.16, at: i * 0.06 })); break;
      case 'nitro': this.noiseHit(0.8, { freq: 400, type: 'bandpass', vol: 0.5, q: 0.8, sweep: 6 }); this.tone(200, 0.7, { type: 'sawtooth', vol: 0.08, slide: 4 }); break;
      case 'crash': this.noiseHit(0.6, { freq: 1800, vol: 0.7, sweep: 0.1 }); this.tone(90, 0.4, { type: 'square', vol: 0.25, slide: 0.4 }); this.noiseHit(0.25, { freq: 4000, type: 'highpass', vol: 0.25, at: 0.05 }); break;
      case 'land': this.noiseHit(0.18, { freq: 300, vol: 0.45 }); this.tone(70, 0.15, { vol: 0.3, slide: 0.6 }); break;
      case 'bump': this.noiseHit(0.12, { freq: 500, vol: 0.25 }); break;
      case 'flip': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.14, at: i * 0.07 })); break;
      case 'beep': this.tone(523, 0.18, { type: 'square', vol: 0.12 }); break;
      case 'go': this.tone(1047, 0.45, { type: 'square', vol: 0.14 }); break;
      case 'finish': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', vol: 0.18, at: i * 0.11 })); break;
      case 'lose': [392, 330, 262].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.16, at: i * 0.16 })); break;
      case 'click': this.tone(880, 0.05, { type: 'square', vol: 0.05 }); break;
      case 'buy': [784, 1047, 1319].forEach((f, i) => this.tone(f, 0.12, { type: 'square', vol: 0.08, at: i * 0.05 })); this.noiseHit(0.3, { freq: 6000, type: 'highpass', vol: 0.12, at: 0.15 }); break;
      case 'deny': this.tone(160, 0.25, { type: 'square', vol: 0.12 }); break;
      case 'thunder': this.noiseHit(2.8, { freq: 220, vol: 0.9, sweep: 0.3 }); this.noiseHit(1.2, { freq: 900, vol: 0.3, sweep: 0.2 }); break;
      default: break;
    }
  }

  // looping weather ambience
  setAmbient(type) {
    if (!this.ctx) { this.pendingAmbient = type; return; }
    if (this.ambient) {
      const a = this.ambient;
      a.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
      setTimeout(() => { try { a.src.stop(); } catch { /* */ } }, 1500);
      this.ambient = null;
    }
    const cfg = {
      rain: { freq: 2500, type: 'highpass', vol: 0.12 },
      storm: { freq: 1800, type: 'highpass', vol: 0.2 },
      snow: { freq: 500, type: 'lowpass', vol: 0.05 },
      blizzard: { freq: 700, type: 'bandpass', vol: 0.22 },
      sand: { freq: 900, type: 'bandpass', vol: 0.24 },
      ash: { freq: 250, type: 'lowpass', vol: 0.12 },
      clear: { freq: 400, type: 'lowpass', vol: 0.03 },
    }[type];
    if (!cfg) return;
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = c.createBiquadFilter(); f.type = cfg.type; f.frequency.value = cfg.freq; f.Q.value = 0.7;
    const g = c.createGain(); g.gain.value = 0;
    // wind gusts
    const lfo = c.createOscillator(); lfo.frequency.value = 0.15;
    const lg = c.createGain(); lg.gain.value = cfg.freq * 0.3;
    lfo.connect(lg).connect(f.frequency);
    lfo.start();
    src.connect(f).connect(g).connect(this.master);
    src.start();
    g.gain.setTargetAtTime(cfg.vol, c.currentTime, 0.8);
    this.ambient = { src, g, lfo };
  }
}

export const sound = new Sound();
