// Gameplay entities built on physics bodies. Each entity can snapshot/restore its state
// so checkpoints and save files capture puzzle progress exactly.
import { Body } from '../physics/world.js';

export class Entity {
  constructor(def) { this.def = def; this.id = def.id || null; this.type = def.t; this.bodies = []; }
  update() {}
  snapshot() { return null; }
  restore() {}
}

export class Solid extends Entity {
  constructor(def, world) {
    super(def);
    const w = def.x1 - def.x0, h = def.y1 - def.y0;
    this.body = world.add(new Body({ kind: 'static', x: def.x0 + w / 2, y: def.y0 + h / 2, w, h, friction: def.friction ?? 0.8, oneWay: !!def.oneWay, sensor: !!def.noCollide, tag: 'solid' }));
    this.body.owner = this; this.bodies.push(this.body);
  }
}

const PROPS = {
  crate:  { name: 'Cargo crate', mass: 1, w: 1.2, h: 1.2 },
  heavy:  { name: 'Steel crate', mass: 2, w: 1.5, h: 1.5 },
  slab:   { name: 'Concrete slab', mass: 2, w: 2.4, h: 0.6 },
  ingot:  { name: 'Slag ingot', mass: 1, w: 0.9, h: 0.5 },
  beam:   { name: 'I-beam', mass: 3, w: 4, h: 0.5 },
};

export class Prop extends Entity {
  constructor(def, world) {
    super(def);
    const p = PROPS[def.kind || 'crate'];
    const w = def.w ?? p.w, h = def.h ?? p.h;
    const mass = def.mass ?? p.mass;
    this.label = def.name || p.name;
    this.body = world.add(new Body({ kind: 'dynamic', x: def.x, y: def.y + h / 2, w, h, mass, heft: def.heft ?? mass,
      maxHeft: def.maxHeft ?? 6, friction: def.friction ?? 0.7, gravityTarget: true, tag: 'prop', name: this.label }));
    if (def.startHeft !== undefined) this.body.heft = def.startHeft;
    this.body.owner = this; this.bodies.push(this.body);
  }
  snapshot() { const b = this.body; return { x: b.x, y: b.y, heft: b.heft, en: b.enabled }; }
  restore(s) { const b = this.body; b.x = s.x; b.y = s.y; b.heft = s.heft; b.vx = b.vy = 0; b.enabled = s.en; b.anchored = false; }
}

// Pressure plate: active while weight ≥ threshold.
export class Plate extends Entity {
  constructor(def, world) {
    super(def);
    const w = def.w ?? 2;
    this.threshold = def.threshold ?? 1;
    this.body = world.add(new Body({ kind: 'static', x: def.x, y: def.y + 0.1, w, h: 0.2, friction: 0.9, tag: 'plate' }));
    this.body.owner = this; this.bodies.push(this.body);
    this.weight = 0; this.active = false; this.everActive = false;
    this.world = world;
  }
  update(dt, ctx) {
    this.weight = this.world.weightOn(this.body);
    const was = this.active;
    this.active = this.weight >= this.threshold;
    if (this.active && !was) { this.everActive = true; ctx.events.emit('plate-on', this); }
    if (!this.active && was) ctx.events.emit('plate-off', this);
  }
  snapshot() { return { ever: this.everActive }; }
  restore(s) { this.everActive = s.ever; }
}

// Sliding door; opens upward while any source is active (or latches).
export class Door extends Entity {
  constructor(def, world) {
    super(def);
    const w = def.w ?? 0.8, h = def.h ?? 4;
    this.closedY = def.y + h / 2;
    this.openY = this.closedY + h - 0.3;
    this.latch = !!def.latch;
    this.sources = def.sources || [];
    this.body = world.add(new Body({ kind: 'kinematic', x: def.x, y: this.closedY, w, h, tag: 'door' }));
    this.body.owner = this; this.bodies.push(this.body);
    this.open = false; this.latched = false; this.forced = false;
  }
  update(dt, ctx) {
    let want = this.forced || this.latched;
    for (const id of this.sources) { const s = ctx.byId.get(id); if (s && (s.active)) want = true; }
    if (want && this.latch && !this.latched) { this.latched = true; ctx.events.emit('door-latched', this); }
    if (want !== this.open) { this.open = want; ctx.events.emit(want ? 'door-open' : 'door-close', this); }
    const target = this.open ? this.openY : this.closedY;
    const d = target - this.body.y;
    this.body.vy = Math.abs(d) < 0.01 ? 0 : Math.sign(d) * Math.min(Math.abs(d) / dt, 7);
  }
  snapshot() { return { latched: this.latched, forced: this.forced, y: this.body.y }; }
  restore(s) { this.latched = s.latched; this.forced = s.forced; this.body.y = s.y; this.open = s.latched || s.forced; }
}

