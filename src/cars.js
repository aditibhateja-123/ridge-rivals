// The garage: 6 cars, each with its own physics spec and a detailed 3D model.
import * as THREE from 'three';

export const PLAYER_ACCENT = ['#ff5a36', '#20b8ff'];

export const CARS = [
  {
    id: 'scout', name: 'Scout Buggy', price: 0, blurb: 'Light, nimble, easy to flip.',
    paint: ['#ff5a36', '#1fa8f0'],
    spec: {},
  },
  {
    id: 'hopper', name: 'Dune Hopper', price: 300, blurb: '4x4 with grip and a big tank.',
    paint: ['#b8532c', '#2f78b8'],
    spec: {
      mass: 260, inertia: 240, wheels: [{ x: -1.1, y: -0.05 }, { x: 1.1, y: -0.05 }], radius: 0.47, rest: 0.42,
      k: 10500, c: 1200, power: 17000, fmax: 3000, gripMul: 1.12, airTorque: 1700, fuelUse: 0.8, drag: 1.2,
      hull: [[-1.55, -0.28], [1.62, -0.25], [1.66, 0.28], [-1.55, 0.9], [-1.3, 0.98], [0.45, 0.95]],
      head: { x: -0.4, y: 0.98, r: 0.16 },
    },
  },
  {
    id: 'fox', name: 'Rally Fox', price: 800, blurb: 'Fast rally hatch, low and stiff.',
    paint: ['#e8402a', '#1e6fd8'],
    spec: {
      mass: 210, inertia: 170, wheels: [{ x: -1.0, y: -0.08 }, { x: 1.05, y: -0.08 }], radius: 0.38, rest: 0.3,
      k: 12000, c: 1100, power: 21000, fmax: 2900, gripMul: 1.02, airTorque: 1300, fuelUse: 1.05, drag: 0.85,
      hull: [[-1.45, -0.22], [1.6, -0.22], [1.65, 0.05], [-1.48, 0.45], [-0.85, 0.74], [0.25, 0.72]],
      head: { x: -0.3, y: 0.74, r: 0.16 },
    },
  },
  {
    id: 'stomp', name: 'Big Stomp', price: 1500, blurb: 'Monster truck. Climbs anything, tips easily.',
    paint: ['#d8392b', '#1d86e0'],
    spec: {
      mass: 340, inertia: 360, wheels: [{ x: -1.2, y: -0.1 }, { x: 1.25, y: -0.1 }], radius: 0.72, rest: 0.55,
      k: 11000, c: 1600, power: 24000, fmax: 4300, gripMul: 1.12, airTorque: 2300, fuelUse: 1.25, drag: 1.3,
      hull: [[-1.75, 0.32], [1.75, 0.32], [1.8, 0.78], [-1.75, 0.85], [-0.4, 1.38], [0.5, 1.35]],
      head: { x: 0, y: 1.38, r: 0.18 },
    },
  },
  {
    id: 'rover', name: 'Lunar Rover', price: 2500, blurb: 'Super grip, sips fuel, floats in the air.',
    paint: ['#e9ebef', '#e9ebef'],
    spec: {
      mass: 200, inertia: 160, wheels: [{ x: -1.05, y: -0.1 }, { x: 1.05, y: -0.1 }], radius: 0.45, rest: 0.45,
      k: 8500, c: 950, power: 17000, fmax: 2800, gripMul: 1.22, airTorque: 1350, fuelUse: 0.7, drag: 1.0,
      hull: [[-1.4, -0.2], [1.45, -0.2], [1.5, 0.0], [-1.4, 0.05], [-0.75, 0.5], [0.4, 0.35]],
      head: { x: -0.2, y: 0.85, r: 0.26 },
    },
  },
  {
    id: 'bolt', name: 'Thunderbolt', price: 4000, blurb: 'Hypercar. Brutal speed, thirsty.',
    paint: ['#ff3b2f', '#14a5ff'],
    spec: {
      mass: 230, inertia: 185, wheels: [{ x: -1.05, y: -0.06 }, { x: 1.1, y: -0.06 }], radius: 0.4, rest: 0.26,
      k: 13000, c: 1200, power: 30000, fmax: 3500, gripMul: 1.08, airTorque: 1500, fuelUse: 1.35, drag: 0.75,
      hull: [[-1.62, -0.18], [1.75, -0.18], [1.8, -0.05], [-1.7, 0.3], [-0.55, 0.5], [0.3, 0.4]],
      head: { x: -0.25, y: 0.5, r: 0.15 },
    },
  },
];

