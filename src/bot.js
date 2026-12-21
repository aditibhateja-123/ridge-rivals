// The AI rival driver. Runs every physics tick, so it is local and instant.
// skill (0..1) controls reaction time, top-speed discipline and landing accuracy.
import { wrap } from './physics.js';

export class Bot {
  constructor(skill = 0.6) {
    this.skill = skill;
    this.queue = [];      // delayed outputs = human-like reaction time
    this.t = 0;
    this.mistake = 0;
  }

  decide(car, T, dt) {
    const sk = this.skill;
    const sp = car.speed;
    let gas = 1, brake = 0;

    if (car.grounded > 0) {
      const rel = wrap(car.a - Math.atan(T.slope(car.x)));
      // wheelie guard: lift off the gas before flipping backwards
      const limit = 0.62 - 0.12 * sk;
      if (rel > limit) { gas = 0; if (rel > limit + 0.25) brake = 1; }
      // speed discipline before steep drops
      const drop = T.h(car.x + 12) - T.h(car.x);
      const vmax = 10 + 10 * sk + (drop > 0 ? 6 : 0);
      if (sp > vmax && rel < 0.3) gas = 0;
      if (rel < -0.6) { gas = 1; brake = 0; }
    } else {
      // predict where we land, then rotate to match that ground angle
      let x = car.x, y = car.y, vy = car.vy, tl = 0;
      const g = 9.81 * T.gravity;
      for (; tl < 3; tl += 0.05) {
        x += car.vx * 0.05; vy -= g * 0.05; y += vy * 0.05;
        if (y - 0.7 < T.h(x)) break;
      }
      const target = Math.atan(T.slope(x)) + 0.05;
      const predicted = car.a + car.w * Math.min(tl, 0.6) * (0.5 + 0.5 * sk);
      const err = wrap(target - predicted);
      const dead = 0.22 - 0.12 * sk;
      if (err > dead) { gas = 1; brake = 0; }
      else if (err < -dead) { gas = 0; brake = 1; }
      else { gas = 0; brake = 0; }
    }
    // occasional lapses on lower skill
    if (this.mistake > 0) { this.mistake -= dt; gas = 1; brake = 0; }
    else if (Math.random() < (1 - sk) * 0.0006) this.mistake = 0.4 + Math.random() * 0.5;
    return { gas, brake };
  }

  // call every physics step; returns delayed input
  input(car, T, dt) {
    this.t += dt;
    const delay = 0.06 + (1 - this.skill) * 0.22;
    this.queue.push({ t: this.t, inp: this.decide(car, T, dt) });
    while (this.queue.length > 1 && this.queue[1].t <= this.t - delay) this.queue.shift();
    return this.queue[0].inp;
  }
}
