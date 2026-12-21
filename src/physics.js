// 2D rigid-body car (side-on physics), rendered in 3D.
// x = forward, y = up, angle a in radians (positive = nose up when facing +x).
// Every car in the garage is a different `spec` (mass, power, suspension, wheel size...).

export const BASE_SPEC = {
  mass: 220,
  inertia: 190,
  wheels: [{ x: -0.98, y: -0.05 }, { x: 1.0, y: -0.05 }],
  rest: 0.42,
  radius: 0.42,
  k: 9000,
  c: 1000,
  power: 15000,
  fmax: 2600,
  brake: 3600,
  reverse: 1300,
  roll: 0.02,
  drag: 1.1,
  airTorque: 1400,
  gripMul: 1,
  fuelUse: 1,
  hull: [[-1.32, -0.28], [1.36, -0.22], [1.3, 0.2], [-1.36, 0.3], [-0.68, 0.95], [0.32, 0.9]],
  head: { x: -0.15, y: 0.84, r: 0.25 },
};

export class Car {
  constructor(spec = BASE_SPEC) {
    this.spec = { ...BASE_SPEC, ...spec };
    this.wheelSpin = [0, 0];
    this.reset(0, 0, 0);
  }

  reset(x, y, a) {
    this.x = x; this.y = y; this.a = a;
    this.vx = 0; this.vy = 0; this.w = 0;
    this.grounded = 0;
    this.wasGrounded = 0;
    this.hullContact = false;
    this.headHit = false;
    this.nitro = 0;
    this.impact = 0; // strongest landing speed this step (for sound)
    this.susp = [this.spec.rest * 0.7, this.spec.rest * 0.7];
  }

  get speed() { return Math.hypot(this.vx, this.vy); }

