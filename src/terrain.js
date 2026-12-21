// Procedural hill profile. Height h(x) is a 1D curve; the 3D world extrudes it.
// base(x) is the ground the renderer draws; h(x) adds the hurdles (logs, rocks, crates, ramps)
// so the physics feels them while the meshes sit on top of a clean ground.
import { HURDLE_TYPES, WEATHER } from '../shared/levels.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// physical bump profile of each hurdle, as a function of distance d from its centre
export const HURDLE_SHAPE = {
  log: { half: 0.7, height: 0.52, f: (d) => 0.52 * Math.cos((Math.PI * d) / 1.4) ** 2 },
  rock: { half: 1.15, height: 0.78, f: (d) => 0.78 * Math.cos((Math.PI * d) / 2.3) ** 2 },
  crate: { half: 1.05, height: 0.72, f: (d) => 0.72 * (1 - smooth(0.45, 1.05, Math.abs(d))) },
  ramp: {
    half: 3.0, height: 1.35,
    f: (d) => (d < -3 || d > 0.6 ? 0 : d <= 0 ? 1.35 * smooth(-3, 0, d) : 1.35 * (1 - smooth(0, 0.6, d))),
  },
};

export class Terrain {
  constructor(cfg) {
    this.cfg = cfg;
    this.length = cfg.length;
    this.gravity = cfg.gravity;
    const wx = WEATHER[cfg.weather] || WEATHER.clear;
    this.grip = cfg.grip * wx.grip;
    this.wind = wx.wind;
    this.dx = 0.25;
    this.start = -40;
    this.end = cfg.length + 90;
    const n = Math.ceil((this.end - this.start) / this.dx) + 1;
    const hs = new Float32Array(n);
    const rnd = mulberry32(cfg.seed * 7919 + 13);
    const lat = new Float32Array(4096);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd() * 2 - 1;
    const noise = (x) => {
      const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      return lat[i & 4095] * (1 - u) + lat[(i + 1) & 4095] * u;
    };
    this.noise = noise;

    for (let i = 0; i < n; i++) {
      const x = this.start + i * this.dx;
      const ramp = smooth(18, 70, x);
      let v = 0, amp = 1, f = cfg.freq, sum = 0;
      for (let o = 0; o < 4; o++) {
        v += amp * noise(x * f + o * 37.1);
        sum += amp;
        amp *= 0.3 + cfg.rough * 0.35;
        f *= 2.2;
      }
      v /= sum;
      hs[i] = ramp * (cfg.amp * v * 2.0 + cfg.trend * Math.max(0, x - 18));
    }
    // flatten the finish plateau
    const iFin = Math.round((cfg.length - 12 - this.start) / this.dx);
    for (let i = iFin; i < n; i++) {
      const x = this.start + i * this.dx;
      const k = smooth(cfg.length - 12, cfg.length + 10, x);
      hs[i] = hs[i] * (1 - k) + hs[iFin] * k;
    }
    // Limit slope so every hill is climbable with the stage's grip.
    const ms = cfg.maxSlope * this.dx;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < n; i++) hs[i] = Math.min(hs[i - 1] + ms, Math.max(hs[i - 1] - ms, hs[i]));
      for (let i = n - 2; i >= 0; i--) hs[i] = Math.min(hs[i + 1] + ms * 1.4, Math.max(hs[i + 1] - ms * 1.4, hs[i]));
    }
    // Smooth so wheels roll instead of bouncing on kinks.
    const tmp = new Float32Array(n);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n; i++) {
        let s = 0, c = 0;
        for (let k = -6; k <= 6; k++) {
          const j = i + k;
          if (j >= 0 && j < n) { s += hs[j]; c++; }
        }
        tmp[i] = s / c;
      }
      hs.set(tmp);
    }
    // back wall so nobody drives off the start
    for (let i = 0; i < n; i++) {
      const x = this.start + i * this.dx;
      if (x < -6) hs[i] += (-6 - x) * 1.6;
    }
    this.base = hs;
    this.n = n;
    this.checkpoints = [0];
    for (let x = 100; x < cfg.length - 20; x += 100) this.checkpoints.push(x);
    this.buildHurdles(rnd);
    this.buildPickups(rnd);
  }

  // ground without hurdles (for drawing)
  baseH(x) { return this.sample(this.base, x); }
  h(x) { return this.sample(this.hs, x); }

  sample(arr, x) {
    const f = (x - this.start) / this.dx;
    if (f <= 0) return arr[0];
    if (f >= this.n - 1) return arr[this.n - 1];
    const i = f | 0, t = f - i;
    return arr[i] * (1 - t) + arr[i + 1] * t;
  }

  slope(x) { return (this.h(x + 0.15) - this.h(x - 0.15)) / 0.3; }
  baseSlope(x) { return (this.baseH(x + 0.3) - this.baseH(x - 0.3)) / 0.6; }

  // signed distance (approx.) from point to ground, along the ground normal
  dist(x, y) {
    const s = this.slope(x);
    return (y - this.h(x)) / Math.sqrt(1 + s * s);
  }

  normal(x) {
    const s = this.slope(x);
    const l = Math.sqrt(1 + s * s);
    return { x: -s / l, y: 1 / l };
  }

  buildHurdles(rnd) {
    const cfg = this.cfg;
    const types = (cfg.hurdleTypes && cfg.hurdleTypes.length ? cfg.hurdleTypes : HURDLE_TYPES).filter((t) => HURDLE_SHAPE[t]);
    const count = Math.round(((cfg.hurdles || 0) * cfg.length) / 100);
    this.hurdles = [];
    for (let k = 0; k < count; k++) {
      let x = 70 + ((cfg.length - 110) * (k + 0.2 + rnd() * 0.6)) / Math.max(1, count);
      // keep checkpoints (respawn spots) and the finish clear
      if (this.checkpoints.some((c) => c > 0 && x > c - 10 && x < c + 12)) x += 24;
      if (x > cfg.length - 25) continue;
      if (this.hurdles.some((h) => Math.abs(h.x - x) < 14)) continue;
      const type = types[Math.floor(rnd() * types.length)];
      this.hurdles.push({ x, type, seed: rnd() });
    }
    const hs = new Float32Array(this.base);
    for (const hd of this.hurdles) {
      const sh = HURDLE_SHAPE[hd.type];
      const i0 = Math.floor((hd.x - 3.5 - this.start) / this.dx), i1 = Math.ceil((hd.x + 1.5 - this.start) / this.dx);
      for (let i = Math.max(0, i0); i <= Math.min(this.n - 1, i1); i++) {
        const d = this.start + i * this.dx - hd.x;
        if (Math.abs(d) <= sh.half || hd.type === 'ramp') hs[i] += sh.f(d);
      }
      hd.y = this.sample(this.base, hd.x);
    }
    this.hs = hs;
  }

  buildPickups(rnd) {
    const cfg = this.cfg;
    this.coins = [];
    for (let x = 45; x < cfg.length - 25; x += cfg.coinEvery * (0.75 + rnd() * 0.5)) {
      const count = 4 + Math.floor(rnd() * 3);
      const lift = 1.0 + rnd() * 0.6;
      for (let k = 0; k < count; k++) {
        const cx = x + k * 1.5;
        this.coins.push({ x: cx, y: this.h(cx) + lift });
      }
    }
    const nearHurdle = (x, gap) => this.hurdles.some((h) => Math.abs(h.x - x) < gap);
    this.fuels = [];
    for (let x = cfg.fuelEvery * 0.85; x < cfg.length - 30; x += cfg.fuelEvery * (0.9 + rnd() * 0.2)) {
      const fx = nearHurdle(x, 6) ? x + 9 : x;
      this.fuels.push({ x: fx, y: this.h(fx) + 0.9 });
    }
    this.nitros = [];
    for (let x = cfg.nitroEvery * 0.6; x < cfg.length - 40; x += cfg.nitroEvery * (0.85 + rnd() * 0.3)) {
      let nx = x;
      if (this.fuels.some((f) => Math.abs(f.x - nx) < 20)) nx += 25;
      if (nearHurdle(nx, 6)) nx += 9;
      this.nitros.push({ x: nx, y: this.h(nx) + 1.0 });
    }
  }
}
