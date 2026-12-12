// In-game HUD and dialogue presentation (DOM layer over the canvas).
const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.el = $('hud');
    this.health = $('health'); this.gauge = $('coreGauge'); this.cgPips = $('cgPips'); this.cgCharge = $('cgCharge');
    this.cgState = $('cgState'); this.cgLevel = $('cgLevel');
    this.obj = $('objective'); this.objText = $('objText');
    this.prompt = $('prompt'); this.promptKey = $('promptKey'); this.promptText = $('promptText');
    this.reticle = $('reticle'); this.rcLabel = $('rcLabel');
    this.hintEl = $('hint'); this.toasts = $('toasts'); this.tut = $('tutorial'); this.grav = $('gravState');
    this.last = {};
    this.objTimer = 0;
  }
  show(v) { this.el.classList.toggle('hidden', !v); }

  // Light motes: count + combo chain badge, bump animation on pickup.
  setMotes(n, total, combo) {
    const el = document.getElementById('moteCount'), cb = document.getElementById('moteCombo'), box = document.getElementById('motes');
    const txt = total ? `${n}/${total}` : String(n);
    if (el.textContent !== txt) { el.textContent = txt; box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); }
    const ct = combo > 1 ? `×${combo}` : '';
    if (cb.textContent !== ct) cb.textContent = ct;
  }

  // Rewind meter: visible while there is history to spend or while rewinding.
  setRewind(fraction, active) {
    const m = document.getElementById('rewindMeter');
    document.getElementById('rwFill').style.transform = `scaleX(${Math.max(0, Math.min(1, fraction))})`;
    m.classList.toggle('active', !!active);
    document.body.classList.toggle('rewinding', !!active);
  }

  setHealth(h, max) {
    const key = h + '/' + max; if (this.last.h === key) return; this.last.h = key;
    this.health.innerHTML = '';
    for (let i = 0; i < max; i++) { const s = document.createElement('i'); if (i >= h) s.className = 'lost'; this.health.appendChild(s); }
    this.health.setAttribute('aria-label', `Health ${h} of ${max}`);
    this.health.classList.toggle('low', h <= 2);
  }

  setCore(core) {
    this.gauge.classList.toggle('hidden', core.level < 1);
    if (core.level < 1) return;
    const s = core.stats;
    const key = `${core.level}|${core.stored}|${s.capacity}`;
    if (this.last.core !== key) {
      this.last.core = key;
      this.cgLevel.textContent = 'L' + core.level;
      this.cgPips.innerHTML = '';
      for (let i = 0; i < s.capacity; i++) { const p = document.createElement('i'); if (i < core.stored) p.className = 'on'; this.cgPips.appendChild(p); }
    }
    this.cgCharge.style.transform = `scaleX(${core.charge / core.maxCharge})`;
    this.cgCharge.parentElement.classList.toggle('low', core.charge < 20);
    const mode = core.mode === 'extract' ? ' · TAKING' : core.mode === 'transfer' ? ' · GIVING' : '';
    const st = `STORED ${core.stored}/${s.capacity}${core.stored >= s.capacity ? ' · FULL' : ''}${mode}`;
    if (this.last.st !== st) { this.last.st = st; this.cgState.textContent = st; }
    this.gauge.classList.toggle('active', !!core.mode);
  }

  setObjective(text, flash = true) {
    this.objText.textContent = text || '';
    this.obj.classList.toggle('empty', !text);
    if (text && flash) { this.obj.classList.remove('dim'); this.obj.classList.add('flash'); setTimeout(() => this.obj.classList.remove('flash'), 900); this.objTimer = 7; }
  }
  tickObjective(dt) { if (this.objTimer > 0) { this.objTimer -= dt; if (this.objTimer <= 0) this.obj.classList.add('dim'); } }

  setPrompt(key, text) {
    const k = key + '|' + text; if (this.last.prompt === k) return; this.last.prompt = k;
    this.prompt.classList.toggle('hidden', !text);
    if (text) { this.promptKey.textContent = key; this.promptKey.classList.toggle('hidden', !key); this.promptText.textContent = text; }
  }

  setReticle(rect, label, state) {
    if (!rect) { this.reticle.classList.add('hidden'); return; }
    const r = this.reticle;
    r.classList.remove('hidden');
    r.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
    r.style.width = rect.w + 'px'; r.style.height = rect.h + 'px';
    r.dataset.state = state || '';
    if (this.last.rc !== label) { this.last.rc = label; this.rcLabel.innerHTML = label; }
  }

  toast(text, kind = '') {
    const t = document.createElement('div');
    t.className = 'toast ' + kind; t.textContent = text;
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 3200);
    setTimeout(() => t.remove(), 3800);
  }

  hint(text) { this.hintEl.classList.toggle('hidden', !text); if (text) this.hintEl.textContent = 'Hint — ' + text; }

  tutorial(html) {
    this.tut.classList.toggle('hidden', !html);
    if (html) this.tut.innerHTML = html;
  }

  setGravState(text) { if (this.last.grav !== text) { this.last.grav = text; this.grav.querySelector('span').textContent = text; this.grav.classList.toggle('hidden', !text); } }
}

