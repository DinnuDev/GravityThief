// Enemy archetypes for the Halvard chapters. Both are ordinary physics bodies,
// so every Gravity Core rule applies to them.
import { Body } from '../physics/world.js';
import { Entity } from '../world/entities.js';

export class ScrapDrone extends Entity {
  constructor(def, world) {
    super(def);
    this.world = world;
    this.label = 'Scrap Drone';
    this.body = world.add(new Body({ kind: 'dynamic', x: def.x, y: def.y + 0.4, w: 0.9, h: 0.8, mass: 1, heft: 1, maxHeft: 6,
      gravityTarget: true, tag: 'enemy', name: 'Scrap Drone', friction: 0.4, restitution: 0.2, noLift: true }));
    this.body.owner = this; this.bodies.push(this.body);
    this.thrustCap = 2;
    this.homeY = def.y + 0.4;
    this.patrol = def.patrol || [def.x - 3, def.x + 3];
    this.dir = 1; this.state = 'patrol'; this.t = 0; this.stun = 0; this.dead = false; this.hp = 1;
  }
  update(dt, ctx) {
    const b = this.body;
    if (this.dead) return;
    this.t += dt;
    const h = b.heft;
    if (h > this.thrustCap) {
      // overweighted: thrusters cannot hold
      b.thrust = 0;
      if (this.state !== 'falling') { this.state = 'falling'; ctx.events.emit('enemy-overweight', this); }
      if (b.onGround && b.impactSpeed > 3) this.kill(ctx, 'crashed');
      else if (b.onGround && this.t > 0.2) { this.stun += dt; if (this.stun > 0.5) this.kill(ctx, 'grounded'); }
      return;
    }
    if (h <= 0) {
      // weightless: thrusters overpower, slams into ceiling
      b.thrust = 0; b.fy += 30;
      if (this.state !== 'jammed') { this.state = 'jammed'; ctx.events.emit('enemy-jammed', this); }
      if (b.touchTop || b.vy < 0.1) this.stun += dt;
      return;
    }
    b.thrust = this.thrustCap; this.stun = 0;
    const p = ctx.player.body;
    const dx = p.x - b.x, dy = p.y - b.y, dist = Math.hypot(dx, dy);
    let tx, ty;
    if (dist < 6.5 && !ctx.player.dead) {
      this.state = 'dive';
      tx = p.x; ty = p.y + 0.4;
    } else {
      this.state = 'patrol';
      if (b.x > this.patrol[1]) this.dir = -1; else if (b.x < this.patrol[0]) this.dir = 1;
      tx = b.x + this.dir * 2; ty = this.homeY + Math.sin(this.t * 2) * 0.3;
    }
    const sp = this.state === 'dive' ? 4.2 : 2.2;
    const ax = Math.max(-1, Math.min(1, (tx - b.x))) * sp, ay = Math.max(-1, Math.min(1, (ty - b.y))) * sp;
    b.vx += (ax - b.vx) * Math.min(1, dt * 3); b.vy += (ay - b.vy) * Math.min(1, dt * 3);
    if (dist < 0.95) ctx.player.hurt(1, b.x);
  }
  kill(ctx, how) { if (this.dead) return; this.dead = true; this.body.enabled = false; ctx.events.emit('enemy-killed', { enemy: this, how }); }
  damage(n, ctx) { this.hp -= n; if (this.hp <= 0) this.kill(ctx, 'shock'); }
  snapshot() { const b = this.body; return { dead: this.dead, x: b.x, y: b.y, heft: b.heft }; }
  restore(s) { const b = this.body; this.dead = s.dead; b.enabled = !s.dead; b.x = s.x; b.y = s.y; b.heft = s.heft; b.vx = b.vy = 0; this.state = 'patrol'; this.stun = 0; }
}

export class Crawler extends Entity {
  constructor(def, world) {
    super(def);
    this.world = world;
    this.label = 'Crawler';
    this.body = world.add(new Body({ kind: 'dynamic', x: def.x, y: def.y + 0.45, w: 1.3, h: 0.9, mass: 2, heft: 2, maxHeft: 6,
      gravityTarget: true, tag: 'enemy', name: 'Crawler', friction: 0.2, noLift: false }));
    this.body.owner = this; this.bodies.push(this.body);
    this.dir = def.dir ?? 1; this.dead = false; this.hp = 2; this.t = 0;
  }
  update(dt, ctx) {
    const b = this.body;
    if (this.dead) return;
    this.t += dt;
    if (b.heft <= 0) { this.state = 'floating'; return; }
    this.state = 'walk';
    if (b.onGround) {
      // turn at walls and ledges
      const aheadX = b.x + this.dir * (b.w / 2 + 0.2);
      const floor = this.world.raycastSolid(aheadX, b.y, aheadX, b.y - 1.2);
      const supportedByProp = b.ground && b.ground.kind === 'dynamic';
      if ((this.dir > 0 && b.touchR) || (this.dir < 0 && b.touchL) || (floor === Infinity && !supportedByProp)) this.dir *= -1;
      b.vx = this.dir * 1.8;
    }
    const p = ctx.player.body;
    if (Math.abs(p.x - b.x) < (p.w + b.w) / 2 && Math.abs(p.y - b.y) < (p.h + b.h) / 2 + 0.05) {
      // Stomping on a crawler only works if you are heavy; Cass is not. Hurt her unless she is falling onto it hard.
      ctx.player.hurt(1, b.x);
    }
    // crushed by heavy things
    for (const s of b.supports) {
      if (s.tag !== 'player' && s.heft >= 2 && (s._preVy ?? 0) < -4) { this.kill(ctx, 'crushed'); return; }
    }
  }
  kill(ctx, how) { if (this.dead) return; this.dead = true; this.body.enabled = false; ctx.events.emit('enemy-killed', { enemy: this, how }); }
  damage(n, ctx) { this.hp -= n; if (this.hp <= 0) this.kill(ctx, 'shock'); }
  snapshot() { const b = this.body; return { dead: this.dead, x: b.x, y: b.y, heft: b.heft }; }
  restore(s) { const b = this.body; this.dead = s.dead; b.enabled = !s.dead; b.x = s.x; b.y = s.y; b.heft = s.heft; b.vx = b.vy = 0; }
}
