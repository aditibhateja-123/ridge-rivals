// Weather particles (rain, snow, sand, ash) plus lightning. The particle box follows each camera.
import * as THREE from 'three';

const MOBILE = matchMedia('(pointer: coarse)').matches;

function dotTexture(soft = true) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(soft ? 0.4 : 0.7, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

const BOX = { x: 70, y: 36, z: 52 }; // z spans laneZ-46 .. laneZ+6, always in front of the camera

export class Weather {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.type = 'clear';
    this.flash = 0;
    this.nextBolt = 5;
    this.onThunder = null;
    this.dot = dotTexture();
  }

  set(type) {
    this.type = type;
    this.group.clear();
    this.rain = this.points = null;
    const scale = MOBILE ? 0.5 : 1;
    if (type === 'rain' || type === 'storm') {
      const n = Math.floor((type === 'storm' ? 2600 : 1700) * scale);
      const pos = new Float32Array(n * 6);
      this.drops = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        this.drops[i * 3] = Math.random() * BOX.x;
        this.drops[i * 3 + 1] = Math.random() * BOX.y;
        this.drops[i * 3 + 2] = Math.random() * BOX.z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: type === 'storm' ? '#aab8cc' : '#c8d6e6', transparent: true, opacity: 0.55 }));
      this.rain.frustumCulled = false;
      this.group.add(this.rain);
      this.speed = type === 'storm' ? 34 : 26;
      this.slant = type === 'storm' ? -0.35 : -0.12;
    } else if (type === 'snow' || type === 'blizzard' || type === 'sand' || type === 'ash') {
      const cfg = {
        snow: { n: 2200, color: '#ffffff', size: 0.22, fall: 2.2, wind: -1.5, sway: 1.0, opacity: 0.95 },
        blizzard: { n: 4200, color: '#f4f8ff', size: 0.2, fall: 4, wind: -16, sway: 2.5, opacity: 0.9 },
        sand: { n: 4200, color: '#d8a868', size: 0.16, fall: -0.3, wind: -22, sway: 1.5, opacity: 0.75 },
        ash: { n: 2200, color: '#3a3330', size: 0.18, fall: 1.5, wind: -2, sway: 0.8, opacity: 0.9 },
      }[type];
      const n = Math.floor(cfg.n * scale);
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = Math.random() * BOX.x;
        pos[i * 3 + 1] = Math.random() * BOX.y;
        pos[i * 3 + 2] = Math.random() * BOX.z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.base = pos.slice();
      this.points = new THREE.Points(geo, new THREE.PointsMaterial({ color: cfg.color, size: cfg.size, map: this.dot, transparent: true, opacity: cfg.opacity, depthWrite: false }));
      this.points.frustumCulled = false;
      this.group.add(this.points);
      this.cfg = cfg;
      // volcano embers
      if (type === 'ash') {
        const m = Math.floor(260 * scale);
        const ep = new Float32Array(m * 3);
        for (let i = 0; i < m; i++) { ep[i * 3] = Math.random() * BOX.x; ep[i * 3 + 1] = Math.random() * BOX.y; ep[i * 3 + 2] = Math.random() * BOX.z; }
        const eg = new THREE.BufferGeometry();
        eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
        this.embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: '#ff7a2a', size: 0.22, map: this.dot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        this.embers.frustumCulled = false;
        this.group.add(this.embers);
      } else this.embers = null;
    }
    this.t = 0;
  }

  // advance the simulation once per frame (positions are relative to the box)
  update(dt) {
    this.t += dt;
    if (this.rain) {
      const d = this.drops, pos = this.rain.geometry.attributes.position.array;
      const len = 0.9;
      for (let i = 0; i < d.length / 3; i++) {
        let y = d[i * 3 + 1] - this.speed * dt;
        let x = d[i * 3] + this.speed * this.slant * dt;
        if (y < 0) { y += BOX.y; }
        if (x < 0) x += BOX.x;
        d[i * 3] = x; d[i * 3 + 1] = y;
        const z = d[i * 3 + 2];
        pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
        pos[i * 6 + 3] = x - this.slant * len; pos[i * 6 + 4] = y + len; pos[i * 6 + 5] = z;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    if (this.points) {
      const c = this.cfg, pos = this.points.geometry.attributes.position.array, b = this.base;
      for (let i = 0; i < pos.length / 3; i++) {
        b[i * 3 + 1] -= c.fall * dt * (0.6 + (i % 7) * 0.08);
        b[i * 3] += c.wind * dt * (0.7 + (i % 5) * 0.1);
        if (b[i * 3 + 1] < 0) b[i * 3 + 1] += BOX.y;
        if (b[i * 3 + 1] > BOX.y) b[i * 3 + 1] -= BOX.y;
        if (b[i * 3] < 0) b[i * 3] += BOX.x;
        pos[i * 3] = b[i * 3] + Math.sin(this.t * 1.3 + i) * c.sway * 0.3;
        pos[i * 3 + 1] = b[i * 3 + 1];
        pos[i * 3 + 2] = b[i * 3 + 2] + Math.cos(this.t + i * 0.7) * c.sway * 0.3;
      }
      this.points.geometry.attributes.position.needsUpdate = true;
    }
    if (this.embers) {
      const p = this.embers.geometry.attributes.position.array;
      for (let i = 0; i < p.length / 3; i++) {
        p[i * 3 + 1] += dt * (1.5 + (i % 4) * 0.5);
        p[i * 3] -= dt * 1.2;
        if (p[i * 3 + 1] > BOX.y) p[i * 3 + 1] = 0;
        if (p[i * 3] < 0) p[i * 3] += BOX.x;
      }
      this.embers.geometry.attributes.position.needsUpdate = true;
    }
    // lightning
    this.flash = Math.max(0, this.flash - dt * 4);
    if (this.type === 'storm') {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.flash = 1;
        this.nextBolt = 4 + Math.random() * 7;
        if (this.onThunder) setTimeout(() => this.onThunder(), 300 + Math.random() * 900);
      }
    }
  }

  // centre the particle box on what a camera is looking at
  follow(x, y, laneZ) {
    this.group.position.set(x - BOX.x * 0.45, y - BOX.y * 0.35, laneZ - 46);
  }
}
