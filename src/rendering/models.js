// Procedural character and machine models — smooth, rounded forms (lathe, capsule, sphere),
// two-segment limbs with knees and elbows, and a simulated scarf. No cubes for living things.
import * as THREE from '../../vendor/three.module.js';
import { RoundedBoxGeometry } from '../../vendor/addons/geometries/RoundedBoxGeometry.js';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...extra });
const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; return o; };
const cap = (r, len, seg = 8) => new THREE.CapsuleGeometry(r, len, 4, seg);

// Smooth lathe from (radius, y) pairs, with Catmull-Rom smoothing.
function lathe(points, seg = 20) {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.LatheGeometry(curve.getPoints(24), seg);
}

// A limb hanging from a pivot: upper segment, joint pivot, lower segment.
function limb(r1, l1, r2, l2, mat, endFn) {
  const root = new THREE.Group();
  const upper = mesh(cap(r1, l1), mat); upper.position.y = -l1 / 2 - r1 * 0.5; root.add(upper);
  const joint = new THREE.Group(); joint.position.y = -l1 - r1 * 0.6; root.add(joint);
  const lower = mesh(cap(r2, l2), mat); lower.position.y = -l2 / 2 - r2 * 0.4; joint.add(lower);
  if (endFn) { const e = endFn(); e.position.y = -l2 - r2; joint.add(e); }
  root.userData.joint = joint;
  return root;
}

