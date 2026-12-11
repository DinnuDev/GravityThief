// Menu screens: main menu, save slots, chapter select, upgrade archive, settings, credits, pause, confirm.
import { UPGRADES } from '../../data/upgrades.js';
import { ACTION_LABELS, keyName } from '../controls/input.js';

const $ = (id) => document.getElementById(id);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
};

export function menuButton(label, onClick, { sub = '', disabled = false, primary = false } = {}) {
  return h('button', { class: 'menu-item' + (primary ? ' primary' : ''), onclick: onClick, disabled },
    h('span', { class: 'mi-label' }, label), sub ? h('span', { class: 'mi-sub' }, sub) : null);
}

function fmtTime(sec) { const m = Math.floor(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; }
function fmtDate(ts) { try { return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch { return ''; } }

export class Menus {
  constructor({ audio }) {
    this.audio = audio;
    this.menu = $('menu'); this.pause = $('pause'); this.complete = $('complete'); this.confirmEl = $('confirm');
    this.stack = [];
    this.menu.addEventListener('click', (e) => { if (e.target.closest('[data-back]')) { this.audio.play('ui'); this.panel('main'); } });
    this.pause.addEventListener('click', (e) => { if (e.target.closest('[data-pback]')) { this.audio.play('ui'); this.pausePanel('pmain'); } });
    // keyboard/gamepad navigation inside menus: arrow keys move focus between buttons
    window.addEventListener('keydown', (e) => {
      const scr = this.visibleScreen(); if (!scr) return;
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        const items = [...scr.querySelectorAll('button:not([disabled]):not(.hidden), input, select')].filter((b) => b.offsetParent);
        if (!items.length) return;
        let i = items.indexOf(document.activeElement);
        i = e.code === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
        if (document.activeElement && document.activeElement.type === 'range' && false) return;
        items[i].focus(); this.audio.play('ui-move'); e.preventDefault();
      }
    });
  }

  visibleScreen() {
    for (const s of [this.confirmEl, this.complete, this.pause, this.menu]) if (s.classList.contains('show')) return s;
    return null;
  }

  showMenu(v) { this.menu.classList.toggle('show', v); if (v) this.panel('main'); }
  panel(name) {
    for (const p of this.menu.querySelectorAll('[data-panel]')) p.classList.toggle('hidden', p.dataset.panel !== name);
    const first = this.menu.querySelector(`[data-panel="${name}"] button:not([disabled])`);
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 30);
  }

  buildMain(items, note) {
    const list = $('mainList'); list.innerHTML = '';
    for (const it of items) list.append(menuButton(it.label, () => { this.audio.play('ui'); it.action(); }, it));
    $('buildNote').textContent = note || '';
  }

  buildSlots(title, summaries, onPick, mode) {
    $('slotsTitle').textContent = title;
    const box = $('slots'); box.innerHTML = '';
    for (const s of summaries) {
      let body;
      if (s.corrupt) body = [h('span', { class: 'slot-t' }, `Slot ${s.slot} — damaged`), h('span', { class: 'slot-s' }, 'The save and its backup could not be read. Choose to clear it.')];
      else if (s.empty) body = [h('span', { class: 'slot-t' }, `Slot ${s.slot} — empty`), h('span', { class: 'slot-s' }, mode === 'new' ? 'Start a new story here.' : '')];
      else body = [h('span', { class: 'slot-t' }, `Slot ${s.slot} — Chapter ${s.chapter.replace('ch', '')}: ${s.chapterTitle}`),
        h('span', { class: 'slot-s' }, `${fmtDate(s.savedAt)} · played ${fmtTime(s.playTime)}${s.recovered ? ' · restored from backup' : ''}`)];
      const disabled = mode === 'load' && (s.empty || s.corrupt) && !s.corrupt;
      const b = h('button', { class: 'slot' + (s.empty ? ' empty' : '') + (s.corrupt ? ' corrupt' : ''), disabled, onclick: () => { this.audio.play('ui'); onPick(s); } }, ...body);
      box.append(b);
    }
    this.panel('slots');
  }

  buildChapters(list, onPick) {
    const box = $('chapters'); box.innerHTML = '';
    for (const c of list) {
      box.append(h('button', { class: 'chapter' + (c.locked ? ' locked' : ''), disabled: c.locked, onclick: () => { this.audio.play('ui'); onPick(c); } },
        h('span', { class: 'ch-n' }, String(c.number).padStart(2, '0')),
        h('span', { class: 'ch-t' }, c.title),
        h('span', { class: 'ch-s' }, c.locked ? (c.built ? 'Complete the previous chapter to unlock' : 'Not built yet — planned in the design docs') : c.place)));
    }
    this.panel('chapters');
  }

  buildArchive(coreLevel) {
    const box = $('archive'); box.innerHTML = '';
    for (const u of UPGRADES) {
      const have = coreLevel >= u.level;
      box.append(h('div', { class: 'arch' + (have ? ' have' : '') },
        h('div', { class: 'arch-l' }, `L${u.level}`),
        h('div', { class: 'arch-b' },
          h('div', { class: 'arch-t' }, have ? u.name : `${u.name}`, h('span', { class: 'arch-state' }, have ? 'Acquired' : `Chapter ${u.chapter}`)),
          h('p', {}, have ? u.detail : u.summary),
          have ? h('ul', {}, u.verbs.map((v) => h('li', {}, v))) : null)));
    }
    this.panel('archive');
  }

  buildCredits() {
    $('credits').innerHTML = `
      <p><strong>GRAVITY THIEF</strong> — an original game. Story, characters, code, procedural art and procedural audio were made for this project.</p>
      <p>Rendering: <a href="https://threejs.org" target="_blank" rel="noopener">three.js</a> (MIT licence, vendored in <code>vendor/</code>).</p>
      <p>Physics: custom fixed-step heft simulation (<code>src/physics/world.js</code>).</p>
      <p>Audio: synthesised at runtime with the Web Audio API. No recorded samples.</p>
      <p>Thanks for playing a build in progress. Chapters 1 and 2 are playable; the rest of the campaign is designed and being built.</p>`;
    this.panel('credits');
  }

  // --- settings form (shared by main menu and pause)
  buildSettings(tabsEl, bodyEl, settings, onChange, input, extra = {}) {
    const tabs = ['Audio', 'Display', 'Controls', 'Assist'];
    let current = this._tab || 'Audio';
    const render = () => {
      tabsEl.innerHTML = '';
      for (const t of tabs) tabsEl.append(h('button', { class: 'tab' + (t === current ? ' on' : ''), role: 'tab', 'aria-selected': t === current, onclick: () => { current = this._tab = t; this.audio.play('ui-move'); render(); } }, t));
      bodyEl.innerHTML = '';
      const slider = (key, label, min, max, step, fmt = (v) => Math.round(v * 100) + '%') => {
        const out = h('output', {}, fmt(settings[key]));
        const inp = h('input', { type: 'range', min, max, step, value: settings[key], 'aria-label': label,
          oninput: (e) => { const v = parseFloat(e.target.value); out.textContent = fmt(v); onChange(key, v); } });
        bodyEl.append(h('label', { class: 'row' }, h('span', {}, label), inp, out));
      };
      const toggle = (key, label, desc) => {
        const inp = h('input', { type: 'checkbox', role: 'switch', 'aria-label': label, onchange: (e) => onChange(key, e.target.checked) });
        inp.checked = !!settings[key];
        bodyEl.append(h('label', { class: 'row toggle' }, h('span', {}, label, desc ? h('small', {}, desc) : null), inp));
      };
      const select = (key, label, opts) => {
        const sel = h('select', { 'aria-label': label, onchange: (e) => onChange(key, e.target.value) }, opts.map(([v, l]) => { const o = h('option', { value: v }, l); if (settings[key] === v) o.selected = true; return o; }));
        bodyEl.append(h('label', { class: 'row' }, h('span', {}, label), sel));
      };
      if (current === 'Audio') {
        slider('master', 'Master volume', 0, 1, 0.05); slider('music', 'Music', 0, 1, 0.05);
        slider('sfx', 'Sound effects', 0, 1, 0.05); slider('dialogue', 'Dialogue voices', 0, 1, 0.05);
      } else if (current === 'Display') {
        slider('brightness', 'Brightness', 0.5, 1.5, 0.05);
        select('quality', 'Graphics quality', [['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]);
        slider('textSize', 'Text size', 0.85, 1.5, 0.05);
        toggle('subtitles', 'Subtitles and sound captions', 'Dialogue is always shown as text. This adds captions for important sounds, such as a cable snapping.');
        toggle('reducedMotion', 'Reduced motion', 'No camera shake, instant text, calmer background.');
        toggle('screenShake', 'Screen shake');
        if (extra.fullscreen) bodyEl.append(h('div', { class: 'row' }, h('span', {}, 'Fullscreen'), h('button', { class: 'btn small', onclick: extra.fullscreen }, document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen')));
      } else if (current === 'Controls') {
        slider('cameraSensitivity', 'Camera follow speed', 0.5, 2, 0.1, (v) => v.toFixed(1) + '×');
        bodyEl.append(h('h3', {}, 'Keyboard'));
        for (const action of Object.keys(ACTION_LABELS)) {
          const binds = settings.bindings[action];
          const row = h('div', { class: 'row bind' }, h('span', {}, ACTION_LABELS[action]));
          for (let slot = 0; slot < 2; slot++) {
            const b = h('button', { class: 'key', onclick: () => {
              b.textContent = 'Press a key…'; b.classList.add('listening');
              input.rebind(action, slot, (code) => { if (code) { settings.bindings[action] = input.bindings[action]; onChange('bindings', input.bindings); } render(); });
            } }, keyName(binds[slot]));
            row.append(b);
          }
          bodyEl.append(row);
        }
        bodyEl.append(h('p', { class: 'note' }, 'Mouse: left button takes heft, right button gives heft, pointer aims. Gamepad: right trigger takes, left trigger gives, right stick aims, RB cycles targets.'));
        bodyEl.append(h('h3', {}, 'Touch'));
        slider('touchSize', 'Button size', 0.8, 1.4, 0.05);
        slider('touchOpacity', 'Button opacity', 0.3, 1, 0.05);
        toggle('leftHanded', 'Left-handed layout', 'Swaps the joystick and buttons.');
        toggle('haptics', 'Vibration on press');
        bodyEl.append(h('div', { class: 'row' }, h('span', {}, 'Reset all key bindings'), h('button', { class: 'btn small', onclick: () => { onChange('resetBindings', true); render(); } }, 'Reset')));
      } else if (current === 'Assist') {
        toggle('hints', 'Puzzle hints', 'A hint appears after 45 seconds without progress.');
        toggle('assist', 'Assist mode', 'Half damage and faster Core charge.');
        toggle('autoTarget', 'Auto-target', 'Pick the nearest object when not aiming with a mouse.');
      }
    };
    render();
  }

  // --- pause
  showPause(v) { this.pause.classList.toggle('show', v); if (v) this.pausePanel('pmain'); }
  pausePanel(name) {
    for (const p of this.pause.querySelectorAll('[data-panel]')) p.classList.toggle('hidden', p.dataset.panel !== name);
    const first = this.pause.querySelector(`[data-panel="${name}"] button:not([disabled])`);
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 30);
  }
  buildPause(items, objective, saveText) {
    const list = $('pauseList'); list.innerHTML = '';
    for (const it of items) list.append(menuButton(it.label, () => { this.audio.play('ui'); it.action(); }, it));
    $('pauseObj').textContent = objective ? 'Objective: ' + objective : '';
    $('saveStatus').textContent = saveText || '';
  }
  setSaveStatus(t) { $('saveStatus').textContent = t; }

  showComplete(v, data) {
    this.complete.classList.toggle('show', v);
    if (!v) return;
    $('compNum').textContent = `CHAPTER ${data.number} COMPLETE`;
    $('compTitle').textContent = data.title;
    const st = $('compStats'); st.innerHTML = '';
    for (const [k, val] of data.stats) st.append(h('dt', {}, k), h('dd', {}, val));
    $('compNote').textContent = data.note || '';
    const list = $('compList'); list.innerHTML = '';
    for (const it of data.items) list.append(menuButton(it.label, () => { this.audio.play('ui'); it.action(); }, it));
    setTimeout(() => list.querySelector('button')?.focus(), 50);
  }

  confirm(text) {
    return new Promise((res) => {
      $('confirmText').textContent = text;
      this.confirmEl.classList.add('show');
      const done = (v) => { this.confirmEl.classList.remove('show'); $('confirmYes').onclick = $('confirmNo').onclick = null; res(v); };
      $('confirmYes').onclick = () => done(true); $('confirmNo').onclick = () => done(false);
      setTimeout(() => $('confirmNo').focus(), 30);
    });
  }
}
