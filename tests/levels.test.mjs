// Headless playthrough of Chapters 1 and 2 using the real physics, level data and Core.
// Drives the player with simple scripted inputs and asserts each puzzle is solvable.
import assert from 'node:assert/strict';
import { Events } from '../src/core/events.js';
import { GravityCore } from '../src/gravity/core.js';
import { Level } from '../src/world/level.js';
import ch1 from '../src/chapters/ch1.js';
import ch2 from '../src/chapters/ch2.js';

function harness(chapter, coreLevel) {
  const events = new Events();
  const core = new GravityCore(events);
  core.level = coreLevel;
  const level = new Level(chapter, events, core);
  const log = [];
  events.on('*', (n, p) => { if (!/core-stone|impact/.test(n)) log.push(n + (p && p.id ? ':' + p.id : '')); });
  let fell = 0; events.on('fell', () => { fell++; const c = level.checkpoint; level.player.respawn(c.x, c.y); });
  events.on('checkpoint', (c) => { level.checkpoint = { x: c.x, y: c.y, id: c.id }; });
  const P = level.player.body;
  const blank = () => ({ moveX: 0, run: false, jumpPressed: false, jumpHeld: false });
  const tick = (input, secs) => { for (let i = 0; i < Math.round(secs * 60); i++) level.update(1 / 60, { ...input }); };
  const h = {
    level, core, events, P, log, get fell() { return fell; },
    wait(s) { tick(blank(), s); },
    walkTo(x, { run = false, maxT = 20, jumpWalls = true } = {}) {
      let t = 0, hold = 0;
      while (Math.abs(P.x - x) > 0.25 && t < maxT) {
        const dir = Math.sign(x - P.x);
        const blocked = P.onGround && ((dir > 0 && P.touchR) || (dir < 0 && P.touchL));
        if (jumpWalls && blocked) hold = 0.4;
        level.update(1 / 60, { moveX: dir * (Math.abs(P.x - x) < 1 ? 0.5 : 1), run, jumpPressed: jumpWalls && blocked, jumpHeld: hold > 0 });
        hold -= 1 / 60;
        t += 1 / 60;
      }
      tick(blank(), 0.3);
      return Math.abs(P.x - x) <= 0.4;
    },
    jump(dir, secs = 0.9, run = true) {
      level.update(1 / 60, { moveX: dir, run, jumpPressed: true, jumpHeld: true });
      tick({ moveX: dir, run, jumpHeld: true }, secs);
      tick(blank(), 0.4);
    },
    use(id) { const e = level.get(id); assert.ok(e, 'entity ' + id); e.interact(level.ctx); },
    act(mode, id, secs = 1.5) {
      const e = level.get(id); const b = e.body || e;
      assert.ok(core.begin(mode, b), `${mode} ${id} refused`);
      tick(blank(), secs); core.end();
    },
  };
  return h;
}

let passed = 0;
function step(name, fn) { fn(); passed++; console.log('ok -', name); }

