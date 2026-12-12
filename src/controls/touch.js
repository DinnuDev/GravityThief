// Multi-touch controls: floating joystick (left zone) + action buttons (right cluster).
// Sizes/opacity/handedness come from settings; nothing here is decorative — every button feeds Input.

export class TouchControls {
  constructor(root) {
    this.root = root;
    this.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.buttons = {};
    this.held = new Set();
    this.edges = new Set();
    this.visible = false;
    this.build();
  }

  build() {
    const r = this.root;
    r.innerHTML = `
      <div class="t-joyzone" data-zone="joy"><div class="t-joy-base"><div class="t-joy-knob"></div></div></div>
      <div class="t-cluster">
        <button class="t-btn t-transfer" data-act="transfer" aria-label="Transfer heft"><svg viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6"/></svg><span>Give</span></button>
        <button class="t-btn t-extract" data-act="extract" aria-label="Extract heft"><svg viewBox="0 0 24 24"><path d="M12 20V8M6 13l6-6 6 6"/></svg><span>Take</span></button>
        <button class="t-btn t-jump" data-act="jump" aria-label="Jump"><svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7"/></svg><span>Jump</span></button>
        <button class="t-btn t-small t-cycle" data-act="cycle" aria-label="Next target"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg></button>
        <button class="t-btn t-small t-interact hidden" data-act="interact" aria-label="Interact"><span>Use</span></button>
        <button class="t-btn t-small t-rewind" data-act="rewind" aria-label="Rewind time"><svg viewBox="0 0 24 24"><path d="M11 6l-7 6 7 6zM20 6l-7 6 7 6z"/></svg></button>
      </div>
      <button class="t-pause" data-act="pause" aria-label="Pause"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg></button>`;
    this.base = r.querySelector('.t-joy-base');
    this.knob = r.querySelector('.t-joy-knob');
    const zone = r.querySelector('.t-joyzone');
    zone.addEventListener('pointerdown', (e) => {
      if (this.joy.id !== null) return;
      e.preventDefault();
      zone.setPointerCapture(e.pointerId);
      this.joy.id = e.pointerId;
      this.joy.ox = this.joy.x = e.clientX; this.joy.oy = this.joy.y = e.clientY;
      this.base.style.left = e.clientX + 'px'; this.base.style.top = e.clientY + 'px';
      this.base.classList.add('active');
      this.knob.style.transform = 'translate(-50%,-50%)';
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joy.id) return;
      this.joy.x = e.clientX; this.joy.y = e.clientY; this.updateKnob();
    });
    const endJoy = (e) => {
      if (e.pointerId !== this.joy.id) return;
      this.joy.id = null; this.base.classList.remove('active');
      this.knob.style.transform = 'translate(-50%,-50%)';
    };
    zone.addEventListener('pointerup', endJoy); zone.addEventListener('pointercancel', endJoy);
    for (const btn of r.querySelectorAll('[data-act]')) {
      const act = btn.dataset.act;
      this.buttons[act] = btn;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        btn.setPointerCapture(e.pointerId);
        this.held.add(act); this.edges.add(act); btn.classList.add('down');
        if (navigator.vibrate && this.haptics) navigator.vibrate(8);
      });
      const up = (e) => { this.held.delete(act); btn.classList.remove('down'); };
      btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
    }
  }

  radius() { return (this.base.offsetWidth || 120) / 2; }

  updateKnob() {
    const r = this.radius();
    let dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > r) { dx *= r / d; dy *= r / d; }
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  setVisible(v) { this.visible = v; this.root.classList.toggle('hidden', !v); }
  setInteract(label) {
    const b = this.buttons.interact;
    b.classList.toggle('hidden', !label);
    if (label) b.querySelector('span').textContent = label;
  }
  // Only show Core buttons the player has learned (no dead controls on screen).
  setCoreLevel(lv) {
    if (this._lv === lv) return; this._lv = lv;
    this.buttons.extract.classList.toggle('hidden', lv < 1);
    this.buttons.cycle.classList.toggle('hidden', lv < 1);
    this.buttons.transfer.classList.toggle('hidden', lv < 2);
  }
  applySettings(st) {
    this.root.style.setProperty('--touch-scale', st.touchSize);
    this.root.style.setProperty('--touch-opacity', st.touchOpacity);
    this.root.classList.toggle('lefty', !!st.leftHanded);
    this.haptics = st.haptics !== false;
  }

  state() {
    let moveX = 0, run = false;
    if (this.joy.id !== null) {
      const r = this.radius();
      const dx = (this.joy.x - this.joy.ox) / r;
      moveX = Math.abs(dx) < 0.18 ? 0 : Math.max(-1, Math.min(1, dx));
      run = Math.abs(dx) > 0.85;
    }
    const s = {
      moveX, run, jumpHeld: this.held.has('jump'), jumpPressed: this.edges.has('jump'),
      extract: this.held.has('extract'), transfer: this.held.has('transfer'),
      interactPressed: this.edges.has('interact'), rewind: this.held.has('rewind'), cyclePressed: this.edges.has('cycle'), pausePressed: this.edges.has('pause'),
    };
    this.edges.clear();
    return s;
  }
}

export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
