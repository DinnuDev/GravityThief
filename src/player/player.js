// Cass Orrin's movement controller.
// Feel targets: responsive acceleration, generous coyote time and jump buffer, variable jump height,
// wall slide + wall jump, apex hang, and a "safe ground" memory so falls cost seconds, not progress.
import { Body } from '../physics/world.js';

const WALK = 7.2, RUN = 10, ACC_G = 75, ACC_A = 42, DECEL_G = 90, JUMP = 10.8;
const COYOTE = 0.12, BUFFER = 0.14;
const WALL_SLIDE = 2.6, WALL_JUMP_X = 7.5, WALL_JUMP_Y = 10.2, WALL_LOCK = 0.16;

export class Player {
  constructor(world, events, x, y) {
    this.world = world; this.events = events;
    this.body = world.add(new Body({ kind: 'dynamic', x, y: y + 0.85, w: 0.8, h: 1.7, mass: 1, heft: 1, friction: 0, restitution: 0, tag: 'player', noLift: true }));
    this.body.owner = this;
    this.maxHealth = 5; this.health = 5;
    this.facing = 1; this.coyote = 0; this.buffer = 0; this.jumping = false;
    this.invuln = 0; this.state = 'idle'; this.animT = 0;
    this.frozen = false; this.landT = 0; this.jumpT = 0;
    this.damageMul = 1;
    this.wallDir = 0; this.wallCoyote = 0; this.wallLock = 0;
    this.safe = { x, y }; this.safeT = 0;
    this.airTime = 0;
  }

  respawn(x, y) {
    const b = this.body;
    b.x = x; b.y = y + 0.85; b.vx = b.vy = 0; b.ground = null;
    this.health = this.maxHealth; this.invuln = 1;
    this.safe = { x, y };
  }

  // Put Cass back on the last solid footing she stood on (used for falls).
  toSafeGround() {
    const b = this.body;
    b.x = this.safe.x; b.y = this.safe.y + 0.85; b.vx = b.vy = 0; b.ground = null;
    this.invuln = 0.8;
  }

  hurt(amount, fromX) {
    if (this.invuln > 0) return false;
    this.health -= amount * this.damageMul;
    this.invuln = 1;
    const dir = Math.sign(this.body.x - (fromX ?? this.body.x - this.facing)) || 1;
    this.body.vx = dir * 7; this.body.vy = 6;
    this.events.emit('player-hurt', { health: this.health });
    if (this.health <= 0) this.events.emit('player-dead');
    return true;
  }

  update(dt, input) {
    const b = this.body;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.jumpT > 0) this.jumpT -= dt;
    if (this.frozen) { b.vx *= 0.8; this.state = b.onGround ? 'idle' : 'fall'; return; }
    const mx = input.moveX;
    if (Math.abs(mx) > 0.15 && this.wallLock <= 0) this.facing = Math.sign(mx);

    // horizontal
    const top = (input.run || (Math.abs(mx) > 0.9 && input.analog)) ? RUN : WALK;
    const target = mx * top;
    if (this.wallLock > 0) this.wallLock -= dt;
    else {
      const turning = Math.sign(target) !== Math.sign(b.vx) && Math.abs(b.vx) > 0.5;
      const acc = (b.onGround ? (Math.abs(mx) < 0.1 || turning ? DECEL_G : ACC_G) : ACC_A) * dt;
      const dv = target - b.vx;
      if (Math.abs(dv) <= acc) b.vx = target; else b.vx += Math.sign(dv) * acc;
    }
    // inherit dynamic ground motion (riding floating crates)
    if (b.onGround && b.ground && b.ground.kind === 'dynamic' && Math.abs(mx) < 0.1) b.vx = b.ground.vx;

    // wall contact (static or kinematic walls only — pushing crates isn't a wall)
    const wallL = b.touchL && !b.onGround, wallR = b.touchR && !b.onGround;
    let pressing = (wallL && mx < -0.2) ? -1 : (wallR && mx > 0.2) ? 1 : 0;
    if (b.onGround) this.lastWall = 0;
    if (pressing && pressing === this.lastWall) pressing = 0; // no climbing a single wall: alternate walls
    if (pressing && b.vy < 0) {
      this.wallDir = pressing; this.wallCoyote = 0.12;
      if (b.vy < -WALL_SLIDE) b.vy = -WALL_SLIDE;
    } else this.wallCoyote -= dt;

    // jumping
    this.coyote = b.onGround ? COYOTE : this.coyote - dt;
    this.buffer = input.jumpPressed ? BUFFER : this.buffer - dt;
    if (this.buffer > 0 && this.coyote > 0) {
      b.vy = JUMP + (b.ground && b.ground.vy > 0 ? b.ground.vy : 0);
      this.buffer = 0; this.coyote = 0; this.jumping = true; this.jumpT = 0.18;
      this.events.emit('player-jump', { x: b.x, y: b.bottom });
    } else if (this.buffer > 0 && this.wallCoyote > 0) {
      b.vx = -this.wallDir * WALL_JUMP_X; b.vy = WALL_JUMP_Y;
      this.facing = -this.wallDir; this.wallLock = WALL_LOCK; this.lastWall = this.wallDir;
      this.buffer = 0; this.wallCoyote = 0; this.jumping = true; this.jumpT = 0.18;
      this.events.emit('player-walljump', { x: b.x + this.wallDir * 0.4, y: b.y, dir: this.wallDir });
    }
    if (this.jumping && !input.jumpHeld && b.vy > 0) { b.vy *= 0.45; this.jumping = false; }
    if (b.vy <= 0) this.jumping = false;
    // apex hang: lighter gravity near the top of a held jump, heavier when falling
    if (!b.onGround) {
      if (input.jumpHeld && Math.abs(b.vy) < 2.5) b.fy += 9 * b.mass;
      else if (b.vy < 0) b.fy -= 12 * b.mass;
      if (b.vy < -22) b.vy = -22;
    }

    if (b.onGround && b.impactSpeed > 9) this.events.emit('player-land-hard', b.impactSpeed);
    const prevState = this.state;
    const sliding = !b.onGround && this.wallCoyote > 0.08 && b.vy < 0;
    this.state = sliding ? 'wall' : !b.onGround ? (b.vy > 0 ? 'jump' : 'fall') : Math.abs(b.vx) > 0.5 ? (Math.abs(b.vx) > 8.5 ? 'run' : 'walk') : 'idle';
    if ((prevState === 'fall' || prevState === 'wall' || prevState === 'jump') && b.onGround && this.airTime > 0.12) {
      this.landT = 0.16; this.events.emit('player-land', { speed: b.impactSpeed, x: b.x, y: b.bottom });
    }
    this.airTime = b.onGround ? 0 : this.airTime + dt;
    if (this.landT > 0) this.landT -= dt;
    this.animT += dt * (this.state === 'run' ? 1.5 : 1) * Math.max(0.4, Math.abs(b.vx) / WALK);

    // remember safe footing: on static ground, with solid floor under both edges
    this.safeT -= dt;
    if (b.onGround && b.ground && b.ground.kind === 'static' && this.safeT <= 0) {
      const gl = b.ground.left, gr = b.ground.right;
      if (b.x - 0.6 > gl && b.x + 0.6 < gr) { this.safe = { x: b.x, y: b.bottom }; this.safeT = 0.25; }
    }
  }
}
