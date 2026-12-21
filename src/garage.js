// 3D turntable preview for the garage screen (its own small renderer).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCarMesh } from './cars.js';

export class Showcase {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.shadowMap.enabled = true;
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.8;
    const key = new THREE.DirectionalLight('#ffffff', 2.4);
    key.position.set(4, 7, 5); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
    this.scene.add(key, new THREE.HemisphereLight('#dfe8ff', '#30261c', 1.0));
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.2, 64), new THREE.MeshStandardMaterial({ color: '#1b2140', metalness: 0.4, roughness: 0.35 }));
    floor.receiveShadow = true;
    floor.position.y = -0.1;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.04, 8, 64), new THREE.MeshStandardMaterial({ color: '#ffd23a', emissive: '#ffd23a', emissiveIntensity: 1.5 }));
    ring.rotation.x = Math.PI / 2;
    this.turn = new THREE.Group();
    this.scene.add(floor, ring, this.turn);
    this.cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.cam.position.set(0, 2.6, 9.5);
    this.cam.lookAt(0, 0.6, 0);
    this.angle = 0.6;
    this.id = null;
  }

  show(def, playerIdx = 0) {
    const key = `${def.id}:${playerIdx}`;
    if (this.id === key) return;
    this.id = key;
    this.turn.clear();
    const m = buildCarMesh(def, playerIdx);
    const r = def.spec.radius || 0.42;
    const ws = def.spec.wheels || [{ x: -0.98, y: -0.05 }, { x: 1.0, y: -0.05 }];
    const rest = def.spec.rest || 0.42;
    ws.forEach((w, i) => {
      m.wheels[i].position.set(w.x, w.y - rest * 0.65, 0);
      m.struts[i].position.set(w.x, w.y, 0); m.struts[i].scale.y = rest * 0.65 + 0.2;
    });
    m.root.position.y = -(ws[0].y - rest * 0.65 - r);
    this.turn.add(m.root);
  }

  render(dt) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    if (this.canvas.width !== Math.floor(w * this.r.getPixelRatio())) this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.angle += dt * 0.5;
    this.turn.rotation.y = this.angle;
    this.r.render(this.scene, this.cam);
  }
}
