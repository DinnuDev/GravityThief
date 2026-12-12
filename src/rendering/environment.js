// Backdrop for each chapter: sky, parallax city, rising fragments, dust.
// Purely decorative: never simulated by physics (rules §1).
import * as THREE from '../../vendor/three.module.js';
import { tex, skyTexture, canvas } from './textures.js';
import { mergeGeometries } from '../../vendor/addons/utils/BufferGeometryUtils.js';

// Give a geometry a flat vertex colour so many buildings can share one merged mesh.
function paint(g, color) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = color.r; c[i * 3 + 1] = color.g; c[i * 3 + 2] = color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g.index ? g.toNonIndexed() : g;
}
function merge(list) { const m = mergeGeometries(list, false); list.forEach((g) => g.dispose()); return m; }

// Lumpy rock: displaced icosahedron.
function rock(r, rnd) {
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(k)) seen.set(k, 0.75 + rnd() * 0.5);
    const f = seen.get(k); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.8, p.getZ(i) * f);
  }
  g.computeVertexNormals(); return g;
}

function radial(a, b, c) {
  const [cv, g] = canvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, a); gr.addColorStop(0.3, b); gr.addColorStop(1, c);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function radialBand(color) {
  const [cv, g] = canvas(4, 128);
  const col = new THREE.Color(color); const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.6, `rgba(${rgb},0.85)`); gr.addColorStop(1, `rgba(${rgb},1)`);
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

