// The Gravity Core: stores and moves heft between bodies. Pure logic (no rendering).
import { UPGRADES } from '../../data/upgrades.js';

const TICK = 0.28;            // seconds per stone
const COST = 6;               // charge per stone
const REGEN = 35;             // charge per second
const REGEN_DELAY = 0.4;

export class GravityCore {
  constructor(events) {
    this.events = events;      // { emit(name, payload) }
    this.level = 0;            // 0 = no Core yet
    this.stored = 0;
    this.charge = 100;
    this.maxCharge = 100;
    this.idle = 0;
    this.flow = 0;             // accumulator for current action
    this.mode = null;          // 'extract' | 'transfer' | null
    this.target = null;
    this.regenMul = 1;
  }

  get stats() {
    const lv = Math.max(1, this.level);
    let capacity = 3, limit = 3, range = 9;
    for (const u of UPGRADES) if (u.level <= lv) {
      capacity += u.capacity || 0; limit += u.limit || 0; range += u.range || 0;
    }
    return { capacity, limit, range, canTransfer: this.level >= 2, canAnchor: this.level >= 3, canReverse: this.level >= 4 };
  }

  serialize() { return { level: this.level, stored: this.stored }; }
  restore(d) { this.level = d.level ?? 0; this.stored = d.stored ?? 0; this.charge = this.maxCharge; }

  // Returns a reason string if the action is impossible on this target, else null.
  check(mode, body) {
    if (this.level < 1) return 'no-core';
    if (!body || !body.gravityTarget) return 'no-target';
    const s = this.stats;
    if (mode === 'extract') {
      if (this.stored >= s.capacity) return 'full';
      if (body.heft <= 0) return 'empty';
      if (!body.reservoir && body.baseHeft > s.limit) return 'too-heavy';
    } else {
      if (!s.canTransfer) return 'locked';
      if (this.stored <= 0) return 'core-empty';
      if (body.heft >= body.maxHeft) return 'target-full';
    }
    return null;
  }

  begin(mode, body) {
    this.mode = mode; this.target = body; this.flow = TICK * 0.6; // first stone arrives quickly
    const why = this.check(mode, body);
    if (why) { this.events.emit('core-refuse', { mode, body, why }); this.mode = null; return false; }
    this.events.emit('core-begin', { mode, body });
    return true;
  }

  end() {
    if (this.mode) this.events.emit('core-end', { mode: this.mode, body: this.target });
    this.mode = null; this.target = null;
  }

  update(dt) {
    if (!this.mode) {
      this.idle += dt;
      if (this.idle > REGEN_DELAY) this.charge = Math.min(this.maxCharge, this.charge + REGEN * this.regenMul * dt);
      return;
    }
    this.idle = 0;
    this.flow += dt;
    while (this.flow >= TICK && this.mode) {
      this.flow -= TICK;
      const body = this.target;
      const why = this.check(this.mode, body);
      if (why) { this.events.emit('core-refuse', { mode: this.mode, body, why }); this.end(); return; }
      if (this.charge < COST) { this.events.emit('core-refuse', { mode: this.mode, body, why: 'charge' }); this.end(); return; }
      this.charge -= COST;
      if (this.mode === 'extract') {
        body.heft -= 1; this.stored += 1;
        if (body.heft === 0 && body.kind === 'dynamic') body.applyImpulse(0, 1.2 * body.mass); // recoil pop
      } else {
        body.heft += 1; this.stored -= 1;
        if (body.kind === 'dynamic') body.applyImpulse(0, -1.5 * body.mass);
      }
      this.events.emit('core-stone', { mode: this.mode, body, stored: this.stored });
    }
  }
}
