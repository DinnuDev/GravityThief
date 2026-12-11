// Procedural character and machine models built from primitives.
import * as THREE from '../../vendor/three.module.js';

const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.1, ...extra });

// Pivot helper: returns a group whose origin is at the top of the limb.
function limb(w, h, d, mat) {
  const g = new THREE.Group();
  const m = box(w, h, d, mat); m.position.y = -h / 2; m.castShadow = true; g.add(m);
  return g;
}

export function makeHuman({ coat = '#3d4a52', skin = '#c99a76', hair = '#2a1d16', pants = '#2b2b30', accent = '#c8962e', height = 1.7, core = false, scarf = null } = {}) {
  const s = height / 1.7;
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.scale.setScalar(s); root.add(rig);
  const mCoat = std(coat), mSkin = std(skin, { roughness: 0.9 }), mPants = std(pants), mHair = std(hair), mAcc = std(accent, { metalness: 0.4, roughness: 0.5 });
  const hips = new THREE.Group(); hips.position.y = 0.86; rig.add(hips);
  const torso = box(0.46, 0.6, 0.28, mCoat); torso.position.y = 0.32; torso.castShadow = true; hips.add(torso);
  const belt = box(0.48, 0.07, 0.3, mAcc); belt.position.y = 0.04; hips.add(belt);
  const coatTail = box(0.44, 0.34, 0.06, mCoat); coatTail.position.set(0, -0.12, -0.13); hips.add(coatTail);
  const neck = new THREE.Group(); neck.position.y = 0.64; hips.add(neck);
  const head = box(0.26, 0.28, 0.26, mSkin); head.position.y = 0.16; head.castShadow = true; neck.add(head);
  const hairM = box(0.28, 0.1, 0.28, mHair); hairM.position.y = 0.3; neck.add(hairM);
  const hairBack = box(0.28, 0.2, 0.08, mHair); hairBack.position.set(0, 0.2, -0.11); neck.add(hairBack);
  const goggles = box(0.27, 0.06, 0.05, std('#1a1a1a', { metalness: 0.6, roughness: 0.3 })); goggles.position.set(0, 0.2, 0.12); neck.add(goggles);
  if (scarf) { const sc = box(0.32, 0.1, 0.32, std(scarf)); sc.position.y = 0.0; neck.add(sc); }
  const legL = limb(0.18, 0.86, 0.2, mPants), legR = limb(0.18, 0.86, 0.2, mPants);
  legL.position.set(-0.12, 0, 0); legR.position.set(0.12, 0, 0); hips.add(legL, legR);
  const bootM = std('#1d1915');
  for (const l of [legL, legR]) { const b = box(0.2, 0.12, 0.3, bootM); b.position.set(0, -0.8, 0.04); l.add(b); }
  const armL = limb(0.14, 0.62, 0.16, mCoat), armR = limb(0.14, 0.62, 0.16, mCoat);
  armL.position.set(-0.31, 0.58, 0); armR.position.set(0.31, 0.58, 0); hips.add(armL, armR);
  for (const a of [armL, armR]) { const hnd = box(0.12, 0.12, 0.12, mSkin); hnd.position.y = -0.66; a.add(hnd); }
  let coreMesh = null, coreLight = null;
  if (core) {
    const mat = new THREE.MeshStandardMaterial({ color: '#9fe3e6', emissive: '#6fd8e0', emissiveIntensity: 0.0, roughness: 0.3, metalness: 0.5 });
    coreMesh = box(0.2, 0.2, 0.22, mat); coreMesh.position.y = -0.46; armR.add(coreMesh);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 16), std('#2a2f33', { metalness: 0.8, roughness: 0.3 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.46; armR.add(ring);
    coreMesh.visible = false; ring.visible = false; coreMesh.userData.ring = ring;
  }
  root.userData = { rig, hips, torso, neck, legL, legR, armL, armR, coatTail, coreMesh };
  return root;
}

// Pose the human rig procedurally.
export function poseHuman(m, state, t, opts = {}) {
  const u = m.userData;
  const sw = Math.sin(t * 9);
  let legA = 0, armA = 0, lean = 0, bob = 0;
  if (state === 'walk' || state === 'run') {
    const amp = state === 'run' ? 0.9 : 0.6;
    legA = sw * amp; armA = -sw * amp * 0.8; lean = state === 'run' ? 0.15 : 0.05; bob = Math.abs(Math.cos(t * 9)) * 0.05;
  } else if (state === 'jump') { legA = 0.5; armA = -1.2; lean = -0.05; }
  else if (state === 'fall') { legA = -0.3; armA = -2.2; }
  else { armA = Math.sin(t * 1.6) * 0.04; bob = Math.sin(t * 1.6) * 0.01; }
  u.legL.rotation.x = legA; u.legR.rotation.x = state === 'jump' ? -0.3 : -legA;
  u.armL.rotation.x = armA; u.armR.rotation.x = state === 'jump' || state === 'fall' ? armA * 0.9 : -armA;
  u.hips.position.y = 0.86 + bob - (opts.land || 0) * 0.12;
  u.torso.rotation.x = lean; u.neck.rotation.x = -lean * 0.5;
  u.coatTail.rotation.x = -0.2 - Math.abs(sw) * (state === 'run' ? 0.5 : 0.1) - (state === 'fall' ? 0.8 : 0);
  if (opts.aim) { // aiming the Core: right arm points at target
    u.armR.rotation.x = 0; u.armR.rotation.z = 0;
    u.armR.rotation.x = -opts.aim.pitch;
  }
}

export function makeDrone() {
  const g = new THREE.Group();
  const body = box(0.7, 0.36, 0.6, std('#585e60', { metalness: 0.6, roughness: 0.4 })); body.castShadow = true; g.add(body);
  const plate = box(0.74, 0.08, 0.64, std('#b5832f', { metalness: 0.3 })); plate.position.y = 0.2; g.add(plate);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff5b3a', emissive: '#ff3b1a', emissiveIntensity: 2 }));
  eye.position.set(0, -0.02, 0.31); g.add(eye);
  const rotors = [];
  for (const [x, z] of [[-0.45, 0.2], [0.45, 0.2], [-0.45, -0.2], [0.45, -0.2]]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12), new THREE.MeshStandardMaterial({ color: '#cfd6d8', transparent: true, opacity: 0.35 }));
    r.position.set(x, 0.26, z); g.add(r); rotors.push(r);
  }
  const claw = box(0.12, 0.25, 0.12, std('#333')); claw.position.y = -0.3; g.add(claw);
  g.userData = { body, eye, rotors };
  return g;
}