export function makeHuman({ coat = '#4f6670', skin = '#c99a76', hair = '#2a1d16', pants = '#2b2b30', accent = '#c8962e', height = 1.7, core = false, scarf = null, boots = '#2a221c', build = 1, beard = false, longCoat = true } = {}) {
  const s = height / 1.7;
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.scale.setScalar(s); root.add(rig);
  const mCoat = std(coat, { roughness: 0.85 }), mSkin = std(skin, { roughness: 0.6 }), mPants = std(pants, { roughness: 0.9 });
  const mHair = std(hair, { roughness: 0.7 }), mAcc = std(accent, { metalness: 0.5, roughness: 0.4 }), mBoot = std(boots, { roughness: 0.6 });

  const hips = new THREE.Group(); hips.position.y = 0.9; rig.add(hips);
  // torso: tapered coat body, broad at the shoulders
  const torso = mesh(lathe([[0.14 * build, -0.05], [0.17 * build, 0.08], [0.16 * build, 0.25], [0.2 * build, 0.45], [0.17 * build, 0.6], [0.07, 0.66]]), mCoat);
  torso.scale.z = 0.72; hips.add(torso);
  const belt = mesh(new THREE.TorusGeometry(0.165 * build, 0.025, 8, 24), mAcc); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.72; belt.position.y = 0.04; hips.add(belt);
  const buckle = mesh(new THREE.SphereGeometry(0.03, 8, 6), mAcc); buckle.position.set(0, 0.04, 0.12); hips.add(buckle);
  // coat skirt that flares and swings
  const skirt = new THREE.Group(); skirt.position.y = 0.02; hips.add(skirt);
  if (longCoat) {
    const sk = mesh(lathe([[0.17 * build, 0], [0.2 * build, -0.15], [0.25 * build, -0.42]], 20), mCoat);
    sk.material = mCoat.clone(); sk.material.side = THREE.DoubleSide; sk.scale.z = 0.75; skirt.add(sk);
  }
  // shoulders
  for (const sx of [-1, 1]) { const sh = mesh(new THREE.SphereGeometry(0.085, 12, 10), mCoat); sh.position.set(sx * 0.19 * build, 0.55, 0); hips.add(sh); }
  // neck + head
  const neck = new THREE.Group(); neck.position.y = 0.64; hips.add(neck);
  const nk = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), mSkin); nk.position.y = 0.04; neck.add(nk);
  const head = new THREE.Group(); head.position.y = 0.19; neck.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.125, 20, 16), mSkin); skull.scale.set(0.95, 1.08, 1); head.add(skull);
  const nose = mesh(new THREE.SphereGeometry(0.022, 8, 6), mSkin); nose.position.set(0, -0.01, 0.12); head.add(nose);
  for (const ex of [-1, 1]) { const eye = mesh(new THREE.SphereGeometry(0.014, 8, 6), std('#151515', { roughness: 0.2 }), false); eye.position.set(ex * 0.045, 0.02, 0.112); head.add(eye); }
  const hairCap = mesh(new THREE.SphereGeometry(0.135, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mHair); hairCap.position.y = 0.012; hairCap.rotation.x = -0.25; hairCap.scale.set(1, 1.08, 1.05); head.add(hairCap);
  const tail = mesh(cap(0.04, 0.14), mHair); tail.position.set(0, -0.02, -0.14); tail.rotation.x = 0.5; head.add(tail);
  if (beard) { const bd = mesh(new THREE.SphereGeometry(0.1, 14, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.5), mHair); bd.position.set(0, -0.03, 0.02); bd.scale.set(1, 1, 1.1); head.add(bd); }
  // goggles resting on the forehead
  const band = mesh(new THREE.TorusGeometry(0.128, 0.013, 6, 28), std('#1d1d1d')); band.rotation.x = Math.PI / 2 - 0.25; band.position.y = 0.06; head.add(band);
  const lensMat = std('#8fb8bd', { metalness: 0.6, roughness: 0.15, emissive: '#1f3d40', emissiveIntensity: 0.4 });
  for (const ex of [-1, 1]) { const l = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 14), lensMat); l.rotation.x = Math.PI / 2 - 0.4; l.position.set(ex * 0.048, 0.085, 0.105); head.add(l); }

  // legs: thigh, knee, shin, boot
  const boot = () => { const b = mesh(cap(0.06, 0.12), mBoot); b.rotation.x = Math.PI / 2; b.position.z = 0.04; return b; };
  const legL = limb(0.075, 0.3, 0.06, 0.3, mPants, boot), legR = limb(0.075, 0.3, 0.06, 0.3, mPants, boot);
  legL.position.set(-0.09, -0.02, 0); legR.position.set(0.09, -0.02, 0); hips.add(legL, legR);
  // arms: upper, elbow, forearm, hand
  const hand = () => mesh(new THREE.SphereGeometry(0.048, 10, 8), mSkin);
  const armL = limb(0.055, 0.22, 0.048, 0.2, mCoat, hand), armR = limb(0.055, 0.22, 0.048, 0.2, mCoat, hand);
  armL.position.set(-0.22 * build, 0.56, 0); armR.position.set(0.22 * build, 0.56, 0); hips.add(armL, armR);

  let coreMesh = null;
  if (core) {
    const mat = new THREE.MeshStandardMaterial({ color: '#c8f6f8', emissive: '#6fe3ee', emissiveIntensity: 0, roughness: 0.2, metalness: 0.3 });
    coreMesh = mesh(new THREE.SphereGeometry(0.06, 16, 12), mat, false); coreMesh.position.set(0, -0.16, 0.05);
    const ring = mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 20), std('#2a2f33', { metalness: 0.9, roughness: 0.25 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.16;
    armR.userData.joint.add(coreMesh, ring);
    coreMesh.visible = false; ring.visible = false; coreMesh.userData.ring = ring;
  }
  // scarf: knot at the neck + a tail simulated in world space by the view
  let scarfParts = null;
  if (scarf) {
    const mS = std(scarf, { roughness: 0.9 });
    const knot = mesh(new THREE.TorusGeometry(0.075, 0.035, 8, 18), mS); knot.rotation.x = Math.PI / 2; knot.position.y = 0.02; neck.add(knot);
    scarfParts = [];
    for (let i = 0; i < 6; i++) { const seg = mesh(new THREE.SphereGeometry(0.045 - i * 0.004, 8, 6), mS); seg.scale.set(1.3, 0.55, 1); root.add(seg); scarfParts.push(seg); }
  }
  root.userData = { rig, hips, torso, neck, head, legL, legR, armL, armR, skirt, coreMesh, scarfParts, scale: s, scarfPts: null };
  return root;
}

