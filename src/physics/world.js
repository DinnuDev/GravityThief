// Gravity Thief physics: fixed-step AABB rigid bodies with per-body heft.
// Pure module (no DOM / three.js) so it can be unit-tested in Node.
// Rules: docs/PHYSICS_AND_GAMEPLAY_RULES.md

export const G = 24;              // m/s² per (heft / mass)
export const STEP = 1 / 60;
const MAX_SPEED = 30;
const ITERATIONS = 5;
const SLOP = 0.002;
const CELL = 4;                   // static spatial hash cell size (m)

let nextId = 1;

export class Body {
  constructor(o = {}) {
    this.id = nextId++;
    this.kind = o.kind || 'static';           // static | dynamic | kinematic
    this.x = o.x || 0; this.y = o.y || 0;      // centre
    this.w = o.w || 1; this.h = o.h || 1;      // full size
    this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.mass = o.mass ?? 1;
    this.baseHeft = o.heft ?? (this.kind === 'dynamic' ? this.mass : 0);
    this.heft = this.baseHeft;
    this.maxHeft = o.maxHeft ?? Math.max(6, this.baseHeft * 2);
    this.friction = o.friction ?? 0.8;
    this.restitution = o.restitution ?? 0.05;
    this.gravityTarget = !!o.gravityTarget;
    this.tag = o.tag || '';
    this.name = o.name || '';
    this.sensor = !!o.sensor;                  // detects but doesn't collide
    this.oneWay = !!o.oneWay;                  // collides only from above
    this.enabled = o.enabled ?? true;
    this.owner = o.owner || null;              // gameplay entity
    this.thrust = 0;                           // upward support in stones (drones)
    this.fx = 0; this.fy = 0;                  // accumulated forces (N, per step)
    this.onGround = false; this.ground = null;
    this.touchL = false; this.touchR = false; this.touchTop = false;
    this.supports = [];                        // bodies resting on this one
    this.prevX = this.x; this.prevY = this.y;
    this.impactSpeed = 0;                      // largest landing speed this step
    this.anchored = false;                     // pinned (Anchor upgrade)
    this.ignore = null;                        // Set of bodies to skip collision with
    this.noLift = !!o.noLift;                  // unaffected by the Lightening
  }
  get invMass() { return (this.kind === 'dynamic' && !this.anchored) ? 1 / this.mass : 0; }
  get left() { return this.x - this.w / 2; }
  get right() { return this.x + this.w / 2; }
  get bottom() { return this.y - this.h / 2; }
  get top() { return this.y + this.h / 2; }
  applyImpulse(ix, iy) { if (this.invMass) { this.vx += ix * this.invMass; this.vy += iy * this.invMass; } }
  setHeft(v) { this.heft = Math.round(v); }
}

export class GravityField {
  // A rectangle that overrides gravity. scale 0 = zero-g zone.
  constructor({ x, y, w, h, dirX = 0, dirY = -1, scale = 1, lift = null }) {
    Object.assign(this, { x, y, w, h, dirX, dirY, scale, lift });
  }
  contains(b) { return Math.abs(b.x - this.x) < this.w / 2 && Math.abs(b.y - this.y) < this.h / 2; }
}

export class PhysicsWorld {
  constructor({ lift = 0 } = {}) {
    this.bodies = [];
    this.dynamics = [];
    this.kinematics = [];
    this.statics = [];
    this.fields = [];
    // "The Lightening": upward force (in stones) acting on bodies with zero heft.
    this.lift = lift;
    this.grid = new Map();
    this.gridDirty = true;
    this.time = 0;
    this.listeners = { impact: [] };
  }

  on(ev, fn) { this.listeners[ev].push(fn); }

  add(body) {
    this.bodies.push(body);
    (body.kind === 'dynamic' ? this.dynamics : body.kind === 'kinematic' ? this.kinematics : this.statics).push(body);
    if (body.kind === 'static') this.gridDirty = true;
    return body;
  }

  remove(body) {
    const rm = (arr) => { const i = arr.indexOf(body); if (i >= 0) arr.splice(i, 1); };
    rm(this.bodies); rm(this.dynamics); rm(this.kinematics); rm(this.statics);
    if (body.kind === 'static') this.gridDirty = true;
  }

  makeDynamic(body) {
    if (body.kind === 'dynamic') return;
    const rm = (arr) => { const i = arr.indexOf(body); if (i >= 0) arr.splice(i, 1); };
    rm(this.kinematics); rm(this.statics);
    body.kind = 'dynamic';
    this.dynamics.push(body);
    this.gridDirty = true;
  }

