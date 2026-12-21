// Procedural hill profile. Height h(x) is a 1D curve; the 3D world extrudes it.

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

export class Terrain {
  constructor(cfg) {
    this.cfg = cfg;
    this.length = cfg.length;
    this.gravity = cfg.gravity;
    this.grip = cfg.grip;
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
      // flatten the finish plateau
      const fin = 1 - smooth(cfg.length - 10, cfg.length + 15, x);
      const base = cfg.amp * v * 2.0 + cfg.trend * Math.max(0, x - 18);
      hs[i] = ramp * base;
      if (x > cfg.length - 10) {
        const hf = hs[Math.max(0, Math.round((cfg.length - 10 - this.start) / this.dx))];
        hs[i] = hf + (hs[i] - hf) * fin;
      }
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
    this.hs = hs;
    this.n = n;
    this.buildPickups(rnd);
  }

  h(x) {
    const f = (x - this.start) / this.dx;
    if (f <= 0) return this.hs[0];
    if (f >= this.n - 1) return this.hs[this.n - 1];
    const i = f | 0, t = f - i;
    return this.hs[i] * (1 - t) + this.hs[i + 1] * t;
  }

  slope(x) { return (this.h(x + 0.3) - this.h(x - 0.3)) / 0.6; }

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
    this.fuels = [];
    for (let x = cfg.fuelEvery * 0.85; x < cfg.length - 30; x += cfg.fuelEvery * (0.9 + rnd() * 0.2)) {
      this.fuels.push({ x, y: this.h(x) + 0.9 });
    }
    this.nitros = [];
    for (let x = cfg.nitroEvery * 0.6; x < cfg.length - 40; x += cfg.nitroEvery * (0.85 + rnd() * 0.3)) {
      // keep nitro away from fuel cans
      if (this.fuels.some((f) => Math.abs(f.x - x) < 20)) x += 25;
      this.nitros.push({ x, y: this.h(x) + 1.0 });
    }
    this.checkpoints = [0];
    for (let x = 100; x < cfg.length - 20; x += 100) this.checkpoints.push(x);
  }
}
