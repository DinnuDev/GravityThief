// Unified input: keyboard + mouse, gamepad (standard mapping) and touch.
// Produces one plain state object per frame for the game.

export const DEFAULT_BINDINGS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'KeyW', 'ArrowUp'],
  run: ['ShiftLeft', 'ShiftRight'],
  extract: ['KeyQ'],
  transfer: ['KeyR'],
  interact: ['KeyE'],
  cycle: ['Tab'],
  rewind: ['KeyZ', 'Backspace'],
  pause: ['Escape', 'KeyP'],
};
export const ACTION_LABELS = {
  left: 'Move left', right: 'Move right', jump: 'Jump', run: 'Run', extract: 'Extract heft',
  transfer: 'Transfer heft', interact: 'Interact', cycle: 'Cycle target', rewind: 'Rewind time (hold)', pause: 'Pause',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.bindings = structuredClone(DEFAULT_BINDINGS);
    this.down = new Set();
    this.pressed = new Set();       // edge-triggered this frame
    this.mouse = { x: 0, y: 0, l: false, r: false, moved: false, inside: false };
    this.touch = null;              // set by TouchControls
    this.lastDevice = (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) ? 'touch' : 'keyboard';
    this.gpPrev = {};
    this.gpAim = { x: 0, y: 0 };
    this.tap = null;                // {x,y} screen tap for targeting
    this.listeners = [];
    this.enabled = true;
    this.rebinding = null;
    const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); this.listeners.push([t, ev, fn, opt]); };
    on(window, 'keydown', (e) => {
      if (this.rebinding) { e.preventDefault(); const cb = this.rebinding; this.rebinding = null; cb(e.code); return; }
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (this.isBound(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code); this.lastDevice = 'keyboard';
    });
    on(window, 'keyup', (e) => this.down.delete(e.code));
    on(window, 'pointerdown', (e) => { if (e.pointerType === 'touch' || e.pointerType === 'pen') this.lastDevice = 'touch'; }, true);
    on(window, 'blur', () => { this.down.clear(); this.mouse.l = this.mouse.r = false; });
    on(canvas, 'pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.moved = true; this.mouse.inside = true;
      this.lastDevice = 'keyboard';
    });
    on(canvas, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse') {
        this.mouse.x = e.clientX; this.mouse.y = e.clientY;
        if (e.button === 0) { this.mouse.l = true; this.pressed.add('Mouse0'); }
        if (e.button === 2) { this.mouse.r = true; this.pressed.add('Mouse2'); }
        this.lastDevice = 'keyboard';
      } else {
        this.tap = { x: e.clientX, y: e.clientY, t: performance.now() };
        this.lastDevice = 'touch';
      }
    });
    on(window, 'pointerup', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) this.mouse.l = false;
      if (e.button === 2) this.mouse.r = false;
    });
    on(canvas, 'contextmenu', (e) => e.preventDefault());
  }

  isBound(code) { for (const k in this.bindings) if (this.bindings[k].includes(code)) return true; return false; }
  key(action) { return this.bindings[action].some((c) => this.down.has(c)); }
  keyPressed(action) { return this.bindings[action].some((c) => this.pressed.has(c)); }

  readGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4));
      const now = { a: b(0), b: b(1), x: b(2), lb: b(4), rb: b(5), lt: b(6), rt: b(7), start: b(9), left: b(14), right: b(15), up: b(12) };
      const edge = (k) => now[k] && !this.gpPrev[k];
      let lx = gp.axes[0] || 0; if (Math.abs(lx) < 0.18) lx = 0;
      if (now.left) lx = -1; if (now.right) lx = 1;
      let rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
      if (Math.hypot(rx, ry) < 0.25) { rx = 0; ry = 0; }
      const any = lx || rx || ry || Object.values(now).some(Boolean);
      if (any) this.lastDevice = 'gamepad';
      const st = { moveX: lx, run: now.b, jumpHeld: now.a || now.up, jumpPressed: edge('a') || edge('up'),
        extract: now.rt, transfer: now.lt, interactPressed: edge('x'), cyclePressed: edge('rb'), pausePressed: edge('start'), rewind: now.lb, aimX: rx, aimY: -ry };
      this.gpPrev = now;
      return st;
    }
    return null;
  }

  // Build the frame state. Call once per rendered frame.
  poll() {
    const s = {
      moveX: 0, run: false, analog: false, jumpPressed: false, jumpHeld: false, extract: false, transfer: false,
      interactPressed: false, cyclePressed: false, pausePressed: false, rewind: false, aimMode: 'auto', aimScreen: null, aimStick: null, tap: null,
    };
    if (this.enabled) {
      s.moveX = (this.key('right') ? 1 : 0) - (this.key('left') ? 1 : 0);
      s.run = this.key('run');
      s.jumpHeld = this.key('jump');
      s.jumpPressed = this.keyPressed('jump');
      s.extract = this.key('extract') || this.mouse.l;
      s.transfer = this.key('transfer') || this.mouse.r;
      s.interactPressed = this.keyPressed('interact');
      s.cyclePressed = this.keyPressed('cycle');
      s.pausePressed = this.keyPressed('pause');
      s.rewind = this.key('rewind');
      if (this.mouse.inside && this.lastDevice === 'keyboard') { s.aimMode = 'mouse'; s.aimScreen = { x: this.mouse.x, y: this.mouse.y }; }
      const gp = this.readGamepad();
      if (gp) {
        if (gp.moveX) { s.moveX = gp.moveX; s.analog = true; }
        s.run ||= gp.run; s.jumpHeld ||= gp.jumpHeld; s.jumpPressed ||= gp.jumpPressed;
        s.extract ||= gp.extract; s.transfer ||= gp.transfer; s.interactPressed ||= gp.interactPressed;
        s.cyclePressed ||= gp.cyclePressed; s.pausePressed ||= gp.pausePressed; s.rewind ||= gp.rewind;
        if (this.lastDevice === 'gamepad') {
          s.aimMode = (gp.aimX || gp.aimY) ? 'stick' : 'auto';
          s.aimStick = { x: gp.aimX, y: gp.aimY };
        }
      }
      const t = this.touch && this.touch.state();
      if (t && this.lastDevice === 'touch') {
        if (t.moveX) { s.moveX = t.moveX; s.analog = true; }
        s.run ||= t.run; s.jumpHeld ||= t.jumpHeld; s.jumpPressed ||= t.jumpPressed;
        s.extract ||= t.extract; s.transfer ||= t.transfer; s.interactPressed ||= t.interactPressed;
        s.cyclePressed ||= t.cyclePressed; s.pausePressed ||= t.pausePressed; s.rewind ||= t.rewind;
        s.aimMode = 'auto';
      }
      if (this.tap && performance.now() - this.tap.t < 400) { s.tap = this.tap; }
    } else {
      // still allow pause & dialogue advance
      s.pausePressed = this.keyPressed('pause');
      const gp = this.readGamepad(); if (gp) s.pausePressed ||= gp.pausePressed;
    }
    this.tap = null;
    this.pressed.clear();
    return s;
  }

  // Generic "advance/confirm" for dialogue: any of jump/interact/enter/click
  rebind(action, slot, cb) {
    this.rebinding = (code) => {
      if (code === 'Escape') { cb(null); return; }
      for (const k in this.bindings) this.bindings[k] = this.bindings[k].filter((c) => c !== code);
      this.bindings[action][slot] = code;
      this.bindings[action] = this.bindings[action].filter(Boolean);
      cb(code);
    };
  }

  destroy() { for (const [t, ev, fn, opt] of this.listeners) t.removeEventListener(ev, fn, opt); }
}

const KEY_NAMES = { Space: 'Space', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'L-Shift',
  ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', Escape: 'Esc', Tab: 'Tab', Enter: 'Enter', Backspace: 'Bksp' };
export function keyName(code) {
  if (!code) return '—';
  return KEY_NAMES[code] || code.replace(/^Key|^Digit/, '');
}