export function makeCrawler() {
  const g = new THREE.Group();
  const shell = box(1.2, 0.45, 0.8, std('#4b4f3a', { metalness: 0.5, roughness: 0.5 })); shell.position.y = 0.12; shell.castShadow = true; g.add(shell);
  const stripe = box(1.22, 0.1, 0.82, std('#c8962e')); stripe.position.y = 0.3; g.add(stripe);
  const eye = box(0.18, 0.08, 0.05, new THREE.MeshStandardMaterial({ color: '#ff5b3a', emissive: '#ff3b1a', emissiveIntensity: 2 })); eye.position.set(0.5, 0.2, 0.41); g.add(eye);
  const legs = [];
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
    const l = limb(0.08, 0.45, 0.08, std('#2a2a2a', { metalness: 0.6 }));
    l.position.set(-0.4 + i * 0.4, 0.05, side * 0.4); l.rotation.x = side * 0.5; g.add(l); legs.push(l);
  }
  g.userData = { legs, eye, shell };
  return g;
}

export function makeSorrel() {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), std('#8b8e86', { metalness: 0.6, roughness: 0.35 }));
  shell.castShadow = true; g.add(shell);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 20), std('#b5832f', { metalness: 0.5 })); g.add(band);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff9a1a', emissiveIntensity: 1.5 }));
  lens.position.z = 0.16; g.add(lens);
  const fins = [];
  for (let i = 0; i < 3; i++) {
    const f = box(0.04, 0.22, 0.12, std('#5d625c', { metalness: 0.6 }));
    const piv = new THREE.Group(); piv.rotation.z = (i / 3) * Math.PI * 2; f.position.y = 0.27; piv.add(f); g.add(piv); fins.push(piv);
  }
  g.userData = { lens, fins };
  return g;
}