export const carById = (id) => CARS.find((c) => c.id === id) || CARS[0];

// 0..1 bars for the garage
export function carStats(car) {
  const s = { mass: 220, inertia: 190, power: 15000, gripMul: 1, airTorque: 1400, fuelUse: 1, ...car.spec };
  const n = (v, lo, hi) => Math.max(0.08, Math.min(1, (v - lo) / (hi - lo)));
  return {
    Speed: n(s.power / s.mass, 55, 135),
    Grip: n(s.gripMul, 0.9, 1.25),
    Air: n(s.airTorque / s.inertia, 5, 9.5),
    Fuel: n(1 / s.fuelUse, 0.6, 1.5),
  };
}

// ---------------- textures ----------------
let TREAD = null;
function treadTexture() {
  if (TREAD) return TREAD;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#18181b'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#2b2b30';
  for (let i = 0; i < 16; i++) {
    const x = i * 16;
    g.beginPath(); g.moveTo(x, 4); g.lineTo(x + 10, 30); g.lineTo(x, 60); g.lineTo(x + 6, 60); g.lineTo(x + 16, 30); g.lineTo(x + 6, 4); g.fill();
  }
  TREAD = new THREE.CanvasTexture(c);
  TREAD.colorSpace = THREE.SRGBColorSpace;
  TREAD.wrapS = TREAD.wrapT = THREE.RepeatWrapping;
  return TREAD;
}

function numberTexture(num, bg = '#ffffff', fg = '#111') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
  g.fillStyle = fg; g.font = 'bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(num), 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------- materials ----------------
const paintMat = (color) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
const matte = (color, rough = 0.8) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 });
const chrome = () => new THREE.MeshStandardMaterial({ color: '#d9dde3', metalness: 1, roughness: 0.18 });
const glass = () => new THREE.MeshPhysicalMaterial({ color: '#0f1a26', metalness: 0.2, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.88 });
const glow = (color, k = 2) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4 });

// extrude a side-profile polygon across the car's width
function sideBody(points, width, arches = [], bevel = 0.06) {
  const shape = new THREE.Shape();
  const yb = points[0][1];
  shape.moveTo(points[0][0], yb);
  for (const [ax, ar] of arches.slice().sort((a, b) => a[0] - b[0])) {
    shape.lineTo(ax - ar, yb);
    shape.absarc(ax, yb, ar, Math.PI, 0, true);
  }
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, curveSegments: 16,
  });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  return geo;
}

function flat(points, depth) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function tube(x1, y1, x2, y2, r, mat, z = 0) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z);
  m.rotation.z = Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2;
  return m;
}

function wheel(r, w, { rim = '#c9ccd2', spokes = 5, rimScale = 0.62, tire = null } = {}) {
  const g = new THREE.Group();
  const tread = treadTexture().clone();
  tread.needsUpdate = true;
  tread.repeat.set(Math.round(r * 9), 1);
  const tireGeo = new THREE.CylinderGeometry(r, r, w, 32, 1, true);
  tireGeo.rotateX(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ map: tread, color: tire || '#ffffff', roughness: 0.92 });
  g.add(new THREE.Mesh(tireGeo, tireMat));
  // sidewalls
  const side = new THREE.RingGeometry(r * rimScale, r, 32);
  const sideMat = new THREE.MeshStandardMaterial({ color: tire ? '#9a9aa0' : '#1d1d21', roughness: 0.9, side: THREE.DoubleSide });
  for (const z of [w / 2, -w / 2]) {
    const s = new THREE.Mesh(side, sideMat);
    s.position.z = z;
    g.add(s);
  }
  const rimMat = new THREE.MeshStandardMaterial({ color: rim, metalness: 0.9, roughness: 0.25 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * rimScale, r * rimScale, w * 0.7, 24), rimMat);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const dark = matte('#2a2c31', 0.6);
  for (const z of [w * 0.36, -w * 0.36]) {
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(r * rimScale * 0.82, r * rimScale * 0.82, 0.02, 24), dark);
    inner.rotation.x = Math.PI / 2; inner.position.z = z * 1.02;
    g.add(inner);
    for (let i = 0; i < spokes; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(r * rimScale * 1.6, 0.06, 0.03), rimMat);
      sp.rotation.z = (i / spokes) * Math.PI;
      sp.position.z = z * 1.06;
      g.add(sp);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.12, 0.05, 12), chrome());
    hub.rotation.x = Math.PI / 2; hub.position.z = z * 1.1;
    g.add(hub);
  }
  return g;
}

