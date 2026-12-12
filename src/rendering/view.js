// LevelView: builds and syncs Three.js objects for a Level's entities every frame.
import * as THREE from '../../vendor/three.module.js';
import { tex, chalkTexture, drawPips, canvas } from './textures.js';
import { RoundedBoxGeometry } from '../../vendor/addons/geometries/RoundedBoxGeometry.js';
import { makeHuman, poseHuman, updateScarf, makeDrone, makeCrawler, makeSorrel, makeFigure, makeKite, makeScrapCrate, makeHeftScar, makeTetherPost, makeStake, makeBeacon, makeRubble } from './models.js';
import { Particles } from './particles.js';

const MAT_TEX = { concrete: 'concrete', rust: 'rust', brick: 'brick', cabin: 'cabin' };
const PROP_TEX = { crate: 'crate', heavy: 'steel', slab: 'slab', ingot: 'ingot', beam: 'rust' };

// Rounded box whose UVs are in world space, so adjacent solids tile seamlessly.
// Bevelled edges catch the light and kill the "stack of cubes" look.
function worldBox(w, h, d, cx, cy, scale = 3, radius = null) {
  const r = radius ?? Math.min(0.32, Math.min(w, h, d) * 0.22);
  const g = new RoundedBoxGeometry(w, h, d, 3, r);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + cx, y = p.getY(i) + cy, z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    if (ay > 0.5) uv.setXY(i, x / scale, z / scale);
    else if (ax > 0.5) uv.setXY(i, z / scale, y / scale);
    else uv.setXY(i, x / scale, y / scale);
  }
  return g;
}

const _rb = new Map();
function rbox(w, h, d, r) {
  const k = [w, h, d, r].map((v) => v.toFixed(2)).join();
  if (!_rb.has(k)) _rb.set(k, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.45)));
  return _rb.get(k);
}

// Soft round sprite used for mote halos.
let _glow = null;
function glowTex() {
  if (_glow) return _glow;
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,246,216,1)'); gr.addColorStop(0.25, 'rgba(255,214,130,0.85)'); gr.addColorStop(1, 'rgba(240,160,60,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(c); _glow.colorSpace = THREE.SRGBColorSpace;
  return _glow;
}

class PipSprite {
  constructor(scale = 1) {
    const [c, g] = canvas(320, 96);
    this.c = c; this.g = g;
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true }));
    this.sprite.scale.set(3.4 * scale, 1.02 * scale, 1);
    this.sprite.renderOrder = 10;
    this.key = '';
  }
  set(o) {
    const key = JSON.stringify(o);
    if (key === this.key) return;
    this.key = key; drawPips(this.g, 320, 96, o); this.tex.needsUpdate = true;
  }
}

