// Pooled GPU particles (one draw call): dust puffs, sparks, mote bursts, heft streams.
import * as THREE from '../../vendor/three.module.js';

const MAX = 900;

export class Particles {
  constructor(scene) {
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 4);
    this.size = new Float32Array(MAX);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.max = new Float32Array(MAX);
    this.grav = new Float32Array(MAX);
    this.base = new Float32Array(MAX);
    this.drag = new Float32Array(MAX);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      uniforms: { scale: { value: 300 } },
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.1, r); gl_FragColor = vec4(vC.rgb, vC.a * a); }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.tmp = new THREE.Color();
  }

  emit(x, y, z, { n = 8, speed = 2, spread = Math.PI * 2, dir = Math.PI / 2, color = '#d8c6a8', alpha = 0.7, size = 0.35, life = 0.6, grav = -2, drag = 2, jitter = 0.2 } = {}) {
    this.tmp.set(color);
    for (let k = 0; k < n; k++) {
      const i = this.next; this.next = (this.next + 1) % MAX;
      const a = dir + (Math.random() - 0.5) * spread, s = speed * (0.4 + Math.random() * 0.8);
      this.pos[i * 3] = x + (Math.random() - 0.5) * jitter; this.pos[i * 3 + 1] = y + (Math.random() - 0.5) * jitter; this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * jitter;
      this.vel[i * 3] = Math.cos(a) * s; this.vel[i * 3 + 1] = Math.sin(a) * s; this.vel[i * 3 + 2] = (Math.random() - 0.5) * s * 0.5;
      this.col[i * 4] = this.tmp.r; this.col[i * 4 + 1] = this.tmp.g; this.col[i * 4 + 2] = this.tmp.b; this.col[i * 4 + 3] = alpha;
      this.base[i] = size * (0.6 + Math.random() * 0.8);
      this.life[i] = this.max[i] = life * (0.7 + Math.random() * 0.6);
      this.grav[i] = grav; this.drag[i] = drag;
    }
  }

  update(dt) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= k; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k + this.grav[i] * dt; this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const u = this.life[i] / this.max[i];
      this.size[i] = this.base[i] * (0.5 + (1 - u) * 0.8);
      this.col[i * 4 + 3] = Math.min(this.col[i * 4 + 3], u * 0.9 + 0.05);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
  }

  setScale(h) { this.points.material.uniforms.scale.value = h * 1.55; }
  dispose() { this.points.geometry.dispose(); this.points.material.dispose(); this.points.parent?.remove(this.points); }
}
