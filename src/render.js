import * as THREE from 'three';
import { THEMES } from '../shared/levels.js';
import { CAR, HEAD } from './physics.js';

export const LANES = [1.15, -1.15]; // z of player 1 and player 2
export const PLAYER_COLORS = ['#ff5a36', '#20b8ff'];

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

function skyTexture(top, bottom) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top); grd.addColorStop(0.75, bottom); grd.addColorStop(1, bottom);
  g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function checkerTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) {
    g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
    g.fillRect(x * 32, y * 32, 32, 32);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.55, metalness: 0.1, ...extra });

// ---------- buggy model ----------
function buildCarMesh(color) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = std(color, { roughness: 0.35 });
  const dark = lambert('#22252c');
  const metal = std('#c8ccd4', { metalness: 0.7, roughness: 0.3 });

  const add = (geo, mat, x, y, z = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.z = rz;
    body.add(m); return m;
  };
  add(new THREE.BoxGeometry(2.3, 0.36, 1.2), paint, 0, -0.06);
  add(new THREE.BoxGeometry(0.75, 0.26, 1.1), paint, 1.2, 0.02, 0, -0.32);   // nose
  add(new THREE.BoxGeometry(0.55, 0.12, 1.24), dark, 1.33, -0.18);           // bumper
  add(new THREE.BoxGeometry(0.62, 0.46, 0.9), dark, -1.0, 0.24);             // engine
  add(new THREE.BoxGeometry(0.5, 0.06, 1.3), paint, -1.05, 0.5, 0, 0.12);    // spoiler
  add(new THREE.BoxGeometry(0.45, 0.42, 0.62), lambert('#30343c'), -0.42, 0.3); // seat
  for (const z of [-0.22, 0.22]) {
    const ex = add(new THREE.CylinderGeometry(0.06, 0.07, 0.5, 6), metal, -1.38, 0.35, z, 0.9);
    ex.rotation.x = 0;
  }
  // roll cage
  const bar = (x1, y1, x2, y2, z) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const m = add(new THREE.CylinderGeometry(0.045, 0.045, len, 6), metal, (x1 + x2) / 2, (y1 + y2) / 2, z);
    m.rotation.z = Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2;
  };
  for (const z of [-0.52, 0.52]) {
    bar(-0.72, 0.12, -0.62, 0.95, z);
    bar(-0.62, 0.95, 0.3, 0.9, z);
    bar(0.3, 0.9, 0.62, 0.14, z);
  }
  const top = add(new THREE.CylinderGeometry(0.045, 0.045, 1.04, 6), metal, -0.62, 0.95, 0);
  top.rotation.x = Math.PI / 2;
  const top2 = add(new THREE.CylinderGeometry(0.045, 0.045, 1.04, 6), metal, 0.3, 0.9, 0);
  top2.rotation.x = Math.PI / 2;
  // driver
  add(new THREE.CapsuleGeometry(0.2, 0.25, 4, 8), lambert('#f4f1ea'), -0.3, 0.45);
  const helmet = add(new THREE.SphereGeometry(HEAD.r, 14, 10), std(color, { roughness: 0.25 }), HEAD.x, HEAD.y);
  helmet.scale.set(1, 0.95, 0.95);
  add(new THREE.BoxGeometry(0.12, 0.13, 0.34), std('#0e1726', { roughness: 0.1, metalness: 0.5 }), HEAD.x + 0.2, HEAD.y);
  add(new THREE.BoxGeometry(0.12, 0.05, 0.42), lambert('#ffffff'), HEAD.x, HEAD.y + 0.18); // helmet stripe
  // headlights
  for (const z of [-0.38, 0.38]) add(new THREE.BoxGeometry(0.06, 0.1, 0.18), new THREE.MeshBasicMaterial({ color: '#fff7c2' }), 1.56, -0.05, z);

  // wheels
  const tireGeo = new THREE.CylinderGeometry(CAR.radius, CAR.radius, 0.34, 18);
  tireGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.36, 8);
  hubGeo.rotateX(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.62, 0.09, 0.37);
  const tireMat = lambert('#1c1d21');
  const wheels = [];
  const struts = [];
  for (let i = 0; i < 2; i++) {
    const pair = new THREE.Group();
    for (const z of [-0.72, 0.72]) {
      const w = new THREE.Group();
      w.position.z = z;
      w.add(new THREE.Mesh(tireGeo, tireMat));
      w.add(new THREE.Mesh(hubGeo, metal));
      w.add(new THREE.Mesh(spokeGeo, paint));
      const sp2 = new THREE.Mesh(spokeGeo, paint); sp2.rotation.z = Math.PI / 2; w.add(sp2);
      pair.add(w);
    }
    root.add(pair);
    wheels.push(pair);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), dark);
    root.add(strut);
    struts.push(strut);
  }
  const mats = new Set();
  root.traverse((o) => { if (o.material) mats.add(o.material); });
  return { root, wheels, struts, mats: [...mats] };
}

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.hemi = new THREE.HemisphereLight('#ffffff', '#6b5a48', 1.7);
    this.sun = new THREE.DirectionalLight('#fff4e0', 2.2);
    this.sun.position.set(-30, 60, 40);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.cams = [0, 1].map(() => new THREE.PerspectiveCamera(48, 1, 0.5, 600));
    this.camState = [null, null];
    this.stageGroup = null;
    this.cars = [];
    this.blob = blobTexture();
    this.checker = checkerTexture();
    this.time = 0;
  }

  resize() {
    this.renderer.setSize(innerWidth, innerHeight, false);
  }

  // ---------- stage geometry ----------
  setStage(terrain, themeKey, laneCount = 2) {
    if (this.stageGroup) {
      this.scene.remove(this.stageGroup);
      this.stageGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    const th = THEMES[themeKey] || THEMES.meadow;
    this.theme = th;
    this.terrain = terrain;
    const G = new THREE.Group();
    this.stageGroup = G;
    this.scene.add(G);
    this.scene.background = skyTexture(th.sky[0], th.sky[1]);
    this.scene.fog = new THREE.Fog(th.fog, 70, 300);
    this.hemi.intensity = themeKey === 'lunar' ? 0.9 : 1.7;
    this.sun.intensity = themeKey === 'lunar' ? 2.6 : 2.2;

    const T = terrain;
    const rows = [
      { z: -70, dy: 18, c: 'far' }, { z: -36, dy: 7, c: 'grass2' }, { z: -16, dy: 2.2, c: 'grass2' },
      { z: -7, dy: 0.25, c: 'grass' }, { z: -3.3, dy: 0, c: 'grass' }, { z: -2.7, dy: -0.04, c: 'track' },
      { z: 2.7, dy: -0.04, c: 'track' }, { z: 3.3, dy: 0, c: 'grass' }, { z: 5.6, dy: 0, c: 'grass' },
      { z: 5.6, dy: -0.7, c: 'grass2' }, { z: 5.6, dy: -4, c: 'dirt' }, { z: 5.6, dy: -12, c: 'dirt2' },
      { z: 5.6, dy: -60, c: 'dirt2' },
    ];
    this.rows = rows;
    const x0 = -40, x1 = T.length + 90, step = 1;
    const cols = Math.ceil((x1 - x0) / step) + 1;
    const pos = new Float32Array(cols * rows.length * 3);
    const col = new Float32Array(cols * rows.length * 3);
    const cc = {};
    for (const k of ['far', 'grass', 'grass2', 'track', 'dirt', 'dirt2']) cc[k] = new THREE.Color(th[k]);
    let p = 0;
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * step;
      const h = T.h(x);
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        const jitter = row.dy > 0 ? (0.55 + 0.9 * (T.noise(x * 0.045 + r * 13.3) * 0.5 + 0.5)) : 1;
        // strata stripes on the cliff face
        let y = h + row.dy * jitter;
        if (row.c === 'dirt' && r > 0) y += T.noise(x * 0.3 + 5) * 0.4;
        pos[p] = x; pos[p + 1] = y; pos[p + 2] = row.z;
        const base = cc[row.c];
        const v = 0.9 + 0.2 * (T.noise(x * 0.9 + r * 7.7) * 0.5 + 0.5);
        col[p] = base.r * v; col[p + 1] = base.g * v; col[p + 2] = base.b * v;
        p += 3;
      }
    }
    const idx = [];
    for (let i = 0; i < cols - 1; i++) {
      for (let r = 0; r < rows.length - 1; r++) {
        const a = i * rows.length + r, b = (i + 1) * rows.length + r;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
    G.add(ground);

    // lane stripes (dashed centre line)
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.03, 0.12), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }), Math.ceil(T.length / 5));
    let di = 0;
    for (let x = 2; x < T.length && di < dash.count; x += 5, di++) {
      tmpQ.setFromAxisAngle(Z, Math.atan(T.slope(x)));
      tmpM.compose(tmpP.set(x, T.h(x) + 0.0, 0), tmpQ, tmpS.set(1, 1, 1));
      dash.setMatrixAt(di, tmpM);
    }
    dash.count = di;
    G.add(dash);

    this.addDecor(G, T, th, themeKey);
    this.addMountains(G, T, th);
    this.addPickups(G, T, laneCount);
    this.addFlags(G, T);
  }

  groundY(x, z) {
    const rows = this.rows, T = this.terrain;
    const h = T.h(x);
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

  addDecor(G, T, th, key) {
    const rnd = mulberry(T.cfg.seed + 99);
    const n = Math.floor((T.length + 100) / 3.2);
    let geoA, geoB, matA, matB;
    if (key === 'cactus') { /* unused */ }
    if (th.decor === 'cactus') {
      geoA = new THREE.CylinderGeometry(0.35, 0.4, 3.2, 7); geoA.translate(0, 1.6, 0);
      geoB = new THREE.CylinderGeometry(0.22, 0.25, 1.4, 6); geoB.translate(0.6, 1.9, 0);
      matA = lambert(th.tree); matB = lambert(th.tree);
    } else if (th.decor === 'rock') {
      geoA = new THREE.DodecahedronGeometry(1.2, 0); geoA.translate(0, 0.4, 0);
      geoB = new THREE.DodecahedronGeometry(0.6, 0); geoB.translate(1.2, 0.2, 0.3);
      matA = lambert('#7c7c88'); matB = lambert('#5f5f6b');
    } else {
      geoA = new THREE.ConeGeometry(1.4, 4.2, 7); geoA.translate(0, 3.4, 0);
      geoB = new THREE.CylinderGeometry(0.22, 0.3, 1.4, 6); geoB.translate(0, 0.7, 0);
      matA = lambert(th.decor === 'snowpine' ? '#3d7a66' : th.tree);
      matB = lambert(th.trunk);
    }
    const A = new THREE.InstancedMesh(geoA, matA, n);
    const B = new THREE.InstancedMesh(geoB, matB, n);
    let snow;
    if (th.decor === 'snowpine') {
      const sg = new THREE.ConeGeometry(0.85, 1.6, 7); sg.translate(0, 5.0, 0);
      snow = new THREE.InstancedMesh(sg, lambert('#ffffff'), n);
    }
    const color = new THREE.Color();
    let i = 0;
    for (let x = -30; x < T.length + 70 && i < n; x += 2 + rnd() * 2.5, i++) {
      const z = -7.5 - rnd() * 26;
      const y = this.groundY(x, z) - 0.2;
      const s = 0.7 + rnd() * 0.9;
      tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
      tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.set(s, s * (0.8 + rnd() * 0.5), s));
      A.setMatrixAt(i, tmpM); B.setMatrixAt(i, tmpM);
      if (snow) snow.setMatrixAt(i, tmpM);
      color.setScalar(0.8 + rnd() * 0.35);
      A.setColorAt(i, color);
    }
    A.count = B.count = i;
    if (snow) { snow.count = i; G.add(snow); }
    G.add(A, B);
  }

  addMountains(G, T, th) {
    const rnd = mulberry(T.cfg.seed + 7);
    const geo = new THREE.ConeGeometry(1, 1, 6);
    geo.translate(0, 0.5, 0);
    const count = Math.ceil((T.length + 400) / 55);
    const M = new THREE.InstancedMesh(geo, lambert(th.far), count * 2);
    let i = 0;
    for (let x = -150; x < T.length + 250 && i < count * 2; x += 30 + rnd() * 40) {
      const z = -110 - rnd() * 90;
      const r = 40 + rnd() * 50, h = 30 + rnd() * 55;
      tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
      tmpM.compose(tmpP.set(x, T.h(Math.max(0, Math.min(T.length, x))) - 25, z), tmpQ, tmpS.set(r, h, r));
      M.setMatrixAt(i++, tmpM);
    }
    M.count = i;
    G.add(M);
  }

  addPickups(G, T, laneCount) {
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({ color: '#ffc531', metalness: 0.65, roughness: 0.3, emissive: '#6b4a00', emissiveIntensity: 0.6 });
    this.coinMeshes = [];
    for (let l = 0; l < laneCount; l++) {
      const im = new THREE.InstancedMesh(coinGeo, coinMat, T.coins.length);
      G.add(im);
      this.coinMeshes.push(im);
    }
    const mkFuel = () => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.36), std('#e8322a', { roughness: 0.35 }));
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.16, 0.38), lambert('#ffffff'));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 6), lambert('#ffd23a'));
      cap.position.set(0.18, 0.46, 0);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.1), lambert('#9e1c16'));
      handle.position.set(-0.1, 0.44, 0);
      g.add(body, band, cap, handle);
      return g;
    };
    const mkNitro = () => {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.8, 10), std('#2ee6ff', { emissive: '#0a6b80', emissiveIntensity: 0.9 }));
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.25, 10), lambert('#ffffff'));
      t.position.y = 0.52;
      g.add(b, t);
      g.rotation.z = -0.4;
      return g;
    };
    this.fuelMeshes = []; this.nitroMeshes = [];
    for (let l = 0; l < laneCount; l++) {
      this.fuelMeshes.push(T.fuels.map((f) => { const m = mkFuel(); m.position.set(f.x, f.y, LANES[l]); G.add(m); return m; }));
      this.nitroMeshes.push(T.nitros.map((f) => { const m = mkNitro(); m.position.set(f.x, f.y, LANES[l]); G.add(m); return m; }));
    }
  }

  addFlags(G, T) {
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.07, 3.2, 6);
    poleGeo.translate(0, 1.6, 0);
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 3.2, 0, 1.3, 2.85, 0, 0, 2.5, 0], 3));
    flagGeo.computeVertexNormals();
    const poleMat = lambert('#e9e9e9');
    const flagMat = new THREE.MeshBasicMaterial({ color: '#ffd23a', side: THREE.DoubleSide });
    for (const x of T.checkpoints.slice(1)) {
      const y = T.h(x);
      const p = new THREE.Mesh(poleGeo, poleMat); p.position.set(x, y, -3.4);
      const f = new THREE.Mesh(flagGeo, flagMat); f.position.set(x, y, -3.4);
      G.add(p, f);
    }
    // finish arch
    const fx = T.length, fy = T.h(fx);
    const postGeo = new THREE.BoxGeometry(0.35, 5, 0.35); postGeo.translate(0, 2.5, 0);
    for (const z of [-3.3, 3.3]) {
      const p = new THREE.Mesh(postGeo, lambert('#f2f2f2')); p.position.set(fx, fy, z); G.add(p);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.0, 7), new THREE.MeshBasicMaterial({ map: this.checker }));
    banner.position.set(fx, fy + 5, 0);
    G.add(banner);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(1, 5.4), new THREE.MeshBasicMaterial({ map: this.checker }));
    line.rotation.x = -Math.PI / 2;
    line.position.set(fx, fy + 0.05, 0);
    G.add(line);
  }

  // ---------- cars ----------
  setCars(n) {
    for (const c of this.cars) { this.scene.remove(c.mesh.root); this.scene.remove(c.shadow); }
    this.cars = [];
    for (let i = 0; i < n; i++) {
      const mesh = buildCarMesh(PLAYER_COLORS[i]);
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), new THREE.MeshBasicMaterial({ map: this.blob, transparent: true, depthWrite: false }));
      this.scene.add(mesh.root, shadow);
      this.cars.push({ mesh, shadow, lane: LANES[i] });
    }
    this.camState = [null, null];
  }

  syncCar(i, car, visible = true) {
    const v = this.cars[i];
    if (!v) return;
    const { root, wheels, struts } = v.mesh;
    root.visible = visible;
    v.shadow.visible = visible;
    root.position.set(car.x, car.y, v.lane);
    root.rotation.z = car.a;
    for (let k = 0; k < 2; k++) {
      const wl = car.wheelLocal(k);
      wheels[k].position.set(wl.x, wl.y, 0);
      wheels[k].children.forEach((w) => { w.rotation.z = car.wheelSpin[k]; });
      const anchorY = CAR.wheels[k].y + 0.25;
      const len = Math.max(0.1, anchorY - wl.y);
      struts[k].position.set(wl.x, (anchorY + wl.y) / 2, 0);
      struts[k].scale.y = len;
    }
    const T = this.terrain;
    const gy = T.h(car.x);
    const n = T.normal(car.x);
    const height = Math.max(0, car.y - gy);
    v.shadow.position.set(car.x, gy + 0.06, v.lane);
    tmpP.set(n.x, n.y, 0);
    v.shadow.quaternion.setFromUnitVectors(Z, tmpP);
    const k = Math.max(0.25, 1 - height * 0.12);
    v.shadow.scale.set(k, k, 1);
    v.shadow.material.opacity = k;
  }

  updatePickups(players, dt) {
    this.time += dt;
    const T = this.terrain;
    const spin = this.time * 2.4;
    tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin);
    for (let l = 0; l < this.coinMeshes.length; l++) {
      const im = this.coinMeshes[l];
      const taken = players[l] ? players[l].coinTaken : null;
      for (let i = 0; i < T.coins.length; i++) {
        const c = T.coins[i];
        const s = taken && taken[i] ? 0 : 1;
        tmpM.compose(tmpP.set(c.x, c.y + Math.sin(this.time * 3 + i) * 0.08, LANES[l]), tmpQ, tmpS.set(s, s, s));
        im.setMatrixAt(i, tmpM);
      }
      im.instanceMatrix.needsUpdate = true;
    }
    for (let l = 0; l < this.fuelMeshes.length; l++) {
      const p = players[l];
      this.fuelMeshes[l].forEach((m, i) => {
        m.visible = !(p && p.fuelTaken[i]);
        m.rotation.y = Math.sin(this.time * 2 + i) * 0.5;
        m.position.y = T.fuels[i].y + Math.sin(this.time * 2.5 + i) * 0.1;
      });
      this.nitroMeshes[l].forEach((m, i) => {
        m.visible = !(p && p.nitroTaken[i]);
        m.rotation.y = this.time * 2;
      });
    }
  }

  // ---------- cameras ----------
  updateCamera(i, car, lane, dt, aspect, cinematic = false) {
    const cam = this.cams[i];
    const sp = Math.max(0, car.vx);
    const narrow = aspect < 1.2;
    const dist = (narrow ? 16 : 11.5) + sp * 0.28;
    const look = (narrow ? 3.5 : 6) + sp * 0.3;
    const want = {
      px: car.x + look * 0.55 + (cinematic ? Math.sin(this.time * 0.25) * 5 - 3 : 0),
      py: car.y + 3.4 + sp * 0.06 + (cinematic ? 1.5 : 0),
      pz: lane + dist,
      lx: car.x + look,
      ly: car.y + 0.8,
    };
    let s = this.camState[i];
    if (!s) s = this.camState[i] = { ...want };
    const k = 1 - Math.exp(-dt * 4.5);
    const ky = 1 - Math.exp(-dt * 3);
    s.px += (want.px - s.px) * k; s.pz += (want.pz - s.pz) * k; s.lx += (want.lx - s.lx) * k;
    s.py += (want.py - s.py) * ky; s.ly += (want.ly - s.ly) * ky;
    cam.position.set(s.px, s.py, s.pz);
    cam.lookAt(s.lx, s.ly, lane * 0.5);
    cam.aspect = aspect;
    cam.fov = narrow ? 55 : 46;
    cam.updateProjectionMatrix();
  }

  // in split-screen, the opponent is drawn see-through in your view
  setGhost(i, on) {
    const c = this.cars[i];
    if (!c || c.ghost === on) return;
    c.ghost = on;
    for (const m of c.mesh.mats) { m.transparent = on; m.opacity = on ? 0.35 : 1; m.depthWrite = !on; }
  }

  render(views, ghosting = false) {
    const r = this.renderer;
    const H = innerHeight;
    r.setScissorTest(true);
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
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