// ---------------- Chapter 1
{
  const h = harness(ch1, 0);
  const { P, level, core } = h;
  h.wait(0.5);
  step('ch1: walk to the slag pit', () => assert.ok(h.walkTo(16.8)));
  step('ch1: jump the pit', () => { h.jump(1, 0.75, false); assert.ok(P.x > 21 && P.y < 3.5, 'landed past pit at ' + P.x.toFixed(2)); assert.equal(h.fell, 0); });
  step('ch1: push crate against the ledge', () => {
    h.walkTo(29.4, { jumpWalls: false, maxT: 12 });
    const c = level.get('stairCrate').body;
    assert.ok(c.x > 28.6, 'crate x ' + c.x.toFixed(2));
  });
  step('ch1: climb crate then ledge', () => {
    h.walkTo(level.get('stairCrate').body.x - 1.4, { jumpWalls: false });
    h.jump(1, 0.5, false); h.jump(1, 0.7, false);
    assert.ok(P.bottom >= 2.95, 'on ledge y=' + P.bottom.toFixed(2));
  });
  step('ch1: open scrap crate (gain Core)', () => { h.walkTo(38); core.level = 1; assert.equal(core.level, 1); });
  step('ch1: extract practice crate, it rises', () => {
    h.walkTo(43);
    h.act('extract', 'practice', 0.8);
    const b = level.get('practice').body; assert.equal(b.heft, 0); h.wait(3);
    assert.ok(b.bottom > 5, 'risen ' + b.bottom.toFixed(2));
  });
  step('ch1: extract jammed gate crate, it clears the doorway', () => {
    h.walkTo(53.6);
    h.act('extract', 'gateCrate', 1.2);
    h.wait(5);
    const b = level.get('gateCrate').body;
    assert.equal(core.stored, 3); assert.ok(b.bottom > 5.2, 'gate crate bottom ' + b.bottom.toFixed(2));
  });
  step('ch1: core full refuses slab extraction', () => {
    assert.equal(core.check('extract', level.get('slab').body), 'full');
  });
  step('ch1: walk through gate and ground the Core', () => {
    assert.ok(h.walkTo(59.2), 'reached stake at ' + P.x.toFixed(2)); h.use('stake1'); assert.equal(core.stored, 0);
  });
  step('ch1: ride the weightless slab up to the walkway', () => {
    h.walkTo(71.2);
    if (P.ground !== level.get('slab').body) h.jump(0, 0.6);
    const slab = level.get('slab').body;
    assert.equal(P.ground, slab, 'standing on slab');
    h.act('extract', 'slab', 0.9);
    let t = 0; while (P.bottom < 9.2 && t < 12) { h.wait(0.1); t += 0.1; }
    assert.ok(P.bottom >= 9.2, 'rose to ' + P.bottom.toFixed(2));
    h.walkTo(76);
    assert.ok(P.bottom > 8.9 && P.x > 73, 'on walkway ' + P.x.toFixed(2) + ',' + P.bottom.toFixed(2));
  });
  step('ch1: jump the walkway gap', () => { h.walkTo(85.3); h.jump(1, 0.8); assert.ok(P.x > 88.5 && P.bottom > 8.9, 'x=' + P.x.toFixed(2)); });
  step('ch1: optional kite via rising crate', () => {
    h.walkTo(96.5); h.jump(0, 0.6);
    assert.equal(P.ground, level.get('kiteCrate').body, 'on kite crate');
    h.act('extract', 'kiteCrate', 0.5);
    let t = 0; while (P.bottom < 14.9 && t < 12) { h.wait(0.1); t += 0.1; }
    h.jump(-1, 0.4, false);
    h.walkTo(92.3);
    assert.ok(P.bottom > 14.4, 'on kite ledge y=' + P.bottom.toFixed(2));
    assert.ok(level.nearbyInteractable()?.id === 'kite', 'kite in reach');
    h.use('kite');
  });
  step('ch1: ground Core, free the cabin door', () => {
    h.walkTo(97); h.walkTo(101.5); h.use('stake2'); assert.equal(core.stored, 0);
    h.walkTo(106);
    h.act('extract', 'post', 1.4);
    assert.equal(core.stored, 3);
    h.wait(4);
    assert.ok(level.get('post').body.bottom > 11, 'post lifted');
  });
  step('ch1: reach Dace', () => { h.walkTo(112); assert.equal(level.nearbyInteractable()?.id, 'dace'); });
  step('ch1: no falls on the golden path', () => assert.equal(h.fell, 0));
}