export function makeFigure() { // The Witness: pale, slightly translucent, chalk-white
  const m = makeHuman({ coat: '#d9d4c7', skin: '#e9e4da', hair: '#bdb6a8', pants: '#cfc9bb', accent: '#9fe3e6', height: 1.68 });
  m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.75; o.material.emissive = new THREE.Color('#a9d8dc'); o.material.emissiveIntensity = 0.25; o.castShadow = false; } });
  return m;
}

export function makeKite() {
  const shape = new THREE.Shape(); shape.moveTo(0, 0.5); shape.lineTo(0.35, 0); shape.lineTo(0, -0.7); shape.lineTo(-0.35, 0); shape.closePath();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: '#d0453a', side: THREE.DoubleSide }));
  const g = new THREE.Group(); g.add(m);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.2, 0.01), std('#e8d9a0')); tail.position.y = -1.2; g.add(tail);
  g.userData = { tail };
  return g;
}

export function makeScrapCrate() {
  const g = new THREE.Group();
  const b = box(1.4, 1.0, 1.0, std('#4d4a44', { metalness: 0.5 })); b.position.y = 0.5; b.castShadow = true; g.add(b);
  const lid = box(1.45, 0.1, 1.05, std('#3a3631', { metalness: 0.5 })); lid.position.set(0, 1.05, 0); g.add(lid);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.06), new THREE.MeshBasicMaterial({ color: '#9fe3e6' }));
  glow.position.set(0, 1.0, 0.51); g.add(glow);
  const light = new THREE.PointLight('#8fe0e6', 3, 5, 2); light.position.set(0, 1.4, 0.6); g.add(light);
  g.userData = { lid, glow, light };
  return g;
}

export function makeHeftScar() {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
  x.strokeStyle = '#bcd2ff'; x.lineWidth = 4; x.shadowColor = '#9fb6ff'; x.shadowBlur = 12;
  x.beginPath(); x.moveTo(64, 10);
  for (let i = 0; i < 9; i++) x.lineTo(64 + (Math.random() - 0.5) * 50, 10 + i * 13);
  x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.y = 1.0; g.add(m);
  g.userData = { m };
  return g;
}

export function makeTetherPost() {
  const g = new THREE.Group();
  const post = box(0.3, 2.2, 0.3, std('#3b3531', { metalness: 0.7, roughness: 0.4 })); post.position.y = 1.1; post.castShadow = true; g.add(post);
  const cap = box(0.5, 0.2, 0.5, std('#c8962e')); cap.position.y = 2.25; g.add(cap);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 6), std('#8a7a5a')); rope.position.set(0.25, 1.3, 0); rope.rotation.z = 0.6; g.add(rope);
  return g;
}

export function makeStake() {
  const g = new THREE.Group();
  const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 2.2, 8), std('#2e2c2b', { metalness: 0.8, roughness: 0.35 }));
  spike.position.y = 1.1; spike.castShadow = true; g.add(spike);
  const rings = [];
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 6, 16), new THREE.MeshStandardMaterial({ color: '#555', emissive: '#6fd8e0', emissiveIntensity: 0, metalness: 0.6 }));
    r.rotation.x = Math.PI / 2; r.position.y = 0.4 + i * 0.45; g.add(r); rings.push(r);
  }
  g.userData = { rings };
  return g;
}

export function makeBeacon() {
  const g = new THREE.Group();
  const pole = box(0.08, 1.2, 0.08, std('#333')); pole.position.y = 0.6; g.add(pole);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: '#555', emissive: '#e8b04a', emissiveIntensity: 0 }));
  lamp.position.y = 1.25; g.add(lamp);
  g.userData = { lamp };
  return g;
}