// A slab hanging from a cable. Snaps when its heft exceeds the cable limit.
export class Hung extends Entity {
  constructor(def, world) {
    super(def);
    const w = def.w ?? 2.4, h = def.h ?? 0.8;
    this.limit = def.cable ?? 2;
    this.anchorY = def.anchorY;
    this.label = def.name || 'Hung slab';
    this.world = world;
    this.body = world.add(new Body({ kind: 'kinematic', x: def.x, y: def.y + h / 2, w, h, mass: def.mass ?? 2,
      heft: def.heft ?? 2, maxHeft: def.maxHeft ?? 8, gravityTarget: true, tag: 'hung', name: this.label }));
    this.body.baseHeft = def.heft ?? 2;
    this.body.heft = def.heft ?? 2;
    this.body.owner = this; this.bodies.push(this.body);
    this.snapped = false; this.home = { x: this.body.x, y: this.body.y };
    this.strain = 0;
  }
  get cableLoad() { return this.body.heft + this.world.weightOn(this.body); }
  update(dt, ctx) {
    if (this.snapped) return;
    this.strain = this.cableLoad / this.limit;
    if (this.cableLoad > this.limit) {
      this.snapped = true;
      this.world.makeDynamic(this.body);
      this.body.vy = -1;
      ctx.events.emit('cable-snap', this);
    }
  }
  snapshot() { const b = this.body; return { snapped: this.snapped, x: b.x, y: b.y, heft: b.heft }; }
  restore(s) {
    const b = this.body; b.heft = s.heft; b.x = s.x; b.y = s.y; b.vx = b.vy = 0;
    if (s.snapped && !this.snapped) this.world.makeDynamic(b);
    if (!s.snapped && this.snapped) {
      // restore to kinematic
      this.world.remove(b); b.kind = 'kinematic'; this.world.add(b);
    }
    this.snapped = s.snapped;
  }
}

// Counterweight lift: two pans; heavier pan sinks.
export class Lift extends Entity {
  constructor(def, world) {
    super(def);
    this.world = world;
    this.k = def.k ?? 1.5; this.range = def.range ?? 4.5; this.min = def.min ?? -this.range;
    const mk = (p) => world.add(new Body({ kind: 'kinematic', x: p.x, y: p.y - 0.2, w: p.w ?? 2.6, h: 0.4, friction: 1, tag: 'pan' }));
    this.a = mk(def.a); this.b = mk(def.b);
    this.a.owner = this.b.owner = this;
    this.baseA = this.a.y; this.baseB = this.b.y;
    this.bodies.push(this.a, this.b);
    this.offset = 0; this.wA = 0; this.wB = 0;
    this.pulleyY = def.pulleyY ?? Math.max(this.baseA, this.baseB) + 7;
  }
  update(dt) {
    this.wA = this.world.weightOn(this.a); this.wB = this.world.weightOn(this.b);
    const target = Math.max(this.min, Math.min(this.range, (this.wA - this.wB) * this.k));
    // positive offset: A down, B up
    const d = target - this.offset;
    const v = Math.sign(d) * Math.min(Math.abs(d) / dt, 2.5);
    this.offset += v * dt;
    this.a.vy = (this.baseA - this.offset - this.a.y) / dt;
    this.b.vy = (this.baseB + this.offset - this.b.y) / dt;
    // velocities are applied in the next physics step; clamp extreme first-frame values
    this.a.vy = Math.max(-6, Math.min(6, this.a.vy)); this.b.vy = Math.max(-6, Math.min(6, this.b.vy));
  }
  snapshot() { return { off: this.offset }; }
  restore(s) { this.offset = s.off; this.a.y = this.baseA - s.off; this.b.y = this.baseB + s.off; }
}