// Procedural pose: walk/run cycles with knees and elbows, jump tuck, fall flail, wall cling.
export function poseHuman(m, state, t, opts = {}) {
  const u = m.userData;
  const ph = t * 9;
  const sw = Math.sin(ph);
  let thighL = 0, thighR = 0, kneeL = 0, kneeR = 0, armA = 0, elbow = -0.3, lean = 0, bob = 0, skirt = 0;
  if (state === 'walk' || state === 'run') {
    const amp = state === 'run' ? 0.95 : 0.65;
    thighL = sw * amp; thighR = -sw * amp;
    kneeL = Math.max(0, -Math.cos(ph)) * amp * 1.4; kneeR = Math.max(0, Math.cos(ph)) * amp * 1.4;
    armA = -sw * amp * 0.8; elbow = state === 'run' ? -1.2 : -0.5;
    lean = state === 'run' ? 0.2 : 0.06; bob = Math.abs(Math.cos(ph)) * (state === 'run' ? 0.06 : 0.035);
    skirt = -0.15 - Math.abs(sw) * (state === 'run' ? 0.35 : 0.12);
  } else if (state === 'jump') { thighL = 0.9; kneeL = 1.3; thighR = -0.2; kneeR = 0.6; armA = -1.4; elbow = -0.4; skirt = -0.5; }
  else if (state === 'fall') { thighL = 0.3; kneeL = 0.5; thighR = -0.3; kneeR = 0.4; armA = -2.4; elbow = -0.2; skirt = 0.35; }
  else if (state === 'wall') { thighL = 0.6; kneeL = 1.0; thighR = 0.2; kneeR = 0.6; armA = -2.6; elbow = -0.6; lean = -0.15; skirt = 0.2; }
  else { armA = Math.sin(t * 1.6) * 0.05; bob = Math.sin(t * 1.6) * 0.012; elbow = -0.15; }
  const land = opts.land || 0;
  u.legL.rotation.x = thighL + land * 0.5; u.legR.rotation.x = thighR + land * 0.5;
  u.legL.userData.joint.rotation.x = -(kneeL + land * 0.9); u.legR.userData.joint.rotation.x = -(kneeR + land * 0.9);
  u.armL.rotation.x = armA; u.armR.rotation.x = state === 'jump' || state === 'fall' || state === 'wall' ? armA * 0.9 : -armA;
  u.armL.userData.joint.rotation.x = elbow; u.armR.userData.joint.rotation.x = elbow;
  u.armL.rotation.z = state === 'fall' ? -0.4 : -0.06; u.armR.rotation.z = state === 'fall' ? 0.4 : 0.06;
  u.hips.position.y = 0.9 + bob - land * 0.14;
  u.torso.rotation.x = lean; u.neck.rotation.x = -lean * 0.6;
  u.skirt.rotation.x = skirt;
  if (opts.aim) { u.armR.rotation.x = -opts.aim.pitch; u.armR.userData.joint.rotation.x = -0.1; u.armR.rotation.z = 0; }
}

// Scarf tail: verlet chain trailing from the neck in world space.
export function updateScarf(m, dt, wind = 0) {
  const u = m.userData; if (!u.scarfParts) return;
  const anchor = new THREE.Vector3(); u.neck.getWorldPosition(anchor); anchor.y += 0.0;
  const facing = Math.sign(Math.sin(m.rotation.y)) || 1;
  anchor.x -= facing * 0.08 * u.scale;
  if (!u.scarfPts) u.scarfPts = u.scarfParts.map((_, i) => ({ p: anchor.clone().add(new THREE.Vector3(-facing * i * 0.08, -i * 0.05, 0)), o: anchor.clone() }));
  const pts = u.scarfPts, L = 0.085 * u.scale;
  pts[0].p.copy(anchor);
  for (let i = 1; i < pts.length; i++) {
    const q = pts[i], v = q.p.clone().sub(q.o).multiplyScalar(0.9);
    q.o.copy(q.p); q.p.add(v); q.p.y -= 2.2 * dt * dt * 60; q.p.x += wind * dt; q.p.z = -0.12;
  }
  for (let k = 0; k < 3; k++) for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1].p, b = pts[i].p, d = b.clone().sub(a), len = d.length() || 1;
    b.copy(a).add(d.multiplyScalar(L / len));
  }
  u.scarfParts.forEach((s, i) => { s.position.copy(m.worldToLocal(pts[i].p.clone())); });
}

