import { PhysicsWorld, Body } from '../src/physics/world.js';
import assert from 'node:assert/strict';
let pass = 0;
function t(name, fn) { fn(); pass++; console.log('ok -', name); }
function run(w, s) { for (let i = 0; i < s * 60; i++) w.step(); }

t('crate falls and rests on ground', () => {
  const w = new PhysicsWorld();
  w.add(new Body({ x: 0, y: -0.5, w: 20, h: 1 }));
  const c = w.add(new Body({ kind: 'dynamic', x: 0, y: 5, w: 1, h: 1, mass: 1, heft: 1 }));
  run(w, 2);
  assert.ok(Math.abs(c.bottom - 0) < 0.02, 'rest y ' + c.bottom);
  assert.ok(c.onGround);
});
t('stack of three stays stable and weight adds up', () => {
  const w = new PhysicsWorld();
  const g = w.add(new Body({ x: 0, y: -0.5, w: 20, h: 1 }));
  const plate = w.add(new Body({ x: 0, y: 0.1, w: 2, h: 0.2 }));
  const cs = [0,1,2].map(i => w.add(new Body({ kind: 'dynamic', x: 0, y: 1 + i * 1.2, w: 1, h: 1, heft: 1 })));
  run(w, 3);
  assert.equal(w.weightOn(plate), 3);
  for (const c of cs) assert.ok(Math.abs(c.vx) < 0.01 && Math.abs(c.vy) < 0.2, 'still');
  assert.ok(Math.abs(cs[2].bottom - 2.2) < 0.05, 'top crate y ' + cs[2].bottom);
});
t('weightless crate rises under the Lightening and stops at ceiling', () => {
  const w = new PhysicsWorld({ lift: 1.25 });
  w.add(new Body({ x: 0, y: -0.5, w: 20, h: 1 }));
  w.add(new Body({ x: 0, y: 8.5, w: 20, h: 1 }));
  const c = w.add(new Body({ kind: 'dynamic', x: 0, y: 0.5, w: 1, h: 1, heft: 0 }));
  run(w, 8);
  assert.ok(Math.abs(c.top - 8) < 0.05, 'pinned at ceiling ' + c.top);
});
t('weightless crate carries one-stone rider upward slowly', () => {
  const w = new PhysicsWorld({ lift: 1.25 });
  w.add(new Body({ x: 0, y: -0.5, w: 20, h: 1 }));
  const c = w.add(new Body({ kind: 'dynamic', x: 0, y: 0.5, w: 1.6, h: 1, heft: 0 }));
  const p = w.add(new Body({ kind: 'dynamic', x: 0, y: 1.9, w: 0.8, h: 1.7, heft: 1, friction: 0 }));
  run(w, 2);
  assert.ok(c.y > 1.5, 'rose ' + c.y);
  assert.ok(p.ground === c, 'rider on crate');
});
t('heavy crate pushes light one horizontally (momentum)', () => {
  const w = new PhysicsWorld();
  w.add(new Body({ x: 0, y: -0.5, w: 40, h: 1, friction: 0.05 }));
  const a = w.add(new Body({ kind: 'dynamic', x: -3, y: 0.5, w: 1, h: 1, mass: 3, heft: 3, friction: 0.1 }));
  const b = w.add(new Body({ kind: 'dynamic', x: 0, y: 0.5, w: 1, h: 1, mass: 1, heft: 1, friction: 0.1 }));
  a.vx = 12;
  run(w, 1);
  assert.ok(b.x > 1, 'b moved ' + b.x);
});
t('kinematic platform carries a crate', () => {
  const w = new PhysicsWorld();
  const k = w.add(new Body({ kind: 'kinematic', x: 0, y: 0, w: 4, h: 0.5 }));
  const c = w.add(new Body({ kind: 'dynamic', x: 0, y: 0.8, w: 1, h: 1 }));
  run(w, 0.5); k.vx = 2; run(w, 1);
  assert.ok(Math.abs(c.x - k.x) < 0.1, 'carried ' + c.x + ' ' + k.x);
});
t('raycast hits wall', () => {
  const w = new PhysicsWorld();
  w.add(new Body({ x: 5, y: 0, w: 1, h: 4 }));
  assert.ok(Math.abs(w.raycastSolid(0, 0, 10, 0) - 4.5) < 1e-6);
  assert.equal(w.raycastSolid(0, 3, 10, 3), Infinity);
});
console.log(`${pass} physics tests passed`);
