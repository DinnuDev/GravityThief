// Backdrop for each chapter: sky, parallax city, rising fragments, dust.
// Purely decorative: never simulated by physics (rules §1).
import * as THREE from '../../vendor/three.module.js';
import { tex, skyTexture } from './textures.js';

const ENVS = {
  halvard: { sky: ['#0d1d26', '#3b4a4d', '#c9844f'], fog: '#5a4f45', fogDensity: 0.012, hemi: ['#7fa4ad', '#4a3424'], sun: '#ffc78a', sunI: 2.2, amb: 0.55 },
  lowyards: { sky: ['#0a141b', '#25363b', '#8f5a3a'], fog: '#3c3631', fogDensity: 0.016, hemi: ['#6a8f99', '#3a2a20'], sun: '#ffb070', sunI: 1.8, amb: 0.5 },
  menu: { sky: ['#071219', '#22343a', '#b27445'], fog: '#4a4038', fogDensity: 0.01, hemi: ['#7fa4ad', '#4a3424'], sun: '#ffc78a', sunI: 2, amb: 0.5 },
};

let rs = 7;
const rnd = () => { rs = (rs * 16807) % 2147483647; return (rs - 1) / 2147483646; };

export class Environment {
  constructor(scene, quality) {
    this.scene = scene; this.quality = quality;
    this.group = new THREE.Group(); scene.add(this.group);
    this.floaters = []; this.t = 0;
  }

  build(envId, bounds) {
    this.dispose();
    const e = ENVS[envId] || ENVS.halvard;
    rs = envId.length * 101 + 7;
    this.scene.background = skyTexture(...e.sky);
    this.scene.fog = new THREE.FogExp2(e.fog, e.fogDensity);
    const hemi = new THREE.HemisphereLight(e.hemi[0], e.hemi[1], e.amb * 2);
    const sun = new THREE.DirectionalLight(e.sun, e.sunI);
    sun.position.set(-20, 30, 25);
    const hq = this.quality !== 'low';
    if (hq) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(this.quality === 'high' ? 2048 : 1024, this.quality === 'high' ? 2048 : 1024);
      const c = sun.shadow.camera; c.left = -22; c.right = 22; c.top = 16; c.bottom = -16; c.near = 1; c.far = 120;
      sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
    }
    this.sun = sun; this.group.add(hemi, sun, sun.target);
    const minX = bounds.minX - 60, maxX = bounds.maxX + 60;

    // Far city silhouettes (instanced)
    const winMat = new THREE.MeshStandardMaterial({ color: '#1a1816', roughness: 1, emissive: '#ffffff', emissiveMap: tex('window', 256), emissiveIntensity: 0.9 });
    winMat.emissiveMap.repeat.set(1, 2);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const layers = [{ z: -45, n: 60, h: [8, 26], c: '#2a2724', yb: -8 }, { z: -90, n: 70, h: [14, 44], c: '#2c3134', yb: -16 }, { z: -150, n: 60, h: [24, 70], c: '#3a4243', yb: -24 }];
    for (const L of layers) {
      const mat = L.z > -60 ? winMat : new THREE.MeshStandardMaterial({ color: L.c, roughness: 1 });
      const inst = new THREE.InstancedMesh(geo, mat, L.n);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
      const span = (maxX - minX) * (1 + -L.z / 60);
      for (let i = 0; i < L.n; i++) {
        const w = 4 + rnd() * 10, h = L.h[0] + rnd() * (L.h[1] - L.h[0]);
        p.set(minX - span * 0.25 + rnd() * span, L.yb + h / 2, L.z - rnd() * 15);
        s.set(w, h, 4 + rnd() * 8);
        m.compose(p, q, s); inst.setMatrixAt(i, m);
      }
      this.group.add(inst);
    }