export function makeDrone() {
  const g = new THREE.Group();
  const metal = std('#6c7275', { metalness: 0.7, roughness: 0.35 });
  const body = mesh(new THREE.SphereGeometry(0.34, 20, 14), metal); body.scale.set(1.15, 0.7, 1); g.add(body);
  const hood = mesh(new THREE.SphereGeometry(0.35, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.35), std('#c98a2e', { metalness: 0.4, roughness: 0.5 })); hood.scale.set(1.15, 0.7, 1); hood.position.y = 0.02; g.add(hood);
  const eye = mesh(new THREE.SphereGeometry(0.09, 14, 10), new THREE.MeshStandardMaterial({ color: '#ff6a3a', emissive: '#ff3b1a', emissiveIntensity: 2.5 }), false);
  eye.position.set(0, -0.02, 0.31); g.add(eye);
  const rotors = [];
  for (const sx of [-1, 1]) {
    const arm = mesh(cap(0.035, 0.32), metal); arm.rotation.z = Math.PI / 2; arm.position.set(sx * 0.42, 0.1, 0); g.add(arm);
    const ring = mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 24), metal); ring.rotation.x = Math.PI / 2; ring.position.set(sx * 0.62, 0.14, 0); g.add(ring);
    const blade = mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.01, 20), new THREE.MeshStandardMaterial({ color: '#dfe6e8', transparent: true, opacity: 0.3 }), false);
    blade.position.copy(ring.position); g.add(blade); rotors.push(blade);
  }
  const claw = new THREE.Group(); claw.position.y = -0.26; g.add(claw);
  for (const sx of [-1, 1]) { const c = mesh(cap(0.025, 0.14), std('#333', { metalness: 0.6 })); c.position.set(sx * 0.06, -0.06, 0); c.rotation.z = sx * 0.35; claw.add(c); }
  g.userData = { body, eye, rotors };
  return g;
}

export function makeCrawler() {
  const g = new THREE.Group();
  const shell = mesh(new THREE.SphereGeometry(0.6, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), std('#59603f', { metalness: 0.45, roughness: 0.45 }));
  shell.scale.set(1.05, 0.62, 0.72); shell.position.y = 0.02; g.add(shell);
  const belly = mesh(new THREE.SphereGeometry(0.55, 18, 8), std('#2c2f26', { metalness: 0.5 })); belly.scale.set(1, 0.25, 0.65); belly.position.y = 0.04; g.add(belly);
  const stripe = mesh(new THREE.TorusGeometry(0.58, 0.03, 6, 30, Math.PI), std('#c8962e')); stripe.scale.set(1.05, 0.62, 1); stripe.position.set(0, 0.03, 0); g.add(stripe);
  const eye = mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshStandardMaterial({ color: '#ff6a3a', emissive: '#ff3b1a', emissiveIntensity: 2.5 }), false); eye.position.set(0.55, 0.12, 0.12); g.add(eye);
  const eye2 = eye.clone(); eye2.position.z = -0.12; g.add(eye2);
  const legs = [];
  const legMat = std('#2a2a2a', { metalness: 0.7, roughness: 0.35 });
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
    const L = limb(0.035, 0.22, 0.028, 0.26, legMat);
    L.position.set(-0.35 + i * 0.35, 0.1, side * 0.36); L.rotation.x = side * 1.1; L.userData.joint.rotation.x = -side * 1.4;
    g.add(L); legs.push(L);
  }
  g.userData = { legs, eye, shell };
  return g;
}