let _cloud = null;
function cloudTexture() {
  if (_cloud) return _cloud;
  const [cv, g] = canvas(256, 96);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 26; i++) {
    const x = 30 + r() * 196, y = 40 + r() * 30 - Math.abs(x - 128) * 0.1, rad = 14 + r() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  _cloud = new THREE.CanvasTexture(cv); _cloud.colorSpace = THREE.SRGBColorSpace; return _cloud;
}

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
    this.floaters = []; this.islandsList = []; this.clouds = []; this.t = 0;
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

    // Far city: three parallax layers of merged buildings with pitched roofs, domes, spires and water towers.
    this.skyline(minX, maxX, e);

    // Floating islands: rock undersides with grass tops, cottages and trees — districts torn loose by the Lightening.
    this.islands(minX, maxX);

    // Rising debris: rough rocks drifting upward.
    const nFloat = this.quality === 'low' ? 10 : 26;
    const rockMat = new THREE.MeshStandardMaterial({ color: '#6d655c', roughness: 1, flatShading: true });
    for (let i = 0; i < nFloat; i++) {
      const geo = rock(0.6 + rnd() * 1.8, rnd);
      const g = new THREE.Mesh(geo, rockMat);
      g.position.set(minX + rnd() * (maxX - minX), -10 + rnd() * 60, -14 - rnd() * 50);
      g.rotation.set(rnd() * 3, rnd() * 6, rnd() * 3);
      g.userData = { vy: 0.15 + rnd() * 0.45, spin: (rnd() - 0.5) * 0.12, y0: -20, y1: 70 };
      this.group.add(g); this.floaters.push(g);
    }

    // Sagging cables from the ground to anchored districts
    const cableMat = new THREE.LineBasicMaterial({ color: '#1a1a1a', transparent: true, opacity: 0.55 });
    for (let i = 0; i < 14; i++) {
      const x = minX + rnd() * (maxX - minX), z = -18 - rnd() * 30;
      const a = new THREE.Vector3(x, -5, z), b = new THREE.Vector3(x + (rnd() - 0.5) * 14, 40 + rnd() * 30, z - 5);
      const mid = a.clone().lerp(b, 0.5); mid.x += (rnd() - 0.5) * 4; mid.y -= 4;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(16)), cableMat));
    }

    this.sky(e, minX, maxX);
    // Back wall behind the gameplay plane (depth cue)
    if (envId !== 'menu') this.backWall(bounds);
    this.dustLayer(minX, maxX);
  }

  skyline(minX, maxX, e) {
    const layers = [
      { z: -45, n: 46, h: [8, 24], c: '#2b2723', yb: -8, win: true },
      { z: -90, n: 56, h: [14, 40], c: '#2e3336', yb: -16 },
      { z: -150, n: 50, h: [22, 64], c: '#3d4546', yb: -24 },
    ];
    const winTex = tex('window', 256);
    for (const L of layers) {
      const bodies = [], roofs = [];
      const span = (maxX - minX) * (1 + -L.z / 60);
      const tint = new THREE.Color();
      for (let i = 0; i < L.n; i++) {
        const w = 4 + rnd() * 9, h = L.h[0] + rnd() * (L.h[1] - L.h[0]), d = 4 + rnd() * 6;
        const x = minX - span * 0.25 + rnd() * span, z = L.z - rnd() * 15;
        tint.set(L.c).offsetHSL((rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.05);
        const round = rnd() < 0.25;
        const body = round ? new THREE.CylinderGeometry(w / 2, w / 2 * 1.05, h, 14) : new THREE.BoxGeometry(w, h, d);
        body.translate(x, L.yb + h / 2, z);
        bodies.push(paint(body, tint));
        const top = L.yb + h, kind = rnd();
        let roof;
        if (round) { roof = new THREE.SphereGeometry(w / 2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); roof.translate(x, top, z); }
        else if (kind < 0.4) { roof = new THREE.CylinderGeometry(0.01, w * 0.72, w * 0.45, 4, 1); roof.rotateY(Math.PI / 4); roof.scale(1, 1, d / w); roof.translate(x, top + w * 0.225, z); }
        else if (kind < 0.55) { roof = new THREE.ConeGeometry(w * 0.18, h * 0.5, 8); roof.translate(x, top + h * 0.25, z); }
        else if (kind < 0.7) { roof = new THREE.CylinderGeometry(w * 0.18, w * 0.18, w * 0.3, 10); roof.translate(x + w * 0.2, top + w * 0.15 + 1, z); const legs = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 4); legs.translate(x + w * 0.2, top + 0.5, z); roofs.push(paint(legs, tint)); }
        else { roof = new THREE.CylinderGeometry(w * 0.06, w * 0.06, 2 + rnd() * 3, 6); roof.translate(x - w * 0.3, top + 1.5, z); }
        roofs.push(paint(roof, tint.clone().multiplyScalar(0.85)));
      }
      const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, ...(L.win ? { emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: 0.9 } : {}) });
      const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
      this.group.add(new THREE.Mesh(merge(bodies), bodyMat), new THREE.Mesh(merge(roofs), roofMat));
    }
  }

  islands(minX, maxX) {
    const n = this.quality === 'low' ? 4 : 9;
    const rockMat = new THREE.MeshStandardMaterial({ color: '#5f574e', roughness: 1, flatShading: true });
    const grassMat = new THREE.MeshStandardMaterial({ color: '#56643a', roughness: 1 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#a8988a', roughness: 1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#7a3b2a', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#4c5f34', roughness: 1, flatShading: true });
    const chainMat = new THREE.LineBasicMaterial({ color: '#141414', transparent: true, opacity: 0.6 });
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const r = 3 + rnd() * 6, depth = r * (1.2 + rnd() * 0.8);
      const under = new THREE.ConeGeometry(r, depth, 11, 5, true);
      under.rotateX(Math.PI); under.translate(0, -depth / 2, 0);
      const p = under.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k); if (y > -0.01) continue;
        const f = 1 + (rnd() - 0.5) * 0.5;
        p.setXYZ(k, p.getX(k) * f, y * (0.85 + rnd() * 0.3), p.getZ(k) * f);
      }
      under.computeVertexNormals();
      g.add(new THREE.Mesh(under, rockMat));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 0.98, 0.5, 18), grassMat); cap.position.y = 0.05; g.add(cap);
      const houses = 1 + Math.floor(rnd() * 3);
      for (let h = 0; h < houses; h++) {
        const hw = 1.2 + rnd() * 1.4, hh = 1 + rnd() * 1.3;
        const hx = (rnd() - 0.5) * r * 1.1, hz = (rnd() - 0.5) * r * 0.8;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hw * 0.9), wallMat); wall.position.set(hx, 0.3 + hh / 2, hz); g.add(wall);
        const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, hw * 0.8, hw * 0.6, 4), roofMat); roof.rotation.y = Math.PI / 4; roof.position.set(hx, 0.3 + hh + hw * 0.3, hz); g.add(roof);
      }
      const trees = Math.floor(rnd() * 4);
      for (let t = 0; t < trees; t++) {
        const tr = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 + rnd() * 0.6, 0), leafMat);
        tr.position.set((rnd() - 0.5) * r * 1.4, 1.2 + rnd() * 0.5, (rnd() - 0.5) * r * 0.9); tr.scale.y = 1.3; g.add(tr);
      }
      const x = minX + (i + 0.5) / n * (maxX - minX) + (rnd() - 0.5) * 10, y = 16 + rnd() * 26, z = -40 - rnd() * 70;
      g.position.set(x, y, z); g.rotation.set((rnd() - 0.5) * 0.12, rnd() * 6, (rnd() - 0.5) * 0.12);
      g.userData = { y0: y, ph: rnd() * 6, bob: 0.6 + rnd() * 0.8 };
      // tether chain hanging below
      if (rnd() < 0.6) { const pts = []; for (let k = 0; k <= 10; k++) pts.push(new THREE.Vector3(Math.sin(k * 0.7) * 0.4, -depth * 0.6 - k * 3, 0)); g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), chainMat)); }
      this.group.add(g); this.islandsList.push(g);
    }
  }

  sky(e, minX, maxX) {
    // Sun glow (parallax-locked far behind everything)
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial('rgba(255,236,200,1)', 'rgba(255,190,120,0.35)', 'rgba(255,150,80,0)'), color: e.sun, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sun.scale.set(110, 110, 1); sun.renderOrder = -1;
    const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial('rgba(255,250,235,1)', 'rgba(255,240,210,0.9)', 'rgba(255,220,170,0)'), transparent: true, depthWrite: false, fog: false }));
    disc.scale.set(16, 16, 1);
    this.sunGlow = new THREE.Group(); this.sunGlow.add(sun, disc); this.group.add(this.sunGlow);
    // Clouds: soft billboards at three depths, slowly drifting
    const cloudTex = cloudTexture();
    const n = this.quality === 'low' ? 8 : 22;
    for (let i = 0; i < n; i++) {
      const far = rnd();
      const m = new THREE.SpriteMaterial({ map: cloudTex, color: new THREE.Color(e.fog).lerp(new THREE.Color('#ffe2c0'), 0.35 + rnd() * 0.3), transparent: true, opacity: 0.25 + rnd() * 0.3, depthWrite: false, fog: false });
      const c = new THREE.Sprite(m);
      const w = 30 + rnd() * 50;
      c.scale.set(w, w * (0.28 + rnd() * 0.12), 1);
      c.position.set(minX - 80 + rnd() * (maxX - minX + 160), 20 + far * 50, -70 - far * 110);
      c.userData = { vx: 0.3 + rnd() * 0.6, minX: minX - 120, maxX: maxX + 120 };
      this.group.add(c); this.clouds.push(c);
    }
    // Low haze band that hides the base of the city
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(maxX - minX + 600, 30), new THREE.MeshBasicMaterial({ map: radialBand(e.fog), transparent: true, depthWrite: false, fog: false }));
    haze.position.set((minX + maxX) / 2, -4, -60); this.group.add(haze);
  }

  backWall(bounds) {
    // Ruined masonry: extruded walls with broken tops and arched window holes.
    const brick = tex('brick', 256).clone(); brick.needsUpdate = true; brick.repeat.set(1 / 4, 1 / 4);
    const mats = ['#5e5650', '#4a4744', '#665a4e'].map((c) => new THREE.MeshStandardMaterial({ map: brick, color: c, roughness: 1 }));
    let x = bounds.minX - 20;
    while (x < bounds.maxX + 20) {
      const w = 6 + rnd() * 12, h = 5 + rnd() * 6;
      const shape = new THREE.Shape();
      shape.moveTo(0, 0); shape.lineTo(w, 0);
      // broken top edge
      const steps = Math.max(3, Math.floor(w / 1.5));
      for (let k = steps; k >= 0; k--) shape.lineTo(w * k / steps, h - rnd() * Math.min(2.5, h * 0.35) * (k % 2 ? 1 : 0.4));
      shape.lineTo(0, 0);
      const arches = Math.floor(w / 4.5);
      for (let a = 0; a < arches; a++) {
        const ax = (a + 0.5) * (w / arches), aw = 0.6 + rnd() * 0.5, ab = 1.2 + rnd() * 1, ah = Math.min(h * 0.45, 1.6 + rnd());
        if (ab + ah + aw > h - 2.2) continue;
        const hole = new THREE.Path();
        hole.moveTo(ax - aw, ab); hole.lineTo(ax + aw, ab); hole.lineTo(ax + aw, ab + ah); hole.absarc(ax, ab + ah, aw, 0, Math.PI, false); hole.lineTo(ax - aw, ab);
        shape.holes.push(hole);
      }
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 8 });
      const seg = new THREE.Mesh(geo, mats[Math.floor(rnd() * 3)]);
      seg.position.set(x, -6 + rnd() * 3, -7);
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
    for (const g of this.islandsList) { g.position.y = g.userData.y0 + Math.sin(this.t * 0.25 + g.userData.ph) * g.userData.bob * k; g.rotation.y += dt * 0.01 * k; }
    for (const c of this.clouds) { c.position.x += c.userData.vx * dt * k; if (c.position.x > c.userData.maxX) c.position.x = c.userData.minX; }
    if (this.sunGlow) this.sunGlow.position.set(camX * 0.85 - 70, 48, -230);
    if (this.sun) { this.sun.position.set(camX - 20, 30, 25); this.sun.target.position.set(camX, 0, 0); }
  }

  dispose() {
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.scene.remove(this.group);
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.floaters = []; this.islandsList = []; this.clouds = []; this.dust = null; this.sun = null; this.sunGlow = null;
  }
}
