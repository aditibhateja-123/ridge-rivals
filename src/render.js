import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { THEMES } from '../shared/levels.js';
import { buildCarMesh } from './cars.js';
import { Weather } from './weather.js';

export const LANES = [1.15, -1.15]; // z of player 1 and player 2
const MOBILE = matchMedia('(pointer: coarse)').matches;

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const skyTexture = (top, bottom, glowColor) => canvasTex(4, 256, (g) => {
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top); grd.addColorStop(0.72, bottom);
  grd.addColorStop(1, glowColor || bottom);
  g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
});

// grey speckle texture, tinted by vertex colours -> natural-looking ground
const groundTexture = () => canvasTex(256, 256, (g) => {
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 150 + Math.random() * 105;
    g.fillStyle = `rgb(${v},${v},${v})`;
    const s = 1 + Math.random() * 3;
    g.fillRect(Math.random() * 256, Math.random() * 256, s, s * (0.5 + Math.random()));
  }
  for (let i = 0; i < 60; i++) {
    g.fillStyle = 'rgba(90,90,90,0.25)';
    g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 7, 0, 6.3); g.fill();
  }
});

const checkerTexture = () => canvasTex(256, 64, (g) => {
  for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) {
    g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
    g.fillRect(x * 32, y * 32, 32, 32);
  }
});

const woodTexture = () => canvasTex(128, 128, (g) => {
  g.fillStyle = '#b07a42'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    g.fillStyle = y % 64 ? '#a06d39' : '#b8834a'; g.fillRect(0, y, 128, 30);
    g.fillStyle = 'rgba(60,35,15,0.5)'; g.fillRect(0, y + 30, 128, 2);
    for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(80,50,20,0.25)'; g.fillRect(Math.random() * 128, y + 4 + Math.random() * 22, 30 + Math.random() * 40, 1); }
  }
  g.strokeStyle = '#6e4521'; g.lineWidth = 9;
  g.strokeRect(5, 5, 118, 118);
  g.beginPath(); g.moveTo(8, 8); g.lineTo(120, 120); g.stroke();
});

const stripeTexture = () => canvasTex(128, 128, (g) => {
  g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffc61a';
  for (let i = -128; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 + 128, 128); g.lineTo(i + 128, 128); g.fill(); }
});