  rebuildGrid() {
    this.grid.clear();
    for (const b of this.statics) {
      const x0 = Math.floor(b.left / CELL), x1 = Math.floor(b.right / CELL);
      const y0 = Math.floor(b.bottom / CELL), y1 = Math.floor(b.top / CELL);
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
        const k = gx * 73856093 ^ gy * 19349663;
        let cell = this.grid.get(k);
        if (!cell) this.grid.set(k, cell = []);
        cell.push(b);
      }
    }
    this.gridDirty = false;
  }

  queryStatics(minX, minY, maxX, maxY, out) {
    if (this.gridDirty) this.rebuildGrid();
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const y0 = Math.floor(minY / CELL), y1 = Math.floor(maxY / CELL);
    const stamp = ++this._stamp || (this._stamp = 1);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
      const cell = this.grid.get(gx * 73856093 ^ gy * 19349663);
      if (!cell) continue;
      for (const b of cell) if (b._q !== stamp) { b._q = stamp; out.push(b); }
    }
    return out;
  }

  gravityFor(b) {
    let dx = 0, dy = -1, scale = 1, lift = this.lift;
    for (const f of this.fields) if (f.contains(b)) { dx = f.dirX; dy = f.dirY; scale = f.scale; if (f.lift !== null) lift = f.lift; }
    return { dx, dy, scale, lift };
  }

  step(dt = STEP) {
    this.time += dt;
    // 1. kinematic bodies move by their velocity
    for (const k of this.kinematics) {
      k.prevX = k.x; k.prevY = k.y;
      k.x += k.vx * dt; k.y += k.vy * dt;
    }
    // 2. dynamic: carry on kinematic ground, forces, integrate
    for (const b of this.dynamics) {
      if (!b.enabled) continue;
      b.prevX = b.x; b.prevY = b.y;
      if (b.anchored) { b.vx = 0; b.vy = 0; b.fx = 0; b.fy = 0; continue; }
      const gnd = b.ground;
      if (gnd && gnd.kind === 'kinematic') { b.x += gnd.x - gnd.prevX; b.y += gnd.y - gnd.prevY; }
      const g = this.gravityFor(b);
      let ratio = Math.max(-3, Math.min(3, (b.heft - b.thrust) / b.mass));
      if (b.thrust > 0 && b.heft <= b.thrust) ratio = 0; // thrusters hold position (AI adds its own motion)
      let ax = g.dx * G * ratio * g.scale;
      let ay = g.dy * G * ratio * g.scale;
      if (b.heft === 0 && !b.noLift && b.thrust === 0) {
        // The Lightening: weightless matter rises with a force able to carry ~1.25 stones.
        ay += g.lift * G / b.mass;
        const damp = Math.max(0, 1 - 2.2 * dt);
        b.vx *= Math.max(0, 1 - 1.4 * dt);
        b.vy *= damp;
      } else if (b.heft === 0) {
        b.vx *= Math.max(0, 1 - 1.0 * dt); b.vy *= Math.max(0, 1 - 1.0 * dt);
      }
      ax += b.fx / b.mass; ay += b.fy / b.mass;
      b.fx = 0; b.fy = 0;
      b.vx += ax * dt; b.vy += ay * dt;
      if (b.vx > MAX_SPEED) b.vx = MAX_SPEED; else if (b.vx < -MAX_SPEED) b.vx = -MAX_SPEED;
      if (b.vy > MAX_SPEED) b.vy = MAX_SPEED; else if (b.vy < -MAX_SPEED) b.vy = -MAX_SPEED;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b._preVx = b.vx; b._preVy = b.vy;
      b.onGround = false; b.touchL = b.touchR = b.touchTop = false;
      b.ground = null; b.impactSpeed = 0;
    }
    for (const b of this.bodies) b.supports.length = 0;
    // 3. resolve collisions
    const near = [];
    for (let it = 0; it < ITERATIONS; it++) {
      for (let i = 0; i < this.dynamics.length; i++) {
        const a = this.dynamics[i];
        if (!a.enabled || a.sensor) continue;
        near.length = 0;
        this.queryStatics(a.left - 0.1, a.bottom - 0.1, a.right + 0.1, a.top + 0.1, near);
        for (const s of near) this.collide(a, s, it === 0);
        for (const k of this.kinematics) this.collide(a, k, it === 0);
        for (let j = i + 1; j < this.dynamics.length; j++) this.collide(a, this.dynamics[j], it === 0);
      }
    }
    // 4. friction against supporting surfaces
    for (const b of this.dynamics) {
      if (!b.enabled || !b.onGround || !b.ground || b.anchored || b.tag === 'player') continue;
      const gv = b.ground.kind === 'dynamic' ? b.ground.vx : 0; // kinematic ground carries by position
      const mu = Math.max(b.friction, b.ground.friction);
      const rel = b.vx - gv;
      // Coulomb friction scales with how hard the body presses (its own heft + its load).
      const press = Math.max(0.15, Math.min(3, (Math.max(0, b.heft) + this.weightOn(b)) / b.mass));
      const decel = mu * G * press * dt;
      b.vx = Math.abs(rel) <= decel ? gv : b.vx - Math.sign(rel) * decel;
    }
    // 5. impact events
    for (const b of this.dynamics) if (b.impactSpeed > 0) for (const fn of this.listeners.impact) fn(b, b.impactSpeed);
  }

  collide(a, b, first) {
    if (!b.enabled || a === b) return;
    if (a.ignore && a.ignore.has(b)) return;
    if (b.ignore && b.ignore.has(a)) return;
    const dx = b.x - a.x, dy = b.y - a.y;
    const ox = (a.w + b.w) / 2 - Math.abs(dx);
    if (ox <= 0) return;
    const oy = (a.h + b.h) / 2 - Math.abs(dy);
    if (oy <= 0) return;
    if (b.sensor || a.sensor) return;
    if (b.oneWay && !(a.prevY - a.h / 2 >= b.top - 0.06 && a.vy <= 0.01)) return;
    if (a.oneWay && !(b.prevY - b.h / 2 >= a.top - 0.06 && b.vy <= 0.01)) return;
    const ia = a.invMass, ib = b.invMass, sum = ia + ib;
    if (sum === 0) return;
    let nx = 0, ny = 0, pen;
    // Prefer vertical resolution when the overlap is shallow in y or bodies were vertically separated last step.
    const wasAbove = a.prevY - a.h / 2 >= b.prevY + b.h / 2 - 0.05 || b.prevY - b.h / 2 >= a.prevY + a.h / 2 - 0.05;
    if (oy < ox || (wasAbove && oy < 0.6)) { ny = dy > 0 ? 1 : -1; pen = oy; } else { nx = dx > 0 ? 1 : -1; pen = ox; }
    if (b.oneWay) { nx = 0; ny = -1; pen = oy; }
    // n points from a to b. Push apart.
    const corr = Math.max(pen - SLOP, 0) / sum;
    a.x -= nx * corr * ia; a.y -= ny * corr * ia;
    b.x += nx * corr * ib; b.y += ny * corr * ib;
    // velocity along normal
    const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rv < 0) {
      const speed = -rv;
      const e = speed > 2 ? Math.min(a.restitution, b.restitution) : 0;
      const j = -(1 + e) * rv / sum;
      a.vx -= j * nx * ia; a.vy -= j * ny * ia;
      b.vx += j * nx * ib; b.vy += j * ny * ib;
      if (first && ny !== 0) {
        const lander = ny < 0 ? a : b; // body on top
        if (speed > lander.impactSpeed) lander.impactSpeed = speed;
      }
    }
    // contact bookkeeping
    if (ny === -1) { a.onGround = true; a.ground = b; if (!b.supports.includes(a)) b.supports.push(a); b.touchTop = true; }
    else if (ny === 1) { b.onGround = true; b.ground = a; if (!a.supports.includes(b)) a.supports.push(b); a.touchTop = true; }
    else if (nx === 1) { a.touchR = true; b.touchL = true; }
    else if (nx === -1) { a.touchL = true; b.touchR = true; }
  }

  // Weight (stones) pressing down on a body, through stacks.
  weightOn(body, seen = new Set()) {
    let w = 0;
    for (const s of body.supports) {
      if (seen.has(s)) continue;
      seen.add(s);
      w += Math.max(0, s.heft - s.thrust) + this.weightOn(s, seen);
    }
    return w;
  }

  // Bodies overlapping a rectangle (for sensors/triggers).
  overlapRect(x, y, w, h, filter) {
    const out = [];
    for (const b of this.dynamics) {
      if (!b.enabled) continue;
      if (Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < (b.h + h) / 2 && (!filter || filter(b))) out.push(b);
    }
    return out;
  }

  // Ray against static + kinematic bodies; returns distance to first hit or Infinity.
  raycastSolid(x0, y0, x1, y1, ignore) {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
    const cand = this.queryStatics(minX, minY, maxX, maxY, []);
    for (const k of this.kinematics) cand.push(k);
    const dx = x1 - x0, dy = y1 - y0;
    let best = Infinity;
    for (const b of cand) {
      if (!b.enabled || b.sensor || b.oneWay || (ignore && ignore.has(b))) continue;
      let tmin = 0, tmax = 1;
      for (const [p, d, lo, hi] of [[x0, dx, b.left, b.right], [y0, dy, b.bottom, b.top]]) {
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { tmin = 2; break; } }
        else {
          let t1 = (lo - p) / d, t2 = (hi - p) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
          if (tmin > tmax) { tmin = 2; break; }
        }
      }
      if (tmin <= 1 && tmin < best) best = tmin;
    }
    return best === Infinity ? Infinity : best * Math.hypot(dx, dy);
  }
}