// Ballast stake: a foundry ground spike that holds heft. Static reservoir, always a valid target.
export class Stake extends Entity {
  constructor(def, world) {
    super(def);
    this.body = world.add(new Body({ kind: 'static', x: def.x, y: def.y + 1.1, w: 0.5, h: 2.2, heft: def.heft ?? 0,
      maxHeft: 99, gravityTarget: true, sensor: true, tag: 'stake', name: 'Ballast stake' }));
    this.body.heft = def.heft ?? 0; this.body.reservoir = true;
    this.body.owner = this; this.bodies.push(this.body);
    this.prompt = 'Ground the Core';
  }
  interact(ctx) {
    const core = ctx.core;
    if (core.stored <= 0) { ctx.events.emit('toast', 'The Core is already empty.'); return; }
    this.body.heft += core.stored;
    ctx.events.emit('core-grounded', { amount: core.stored, stake: this });
    core.stored = 0;
  }
  canInteract(ctx) { return ctx.core.level >= 1; }
  snapshot() { return { heft: this.body.heft }; }
  restore(s) { this.body.heft = s.heft; }
}

export class Checkpoint extends Entity {
  constructor(def) { super(def); this.x = def.x; this.y = def.y; this.reached = false; }
  update(dt, ctx) {
    const p = ctx.player.body;
    if (!this.reached && Math.abs(p.x - this.x) < 1 && Math.abs(p.y - (this.y + 1)) < 2.5) {
      this.reached = true; ctx.events.emit('checkpoint', this);
    }
  }
  snapshot() { return { r: this.reached }; }
  restore(s) { this.reached = s.r; }
}

// Rectangular trigger zone → emits 'trigger' with its id.
export class Trigger extends Entity {
  constructor(def) { super(def); this.fired = false; }
  update(dt, ctx) {
    if (this.fired && this.def.once !== false) return;
    const p = ctx.player.body, d = this.def;
    const inside = p.x > d.x0 && p.x < d.x1 && p.y > d.y0 && p.y < d.y1;
    if (inside && !this.inside) { this.fired = true; ctx.events.emit('trigger', this); }
    this.inside = inside;
  }
  snapshot() { return { f: this.fired }; }
  restore(s) { this.fired = s.f; }
}

// Interactable thing: NPC, pickup, echo, terminal. Script decides what happens.
export class Interactable extends Entity {
  constructor(def) {
    super(def);
    this.x = def.x; this.y = def.y; this.radius = def.radius ?? 1.6;
    this.prompt = def.prompt || 'Interact';
    this.label = def.name || '';
    this.used = false; this.hidden = !!def.hidden;
  }
  canInteract() { return !this.hidden && !(this.used && this.def.once !== false); }
  interact(ctx) { this.used = true; ctx.events.emit('interact', this); }
  snapshot() { return { used: this.used, hidden: this.hidden }; }
  restore(s) { this.used = s.used; this.hidden = s.hidden; }
}

export class Hazard extends Entity {
  update(dt, ctx) {
    const p = ctx.player.body, d = this.def;
    if (p.x > d.x0 && p.x < d.x1 && p.y > d.y0 && p.y < d.y1) ctx.events.emit('hazard', this);
  }
}

// Chalk writing on walls (environmental hints / storytelling). Rendered only.
export class Chalk extends Entity {}

// A scripted figure (the Witness). Visible only when a script shows it.
export class Figure extends Entity {
  constructor(def) { super(def); this.hidden = def.hidden ?? true; }
  snapshot() { return null; }
}

// Weight mote: a loose grain of heft drifting in the Lightening. Collectible; never rewound.
export class Mote extends Entity {
  constructor(def) { super(def); this.x = def.x; this.y = def.y; this.taken = false; this.t = Math.random() * 6; }
  update(dt, ctx) {
    if (this.taken) return;
    this.t += dt;
    const p = ctx.player.body;
    const dx = p.x - this.x, dy = p.y - this.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 3.2) { // gentle magnet so near-misses still count
      const d = Math.sqrt(d2) || 1; this.x += dx / d * dt * 6; this.y += dy / d * dt * 6;
    }
    if (d2 < 0.7) { this.taken = true; ctx.events.emit('mote', this); }
  }
  snapshot() { return { k: this.taken }; }
  restore(s) { this.taken = s.k; }
}

// Helpers for laying out motes in chapter data.
export function moteLine(x0, y0, x1, y1, n) {
  const out = [];
  for (let i = 0; i < n; i++) { const u = n === 1 ? 0.5 : i / (n - 1); out.push({ t: 'mote', x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u }); }
  return out;
}
export function moteArc(x0, x1, y, h, n) {
  const out = [];
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; out.push({ t: 'mote', x: x0 + (x1 - x0) * u, y: y + Math.sin(u * Math.PI) * h }); }
  return out;
}