function lamp(x, y, z, color, r = 0.07, k = 2.5) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), glow(color, k));
  m.position.set(x, y, z);
  m.scale.set(0.5, 1, 1);
  return m;
}

function driver(accent, suit = '#f1efe9') {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.24, 4, 10), matte(suit, 0.7));
  body.position.set(-0.28, 0.42, 0);
  body.rotation.z = -0.2;
  g.add(body);
  const arm = tube(-0.2, 0.52, 0.2, 0.4, 0.06, matte(suit, 0.7), 0.16);
  const arm2 = tube(-0.2, 0.52, 0.2, 0.4, 0.06, matte(suit, 0.7), -0.16);
  g.add(arm, arm2);
  return g;
}

function helmet(head, color, visor = '#101a28') {
  const g = new THREE.Group();
  const h = new THREE.Mesh(new THREE.SphereGeometry(head.r, 20, 14), paintMat(color));
  h.scale.set(1, 0.96, 0.92);
  const v = new THREE.Mesh(new THREE.SphereGeometry(head.r * 1.01, 20, 14, -0.9, 1.8, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: visor, metalness: 0.9, roughness: 0.08 }));
  v.rotation.y = Math.PI / 2;
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(head.r * 0.98, 0.025, 6, 24, Math.PI), matte('#ffffff', 0.4));
  stripe.rotation.y = Math.PI / 2;
  g.add(h, v, stripe);
  g.position.set(head.x, head.y, 0);
  return g;
}

