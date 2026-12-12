// Three.js renderer wrapper: resolution management, quality tiers, camera framing.
import * as THREE from '../../vendor/three.module.js';
import { EffectComposer } from '../../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/addons/postprocessing/OutputPass.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.5, 400);
    this.camera.position.set(0, 4, 40);
    this.quality = 'high';
    this.pixelRatio = 1;
    this.scale = 1;           // adaptive resolution factor
    this.slowTime = 0; this.fastTime = 0;
    this.width = 1; this.height = 1;
    this.cam = { x: 0, y: 4, tx: 0, ty: 4, shake: 0, lookAhead: 0, zoom: 1 };
    this.resize();
  }

  setQuality(q) {
    const auto = q === 'auto';
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.quality = auto ? (coarse ? 'medium' : 'high') : q;
    this.autoQuality = auto;
    this.gl.shadowMap.enabled = this.quality !== 'low';
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.maxPR = this.quality === 'high' ? 2 : this.quality === 'medium' ? 1.5 : 1;
    this.setupPost(this.quality !== 'low');
    this.resize();
  }

  // Post-processing: soft bloom so the Core, motes, lamps and beams actually glow.
  setupPost(on) {
    if (!on) { this.composer = null; return; }
    if (!this.composer) {
      try {
        this.composer = new EffectComposer(this.gl);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 0.82);
        this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
      } catch (e) { console.warn('post-processing unavailable', e); this.composer = null; }
    }
    if (this.bloom) this.bloom.strength = this.quality === 'high' ? 0.6 : 0.45;
  }

  setBrightness(b) { this.gl.toneMappingExposure = 0.6 + b * 0.4; }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.width = w; this.height = h;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.maxPR || 2) * this.scale;
    this.gl.setPixelRatio(this.pixelRatio);
    this.gl.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(this.pixelRatio); this.composer.setSize(w, h); }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frameDistance();
  }

  // Landscape-first framing: keep ~26 m of level width visible in landscape; in portrait keep
  // at least 15 m of width visible (the camera pulls back) so the game stays playable without rotating.
  frameDistance() {
    const aspect = this.width / this.height;
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const wantW = aspect >= 1 ? Math.min(20.5, 11.5 * aspect) : 14;
    const wantH = aspect >= 1 ? 11.5 : 0;
    const dW = wantW / (2 * Math.tan(vfov / 2) * aspect);
    const dH = wantH / (2 * Math.tan(vfov / 2));
    this.dist = Math.max(dW, dH) * this.cam.zoom;
    this.portrait = aspect < 1;
  }

  // Adaptive resolution: drop render scale when frames are consistently slow; restore when fast.
  adapt(frameMs) {
    if (!this.autoQuality && this.quality !== 'auto') { /* still adapt a little for stability */ }
    if (frameMs > 22) { this.slowTime += frameMs; this.fastTime = 0; } else if (frameMs < 14) { this.fastTime += frameMs; this.slowTime = 0; }
    if (this.slowTime > 2000 && this.scale > 0.55) { this.scale = Math.max(0.55, this.scale - 0.15); this.slowTime = 0; this.resize(); }
    if (this.fastTime > 6000 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.1); this.fastTime = 0; this.resize(); }
  }

  // Platformer camera: velocity-led look-ahead, and a vertical "platform snap" — while airborne the
  // camera holds the last ground height unless the player leaves a comfort band, so jumps don't bob it.
  follow(x, y, dt, { facing = 1, bounds, reduced, sensitivity = 1, lookUp = 0, vx = 0, vy = 0, grounded = true }) {
    const c = this.cam;
    const ahead = facing * 2.2 + Math.max(-1.5, Math.min(1.5, vx * 0.15));
    c.lookAhead += (ahead - c.lookAhead) * Math.min(1, dt * 1.8);
    if (c.groundY === undefined || grounded) c.groundY = y;
    let refY = y;
    if (!grounded) {
      if (y < c.groundY - 0.4) { refY = y; c.groundY = Math.min(c.groundY, y + 0.4); }
      else if (y > c.groundY + 3.2) { refY = y - 3.2; c.groundY = y - 3.2; }
      else refY = c.groundY;
    }
    if (vy < -12) refY -= Math.min(2.5, (-vy - 12) * 0.25); // peek down on long falls
    let tx = x + c.lookAhead, ty = refY + 2.2 + lookUp;
    if (bounds) {
      const halfW = this.dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * this.camera.aspect;
      tx = Math.max(bounds.minX + halfW - 2, Math.min(bounds.maxX - halfW + 2, tx));
      ty = Math.max(bounds.minY + 9, ty);
    }
    const k = Math.min(1, dt * 4 * sensitivity);
    c.x += (tx - c.x) * k; c.y += (ty - c.y) * Math.min(1, dt * 3 * sensitivity);
    let sx = 0, sy = 0;
    if (c.shake > 0 && !reduced) { sx = (Math.random() - 0.5) * c.shake; sy = (Math.random() - 0.5) * c.shake; }
    c.shake = Math.max(0, c.shake - dt * 2.5);
    this.camera.position.set(c.x + sx, c.y + 1.2 + sy, this.dist);
    this.camera.lookAt(c.x + sx * 0.5, c.y + sy * 0.5, 0);
  }

  snap(x, y) { this.cam.x = x; this.cam.y = y + 2.2; this.cam.lookAhead = 0; this.cam.groundY = y; }
  shake(a) { this.cam.shake = Math.max(this.cam.shake, a); }

  // Screen point → world point on the gameplay plane (z = 0).
  screenToWorld(sx, sy) {
    const rect = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector3(((sx - rect.left) / rect.width) * 2 - 1, -((sy - rect.top) / rect.height) * 2 + 1, 0.5);
    v.unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const t = -this.camera.position.z / dir.z;
    return { x: this.camera.position.x + dir.x * t, y: this.camera.position.y + dir.y * t };
  }

  worldToScreen(x, y, z = 0) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2 * this.width, y: (1 - v.y) / 2 * this.height, behind: v.z > 1 };
  }

  render() {
    if (this.composer) { try { this.composer.render(); return; } catch (e) { console.warn('bloom disabled', e); this.composer = null; } }
    this.gl.render(this.scene, this.camera);
  }
}
