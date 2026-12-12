// Rewind: records the physical state of the level and lets the player run time backwards.
// Mistakes are never permanent: hold Rewind to undo up to REWIND_SECONDS of play.
// Narrative state (triggers, dialogue, pickups, checkpoints) is deliberately NOT rewound,
// so scenes never replay and collected things stay collected.

export const REWIND_SECONDS = 10;
const RATE = 30;                         // frames recorded per second
const MAX = REWIND_SECONDS * RATE;
const REWINDABLE = new Set(['prop', 'plate', 'door', 'hung', 'lift', 'stake', 'drone', 'crawler']);

export class Rewind {
  constructor(level, core) {
    this.level = level; this.core = core;
    this.frames = [];
    this.acc = 0;
    this.active = false;
    this.used = 0;          // seconds rewound this session (for chapter stats)
    this.playAcc = 0;
  }

  capture() {
    const lv = this.level, p = lv.player;
    const bodies = [];
    for (const b of lv.world.bodies) {
      if (b.kind === 'static' && !b.reservoir) continue;
      bodies.push([b.id, b.x, b.y, b.vx, b.vy, b.heft, b.enabled ? 1 : 0, b.anchored ? 1 : 0]);
    }
    const ents = [];
    lv.entities.forEach((e, i) => { if (REWINDABLE.has(e.type)) { const s = e.snapshot(); if (s) ents.push([i, s]); } });
    return {
      bodies, ents,
      core: [this.core.stored, this.core.charge],
      player: [p.health, p.facing, p.state],
    };
  }

  apply(f) {
    const lv = this.level;
    for (const [i, s] of f.ents) lv.entities[i].restore(s);
    const byId = this._byId || (this._byId = new Map());
    byId.clear(); for (const b of lv.world.bodies) byId.set(b.id, b);
    for (const [id, x, y, vx, vy, heft, en, anc] of f.bodies) {
      const b = byId.get(id); if (!b) continue;
      b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.heft = heft; b.enabled = !!en; b.anchored = !!anc;
      b.prevX = x; b.prevY = y; b.ground = null;
    }
    this.core.stored = f.core[0]; this.core.charge = f.core[1];
    const p = lv.player; p.health = Math.max(p.health, f.player[0]); p.facing = f.player[1]; p.state = f.player[2];
  }

  // Called once per rendered frame while playing normally.
  record(dt) {
    this.acc += dt;
    if (this.acc < 1 / RATE) return;
    this.acc = 0;
    this.frames.push(this.capture());
    if (this.frames.length > MAX) this.frames.shift();
  }

  get seconds() { return this.frames.length / RATE; }
  get fraction() { return this.frames.length / MAX; }

  begin() {
    if (this.frames.length < 2) return false;
    this.active = true; this.playAcc = 0;
    this.core.end();
    return true;
  }

  // Plays recorded frames backwards at 1.5× speed. Returns false when the buffer is exhausted.
  step(dt) {
    this.playAcc += dt * RATE * 1.5;
    let n = Math.floor(this.playAcc); this.playAcc -= n;
    let f = null;
    while (n-- > 0 && this.frames.length > 1) { f = this.frames.pop(); this.used += 1 / RATE; }
    if (f) this.apply(f);
    return this.frames.length > 1;
  }

  end() {
    this.active = false;
    if (this.frames.length) this.apply(this.frames[this.frames.length - 1]);
  }

  clear() { this.frames.length = 0; }
}