const barkTexture = () => canvasTex(128, 128, (g) => {
  g.fillStyle = '#5b3d24'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(30,18,8,${0.2 + Math.random() * 0.4})`; g.fillRect(Math.random() * 128, 0, 1 + Math.random() * 3, 128); }
});

const ringTexture = () => canvasTex(64, 64, (g) => {
  g.fillStyle = '#c89a62'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(110,70,30,0.6)';
  for (let r = 4; r < 32; r += 5) { g.beginPath(); g.arc(32, 32, r, 0, 6.3); g.stroke(); }
});

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...extra });

export class World {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    this.hemi = new THREE.HemisphereLight('#ffffff', '#6b5a48', 1.4);
    this.sun = new THREE.DirectionalLight('#fff1dc', 2.6);
    this.sun.castShadow = true;
    const sc = this.sun.shadow;
    sc.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
    Object.assign(sc.camera, { left: -24, right: 24, top: 20, bottom: -20, near: 1, far: 160 });
    sc.bias = -0.0004; sc.normalBias = 0.03;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.cams = [0, 1].map(() => new THREE.PerspectiveCamera(46, 1, 0.3, 700));
    this.camState = [null, null];
    this.stageGroup = null;
    this.cars = [];
    this.tex = { ground: groundTexture(), checker: checkerTexture(), wood: woodTexture(), stripes: stripeTexture(), bark: barkTexture(), ring: ringTexture() };
    this.weather = new Weather(this.scene);
    this.time = 0;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    if (this.w !== w || this.h !== h) { this.renderer.setSize(w, h, false); this.w = w; this.h = h; }
  }

  // ---------- stage ----------
  setStage(terrain, themeKey, weather) {
    if (this.stageGroup) {
      this.scene.remove(this.stageGroup);
      this.stageGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    const th = THEMES[themeKey] || THEMES.meadow;
    this.theme = th;
    this.themeKey = themeKey;
    this.terrain = terrain;
    const G = this.stageGroup = new THREE.Group();
    this.scene.add(G);
    const wet = weather === 'storm' || weather === 'rain';
    this.scene.background = skyTexture(th.sky[0], th.sky[1], themeKey === 'volcano' ? '#ff5a1a' : null);
    const fogRange = { clear: [90, 340], rain: [45, 230], storm: [35, 170], snow: [40, 220], blizzard: [14, 95], sand: [12, 85], ash: [30, 170] }[weather] || [90, 340];
    const fogColor = weather === 'sand' ? '#d9a66a' : weather === 'blizzard' ? '#e9f0f8' : th.fog;
    this.scene.fog = new THREE.Fog(fogColor, fogRange[0], fogRange[1]);
    this.baseHemi = themeKey === 'lunar' ? 0.7 : wet ? 1.0 : themeKey === 'volcano' ? 0.9 : 1.4;
    this.hemi.intensity = this.baseHemi;
    this.hemi.color.set(themeKey === 'volcano' ? '#ffb08a' : '#ffffff');
    this.hemi.groundColor.set(th.dirt);
    this.sun.intensity = wet ? 0.9 : weather === 'sand' ? 1.4 : themeKey === 'volcano' ? 1.3 : themeKey === 'lunar' ? 3.2 : 2.6;
    this.sun.color.set(themeKey === 'volcano' ? '#ff9a6a' : weather === 'sand' ? '#ffd9a0' : '#fff1dc');
    this.sun.castShadow = !(wet || weather === 'blizzard');

    this.buildGround(G, terrain, th);
    this.addDecor(G, terrain, th);
    this.addMountains(G, terrain, th, themeKey);
    this.addSky(G, terrain, th, weather);
    this.addHurdles(G, terrain);
    this.addPickups(G, terrain);
    this.addFlags(G, terrain);
    this.weather.set(weather);
  }

  buildGround(G, T, th) {
    const rows = [
      { z: -70, dy: 18, c: 'far' }, { z: -36, dy: 7, c: 'grass2' }, { z: -16, dy: 2.2, c: 'grass2' },
      { z: -7, dy: 0.25, c: 'grass' }, { z: -3.4, dy: 0, c: 'grass' }, { z: -2.9, dy: -0.03, c: 'track' },
      { z: 0, dy: -0.04, c: 'track' }, { z: 2.9, dy: -0.03, c: 'track' }, { z: 3.4, dy: -0.05, c: 'grass' }, { z: 5.6, dy: -0.25, c: 'grass' },
      { z: 5.6, dy: -0.7, c: 'grass2', face: 1 }, { z: 5.6, dy: -4, c: 'dirt', face: 1 }, { z: 5.6, dy: -12, c: 'dirt2', face: 1 },
      { z: 5.6, dy: -60, c: 'dirt2', face: 1 },
    ];
    this.rows = rows;
    const x0 = -40, x1 = T.length + 90, step = 0.5;
    const cols = Math.ceil((x1 - x0) / step) + 1;
    const R = rows.length;
    const pos = new Float32Array(cols * R * 3), col = new Float32Array(cols * R * 3), uv = new Float32Array(cols * R * 2);
    const cc = {};
    for (const k of ['far', 'grass', 'grass2', 'track', 'dirt', 'dirt2']) cc[k] = new THREE.Color(th[k]);
    let p = 0, q = 0;
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * step;
      const h = T.baseH(x);
      for (let r = 0; r < R; r++) {
        const row = rows[r];
        const jitter = row.dy > 0 ? 0.55 + 0.9 * (T.noise(x * 0.045 + r * 13.3) * 0.5 + 0.5) : 1;
        let y = h + row.dy * jitter;
        if (row.face && r > 10) y += T.noise(x * 0.3 + r) * 0.5;
        pos[p] = x; pos[p + 1] = y; pos[p + 2] = row.z;
        const base = cc[row.c];
        const v = 0.88 + 0.24 * (T.noise(x * 0.35 + r * 7.7) * 0.5 + 0.5);
        col[p] = base.r * v; col[p + 1] = base.g * v; col[p + 2] = base.b * v;
        uv[q] = x / 2.2; uv[q + 1] = row.face ? y / 2.2 : row.z / 2.2;
        p += 3; q += 2;
      }
    }
    const idx = [];
    for (let i = 0; i < cols - 1; i++) for (let r = 0; r < R - 1; r++) {
      const a = i * R + r, b = (i + 1) * R + r;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: this.tex.ground, side: THREE.DoubleSide }));
    ground.receiveShadow = true;
    G.add(ground);

    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.02, 0.1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 }), Math.ceil(T.length / 5));
    let di = 0;
    for (let x = 2; x < T.length && di < dash.count; x += 5, di++) {
      tmpQ.setFromAxisAngle(Z, Math.atan(T.baseSlope(x)));
      tmpM.compose(tmpP.set(x, T.baseH(x) - 0.02, 0), tmpQ, tmpS.set(1, 1, 1));
      dash.setMatrixAt(di, tmpM);
    }
    dash.count = di;
    G.add(dash);
  }

  groundY(x, z) {
    const rows = this.rows, T = this.terrain;
    const h = T.baseH(x);
    for (let r = 0; r < 4; r++) {
      const a = rows[r], b = rows[r + 1];
      if (z >= a.z && z <= b.z) {
        const ja = 0.55 + 0.9 * (T.noise(x * 0.045 + r * 13.3) * 0.5 + 0.5);
        const jb = b.dy > 0 ? 0.55 + 0.9 * (T.noise(x * 0.045 + (r + 1) * 13.3) * 0.5 + 0.5) : 1;
        const t = (z - a.z) / (b.z - a.z);
        return h + a.dy * ja * (1 - t) + b.dy * jb * t;
      }
    }
    return h;
  }

  addDecor(G, T, th) {
    const rnd = mulberry(T.cfg.seed + 99);
    const n = Math.floor((T.length + 100) / 2.6);
    const parts = [];
    if (th.decor === 'cactus') {
      const a = new THREE.CylinderGeometry(0.32, 0.38, 3.2, 10); a.translate(0, 1.6, 0);
      const b = new THREE.CylinderGeometry(0.2, 0.22, 1.2, 8); b.translate(0.62, 2.0, 0);
      const c = new THREE.CylinderGeometry(0.22, 0.22, 0.5, 8); c.rotateZ(Math.PI / 2); c.translate(0.35, 1.45, 0);
      const m = lambert(th.tree);
      parts.push([a, m], [b, m], [c, m]);
    } else if (th.decor === 'rock' || th.decor === 'lava') {
      const a = new THREE.DodecahedronGeometry(1.2, 1); a.scale(1, 0.7, 1); a.translate(0, 0.3, 0);
      const b = new THREE.DodecahedronGeometry(0.6, 0); b.translate(1.3, 0.2, 0.4);
      parts.push([a, lambert(th.decor === 'lava' ? '#2a2320' : '#7c7c88', { flatShading: true })], [b, lambert(th.decor === 'lava' ? '#1d1817' : '#5f5f6b', { flatShading: true })]);
      if (th.decor === 'lava') {
        const glowC = new THREE.SphereGeometry(0.35, 8, 6); glowC.translate(0.5, 0.75, 0.4);
        parts.push([glowC, new THREE.MeshBasicMaterial({ color: '#ff6a1a' })]);
      }
    } else {
      const t1 = new THREE.ConeGeometry(1.5, 2.6, 9); t1.translate(0, 2.6, 0);
      const t2 = new THREE.ConeGeometry(1.15, 2.2, 9); t2.translate(0, 3.7, 0);
      const t3 = new THREE.ConeGeometry(0.75, 1.8, 9); t3.translate(0, 4.7, 0);
      const tr = new THREE.CylinderGeometry(0.2, 0.3, 1.6, 7); tr.translate(0, 0.8, 0);
      const leaf = lambert(th.tree);
      parts.push([t1, leaf], [t2, leaf], [t3, leaf], [tr, lambert(th.trunk)]);
      if (th.decor === 'snowpine') {
        const s1 = new THREE.ConeGeometry(0.85, 1.1, 9); s1.translate(0, 5.15, 0);
        const s2 = new THREE.ConeGeometry(1.2, 0.5, 9); s2.translate(0, 4.0, 0);
        const snow = lambert('#ffffff');
        parts.push([s1, snow], [s2, snow]);
      }
    }
    const meshes = parts.map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, n); im.castShadow = true; im.receiveShadow = true; G.add(im); return im; });
    const color = new THREE.Color();
    let i = 0;
    for (let x = -30; x < T.length + 70 && i < n; x += 1.6 + rnd() * 2.2, i++) {
      const z = -7.8 - rnd() * 30;
      const y = this.groundY(x, z) - 0.15;
      const s = 0.65 + rnd() * 0.85;
      tmpQ.setFromAxisAngle(Y, rnd() * 6.28);
      tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.set(s, s * (0.85 + rnd() * 0.4), s));
      color.setScalar(0.78 + rnd() * 0.4);
      meshes.forEach((m, k) => { m.setMatrixAt(i, tmpM); if (k === 0) m.setColorAt(i, color); });
    }
    meshes.forEach((m) => { m.count = i; });

    // grass tufts / pebbles along the track
    const tuftGeo = new THREE.ConeGeometry(0.07, 0.32, 4); tuftGeo.translate(0, 0.14, 0);
    const pebbleGeo = new THREE.DodecahedronGeometry(0.16, 0);
    const useTufts = !!th.tufts;
    const tm = new THREE.InstancedMesh(useTufts ? tuftGeo : pebbleGeo, lambert(useTufts ? th.tufts : th.dirt, { flatShading: !useTufts }), MOBILE ? 1500 : 3500);
    tm.receiveShadow = true;
    for (let k = 0; k < tm.count; k++) {
      const x = -20 + rnd() * (T.length + 60);
      const side = rnd() < 0.55;
      const z = side ? 3.3 + rnd() * 2.2 : -3.3 - rnd() * 3.6;
      const y = T.baseH(x) - 0.03;
      const s = 0.5 + rnd() * 0.7;
      tmpQ.setFromAxisAngle(new THREE.Vector3(rnd() - 0.5, 4, rnd() - 0.5).normalize(), rnd() * 6);
      tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.set(s, s * (useTufts ? 0.8 + rnd() * 0.7 : 0.6), s));
      tm.setMatrixAt(k, tmpM);
    }
    G.add(tm);
  }

  addMountains(G, T, th, key) {
    const rnd = mulberry(T.cfg.seed + 7);
    const geo = new THREE.ConeGeometry(1, 1, 7, 3);
    geo.translate(0, 0.5, 0);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i);
      if (y > 0.05 && y < 0.95) { pa.setX(i, pa.getX(i) * (0.85 + rnd() * 0.3)); pa.setZ(i, pa.getZ(i) * (0.85 + rnd() * 0.3)); }
    }
    geo.computeVertexNormals();
    const count = Math.ceil((T.length + 500) / 28);
    const M = new THREE.InstancedMesh(geo, lambert(th.far, { flatShading: true }), count);
    let snowCaps = null;
    if (key === 'glacier' || key === 'meadow' || key === 'forest') {
      const cap = new THREE.ConeGeometry(0.32, 0.32, 7); cap.translate(0, 0.84, 0);
      snowCaps = new THREE.InstancedMesh(cap, lambert('#f4f8ff', { flatShading: true }), count);
      G.add(snowCaps);
    }
    let i = 0;
    for (let x = -180; x < T.length + 300 && i < count; x += 28 + rnd() * 40, i++) {
      const z = -120 - rnd() * 110;
      const r = 40 + rnd() * 60, h = 35 + rnd() * 70;
      tmpQ.setFromAxisAngle(Y, rnd() * 6.28);
      tmpM.compose(tmpP.set(x, T.baseH(Math.max(0, Math.min(T.length, x))) - 30, z), tmpQ, tmpS.set(r, h, r));
      M.setMatrixAt(i, tmpM);
      if (snowCaps) snowCaps.setMatrixAt(i, tmpM);
    }
    M.count = i; if (snowCaps) snowCaps.count = i;
    G.add(M);
  }

  addSky(G, T, th, weather) {
    const rnd = mulberry(T.cfg.seed + 3);
    this.stars = null; this.earth = null;
    if (th.clouds) {
      const dark = weather === 'storm' || weather === 'rain';
      const gap = dark ? 22 : 45;
      const geo = new THREE.IcosahedronGeometry(1, 2);
      const per = 6;
      const clusters = Math.ceil((T.length + 400) / gap);
      const C = new THREE.InstancedMesh(geo, lambert(th.clouds, { emissive: dark ? '#000000' : '#667788', emissiveIntensity: dark ? 0 : 0.3 }), clusters * per);
      let i = 0;
      for (let c = 0; c < clusters; c++) {
        const cx = -100 + c * gap + rnd() * 20;
        const cy = T.baseH(Math.max(0, Math.min(T.length, cx))) + (dark ? 26 : 40) + rnd() * 20;
        const cz = -70 - rnd() * 90;
        for (let k = 0; k < per; k++) {
          const s = 5 + rnd() * 6;
          tmpQ.identity();
          tmpM.compose(tmpP.set(cx + (k - per / 2) * 4.5 + rnd() * 3, cy + rnd() * 3, cz + rnd() * 6), tmpQ, tmpS.set(s * 1.3, s * 0.55, s));
          C.setMatrixAt(i++, tmpM);
        }
      }
      C.count = i;
      G.add(C);
    }
    if (th.stars) {
      const n = 1400, p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = Math.PI + rnd() * Math.PI, e = 0.05 + rnd() * 1.4;
        p[i * 3] = Math.cos(a) * Math.cos(e) * 450; p[i * 3 + 1] = Math.sin(e) * 450; p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 450;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false }));
      G.add(this.stars);
      const earth = new THREE.Mesh(new THREE.SphereGeometry(18, 32, 20), new THREE.MeshStandardMaterial({ color: '#3a7bd5', emissive: '#1a4a8a', emissiveIntensity: 0.7, roughness: 0.8, fog: false }));
      earth.position.set(60, 150, -400);
      this.earth = earth;
      G.add(earth);
    }
  }

  addHurdles(G, T) {
    const tex = this.tex;
    const logMat = [new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.95 }), new THREE.MeshStandardMaterial({ map: tex.ring, roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: tex.ring, roughness: 0.9 })];
    const rockMat = new THREE.MeshStandardMaterial({ color: this.themeKey === 'volcano' ? '#2f2a28' : this.themeKey === 'glacier' ? '#8fa3b5' : '#8a8279', roughness: 0.95, flatShading: true });
    const crateMat = new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.85 });
    const rampMat = new THREE.MeshStandardMaterial({ map: tex.stripes, roughness: 0.6, metalness: 0.2 });
    const metal = new THREE.MeshStandardMaterial({ color: '#555b63', metalness: 0.8, roughness: 0.4 });
    for (const hd of T.hurdles) {
      const g = new THREE.Group();
      const y = T.baseH(hd.x);
      const ang = Math.atan(T.baseSlope(hd.x));
      if (hd.type === 'log') {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 6.6, 18), logMat);
        m.rotation.x = Math.PI / 2; m.position.y = 0.25;
        g.add(m);
      } else if (hd.type === 'rock') {
        for (const z of [-2.1, -0.4, 1.4, 2.6]) {
          const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 + hd.seed * 0.2, 1), rockMat);
          r.scale.set(1.05, 0.8, 0.95); r.position.set((hd.seed - 0.5) * 0.3, 0.05, z + hd.seed * 0.4); r.rotation.set(hd.seed * 3, z, 0);
          g.add(r);
        }
      } else if (hd.type === 'crate') {
        for (let k = -2; k <= 2; k++) {
          const c = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.74, 1.05), crateMat);
          c.position.set(0, 0.37, k * 1.15); c.rotation.y = (k * 0.07) + hd.seed * 0.1;
          g.add(c);
        }
      } else if (hd.type === 'ramp') {
        const s = new THREE.Shape([new THREE.Vector2(-3.05, -0.05), new THREE.Vector2(0, 1.35), new THREE.Vector2(0.15, 1.35), new THREE.Vector2(0.25, -0.05)]);
        const geo = new THREE.ExtrudeGeometry(s, { depth: 5.4, bevelEnabled: false });
        geo.translate(0, 0, -2.7);
        g.add(new THREE.Mesh(geo, rampMat));
        for (const z of [-2.4, 0, 2.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.35, 0.1), metal); p.position.set(0.1, 0.65, z); g.add(p); }
      }
      g.position.set(hd.x, y, 0);
      g.rotation.z = ang;
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      G.add(g);
    }
  }

  addPickups(G, T) {
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.09, 28);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({ color: '#ffc531', metalness: 1, roughness: 0.25, emissive: '#7a5200', emissiveIntensity: 0.35 });
    this.coinMeshes = [];
    for (let l = 0; l < 2; l++) {
      const im = new THREE.InstancedMesh(coinGeo, coinMat, Math.max(1, T.coins.length));
      im.castShadow = true;
      G.add(im);
      this.coinMeshes.push(im);
    }
    const mkFuel = () => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.78, 0.36), std('#d9261f', { roughness: 0.3, metalness: 0.4 }));
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.38), std('#f2f2f2'));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 10), std('#ffd23a', { metalness: 0.6 }));
      cap.position.set(0.18, 0.46, 0);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 12, Math.PI), std('#9e1c16'));
      handle.position.set(-0.1, 0.39, 0);
      g.add(body, band, cap, handle);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      return g;
    };
    const mkNitro = () => {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.8, 16), std('#2ee6ff', { emissive: '#0a8099', emissiveIntensity: 1.2, metalness: 0.5, roughness: 0.2 }));
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.25, 16), std('#f2f2f2', { metalness: 0.8 }));
      t.position.y = 0.52;
      g.add(b, t);
      g.rotation.z = -0.4;
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      return g;
    };
    this.fuelMeshes = []; this.nitroMeshes = [];
    for (let l = 0; l < 2; l++) {
      this.fuelMeshes.push(T.fuels.map((f) => { const m = mkFuel(); m.position.set(f.x, f.y, LANES[l]); G.add(m); return m; }));
      this.nitroMeshes.push(T.nitros.map((f) => { const m = mkNitro(); m.position.set(f.x, f.y, LANES[l]); G.add(m); return m; }));
    }
  }

  addFlags(G, T) {
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8);
    poleGeo.translate(0, 1.6, 0);
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 3.2, 0, 1.3, 2.85, 0, 0, 2.5, 0], 3));
    flagGeo.computeVertexNormals();
    const poleMat = std('#e9e9e9', { metalness: 0.6 });
    const flagMat = new THREE.MeshBasicMaterial({ color: '#ffd23a', side: THREE.DoubleSide });
    for (const x of T.checkpoints.slice(1)) {
      const y = T.baseH(x);
      const p = new THREE.Mesh(poleGeo, poleMat); p.position.set(x, y, -3.5); p.castShadow = true;
      const f = new THREE.Mesh(flagGeo, flagMat); f.position.set(x, y, -3.5);
      G.add(p, f);
    }
    const fx = T.length, fy = T.baseH(fx);
    const postGeo = new THREE.BoxGeometry(0.35, 5, 0.35); postGeo.translate(0, 2.5, 0);
    for (const z of [-3.4, 3.4]) {
      const p = new THREE.Mesh(postGeo, std('#f2f2f2')); p.position.set(fx, fy, z); p.castShadow = true; G.add(p);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.0, 7.1), new THREE.MeshStandardMaterial({ map: this.tex.checker }));
    banner.position.set(fx, fy + 5, 0); banner.castShadow = true;
    G.add(banner);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(1, 5.6), new THREE.MeshStandardMaterial({ map: this.tex.checker }));
    line.rotation.x = -Math.PI / 2;
    line.position.set(fx, fy + 0.02, 0);
    line.receiveShadow = true;
    G.add(line);
  }

  // ---------- cars ----------
  setCars(defs) {
    for (const c of this.cars) this.scene.remove(c.mesh.root);
    this.cars = defs.map((def, i) => {
      const mesh = buildCarMesh(def, i);
      this.scene.add(mesh.root);
      return { mesh, lane: LANES[i] };
    });
    this.camState = [null, null];
  }

  syncCar(i, car, visible = true) {
    const v = this.cars[i];
    if (!v) return;
    const { root, wheels, struts } = v.mesh;
    root.visible = visible;
    root.position.set(car.x, car.y, v.lane);
    root.rotation.z = car.a;
    for (let k = 0; k < 2; k++) {
      const wl = car.wheelLocal(k);
      wheels[k].position.set(wl.x, wl.y, 0);
      wheels[k].children.forEach((w) => { w.rotation.z = car.wheelSpin[k]; });
      const anchorY = car.spec.wheels[k].y + 0.2;
      const len = Math.max(0.1, anchorY - wl.y);
      struts[k].position.set(wl.x, (anchorY + wl.y) / 2, 0);
      struts[k].scale.y = len;
    }
  }

  setGhost(i, on) {
    const c = this.cars[i];
    if (!c || c.ghost === on) return;
    c.ghost = on;
    for (const m of c.mesh.mats) {
      if (m.userData.op === undefined) { m.userData.op = m.opacity; m.userData.tr = m.transparent; }
      m.transparent = on || m.userData.tr; m.opacity = on ? 0.3 : m.userData.op; m.depthWrite = !on;
    }
    c.mesh.root.traverse((o) => { if (o.isMesh) o.castShadow = !on; });
  }

  updatePickups(players, dt) {
    this.time += dt;
    this.weather.update(dt);
    const T = this.terrain;
    tmpQ.setFromAxisAngle(Y, this.time * 2.4);
    for (let l = 0; l < this.coinMeshes.length; l++) {
      const im = this.coinMeshes[l];
      const p = players[l];
      for (let i = 0; i < T.coins.length; i++) {
        const c = T.coins[i];
        const s = !p || p.coinTaken[i] ? 0 : 1;
        tmpM.compose(tmpP.set(c.x, c.y + Math.sin(this.time * 3 + i) * 0.08, LANES[l]), tmpQ, tmpS.set(s, s, s));
        im.setMatrixAt(i, tmpM);
      }
      im.instanceMatrix.needsUpdate = true;
    }
    for (let l = 0; l < this.fuelMeshes.length; l++) {
      const p = players[l];
      this.fuelMeshes[l].forEach((m, i) => {
        m.visible = !!p && !p.fuelTaken[i];
        m.rotation.y = Math.sin(this.time * 2 + i) * 0.5;
        m.position.y = T.fuels[i].y + Math.sin(this.time * 2.5 + i) * 0.1;
      });
      this.nitroMeshes[l].forEach((m, i) => {
        m.visible = !!p && !p.nitroTaken[i];
        m.rotation.y = this.time * 2;
      });
    }
    const f = this.weather.flash;
    this.hemi.intensity = this.baseHemi + f * 4;
    this.renderer.toneMappingExposure = 1.05 + f * 0.9;
  }

  // ---------- cameras ----------
  updateCamera(i, car, lane, dt, aspect, cinematic = false) {
    const cam = this.cams[i];
    const sp = Math.max(0, car.vx);
    const narrow = aspect < 1.2;
    const big = (car.spec.radius || 0.42) > 0.6 ? 2.5 : 0;
    const tall = aspect < 0.8; // phone held upright
    const dist = (tall ? 23 : narrow ? 16 : 11.5) + big + sp * (tall ? 0.4 : 0.28);
    const look = (tall ? 1.2 : narrow ? 3.5 : 6) + sp * (tall ? 0.12 : 0.3);
    // keep the climb ahead in view: rise with the terrain in front of the car
    const T = this.terrain;
    const ahead = T ? Math.max(T.baseH(Math.min(T.length + 60, car.x + look * 1.6)), T.baseH(Math.min(T.length + 60, car.x + look))) : car.y;
    const lift = Math.max(0, Math.min(9, ahead - car.y));
    const want = {
      px: car.x + look * 0.55 + (cinematic ? Math.sin(this.time * 0.25) * 5 - 3 : 0),
      py: car.y + 3.2 + lift * 0.75 + big * 0.4 + sp * 0.06 + (cinematic ? 1.2 : 0),
      pz: lane + dist + lift * 0.4,
      lx: car.x + look,
      ly: car.y + 0.8 + lift * 0.45,
    };
    let s = this.camState[i];
    if (!s) s = this.camState[i] = { ...want };
    const k = 1 - Math.exp(-dt * 4.5);
    const ky = 1 - Math.exp(-dt * 3);
    s.px += (want.px - s.px) * k; s.pz += (want.pz - s.pz) * k; s.lx += (want.lx - s.lx) * k;
    s.py += (want.py - s.py) * ky; s.ly += (want.ly - s.ly) * ky;
    s.lane = lane;
    cam.position.set(s.px, s.py, s.pz);
    cam.lookAt(s.lx, s.ly, lane * 0.5);
    cam.aspect = aspect;
    cam.fov = narrow ? 55 : 46;
    cam.updateProjectionMatrix();
  }

  render(views, ghosting = false) {
    const r = this.renderer;
    const H = innerHeight;
    r.setScissorTest(true);
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      const s = this.camState[i];
      if (s) {
        this.sun.position.set(s.lx - 22, s.ly + 45, (s.lane || 0) + 30);
        this.sun.target.position.set(s.lx - 2, s.ly - 1, s.lane || 0);
        this.weather.follow(s.lx, s.ly, s.lane || 0);
        if (this.stars) this.stars.position.set(this.cams[i].position.x, this.cams[i].position.y - 50, 0);
        if (this.earth) this.earth.position.set(this.cams[i].position.x + 60, this.cams[i].position.y + 150, -400);
      }
      r.setViewport(v.x, H - v.y - v.h, v.w, v.h);
      r.setScissor(v.x, H - v.y - v.h, v.w, v.h);
      if (ghosting) this.cars.forEach((_, k) => this.setGhost(k, k !== i));
      r.render(this.scene, this.cams[i]);
    }
  }
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