export class DialogueUI {
  constructor(settingsRef) {
    this.el = $('dialogue'); this.mono = $('dlgMono'); this.name = $('dlgName'); this.text = $('dlgText');
    this.choices = $('dlgChoices'); this.next = $('dlgNext');
    this.settings = settingsRef;
    this.resolve = null; this.revealing = false; this.full = '';
    this.choiceResolve = null; this.choiceIdx = 0;
    this.el.addEventListener('pointerdown', (e) => { if (e.target.closest('li')) return; e.preventDefault(); this.advance(); });
  }

  get active() { return !this.el.classList.contains('hidden'); }

  showLine(sp, text, blip) {
    return new Promise((res) => {
      this.el.classList.remove('hidden');
      this.el.style.setProperty('--speaker', sp.color);
      this.mono.textContent = sp.mono; this.name.textContent = sp.name + (sp.radio ? ' · radio' : '');
      this.el.classList.toggle('radio', !!sp.radio);
      this.choices.innerHTML = ''; this.next.classList.add('wait');
      this.full = text; this.resolve = res;
      const s = this.settings();
      const instant = s.reducedMotion;
      if (instant) { this.text.textContent = text; this.revealing = false; this.next.classList.remove('wait'); return; }
      this.revealing = true; this.text.textContent = '';
      let i = 0; const speed = 42; // chars per second
      let acc = 0, last = performance.now();
      const step = (now) => {
        if (!this.revealing) return;
        acc += (now - last) / 1000 * speed; last = now;
        let n = 0;
        while (acc >= 1 && i < text.length) { i++; acc--; n++; }
        if (n && i % 3 === 0 && /\w/.test(text[i - 1])) blip && blip(sp.voice);
        this.text.textContent = text.slice(0, i);
        if (i >= text.length) { this.revealing = false; this.next.classList.remove('wait'); return; }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  showChoices(list, sp) {
    return new Promise((res) => {
      this.el.classList.remove('hidden');
      this.el.style.setProperty('--speaker', sp.color);
      this.mono.textContent = sp.mono; this.name.textContent = sp.name;
      this.text.textContent = '';
      this.next.classList.add('wait');
      this.choices.innerHTML = '';
      list.forEach((t, i) => {
        const li = document.createElement('li');
        const b = document.createElement('button'); b.className = 'choice'; b.innerHTML = `<span class="cn">${i + 1}</span>${t}`;
        b.addEventListener('click', (e) => { e.stopPropagation(); this.pick(i); });
        li.appendChild(b); this.choices.appendChild(li);
      });
      this.choiceResolve = res; this.choiceIdx = 0; this.focusChoice();
    });
  }
  focusChoice() { [...this.choices.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('focus', i === this.choiceIdx)); }
  moveChoice(d) { if (!this.choiceResolve) return; const n = this.choices.children.length; this.choiceIdx = (this.choiceIdx + d + n) % n; this.focusChoice(); }
  pick(i) {
    if (!this.choiceResolve) return;
    const r = this.choiceResolve; this.choiceResolve = null; this.choices.innerHTML = ''; r(i ?? this.choiceIdx);
  }

  advance() {
    if (this.choiceResolve) { this.pick(this.choiceIdx); return; }
    if (this.revealing) { this.revealing = false; this.text.textContent = this.full; this.next.classList.remove('wait'); return; }
    if (this.resolve) { const r = this.resolve; this.resolve = null; r(); }
  }

  hideDialogue() { this.el.classList.add('hidden'); this.choices.innerHTML = ''; }
}
