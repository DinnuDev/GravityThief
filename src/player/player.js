// Cass Orrin's movement controller.
import { Body } from '../physics/world.js';

const WALK = 6, RUN = 9.5, ACC_G = 60, ACC_A = 30, JUMP = 10.5;
const COYOTE = 0.1, BUFFER = 0.12;

export class Player {
  constructor(world, events, x, y) {
    this.world = world; this.events = events;
    this.body = world.add(new Body({ kind: 'dynamic', x, y: y + 0.85, w: 0.8, h: 1.7, mass: 1, heft: 1, friction: 0, restitution: 0, tag: 'player', noLift: true }));
    this.body.owner = this;
    this.maxHealth = 5; this.health = 5;
    this.facing = 1; this.coyote = 0; this.buffer = 0; this.jumping = false;
    this.invuln = 0; this.state = 'idle'; this.animT = 0;
    this.frozen = false; this.landT = 0;
    this.damageMul = 1;
  }

  respawn(x, y) {
    const b = this.body;
    b.x = x; b.y = y + 0.85; b.vx = b.vy = 0; b.ground = null;
    this.health = this.maxHealth; this.invuln = 1;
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
    if (this.frozen) { b.vx *= 0.8; this.state = b.onGround ? 'idle' : 'fall'; return; }
    const mx = input.moveX;
    if (Math.abs(mx) > 0.15) this.facing = Math.sign(mx);
    const top = (input.run || Math.abs(mx) > 0.9 && input.analog) ? RUN : WALK;
    const target = mx * top;
    const acc = (b.onGround ? ACC_G : ACC_A) * dt;
    const dv = target - b.vx;
    if (Math.abs(dv) <= acc) b.vx = target; else b.vx += Math.sign(dv) * acc;
    if (b.onGround && Math.abs(mx) < 0.1) b.vx *= 0.7;

    // inherit dynamic ground motion (riding floating crates)
    if (b.onGround && b.ground && b.ground.kind === 'dynamic' && Math.abs(mx) < 0.1) b.vx = b.ground.vx;

    this.coyote = b.onGround ? COYOTE : this.coyote - dt;
    this.buffer = input.jumpPressed ? BUFFER : this.buffer - dt;
    if (this.buffer > 0 && this.coyote > 0) {
      b.vy = JUMP + (b.ground && b.ground.vy > 0 ? b.ground.vy : 0);
      this.buffer = 0; this.coyote = 0; this.jumping = true;
      this.events.emit('player-jump');
    }
    if (this.jumping && !input.jumpHeld && b.vy > 0) { b.vy *= 0.45; this.jumping = false; }
    if (b.vy <= 0) this.jumping = false;
    // slightly stronger gravity when falling for a crisp arc
    if (!b.onGround && b.vy < 0) b.fy -= 10 * b.mass;

    if (b.onGround && b.impactSpeed > 9) this.events.emit('player-land-hard', b.impactSpeed);
    const prevState = this.state;
    this.state = !b.onGround ? (b.vy > 0 ? 'jump' : 'fall') : Math.abs(b.vx) > 0.5 ? (Math.abs(b.vx) > 7.5 ? 'run' : 'walk') : 'idle';
    if (prevState === 'fall' && b.onGround) { this.landT = 0.15; this.events.emit('player-land', b.impactSpeed); }
    if (this.landT > 0) this.landT -= dt;
    this.animT += dt * (this.state === 'run' ? 1.6 : 1) * Math.max(0.4, Math.abs(b.vx) / WALK);
  }
}