// ---------------- the six designs ----------------
const DESIGNS = {
  scout(paint, accent) {
    const G = new THREE.Group();
    const P = paintMat(paint), steel = chrome(), dark = matte('#26282e', 0.6);
    G.add(new THREE.Mesh(sideBody([[-1.25, -0.32], [1.15, -0.32], [1.55, -0.1], [1.5, 0.08], [0.75, 0.14], [0.4, 0.3], [-0.35, 0.3], [-0.75, 0.2], [-1.3, 0.22]], 1.1), P));
    // floor pan + skid plate
    const skid = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 1.0), dark); skid.position.set(0.1, -0.36, 0); G.add(skid);
    // engine + exhaust
    const eng = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.8), dark); eng.position.set(-1.0, 0.42, 0); G.add(eng);
    for (const z of [-0.25, 0.25]) {
      const fins = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.7), steel); fins.position.set(-1.0, 0.66 + 0, z * 0); G.add(fins);
      G.add(tube(-1.2, 0.3, -1.55, 0.55, 0.05, steel, z));
    }
    // rear wing
    const wing = new THREE.Mesh(sideBody([[-1.55, 0.86], [-1.0, 0.86], [-1.05, 0.93], [-1.5, 0.95]], 1.3, [], 0.02), P); G.add(wing);
    for (const z of [-0.45, 0.45]) G.add(tube(-1.25, 0.6, -1.3, 0.87, 0.025, steel, z));
    // seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.6), matte('#1b1d22', 0.9)); seat.position.set(-0.52, 0.35, 0); seat.rotation.z = 0.15; G.add(seat);
    // roll cage
    for (const z of [-0.52, 0.52]) {
      G.add(tube(-0.75, 0.15, -0.62, 0.98, 0.045, steel, z));
      G.add(tube(-0.62, 0.98, 0.3, 0.92, 0.045, steel, z));
      G.add(tube(0.3, 0.92, 0.7, 0.14, 0.045, steel, z));
      G.add(tube(-0.62, 0.98, -1.25, 0.25, 0.04, steel, z));
      G.add(tube(-1.2, -0.25, 1.1, -0.25, 0.04, steel, z * 1.05)); // nerf bar
    }
    for (const x of [-0.62, 0.3]) { const t = tube(x, 0.95, x, 0.95, 0.045, steel); t.geometry = new THREE.CylinderGeometry(0.045, 0.045, 1.04, 8); t.rotation.set(Math.PI / 2, 0, 0); G.add(t); }
    // bumper
    const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), steel); bump.rotation.x = Math.PI / 2; bump.position.set(1.62, -0.12, 0); G.add(bump);
    // lights + number
    for (const z of [-0.36, 0.36]) { G.add(lamp(1.5, 0.05, z, '#fff6cc')); G.add(lamp(-1.3, 0.12, z, '#ff2a2a', 0.05)); }
    const num = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), new THREE.MeshStandardMaterial({ map: numberTexture(1), roughness: 0.5 }));
    num.position.set(0.2, -0.05, 0.56); G.add(num);
    const num2 = num.clone(); num2.position.z = -0.56; num2.rotation.y = Math.PI; G.add(num2);
    G.add(driver(accent));
    return { body: G, wheelW: 0.34, wheelZ: 0.72, wheelOpts: { rim: '#d0d3d9' } };
  },

  hopper(paint, accent) {
    const G = new THREE.Group();
    const P = paintMat(paint), steel = chrome(), dark = matte('#25272c', 0.7), black = matte('#141518', 0.6);
    G.add(new THREE.Mesh(sideBody([[-1.55, -0.28], [1.62, -0.28], [1.66, 0.28], [0.7, 0.34], [0.5, 0.95], [-1.35, 0.98], [-1.52, 0.9], [-1.55, -0.28]], 1.42, [[-1.1, 0.58], [1.1, 0.58]]), P));
    const gl = glass();
    G.add(new THREE.Mesh(flat([[0.55, 0.45], [0.42, 0.86], [-0.25, 0.88], [-0.25, 0.45]], 1.46), gl));
    G.add(new THREE.Mesh(flat([[-0.38, 0.45], [-0.38, 0.88], [-1.25, 0.9], [-1.3, 0.45]], 1.46), gl));
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 1.24), gl); ws.position.set(0.61, 0.64, 0); ws.rotation.z = -0.33; G.add(ws);
    // fender flares
    for (const ax of [-1.1, 1.1]) {
      const fl = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.07, 6, 18, Math.PI), black);
      for (const z of [-0.72, 0.72]) { const f = fl.clone(); f.position.set(ax, -0.28, z); G.add(f); }
    }
    // stripe
    const st = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.45), matte(accent, 0.5)); st.position.set(0.05, 0.22, 0); G.add(st);
    // roof rack + light bar
    for (const z of [-0.55, 0.55]) G.add(tube(-1.25, 1.08, 0.4, 1.08, 0.035, black, z));
    for (const x of [-1.0, -0.4, 0.2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.2), black); b.position.set(x, 1.09, 0); G.add(b); }
    for (const z of [-0.45, -0.15, 0.15, 0.45]) G.add(lamp(0.35, 1.13, z, '#fffbe0', 0.07, 1.6));
    // bull bar + snorkel + spare
    G.add(tube(1.72, -0.2, 1.75, 0.3, 0.05, black, 0.5)); G.add(tube(1.72, -0.2, 1.75, 0.3, 0.05, black, -0.5));
    const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), black); bb.rotation.x = Math.PI / 2; bb.position.set(1.75, 0.22, 0); G.add(bb);
    G.add(tube(1.0, 0.3, 0.75, 1.0, 0.05, black, 0.74));
    const spare = wheel(0.38, 0.24, { rim: '#9aa0a8' }); spare.rotation.y = Math.PI / 2; spare.position.set(-1.72, 0.35, 0); G.add(spare);
    // lights
    for (const z of [-0.5, 0.5]) { G.add(lamp(1.68, 0.12, z, '#fff6cc', 0.09)); G.add(lamp(-1.58, 0.2, z, '#ff2a2a', 0.07)); }
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 1.6), dark); step.position.set(0, -0.3, 0); G.add(step);
    return { body: G, wheelW: 0.38, wheelZ: 0.72, wheelOpts: { rim: '#3c3f45', spokes: 6 } };
  },

  fox(paint, accent) {
    const G = new THREE.Group();
    const P = paintMat(paint), dark = matte('#1c1e23', 0.6), white = paintMat('#f4f4f4');
    G.add(new THREE.Mesh(sideBody([[-1.45, -0.22], [1.6, -0.22], [1.65, 0.05], [1.45, 0.2], [0.75, 0.3], [0.25, 0.72], [-0.85, 0.74], [-1.4, 0.45], [-1.48, 0.12], [-1.45, -0.22]], 1.36, [[-1.0, 0.46], [1.05, 0.46]]), P));
    const gl = glass();
    G.add(new THREE.Mesh(flat([[0.62, 0.34], [0.22, 0.68], [-0.3, 0.69], [-0.3, 0.34]], 1.4), gl));
    G.add(new THREE.Mesh(flat([[-0.42, 0.34], [-0.42, 0.69], [-0.8, 0.69], [-1.2, 0.38]], 1.4), gl));
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.55, 1.15), gl); ws.position.set(0.48, 0.5, 0); ws.rotation.z = -0.85; G.add(ws);
    // livery: white stripe + accent
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 1.39), white); s1.position.set(0.05, 0.02, 0); G.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.04, 1.4), matte(accent, 0.4)); s2.position.set(0.05, -0.06, 0); G.add(s2);
    const roofS = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.02, 0.3), white); roofS.position.set(-0.3, 0.755, 0); G.add(roofS);
    // spoiler + scoop + mudflaps
    G.add(new THREE.Mesh(sideBody([[-1.5, 0.66], [-1.05, 0.72], [-1.08, 0.78], [-1.52, 0.74]], 1.3, [], 0.02), dark));
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.35), dark); scoop.position.set(0.05, 0.78, 0); G.add(scoop);
    for (const x of [-1.45, 0.55]) for (const z of [-0.6, 0.6]) { const mf = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.3), dark); mf.position.set(x, -0.28, z); G.add(mf); }
    // lights incl. rally fog lamps
    for (const z of [-0.45, 0.45]) { G.add(lamp(1.6, 0.12, z, '#fff6cc', 0.08)); G.add(lamp(-1.47, 0.3, z, '#ff2a2a', 0.07)); }
    for (const z of [-0.3, -0.1, 0.1, 0.3]) G.add(lamp(1.67, -0.08, z, '#fffbe6', 0.06, 1.5));
    const num = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshStandardMaterial({ map: numberTexture(7), roughness: 0.5 }));
    num.position.set(-0.05, 0.22, 0.705); G.add(num);
    const num2 = num.clone(); num2.position.z = -0.705; num2.rotation.y = Math.PI; G.add(num2);
    const under = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.05, 1.2), dark); under.position.set(0.05, -0.24, 0); G.add(under);
    return { body: G, wheelW: 0.3, wheelZ: 0.66, wheelOpts: { rim: '#f2f2f2', spokes: 6, rimScale: 0.68 } };
  },

  stomp(paint, accent) {
    const G = new THREE.Group();
    const P = paintMat(paint), steel = chrome(), black = matte('#121316', 0.6);
    G.add(new THREE.Mesh(sideBody([[-1.75, 0.32], [1.75, 0.32], [1.8, 0.78], [0.75, 0.85], [0.5, 1.35], [-0.4, 1.38], [-0.55, 0.85], [-1.75, 0.85]], 1.6), P));
    const gl = glass();
    G.add(new THREE.Mesh(flat([[0.55, 0.9], [0.42, 1.28], [-0.3, 1.3], [-0.38, 0.9]], 1.64), gl));
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 1.4), gl); ws.position.set(0.63, 1.1, 0); ws.rotation.z = -0.25; G.add(ws);
    // flame decal (accent wedges)
    for (const z of [0.81, -0.81]) {
      for (let i = 0; i < 3; i++) {
        const f = new THREE.Mesh(flat([[1.6, 0.45 + i * 0.1], [0.6 - i * 0.25, 0.5 + i * 0.07], [1.6, 0.52 + i * 0.1]], 0.01), matte(i % 2 ? '#ffd23a' : accent, 0.5));
        f.position.z = z; G.add(f);
      }
    }
    // bed roll bar + exhaust stacks
    for (const z of [-0.6, 0.6]) { G.add(tube(-1.3, 0.85, -1.15, 1.35, 0.05, steel, z)); G.add(tube(-0.75, 1.35, -0.7, 2.0, 0.07, steel, z)); }
    const rb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), steel); rb.rotation.x = Math.PI / 2; rb.position.set(-1.15, 1.35, 0); G.add(rb);
    // light bar
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 1.3), black); lb.position.set(0.05, 1.45, 0); G.add(lb);
    for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) G.add(lamp(0.13, 1.45, z, '#fffbe0', 0.05, 2));
    // bumpers
    for (const x of [1.85, -1.82]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 1.65), steel); b.position.set(x, 0.42, 0); G.add(b); }
    for (const z of [-0.6, 0.6]) { G.add(lamp(1.8, 0.66, z, '#fff6cc', 0.1)); G.add(lamp(-1.77, 0.7, z, '#ff2a2a', 0.08)); }
    // frame rails + shocks
    for (const z of [-0.45, 0.45]) G.add(tube(-1.5, 0.2, 1.5, 0.2, 0.07, black, z));
    return { body: G, wheelW: 0.6, wheelZ: 0.95, wheelOpts: { rim: '#c0c4cc', spokes: 8, rimScale: 0.5 }, struts: true };
  },

  rover(paint, accent) {
    const G = new THREE.Group();
    const foil = new THREE.MeshStandardMaterial({ color: '#d9b45a', metalness: 1, roughness: 0.35 });
    const P = paintMat(paint), dark = matte('#2a2d33', 0.6), steel = chrome();
    G.add(new THREE.Mesh(sideBody([[-1.4, -0.2], [1.45, -0.2], [1.5, 0.0], [-1.4, 0.05]], 1.3, [], 0.03), P));
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 1.0), foil); box.position.set(1.05, 0.15, 0); G.add(box);
    const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 1.1), foil); box2.position.set(-1.1, 0.18, 0); G.add(box2);
    // fenders over the wheels
    for (const ax of [-1.05, 1.05]) for (const z of [-0.72, 0.72]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.36, 18, 1, true, -Math.PI / 2, Math.PI), P);
      f.material.side = THREE.DoubleSide;
      f.rotation.x = -Math.PI / 2; f.position.set(ax, -0.38, z); G.add(f);
    }
    // seat + astronaut
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.55), dark); seat.position.set(-0.5, 0.25, 0); G.add(seat);
    G.add(driver(accent, '#f2f2f2'));
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.4, 0.4), matte('#e8e8e8', 0.6)); pack.position.set(-0.55, 0.55, 0); G.add(pack);
    // antenna dish + solar panel
    G.add(tube(-1.15, 0.3, -1.15, 1.35, 0.025, steel));
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 8, 0, Math.PI * 2, 0, 0.9), new THREE.MeshStandardMaterial({ color: '#f2f2f2', metalness: 0.6, roughness: 0.3, side: THREE.DoubleSide }));
    dish.position.set(-1.15, 1.35, 0); dish.rotation.z = 0.9; G.add(dish);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 1.2), new THREE.MeshStandardMaterial({ color: '#1b3a8a', metalness: 0.7, roughness: 0.2, emissive: '#0a1a44', emissiveIntensity: 0.4 }));
    panel.position.set(1.0, 0.45, 0); panel.rotation.z = 0.25; G.add(panel);
    G.add(tube(1.0, 0.28, 1.0, 0.45, 0.03, steel));
    for (const z of [-0.4, 0.4]) G.add(lamp(1.32, 0.18, z, '#bfe8ff', 0.07));
    const accentBand = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 1.32), matte(accent, 0.4)); accentBand.position.set(0, -0.05, 0); G.add(accentBand);
    return { body: G, wheelW: 0.36, wheelZ: 0.72, wheelOpts: { rim: '#d8d8dc', spokes: 10, rimScale: 0.8, tire: '#8f8f96' } };
  },

  bolt(paint, accent) {
    const G = new THREE.Group();
    const P = paintMat(paint), carbon = matte('#16171b', 0.45);
    G.add(new THREE.Mesh(sideBody([[-1.62, -0.18], [1.75, -0.18], [1.8, -0.05], [1.2, 0.12], [0.55, 0.22], [0.05, 0.48], [-0.55, 0.5], [-1.2, 0.33], [-1.65, 0.3], [-1.7, 0.0]], 1.5, [[-1.05, 0.47], [1.1, 0.47]], 0.08), P));
    const gl = glass();
    G.add(new THREE.Mesh(flat([[0.5, 0.24], [0.08, 0.45], [-0.5, 0.46], [-0.7, 0.3]], 1.36), gl));
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.55, 1.05), gl); ws.position.set(0.3, 0.36, 0); ws.rotation.z = -1.1; G.add(ws);
    // side intake + accent strip
    for (const z of [0.76, -0.76]) {
      const intake = new THREE.Mesh(flat([[-0.35, 0.02], [-0.9, 0.24], [-0.95, 0.02]], 0.02), carbon); intake.position.z = z; G.add(intake);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.035, 1.53), glow(accent, 1.2)); strip.position.set(0.05, -0.12, 0); G.add(strip);
    // big wing
    G.add(new THREE.Mesh(sideBody([[-1.75, 0.68], [-1.2, 0.7], [-1.22, 0.76], [-1.72, 0.78]], 1.6, [], 0.02), carbon));
    for (const z of [-0.45, 0.45]) G.add(tube(-1.45, 0.32, -1.5, 0.69, 0.03, carbon, z));
    // diffuser + exhausts
    for (let i = -2; i <= 2; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.02), carbon); d.position.set(-1.55, -0.1, i * 0.22); G.add(d); }
    for (const z of [-0.15, 0.15]) { const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 12), chrome()); ex.rotation.z = Math.PI / 2; ex.position.set(-1.7, 0.08, z); G.add(ex); }
    // LED lights
    for (const z of [-0.5, 0.5]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.35), glow('#e8f6ff', 3)); l.position.set(1.62, 0.02, z); l.rotation.z = -0.3; G.add(l); }
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 1.3), glow('#ff1f2f', 3)); tail.position.set(-1.68, 0.24, 0); G.add(tail);
    const under = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.05, 1.3), carbon); under.position.set(0.05, -0.2, 0); G.add(under);
    return { body: G, wheelW: 0.32, wheelZ: 0.7, wheelOpts: { rim: '#2a2c31', spokes: 5, rimScale: 0.72 } };
  },
};