export function makeSorrel() {
  const g = new THREE.Group();
  const shell = mesh(new THREE.SphereGeometry(0.2, 20, 16), std('#9a9d94', { metalness: 0.65, roughness: 0.3 })); g.add(shell);
  const band = mesh(new THREE.TorusGeometry(0.2, 0.028, 8, 28), std('#c08a35', { metalness: 0.5, roughness: 0.4 })); g.add(band);
  const lens = mesh(new THREE.SphereGeometry(0.085, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffc26a', emissive: '#ff9a1a', emissiveIntensity: 1.6, roughness: 0.1 }), false);
  lens.position.z = 0.16; g.add(lens);
  const fins = [];
  for (let i = 0; i < 3; i++) {
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.quadraticCurveTo(0.09, 0.12, 0.02, 0.26); shape.quadraticCurveTo(-0.04, 0.12, 0, 0);
    const f = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.015, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), std('#6a6f68', { metalness: 0.6 }));
    const piv = new THREE.Group(); piv.rotation.z = (i / 3) * Math.PI * 2; f.position.set(-0.01, 0.17, -0.06); piv.add(f); g.add(piv); fins.push(piv);
  }
  g.userData = { lens, fins };
  return g;
}

export function makeFigure() { // The Witness: pale, translucent, chalk-white
  const m = makeHuman({ coat: '#dcd7ca', skin: '#ece7dd', hair: '#c4bdaf', pants: '#d0cabd', accent: '#9fe3e6', height: 1.68, boots: '#bdb6a8' });
  m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.75; o.material.emissive = new THREE.Color('#a9d8dc'); o.material.emissiveIntensity = 0.35; o.castShadow = false; } });
  return m;
}

export function makeKite() {
  const shape = new THREE.Shape(); shape.moveTo(0, 0.5); shape.quadraticCurveTo(0.3, 0.15, 0.35, 0); shape.quadraticCurveTo(0.2, -0.35, 0, -0.7); shape.quadraticCurveTo(-0.2, -0.35, -0.35, 0); shape.quadraticCurveTo(-0.3, 0.15, 0, 0.5);
  const m = mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: '#d0453a', side: THREE.DoubleSide, roughness: 0.8 }));
  const g = new THREE.Group(); g.add(m);
  const tail = new THREE.Group(); tail.position.y = -0.7; g.add(tail);
  for (let i = 0; i < 5; i++) { const bow = mesh(new THREE.SphereGeometry(0.05, 8, 6), std(i % 2 ? '#e8d9a0' : '#d0453a')); bow.scale.set(1.6, 0.6, 0.6); bow.position.set(Math.sin(i) * 0.08, -i * 0.22, 0); tail.add(bow); }
  g.userData = { tail };
  return g;
}

export function makeScrapCrate() {
  const g = new THREE.Group();
  const b = mesh(new RoundedBoxGeometry(1.4, 1.0, 1.0, 3, 0.08), std('#4d4a44', { metalness: 0.55, roughness: 0.45 })); b.position.y = 0.5; g.add(b);
  const lid = mesh(new RoundedBoxGeometry(1.46, 0.12, 1.06, 2, 0.05), std('#3a3631', { metalness: 0.5 })); lid.position.set(0, 1.05, 0); g.add(lid);
  const glow = mesh(new THREE.PlaneGeometry(1.2, 0.05), new THREE.MeshBasicMaterial({ color: '#bff6f8' }), false);
  glow.position.set(0, 0.99, 0.505); g.add(glow);
  const light = new THREE.PointLight('#8fe0e6', 4, 5, 2); light.position.set(0, 1.4, 0.6); g.add(light);
  g.userData = { lid, glow, light };
  return g;
}

export function makeHeftScar() {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
  x.strokeStyle = '#d6e2ff'; x.lineWidth = 4; x.lineCap = 'round'; x.shadowColor = '#9fb6ff'; x.shadowBlur = 14;
  x.beginPath(); x.moveTo(64, 10);
  let px = 64; for (let i = 1; i < 9; i++) { px += (Math.random() - 0.5) * 30; x.quadraticCurveTo(px + 10, 10 + i * 13 - 6, px, 10 + i * 13); }
  x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), false);
  m.position.y = 1.0; g.add(m);
  g.userData = { m };
  return g;
}