    // Rising fragments: chunks of city drifting upward (the Lightening)
    const nFloat = this.quality === 'low' ? 14 : 34;
    const chunkMat = new THREE.MeshStandardMaterial({ map: tex('brick', 256), roughness: 0.95 });
    const rockMat = new THREE.MeshStandardMaterial({ map: tex('concrete', 256), roughness: 1 });
    for (let i = 0; i < nFloat; i++) {
      const g = new THREE.Group();
      const w = 2 + rnd() * 7, h = 1 + rnd() * 4;
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.5, w * 0.7), rockMat); g.add(base);
      if (rnd() < 0.7) { const b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, h, w * 0.5), chunkMat); b.position.y = h * 0.7; g.add(b); }
      const z = -14 - rnd() * 50;
      g.position.set(minX + rnd() * (maxX - minX), -10 + rnd() * 60, z);
      g.rotation.set(rnd() * 0.3, rnd() * 6, rnd() * 0.3);
      g.userData = { vy: 0.15 + rnd() * 0.45, spin: (rnd() - 0.5) * 0.05, y0: -20, y1: 70 };
      this.group.add(g); this.floaters.push(g);
    }

    // Cables from the ground to anchored districts
    const cableMat = new THREE.LineBasicMaterial({ color: '#1a1a1a', transparent: true, opacity: 0.6 });
    for (let i = 0; i < 16; i++) {
      const x = minX + rnd() * (maxX - minX), z = -18 - rnd() * 30;
      const pts = [new THREE.Vector3(x, -5, z), new THREE.Vector3(x + (rnd() - 0.5) * 8, 40 + rnd() * 30, z - 5)];
      this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
    }

    // Back wall behind the gameplay plane (depth cue)
    if (envId !== 'menu') this.backWall(bounds);
    this.dustLayer(minX, maxX);
  }

  backWall(bounds) {
    const wallMat = new THREE.MeshStandardMaterial({ map: tex('brick', 256), color: '#8c7f76', roughness: 1 });
    wallMat.map = wallMat.map.clone(); wallMat.map.needsUpdate = true;
    const width = bounds.maxX - bounds.minX + 40;
    wallMat.map.repeat.set(width / 6, 3);
    let x = bounds.minX - 20;
    while (x < bounds.maxX + 20) {
      const w = 6 + rnd() * 12, h = 5 + rnd() * 6;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1), new THREE.MeshStandardMaterial({ map: tex('brick', 256), color: rnd() < 0.5 ? '#5e5650' : '#4a4744', roughness: 1 }));
      seg.position.set(x + w / 2, -6 + h / 2 + rnd() * 3, -6.5);
      seg.receiveShadow = true;
      this.group.add(seg);
      x += w + 3 + rnd() * 10;
    }
  }

  dustLayer(minX, maxX) {
    // Dust motes: tiny particles drifting up
    const nDust = this.quality === 'low' ? 150 : 600;
    const pos = new Float32Array(nDust * 3);
    for (let i = 0; i < nDust; i++) { pos[i * 3] = minX + rnd() * (maxX - minX); pos[i * 3 + 1] = -8 + rnd() * 40; pos[i * 3 + 2] = -10 + rnd() * 14; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#f3d7a6', size: 0.06, transparent: true, opacity: 0.6, depthWrite: false }));
    this.group.add(this.dust);
  }

  update(dt, camX, reduced) {
    this.t += dt;
    const k = reduced ? 0.35 : 1;
    for (const f of this.floaters) {
      f.position.y += f.userData.vy * dt * k;
      f.rotation.y += f.userData.spin * dt * k;
      if (f.position.y > f.userData.y1) f.position.y = f.userData.y0;
    }
    if (this.dust) {
      const a = this.dust.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) + dt * 0.35 * k;
        if (y > 32) y = -8;
        a.setY(i, y);
      }
      a.needsUpdate = true;
    }
    if (this.sun) { this.sun.position.set(camX - 20, 30, 25); this.sun.target.position.set(camX, 0, 0); }
  }

  dispose() {
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.scene.remove(this.group);
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.floaters = []; this.dust = null; this.sun = null;
  }
}