  step(dt, inp, T, fuelOk) {
    const P = this.spec;
    const m = P.mass, I = P.inertia, r = P.radius, L = P.rest;
    const c = Math.cos(this.a), s = Math.sin(this.a);
    const gas = fuelOk && inp.gas ? 1 : 0;
    const brake = inp.brake ? 1 : 0;
    const { vx, vy, w } = this;
    let fx = m * (T.wind || 0) * 0.6, fy = -m * 9.81 * T.gravity, tq = 0;
    const grip = T.grip * P.gripMul;

    const dx = s, dy = -c; // suspension direction (chassis down) in world
    const contacts = [];
    for (let i = 0; i < 2; i++) {
      const wl = P.wheels[i];
      const rx = wl.x * c - wl.y * s, ry = wl.x * s + wl.y * c;
      const ax = this.x + rx, ay = this.y + ry;
      const f = (t) => T.dist(ax + dx * t, ay + dy * t) - r;
      let t, contact = true, bottom = 0;
      if (f(L) > 0) { t = L; contact = false; }
      else if (f(0) <= 0) { t = 0; bottom = -f(0); }
      else {
        let lo = 0, hi = L;
        for (let k = 0; k < 10; k++) {
          const mid = (lo + hi) * 0.5;
          if (f(mid) > 0) lo = mid; else hi = mid;
        }
        t = (lo + hi) * 0.5;
      }
      this.susp[i] = t;
      contacts.push({ contact, t, rx, ry, cx: ax + dx * t, cy: ay + dy * t, bottom });
    }
    const nG = contacts.reduce((n, k) => n + (k.contact ? 1 : 0), 0);
    this.wasGrounded = this.grounded;
    this.grounded = nG;
    this.impact = 0;
    const boost = this.nitro > 0 ? 1.7 : 1;

    for (let i = 0; i < 2; i++) {
      const k = contacts[i];
      if (!k.contact) {
        this.wheelSpin[i] -= (gas - brake * 0.5) * 25 * dt;
        continue;
      }
      const comp = L - k.t;
      const vax = vx - w * k.ry, vay = vy + w * k.rx;
      const compVel = vax * dx + vay * dy;
      if (compVel > this.impact) this.impact = compVel;
      let Fs = P.k * comp + P.c * compVel;
      if (Fs < 0) Fs = 0;
      let Fx = -dx * Fs, Fy = -dy * Fs;
      const n = T.normal(k.cx);
      let N = Fs;
      if (k.bottom > 0) {
        const vn = vax * n.x + vay * n.y;
        let Fb = 70000 * k.bottom - 3000 * vn;
        if (Fb < 0) Fb = 0;
        Fx += n.x * Fb; Fy += n.y * Fb;
        N += Fb;
      }
      fx += Fx; fy += Fy;
      tq += k.rx * Fy - k.ry * Fx;

      // traction along the ground tangent, applied at the wheel centre
      const tx = n.y, ty = -n.x;
      const wx = k.cx - this.x, wy = k.cy - this.y;
      const px = wx - n.x * r, py = wy - n.y * r;
      const vt = (vx - w * py) * tx + (vy + w * px) * ty;
      let Ft = 0;
      if (gas) Ft += Math.min(P.fmax * boost, (P.power * boost) / Math.max(Math.abs(vt), 2)) / nG;
      if (brake) Ft -= (vt > 0.6 ? P.brake : P.reverse) / nG;
      Ft -= P.roll * N * Math.max(-1, Math.min(1, vt));
      const lim = grip * N;
      if (Ft > lim) Ft = lim; else if (Ft < -lim) Ft = -lim;
      fx += tx * Ft; fy += ty * Ft;
      tq += wx * (ty * Ft) - wy * (tx * Ft);
      this.wheelSpin[i] -= (vt / r) * dt;
    }

    // hull + head vs ground
    this.hullContact = false;
    this.headHit = false;
    const hull = P.hull;
    for (let j = 0; j <= hull.length; j++) {
      const isHead = j === hull.length;
      const lx = isHead ? P.head.x : hull[j][0], ly = isHead ? P.head.y : hull[j][1], rad = isHead ? P.head.r : 0;
      const rx = lx * c - ly * s, ry = lx * s + ly * c;
      const d = T.dist(this.x + rx, this.y + ry) - rad;
      if (d >= 0) continue;
      if (isHead) this.headHit = true;
      this.hullContact = true;
      const n = T.normal(this.x + rx);
      const tx = n.y, ty = -n.x;
      const vpx = vx - w * ry, vpy = vy + w * rx;
      const vn = vpx * n.x + vpy * n.y;
      if (-vn > this.impact) this.impact = -vn;
      let Fn = 90000 * -d - 3500 * vn;
      if (Fn < 0) Fn = 0;
      const vtt = vpx * tx + vpy * ty;
      let Ff = -vtt * 3000;
      const fl = 0.7 * Fn;
      if (Ff > fl) Ff = fl; else if (Ff < -fl) Ff = -fl;
      const Fx = n.x * Fn + tx * Ff, Fy = n.y * Fn + ty * Ff;
      fx += Fx; fy += Fy;
      tq += rx * Fy - ry * Fx;
    }

    // air control: gas rotates nose up, brake rotates nose down
    if (nG === 0) tq += (gas - brake) * P.airTorque;

    this.vx += (fx / m) * dt;
    this.vy += (fy / m) * dt;
    this.w += (tq / I) * dt;
    const sp = Math.hypot(this.vx, this.vy);
    const dragK = 1 - Math.min(0.5, (P.drag * sp / m) * dt);
    this.vx *= dragK; this.vy *= dragK;
    this.w *= 1 - (nG ? 0.9 : 0.35) * dt;
    if (this.w > 9) this.w = 9; else if (this.w < -9) this.w = -9;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.a += this.w * dt;
    if (this.nitro > 0) this.nitro -= dt;

    // safety: never drive back off the start, never tunnel under the ground
    if (this.x < -4) { this.x = -4; if (this.vx < 0) this.vx = 0; }
    if (T.dist(this.x, this.y) < -1.6) {
      this.y = T.h(this.x) + 1.2;
      this.vy = Math.max(0, this.vy);
    }
  }

  // wheel centre in chassis-local coords (for rendering)
  wheelLocal(i) {
    const wl = this.spec.wheels[i];
    return { x: wl.x, y: wl.y - this.susp[i] };
  }
}

// signed angle wrap to (-pi, pi]
export function wrap(a) {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}