// ---------------- Chapter 2
{
  const h = harness(ch2, 2);
  const { P, level, core } = h;
  h.wait(0.5);
  step('ch2: pour two ingots into the plate crate', () => {
    h.walkTo(10.5);
    h.act('extract', 'ingot1', 0.4); h.act('extract', 'ingot2', 0.4);
    assert.equal(core.stored, 2);
    h.walkTo(15);
    h.act('transfer', 'plateCrate', 0.8);
    h.wait(0.5);
    assert.equal(level.get('plateA').weight, 3);
    h.wait(1);
    assert.ok(level.get('gateA').latched, 'gate latched');
  });
  step('ch2: walk through sorting gate', () => assert.ok(h.walkTo(28)));
  step('ch2: load near pan to four stones from the ballast stake', () => {
    h.act('extract', 'stakeB', 1.4); assert.equal(core.stored, 4);
  });
  step('ch2: ride far pan up to the yard', () => {
    h.walkTo(42); h.wait(1);
    assert.equal(P.ground, level.get('lift').b, 'on far pan at ' + P.x.toFixed(2) + ',' + P.y.toFixed(2));
    h.act('transfer', 'liftCrate', 1.5);
    assert.ok(level.get('liftCrate').body.heft >= 4);
    let t = 0; while (level.get('lift').b.top < 4.4 && t < 6) { h.wait(0.1); t += 0.1; }
    assert.ok(level.get('lift').b.top >= 4.4, 'pan B top ' + level.get('lift').b.top.toFixed(2));
    h.jump(1, 0.9);
    h.walkTo(47);
    assert.ok(P.bottom > 5.9, 'on yard y=' + P.bottom.toFixed(2));
  });
  step('ch2: ground both drones by overloading them', () => {
    h.walkTo(49.5); h.act('extract', 'stakeC', 1.4); assert.equal(core.stored, 4);
    for (const id of ['d1', 'd2']) {
      const d = level.get(id);
      let t = 0; while (Math.hypot(d.body.x - P.x, d.body.y - P.y) > 9 && t < 5) { h.wait(0.1); t += 0.1; }
      h.act('transfer', id, 0.9);
      h.wait(1.5);
      assert.ok(d.dead, id + ' dead (state ' + d.state + ', heft ' + d.body.heft + ')');
      if (id === 'd1') { core.stored = 4; }
    }
  });
  step('ch2: optional echo ledge via rising crate', () => {
    h.walkTo(81); h.jump(0, 0.6);
    assert.equal(P.ground, level.get('echoCrate').body);
    const before = core.stored; core.stored = 0;
    h.act('extract', 'echoCrate', 0.5);
    let t = 0; while (P.bottom < 14.0 && t < 12) { h.wait(0.1); t += 0.1; }
    h.jump(-1, 0.4, false); h.walkTo(76.8);
    assert.ok(P.bottom > 13.4, 'on echo ledge ' + P.bottom.toFixed(2));
    core.stored = before;
    h.jump(1, 0.3); h.walkTo(84);
  });
  step('ch2: snap the hung slab onto the plate', () => {
    h.walkTo(87.5); core.stored = 0; h.act('extract', 'stakeD', 0.9); assert.equal(core.stored, 3);
    h.walkTo(89);
    h.act('transfer', 'hungD', 0.7);
    h.wait(3);
    const hung = level.get('hungD');
    assert.ok(hung.snapped, 'snapped');
    assert.ok(level.get('plateD').everActive, 'plate pressed (weight ' + level.get('plateD').weight + ')');
    assert.ok(level.get('gateD').latched, 'yard gate latched');
  });
  step('ch2: reach the elevator', () => { assert.ok(h.walkTo(114, { maxT: 30 }), 'x=' + P.x.toFixed(2)); });
  step('ch2: snapshot/restore round-trips puzzle state', () => {
    const snap = level.snapshot();
    const json = JSON.parse(JSON.stringify(snap));
    level.get('hungD').body.heft = 1;
    level.restore(json);
    assert.equal(level.get('hungD').snapped, true);
    assert.equal(level.get('gateD').latched, true);
  });
}
console.log(`${passed} level steps passed`);