export function makeTetherPost() {
  const g = new THREE.Group();
  const post = mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 14), std('#3b3531', { metalness: 0.7, roughness: 0.4 })); post.position.y = 1.1; g.add(post);
  const capM = mesh(new THREE.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std('#c8962e')); capM.position.y = 2.2; g.add(capM);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.15, 1.8, 0), new THREE.Vector3(0.5, 1.2, 0.1), new THREE.Vector3(0.45, 0.5, 0.05), new THREE.Vector3(0.7, 0.05, 0)]);
  const rope = mesh(new THREE.TubeGeometry(curve, 20, 0.03, 6), std('#8a7a5a')); g.add(rope);
  return g;
}

export function makeStake() {
  const g = new THREE.Group();
  const spike = mesh(lathe([[0.02, 0], [0.16, 0.25], [0.13, 1.4], [0.11, 2.05], [0.16, 2.15], [0.05, 2.3]], 16), std('#2e2c2b', { metalness: 0.85, roughness: 0.3 }));
  g.add(spike);
  const rings = [];
  for (let i = 0; i < 4; i++) {
    const r = mesh(new THREE.TorusGeometry(0.21, 0.035, 8, 24), new THREE.MeshStandardMaterial({ color: '#555', emissive: '#6fd8e0', emissiveIntensity: 0, metalness: 0.6, roughness: 0.3 }));
    r.rotation.x = Math.PI / 2; r.position.y = 0.45 + i * 0.42; g.add(r); rings.push(r);
  }
  g.userData = { rings };
  return g;
}

export function makeBeacon() {
  const g = new THREE.Group();
  const pole = mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.2, 8), std('#333', { metalness: 0.6 })); pole.position.y = 0.6; g.add(pole);
  const lamp = mesh(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshStandardMaterial({ color: '#555', emissive: '#e8b04a', emissiveIntensity: 0 }));
  lamp.position.y = 1.27; g.add(lamp);
  const hood = mesh(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), std('#2b2b2b', { metalness: 0.6 })); hood.position.y = 1.3; g.add(hood);
  g.userData = { lamp };
  return g;
}

// Small decorative props scattered on walkable surfaces (never simulated).
export function makeRubble(seed = 1) {
  const g = new THREE.Group();
  let s = seed * 9301 + 49297; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const rock = std('#6b665e', { roughness: 0.95 });
  const n = 2 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const geo = new THREE.IcosahedronGeometry(0.12 + r() * 0.22, 1);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (0.8 + r() * 0.4), p.getY(k) * (0.5 + r() * 0.3), p.getZ(k) * (0.8 + r() * 0.4));
    geo.computeVertexNormals();
    const m = mesh(geo, rock); m.position.set((r() - 0.5) * 1.2, 0.05, (r() - 0.5) * 0.6); m.rotation.y = r() * 6; g.add(m);
  }
  if (r() < 0.5) { // a bent pipe
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.6, 0.06, 0), new THREE.Vector3(0, 0.12, 0.2), new THREE.Vector3(0.5, 0.06, 0.4)]);
    g.add(mesh(new THREE.TubeGeometry(curve, 12, 0.06, 8), std('#7a4a2c', { metalness: 0.6, roughness: 0.5 })));
  }
  if (r() < 0.6) { // weeds
    const weed = std('#5d6b3a', { roughness: 1 });
    for (let i = 0; i < 4; i++) { const c = mesh(new THREE.ConeGeometry(0.03, 0.3 + r() * 0.25, 4), weed, false); c.position.set(0.3 + (r() - 0.5) * 0.3, 0.15, (r() - 0.5) * 0.3); c.rotation.z = (r() - 0.5) * 0.6; g.add(c); }
  }
  return g;
}