// Builds the full car: body + 2 wheel pairs + suspension struts. Physics drives wheel positions.
export function buildCarMesh(carDef, playerIdx = 0) {
  const spec = { radius: 0.42, wheels: [{ x: -0.98, y: -0.05 }, { x: 1.0, y: -0.05 }], ...carDef.spec };
  const root = new THREE.Group();
  const d = DESIGNS[carDef.id](carDef.paint[playerIdx] || carDef.paint[0], PLAYER_ACCENT[playerIdx]);
  root.add(d.body);
  if (carDef.id === 'scout' || carDef.id === 'rover') {
    const head = carDef.spec.head || { x: -0.15, y: 0.84, r: 0.25 };
    root.add(carDef.id === 'rover' ? helmet(head, '#f4f4f4', '#c9a23a') : helmet(head, PLAYER_ACCENT[playerIdx]));
  }
  const wheels = [], struts = [];
  const strutMat = chrome();
  for (let i = 0; i < 2; i++) {
    const pair = new THREE.Group();
    for (const z of [-d.wheelZ, d.wheelZ]) {
      const w = wheel(spec.radius, d.wheelW, d.wheelOpts);
      w.position.z = z;
      pair.add(w);
    }
    root.add(pair);
    wheels.push(pair);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(d.struts ? 0.09 : 0.05, d.struts ? 0.09 : 0.05, 1, 8), strutMat);
    root.add(strut);
    struts.push(strut);
  }
  const mats = new Set();
  root.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) mats.add(o.material); }
  });
  return { root, wheels, struts, mats: [...mats], spec };
}
