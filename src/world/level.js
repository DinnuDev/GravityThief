// Builds a playable level (physics + entities) from chapter data and runs it.
import { PhysicsWorld, GravityField, STEP } from '../physics/world.js';
import { Solid, Prop, Plate, Door, Hung, Lift, Stake, Checkpoint, Trigger, Interactable, Hazard, Chalk, Figure, Mote } from './entities.js';
import { ScrapDrone, Crawler } from '../enemies/enemies.js';
import { Player } from '../player/player.js';

const TYPES = { solid: Solid, prop: Prop, plate: Plate, door: Door, hung: Hung, lift: Lift, stake: Stake,
  checkpoint: Checkpoint, trigger: Trigger, use: Interactable, hazard: Hazard, chalk: Chalk, figure: Figure, mote: Mote, drone: ScrapDrone, crawler: Crawler };

export class Level {
  constructor(chapter, events, core) {
    this.chapter = chapter;
    this.events = events;
    this.core = core;
    this.world = new PhysicsWorld({ lift: chapter.lift ?? 0 });
    this.entities = [];
    this.byId = new Map();
    for (const f of chapter.fields || []) this.world.fields.push(new GravityField(f));
    for (const def of chapter.objects) this.spawn(def);
    const s = chapter.spawn;
    this.player = new Player(this.world, events, s.x, s.y);
    this.ctx = { world: this.world, events, player: this.player, core, byId: this.byId, level: this };
    this.checkpoint = { x: s.x, y: s.y, id: 'start' };
    this.snapshotData = null;
    this.accum = 0;
    this.time = 0;
    this.world.on('impact', (b, speed) => this.onImpact(b, speed));
  }

  spawn(def) {
    const T = TYPES[def.t];
    if (!T) throw new Error('Unknown entity type ' + def.t);
    const e = new T(def, this.world);
    this.entities.push(e);
    if (e.id) {
      if (this.byId.has(e.id)) throw new Error('Duplicate entity id ' + e.id);
      this.byId.set(e.id, e);
    }
    return e;
  }

  get(id) { return this.byId.get(id); }

  onImpact(b, speed) {
    if (b.tag === 'player') return;
    this.events.emit('impact', { body: b, speed });
    // Impact shock (rules §3)
    if (b.heft >= 3 && speed >= 7) {
      this.events.emit('shock', { x: b.x, y: b.bottom, heft: b.heft, speed });
      for (const o of this.world.dynamics) {
        if (o === b || !o.enabled) continue;
        const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy);
        if (d < 3 && d > 0.01) o.applyImpulse(dx / d * 4 * o.mass, (Math.abs(dy) / d * 3 + 2) * o.mass);
        if (d < 2.2 && o.owner && o.owner.damage) o.owner.damage(1, this.ctx);
      }
    }
  }

  // Fixed-step update. `input` is the frame's input state; scripts run once per frame.
  update(frameDt, input) {
    this.accum = Math.min(this.accum + frameDt, STEP * 5);
    let steps = 0;
    while (this.accum >= STEP) {
      this.accum -= STEP; steps++;
      this.time += STEP;
      this.player.update(STEP, input);
      input.jumpPressed = false; // consume edge once
      for (const e of this.entities) e.update(STEP, this.ctx);
      this.core.update(STEP);
      this.world.step(STEP);
      this.checkBounds();
    }
    return steps;
  }

  checkBounds() {
    const p = this.player.body, b = this.chapter.bounds;
    if (p.y < b.minY) this.events.emit('fell');
    for (const e of this.entities) {
      if (e.body && e.body.kind === 'dynamic' && e.body.enabled && e.body !== p && (e.body.y < b.minY - 10 || e.body.y > b.maxY + 30)) {
        // lost objects drift out of the world: return them home so puzzles stay solvable
        if (e.def && e.def.x !== undefined && e.type === 'prop') {
          e.body.x = e.def.x; e.body.y = e.def.y + e.body.h / 2 + 0.05; e.body.vx = e.body.vy = 0;
          e.body.heft = e.body.baseHeft;
          this.events.emit('prop-returned', e);
        }
      }
    }
  }

  // Interactable closest to the player within reach.
  nearbyInteractable() {
    const p = this.player.body; let best = null, bd = Infinity;
    for (const e of this.entities) {
      if (!e.interact || (e.canInteract && !e.canInteract(this.ctx))) continue;
      const ex = e.x ?? e.body.x, ey = e.y ?? e.body.bottom;
      const r = e.radius ?? 1.4;
      const d = Math.hypot(ex - p.x, ey - (p.bottom));
      if (d < r + 0.6 && d < bd) { bd = d; best = e; }
    }
    return best;
  }

  snapshot() {
    const ents = {};
    this.entities.forEach((e, i) => { const s = e.snapshot(); if (s) ents[e.id || '#' + i] = s; });
    return { ents, checkpoint: this.checkpoint };
  }

  restore(snap) {
    if (!snap) return;
    this.entities.forEach((e, i) => { const s = snap.ents[e.id || '#' + i]; if (s) e.restore(s); });
    this.checkpoint = snap.checkpoint || this.checkpoint;
    for (const b of this.world.dynamics) { b.ground = null; b.vx = b.vy = 0; }
  }
}