// Dashed corner brackets: a shape-based (not colour-based) cue that an object is weightless.
function brackets(w, h) {
  const pts = [], L = Math.min(w, h) * 0.3, x = w / 2 + 0.08, y = h / 2 + 0.08;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    pts.push(sx * x, sy * y, 0, sx * x - sx * L, sy * y, 0, sx * x, sy * y, 0, sx * x, sy * y - sy * L, 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#9fe3e6', transparent: true, opacity: 0.9 }));
}

export class LevelView {
  constructor(renderer, level, opts) {
    this.r = renderer; this.level = level; this.opts = opts;
    this.root = new THREE.Group(); renderer.scene.add(this.root);
    this.items = [];
    this.t = 0;
    this.materials = {};
    this.motes = [];
    this.decorSeed = 1;
    this.fx = new Particles(this.root);
    for (const e of level.entities) this.add(e);
    this.addPlayer();
    this.beam = this.makeBeam();
    this.makeMotes();
    this.squash = 0; this.squashV = 0;
    this.dustT = 0;
  }

  // Scatter rocks, pipes and weeds along the walkable top of wide solids (front and back edges only).
  decorate(b) {
    if (this.opts.quality === 'low' || b.w < 2.5 || b.h < 0.6) return;
    const n = Math.min(6, Math.floor(b.w / 5) + 1);
    for (let i = 0; i < n; i++) {
      const seed = this.decorSeed++;
      const r = makeRubble(seed);
      const u = (i + 0.5 + Math.sin(seed * 12.9898) * 0.3) / n;
      r.position.set(b.left + 0.6 + (b.w - 1.2) * u, b.top - 0.02, seed % 2 ? -1.45 : 1.45);
      r.scale.setScalar(seed % 2 ? 1 : 0.7);
      this.root.add(r);
    }
  }

  makeMotes() {
    const n = Math.max(1, this.motes.length);
    const core = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 1), new THREE.MeshBasicMaterial({ color: '#ffd98a' }), n);
    core.count = this.motes.length; core.frustumCulled = false;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const halo = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), size: 0.7, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffb347' }));
    halo.frustumCulled = false;
    this.root.add(core, halo);
    this.moteMesh = { core, halo, m4: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), v: new THREE.Vector3() };
  }

  updateMotes() {
    const M = this.moteMesh; if (!M) return;
    const pos = M.halo.geometry.attributes.position;
    let k = 0;
    for (const e of this.motes) {
      if (e.taken) continue;
      const bob = this.opts.reduced ? 0 : Math.sin(this.t * 3 + e.t) * 0.08;
      const sc = 1 + Math.sin(this.t * 6 + e.t * 2) * 0.15;
      M.v.set(e.x, e.y + bob, 0.2); M.s.setScalar(sc);
      M.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, this.t * 2 + e.t);
      M.m4.compose(M.v, M.q, M.s); M.core.setMatrixAt(k, M.m4);
      pos.setXYZ(k, e.x, e.y + bob, 0.2);
      k++;
    }
    M.core.count = k; M.core.instanceMatrix.needsUpdate = true;
    M.halo.geometry.setDrawRange(0, k); pos.needsUpdate = true;
  }

  // Juice: one-shot visual effects driven by game events.
  burst(kind, p = {}) {
    const F = this.fx;
    if (kind === 'jump') F.emit(p.x, p.y + 0.05, 0.1, { n: 8, speed: 2.2, dir: Math.PI / 2, spread: 2.6, color: '#cbbba0', alpha: 0.55, size: 0.45, life: 0.45, grav: 0.5 });
    else if (kind === 'land') {
      const k = Math.min(1.6, 0.5 + (p.speed || 0) / 12);
      F.emit(p.x - 0.2, p.y + 0.05, 0.1, { n: Math.round(8 * k), speed: 3 * k, dir: Math.PI * 0.92, spread: 0.6, color: '#cbbba0', alpha: 0.6, size: 0.5, life: 0.5, grav: 0.4, drag: 4 });
      F.emit(p.x + 0.2, p.y + 0.05, 0.1, { n: Math.round(8 * k), speed: 3 * k, dir: Math.PI * 0.08, spread: 0.6, color: '#cbbba0', alpha: 0.6, size: 0.5, life: 0.5, grav: 0.4, drag: 4 });
      this.squashV = -4 * k;
    } else if (kind === 'walljump') F.emit(p.x, p.y, 0.1, { n: 12, speed: 3, dir: p.dir > 0 ? Math.PI : 0, spread: 1.4, color: '#d8c8aa', alpha: 0.6, size: 0.4, life: 0.4, grav: -1 });
    else if (kind === 'mote') {
      F.emit(p.x, p.y, 0.3, { n: 14, speed: 3.5, color: '#ffd27a', alpha: 0.95, size: 0.22, life: 0.5, grav: 0, drag: 3 });
    } else if (kind === 'shock') F.emit(p.x, p.y, 0.4, { n: 40, speed: 7, dir: Math.PI / 2, spread: Math.PI * 1.2, color: '#b9ac94', alpha: 0.7, size: 0.7, life: 0.9, grav: -3, drag: 2.5 });
    else if (kind === 'kill') F.emit(p.x, p.y, 0.4, { n: 26, speed: 6, color: '#ffb347', alpha: 1, size: 0.25, life: 0.6, grav: -8, drag: 1 });
    else if (kind === 'respawn') F.emit(p.x, p.y, 0.3, { n: 30, speed: 2.5, dir: Math.PI / 2, spread: 1.2, color: '#9fe3e6', alpha: 0.9, size: 0.3, life: 0.8, grav: 2, drag: 1.5 });
    else if (kind === 'stone') F.emit(p.x, p.y, 0.5, { n: 6, speed: 1.6, color: p.mode === 'extract' ? '#bdf3f5' : '#f3d08a', alpha: 0.9, size: 0.2, life: 0.5, grav: 0, drag: 2 });
  }

  mat(key, extra = {}) {
    const k = key + JSON.stringify(extra);
    if (!this.materials[k]) this.materials[k] = new THREE.MeshStandardMaterial({ map: tex(key), roughness: 0.85, metalness: key === 'rust' || key === 'steel' ? 0.35 : 0.05, ...extra });
    return this.materials[k];
  }

  add(e) {
    const d = e.def, T = e.type;
    const it = { e, obj: null, pip: null };
    if (T === 'solid') {
      const b = e.body;
      const m = new THREE.Mesh(worldBox(b.w, b.h, 4, b.x, b.y), this.mat(MAT_TEX[d.mat] || 'concrete'));
      m.position.set(b.x, b.y, 0); m.receiveShadow = true; m.castShadow = b.h < 8;
      this.root.add(m); it.obj = m; it.static = true;
      this.decorate(b);
    } else if (T === 'mote') {
      this.motes.push(e); return;
    } else if (T === 'prop') {
      const b = e.body;
      const depth = d.kind === 'slab' || d.kind === 'beam' ? 1.4 : Math.min(b.w, 1.5);
      const m = new THREE.Mesh(rbox(b.w, b.h, depth, 0.1), this.mat(PROP_TEX[d.kind || 'crate']).clone());
      m.castShadow = m.receiveShadow = true;
      const g = new THREE.Group(); g.add(m);
      it.br = brackets(b.w, b.h); it.br.position.z = depth / 2 + 0.02; g.add(it.br);
      this.root.add(g); it.obj = g; it.mesh = m;
      it.pip = new PipSprite(0.85); this.root.add(it.pip.sprite);
    } else if (T === 'plate') {
      const b = e.body;
      const m = new THREE.Mesh(rbox(b.w, 0.22, 1.8, 0.08), this.mat('hazard'));
      m.position.set(b.x, b.y, 0); m.receiveShadow = true;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), new THREE.MeshStandardMaterial({ color: '#333', emissive: '#e8b04a', emissiveIntensity: 0 }));
      lamp.position.set(b.x, b.y + 0.2, -1.2);
      this.root.add(m, lamp); it.obj = m; it.lamp = lamp;
      it.pip = new PipSprite(0.85); this.root.add(it.pip.sprite);
    } else if (T === 'door') {
      const b = e.body;
      const m = new THREE.Mesh(rbox(b.w, b.h, 2.2, 0.12), this.mat('hazard')); m.castShadow = true;
      this.root.add(m); it.obj = m;
    } else if (T === 'hung') {
      const b = e.body;
      const m = new THREE.Mesh(rbox(b.w, b.h, 1.4, 0.1), this.mat('slab').clone()); m.castShadow = true;
      const g = new THREE.Group(); g.add(m);
      it.br = brackets(b.w, b.h); it.br.position.z = 0.72; g.add(it.br);
      const cg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
      it.cable = new THREE.Line(cg, new THREE.LineBasicMaterial({ color: '#d8d0c0' }));
      this.root.add(g, it.cable); it.obj = g; it.mesh = m;
      it.pip = new PipSprite(0.85); this.root.add(it.pip.sprite);
    } else if (T === 'lift') {
      const g = new THREE.Group();
      it.pans = [e.a, e.b].map((p) => {
        const m = new THREE.Mesh(rbox(p.w, p.h, 2, 0.1), this.mat('rust')); m.castShadow = m.receiveShadow = true; g.add(m);
        const cg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
        const cable = new THREE.Line(cg, new THREE.LineBasicMaterial({ color: '#d8d0c0' })); g.add(cable);
        const pip = new PipSprite(0.8); this.root.add(pip.sprite);
        return { body: p, m, cable, pip };
      });
      const wheelY = e.pulleyY;
      for (const p of [e.a, e.b]) {
        const w = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.12, 8, 20), this.mat('steel')); w.position.set(p.x, wheelY, 0); g.add(w);
      }
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, Math.abs(e.b.x - e.a.x) + 1.4, 12), this.mat('rust')); top.rotation.z = Math.PI / 2;
      top.position.set((e.a.x + e.b.x) / 2, wheelY + 0.5, 0); g.add(top);
      it.wheelY = wheelY;
      this.root.add(g); it.obj = g;
    } else if (T === 'stake') {
      const m = makeStake(); m.position.set(e.body.x, e.body.bottom, 0); this.root.add(m); it.obj = m;
      it.pip = new PipSprite(0.75); this.root.add(it.pip.sprite);
    } else if (T === 'checkpoint') {
      const m = makeBeacon(); m.position.set(d.x, d.y, -1.3); this.root.add(m); it.obj = m;
    } else if (T === 'use') {
      let m;
      if (d.id === 'coreCrate') m = makeScrapCrate();
      else if (d.id.startsWith('echo')) m = makeHeftScar();
      else if (d.id === 'kite') m = makeKite();
      else if (d.id === 'dace') m = makeHuman({ coat: '#5a4a3a', hair: '#777', skin: '#b88a6a', accent: '#c8962e', height: 1.8 });
      else if (d.id === 'pim') m = makeHuman({ coat: '#7b3b2f', hair: '#3a2a1a', height: 1.3, scarf: '#d9c36a' });
      else if (d.id === 'tether') m = makeTetherPost();
      else { m = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshStandardMaterial({ color: '#e8b04a', emissive: '#e8b04a', emissiveIntensity: 0.6 })); m.position.y = 1; }
      const g = new THREE.Group(); g.add(m); g.position.set(d.x, d.y, d.id === 'tether' ? -0.6 : 0);
      if (d.id === 'kite') { m.position.y = 0.9; m.rotation.z = 0.3; }
      if (d.id === 'dace' || d.id === 'pim') m.rotation.y = -Math.PI / 2 + 0.4;
      // prompt marker
      const mk = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), new THREE.MeshBasicMaterial({ color: '#ece6d8' }));
      mk.position.y = d.id === 'dace' ? 2.4 : 2.0; g.add(mk); it.marker = mk;
      this.root.add(g); it.obj = g; it.model = m;
    } else if (T === 'chalk') {
      const { tex: t, aspect } = chalkTexture(d.text, { witness: d.witness });
      const h = d.small ? 0.42 : 0.6;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(h * aspect, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: true }));
      const g = new THREE.Group(); g.position.set(d.x, d.y, -2.3);
      if (!d.witness) {
        const board = new THREE.Mesh(new THREE.PlaneGeometry(h * aspect + 0.3, h + 0.3), new THREE.MeshStandardMaterial({ color: '#1c2224', roughness: 1 }));
        board.position.z = -0.02; board.receiveShadow = true; g.add(board);
      }
      g.add(plane); this.root.add(g); it.obj = g;
    } else if (T === 'figure') {
      const m = makeFigure(); m.position.set(d.x, d.y, 0); m.rotation.y = -Math.PI / 2 + 0.6; m.visible = false;
      this.root.add(m); it.obj = m; it.fade = 0;
    } else if (T === 'drone') {
      const m = makeDrone(); this.root.add(m); it.obj = m;
      it.pip = new PipSprite(0.7); this.root.add(it.pip.sprite);
    } else if (T === 'crawler') {
      const m = makeCrawler(); this.root.add(m); it.obj = m;
      it.pip = new PipSprite(0.7); this.root.add(it.pip.sprite);
    }
    if (it.obj || it.pip) this.items.push(it);
  }

  addPlayer() {
    this.player = makeHuman({ coat: '#4f6670', hair: '#3a2418', skin: '#c99a76', accent: '#c8962e', core: true, scarf: '#a3452f' });
    this.root.add(this.player);
    this.coreLight = new THREE.PointLight('#8fe0e6', 0, 6, 2);
    this.root.add(this.coreLight);
    // soft key light that follows Cass so she reads clearly against dark backdrops
    this.keyLight = new THREE.PointLight('#ffd9a8', 6, 9, 1.6);
    this.root.add(this.keyLight);
    this.sorrel = makeSorrel(); this.sorrel.visible = false; this.root.add(this.sorrel);
    this.sorrelPos = new THREE.Vector3(this.level.player.body.x, this.level.player.body.y + 2, 0);
  }

  makeBeam() {
    const n = 28;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#bdf3f5', size: 0.16, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.visible = false; pts.frustumCulled = false; this.root.add(pts);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(20 * 3), 3));
    const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#9fe3e6', transparent: true, opacity: 0.35 }));
    line.visible = false; line.frustumCulled = false; this.root.add(line);
    return { pts, line, n };
  }

  // Called every frame with interpolation-free state (physics at 60 Hz is smooth enough for 2.5D).
  update(dt, ui) {
    this.t += dt;
    const lv = this.level, p = lv.player.body, core = lv.core;
    const near = (x, y, r = 16) => Math.abs(x - p.x) < r && Math.abs(y - p.y) < r * 0.75;
    for (const it of this.items) {
      const e = it.e, T = e.type;
      if (it.static) continue;
      if (T === 'prop' || T === 'drone' || T === 'crawler' || T === 'hung') {
        const b = e.body;
        it.obj.visible = b.enabled;
        it.obj.position.set(b.x, b.y - (T === 'drone' ? 0 : T === 'crawler' ? b.h / 2 - 0.1 : 0), 0);
        const weightless = b.heft === 0;
        if (it.br) { it.br.visible = weightless; it.br.material.opacity = 0.6 + Math.sin(this.t * 4) * 0.3; }
        if (it.mesh) {
          it.mesh.material.emissive = it.mesh.material.emissive || new THREE.Color();
          it.mesh.material.emissive.set(weightless ? '#2a5f66' : b.heft > b.baseHeft ? '#5a3a10' : '#000000');
          it.mesh.material.emissiveIntensity = weightless ? 0.5 + Math.sin(this.t * 3) * 0.15 : 0.4;
          if (weightless && !this.opts.reduced) it.mesh.rotation.z = Math.sin(this.t * 1.3 + b.id) * 0.03; else it.mesh.rotation.z = 0;
        }
        if (T === 'drone') {
          const u = it.obj.userData;
          for (const r of u.rotors) r.rotation.y += dt * (e.state === 'falling' ? 5 : 40);
          it.obj.rotation.z = e.state === 'falling' ? Math.sin(this.t * 20) * 0.4 : -b.vx * 0.05;
          it.obj.rotation.y = Math.PI / 2 * 0 + (b.vx < 0 ? Math.PI : 0) * 0;
          u.eye.material.emissiveIntensity = e.state === 'dive' ? 3 + Math.sin(this.t * 30) : 1.5;
        }
        if (T === 'crawler') {
          const u = it.obj.userData;
          it.obj.rotation.y = e.dir < 0 ? Math.PI : 0;
          u.legs.forEach((l, i) => { l.rotation.z = Math.sin(this.t * 10 + i * 1.7) * (e.state === 'floating' ? 0.8 : 0.35); });
        }
        if (T === 'hung') {
          const top = b.top;
          const pos = it.cable.geometry.attributes.position;
          if (e.snapped) it.cable.visible = false;
          else { pos.setXYZ(0, b.x, top, 0); pos.setXYZ(1, b.x, e.anchorY, 0); pos.needsUpdate = true; it.cable.geometry.computeBoundingSphere();
            it.cable.material.color.set(e.strain >= 1 ? '#f0b54a' : e.strain > 0.66 ? '#e0c48a' : '#d8d0c0'); }
        }
        if (it.pip) {
          const show = b.enabled && near(b.x, b.y) && core.level >= 1;
          it.pip.sprite.visible = show;
          if (show) {
            it.pip.sprite.position.set(b.x, b.top + 0.65, 0.8);
            const extra = T === 'hung' && !e.snapped ? { label: `CABLE ${e.cableLoad}/${e.limit}`, extra: e.cableLoad >= e.limit ? 'warn' : '' } :
              (b.baseHeft > core.stats.limit && !b.reservoir && T !== 'hung') ? { label: 'TOO HEAVY', extra: 'warn' } : {};
            it.pip.set({ heft: b.heft, base: b.baseHeft, highlight: ui.target === b, ...extra });
          }
        }
      } else if (T === 'door') {
        it.obj.position.set(e.body.x, e.body.y, 0);
      } else if (T === 'plate') {
        const on = e.active;
        it.lamp.material.emissiveIntensity = on ? 2 : 0.2 + (e.weight > 0 ? 0.4 : 0);
        it.obj.position.y = e.body.y - (e.weight > 0 ? 0.06 : 0);
        it.pip.sprite.visible = near(e.body.x, e.body.y);
        it.pip.sprite.position.set(e.body.x, e.body.y + 1.0, 1.2);
        it.pip.set({ heft: e.weight, base: e.threshold, label: on ? 'PLATE ✓' : `PLATE ${e.weight}/${e.threshold}`, extra: on ? '' : 'warn' });
      } else if (T === 'lift') {
        for (const pan of it.pans) {
          pan.m.position.set(pan.body.x, pan.body.y, 0);
          const pos = pan.cable.geometry.attributes.position;
          pos.setXYZ(0, pan.body.x, pan.body.y, 0); pos.setXYZ(1, pan.body.x, it.wheelY, 0); pos.needsUpdate = true; pan.cable.geometry.computeBoundingSphere();
          const w = pan.body === e.a ? e.wA : e.wB;
          pan.pip.sprite.visible = near(pan.body.x, pan.body.y);
          pan.pip.sprite.position.set(pan.body.x, pan.body.y - 0.9, 1.4);
          pan.pip.set({ heft: w, base: 0, label: 'PAN LOAD' });
        }
      } else if (T === 'stake') {
        const b = e.body;
        it.obj.userData.rings.forEach((r, i) => { r.material.emissiveIntensity = i < Math.min(4, b.heft) ? 0.9 + Math.sin(this.t * 3 + i) * 0.3 : 0; });
        it.pip.sprite.visible = near(b.x, b.y) && core.level >= 1;
        it.pip.sprite.position.set(b.x, b.top + 0.6, 0.6);
        it.pip.set({ heft: b.heft, base: 0, label: 'BALLAST STAKE', highlight: ui.target === b });
      } else if (T === 'checkpoint') {
        it.obj.userData.lamp.material.emissiveIntensity = e.reached ? 1.6 + Math.sin(this.t * 2) * 0.3 : 0.1;
      } else if (T === 'use') {
        const avail = e.canInteract(lv.ctx);
        it.obj.visible = !e.hidden;
        it.marker.visible = avail && !e.hidden;
        it.marker.rotation.y += dt * 2; it.marker.position.y = (e.def.id === 'dace' ? 2.4 : 2.0) + Math.sin(this.t * 3) * 0.08;
        if (e.def.id === 'coreCrate' && e.used) { const u = it.model.userData; u.lid.position.set(-0.6, 1.2, 0); u.lid.rotation.z = 0.9; u.light.intensity = 0; u.glow.visible = false; }
        if (e.def.id === 'kite') {
          if (e.used) it.obj.visible = false;
          it.model.rotation.z = 0.3 + Math.sin(this.t * 1.5) * 0.15;
        }
        if (e.def.id.startsWith('echo')) it.model.userData.m.material.opacity = e.used ? 0.25 : 0.6 + Math.sin(this.t * 2.2) * 0.35;
        if (e.def.id === 'dace' || e.def.id === 'pim') poseHuman(it.model, 'idle', this.t);
      } else if (T === 'figure') {
        const want = !e.hidden;
        it.fade += ((want ? 1 : 0) - it.fade) * Math.min(1, dt * 2);
        it.obj.visible = it.fade > 0.02;
        it.obj.traverse((o) => { if (o.isMesh) o.material.opacity = 0.75 * it.fade; });
        poseHuman(it.obj, 'idle', this.t * 0.5);
      }
    }

    // player
    const pl = lv.player;
    this.player.position.set(p.x, p.bottom, 0);
    this.keyLight.position.set(p.x + 1.5, p.y + 2.2, 3.2);
    const targetRot = pl.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.player.rotation.y += (targetRot - this.player.rotation.y) * Math.min(1, dt * 14);
    let aim = null;
    if (ui.beamTarget) {
      const tb = ui.beamTarget;
      const dx = (tb.x - p.x) * pl.facing, dy = tb.y - (p.y + 0.4);
      aim = { pitch: Math.atan2(dx, -dy) };
    }
    poseHuman(this.player, pl.state, pl.animT, { land: pl.landT > 0 ? pl.landT / 0.16 : 0, aim });
    // squash & stretch spring (stretch on fast vertical motion, squash on landing)
    if (!this.opts.reduced) {
      const target = Math.max(-0.12, Math.min(0.14, Math.abs(p.vy) * 0.008 * (pl.state === 'wall' ? 0 : 1)));
      this.squashV += ((target - this.squash) * 180 - this.squashV * 14) * dt;
      this.squash += this.squashV * dt;
      const sq = Math.max(-0.25, Math.min(0.25, this.squash));
      this.player.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);
    } else this.player.scale.set(1, 1, 1);
    updateScarf(this.player, Math.min(dt, 1 / 30), -p.vx * 0.6);
    // running dust
    if (pl.state === 'run' && p.onGround && !this.opts.reduced) {
      this.dustT -= dt;
      if (this.dustT <= 0) { this.dustT = 0.09; this.fx.emit(p.x - pl.facing * 0.2, p.bottom + 0.05, 0.1, { n: 2, speed: 1.2, dir: pl.facing > 0 ? Math.PI * 0.85 : Math.PI * 0.15, spread: 0.7, color: '#cbbba0', alpha: 0.4, size: 0.35, life: 0.4, grav: 0.6 }); }
    }
    if (pl.state === 'wall' && !this.opts.reduced && Math.random() < 0.3) this.fx.emit(p.x + (pl.wallDir || 0) * 0.35, p.y + 0.4, 0.1, { n: 1, speed: 0.6, dir: Math.PI / 2, spread: 1, color: '#d8c8aa', alpha: 0.5, size: 0.25, life: 0.35, grav: 1 });
    this.player.visible = !(pl.invuln > 0 && Math.floor(this.t * 20) % 2 === 0 && pl.invuln < 0.95);
    const cm = this.player.userData.coreMesh;
    cm.visible = core.level >= 1; cm.userData.ring.visible = core.level >= 1;
    const pulse = core.mode ? 2.5 + Math.sin(this.t * 25) * 0.8 : 0.4 + (core.stored / Math.max(1, core.stats.capacity)) * 1.2;
    cm.material.emissiveIntensity = core.level >= 1 ? pulse : 0;
    const wp = new THREE.Vector3(); cm.getWorldPosition(wp);
    this.coreLight.position.copy(wp); this.coreLight.position.z += 0.5;
    this.coreLight.intensity = core.level >= 1 ? (core.mode ? 6 : 1 + core.stored * 0.4) : 0;

    // Sorrel follows over the shoulder
    if (ui.companion) {
      this.sorrel.visible = true;
      const tx = p.x - pl.facing * 0.9, ty = p.y + 1.5 + Math.sin(this.t * 2) * 0.12;
      this.sorrelPos.x += (tx - this.sorrelPos.x) * Math.min(1, dt * 3);
      this.sorrelPos.y += (ty - this.sorrelPos.y) * Math.min(1, dt * 3);
      this.sorrel.position.set(this.sorrelPos.x, this.sorrelPos.y, 0.6);
      const look = ui.target ? Math.atan2(ui.target.x - this.sorrelPos.x, 2) : pl.facing * 0.6;
      this.sorrel.rotation.y += (look - this.sorrel.rotation.y) * Math.min(1, dt * 5);
      this.sorrel.userData.fins.forEach((f, i) => { f.rotation.x = Math.sin(this.t * 6 + i) * 0.2; });
      this.sorrel.userData.lens.material.emissiveIntensity = ui.speaking === 'sorrel' || ui.speaking === 'unit' || ui.speaking === 'companion' ? 3 + Math.sin(this.t * 20) : 1.5;
    } else this.sorrel.visible = false;

    this.updateMotes();
    this.fx.setScale(this.r.gl.domElement.height);
    this.fx.update(dt);

    // beam
    const bm = this.beam;
    if (ui.beamTarget && core.mode) {
      const tb = ui.beamTarget; bm.pts.visible = bm.line.visible = true;
      const ax = wp.x, ay = wp.y, bx = tb.x, by = tb.y;
      const mx = (ax + bx) / 2, my = Math.max(ay, by) + 0.8;
      const pos = bm.pts.geometry.attributes.position;
      const dir = core.mode === 'extract' ? -1 : 1;
      for (let i = 0; i < bm.n; i++) {
        let u = ((i / bm.n) + this.t * 0.9 * dir) % 1; if (u < 0) u += 1;
        const x = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * mx + u * u * bx;
        const y = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * my + u * u * by;
        pos.setXYZ(i, x + Math.sin(i * 7 + this.t * 9) * 0.05, y + Math.cos(i * 5 + this.t * 8) * 0.05, 0.6);
      }
      pos.needsUpdate = true;
      const lp = bm.line.geometry.attributes.position;
      for (let i = 0; i < 20; i++) { const u = i / 19; lp.setXYZ(i, (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * mx + u * u * bx, (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * my + u * u * by, 0.6); }
      lp.needsUpdate = true;
      bm.pts.material.color.set(core.mode === 'extract' ? '#bdf3f5' : '#f3d08a');
      bm.line.material.color.set(core.mode === 'extract' ? '#9fe3e6' : '#f0b54a');
    } else { bm.pts.visible = bm.line.visible = false; }
  }

  dispose() {
    this.root.traverse((o) => { if (o.geometry && !o.geometry.parameters?.shared) o.geometry.dispose(); });
    _rb.clear();
    this.r.scene.remove(this.root);
  }
}
