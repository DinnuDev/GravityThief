// Game controller: state machine, main loop, targeting, chapter scripting facade, saving.
import { Events } from './events.js';
import { GravityCore } from '../gravity/core.js';
import { Level } from '../world/level.js';
import { LevelView } from '../rendering/view.js';
import { Environment } from '../rendering/environment.js';
import { DialogueRunner, Flags } from '../narrative/dialogue.js';
import { CHAPTERS, CHAPTER_INDEX, loadChapter } from '../chapters/index.js';
import { keyName, DEFAULT_BINDINGS } from '../controls/input.js';
import { UPGRADES } from '../../data/upgrades.js';
import { ACHIEVEMENTS } from '../../data/achievements.js';
import { normalizeSettings } from '../settings/settings.js';
import { Rewind } from './rewind.js';

const REFUSE_TEXT = {
  'full': 'CORE FULL', 'empty': 'NO HEFT LEFT', 'too-heavy': 'TOO HEAVY FOR THIS CORE', 'locked': 'TRANSFER NOT LEARNED',
  'core-empty': 'CORE IS EMPTY', 'target-full': 'CAN’T HOLD MORE', 'charge': 'RECHARGING', 'no-target': 'NO TARGET',
};
const HINT_DELAY = 45;

export class Game {
  constructor(sys) {
    Object.assign(this, sys); // renderer, input, touch, audio, save, hud, dlgUI, menus, settings
    this.events = new Events();
    this.state = 'boot';
    this.env = new Environment(this.renderer.scene, this.renderer.quality);
    this.level = null; this.view = null; this.chapter = null;
    this.target = null; this.lockedTarget = null; this.actionLatch = null;
    this.profile = { completed: [], achievements: {}, endings: [] };
    this.session = null;
    this.last = performance.now();
    this.hintT = 0; this.hintKey = null;
    this.saveStatus = '';
    this.impactCooldown = 0;
    this.objective = '';
    this.hitStop = 0;
    this.combo = { n: 0, t: 0 };
    this.rewind = null;
    this.wireEvents();
  }

  // ---------------------------------------------------------------- boot & menu
  async boot() {
    this.profile = { ...this.profile, ...(await this.save.getMeta('profile') || {}) };
    this.menuScene();
    this.state = 'menu';
    await this.refreshMainMenu();
    this.menus.showMenu(true);
    requestAnimationFrame((t) => this.frame(t));
  }

  menuScene() {
    this.disposeLevel();
    this.env.quality = this.renderer.quality;
    this.env.build('menu', { minX: -40, maxX: 40, minY: -10, maxY: 40 });
    this.renderer.cam.x = 0; this.renderer.cam.y = 6;
    this.hud.show(false); this.touch.setVisible(false);
    this.audio.startMusic({ root: 87.3, mode: 'phrygian', tempo: 0.05 });
  }

  async latestSlot() {
    let best = null;
    for (const s of [1, 2, 3]) { const sm = await this.save.summary(s); if (!sm.empty && !sm.corrupt && (!best || sm.savedAt > best.savedAt)) best = sm; }
    return best;
  }

  async refreshMainMenu() {
    const latest = await this.latestSlot();
    const items = [];
    if (latest) items.push({ label: 'Continue', sub: `Chapter ${latest.chapter.replace('ch', '')} · ${latest.chapterTitle}`, primary: true, action: () => this.loadSlot(latest.slot) });
    items.push({ label: 'New Game', primary: !latest, action: () => this.slotPicker('new') });
    if (latest) items.push({ label: 'Load Game', action: () => this.slotPicker('load') });
    const anyDone = this.profile.completed.length > 0;
    items.push({ label: 'Chapter Select', disabled: !anyDone, sub: anyDone ? '' : 'Unlocks after Chapter 1', action: () => this.chapterSelect() });
    items.push({ label: 'Upgrade Archive', action: () => this.menus.buildArchive(this.profile.bestCore || 0) });
    items.push({ label: 'Settings', action: () => this.openSettings(false) });
    items.push({ label: 'Credits', action: () => this.menus.buildCredits() });
    this.menus.buildMain(items, `Build 0.3 · Chapters 1–2 playable · Saves: ${this.save.backend}`);
  }

  async slotPicker(mode) {
    const sums = await Promise.all([1, 2, 3].map((s) => this.save.summary(s)));
    this.menus.buildSlots(mode === 'new' ? 'New game — choose a slot' : 'Load game', sums, async (s) => {
      if (s.corrupt) {
        if (await this.menus.confirm(`Slot ${s.slot} is damaged and cannot be recovered. Clear it?`)) { await this.save.remove(s.slot); this.slotPicker(mode); }
        return;
      }
      if (mode === 'new') {
        if (!s.empty && !(await this.menus.confirm(`Overwrite slot ${s.slot}? That story will be lost.`))) return;
        this.newGame(s.slot);
      } else if (!s.empty) this.loadSlot(s.slot);
    }, mode);
  }

  chapterSelect() {
    const list = CHAPTER_INDEX.map((c, i) => ({ ...c, locked: !c.built || (i > 0 && !this.profile.completed.includes(CHAPTER_INDEX[i - 1].id)) }));
    this.menus.buildChapters(list, (c) => this.startChapter(c.id, { replay: true }));
  }

  openSettings(inPause) {
    const tabs = document.getElementById(inPause ? 'psetTabs' : 'setTabs');
    const body = document.getElementById(inPause ? 'psettings' : 'settings');
    this.menus.buildSettings(tabs, body, this.settings, (k, v) => this.changeSetting(k, v), this.input, { fullscreen: () => this.toggleFullscreen() });
    if (inPause) this.menus.pausePanel('psettings'); else this.menus.panel('settings');
  }

  changeSetting(k, v) {
    if (k === 'resetBindings') { this.settings.bindings = structuredClone(DEFAULT_BINDINGS); }
    else this.settings[k] = v;
    this.applySettings();
    clearTimeout(this._setSave);
    this._setSave = setTimeout(() => this.save.setMeta('settings', this.settings), 300);
  }

  applySettings() {
    const s = this.settings;
    this.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx, dialogue: s.dialogue });
    this.input.bindings = structuredClone(s.bindings);
    this.touch.applySettings(s);
    document.documentElement.style.setProperty('--text-scale', s.textSize);
    document.documentElement.classList.toggle('reduced-motion', s.reducedMotion);
    this.renderer.setBrightness(s.brightness);
    if (this.renderer._q !== s.quality) { this.renderer._q = s.quality; this.renderer.setQuality(s.quality); }
    if (this.level) { this.level.player.damageMul = s.assist ? 0.5 : 1; this.core.regenMul = s.assist ? 2 : 1; }
  }

  async toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await this.enterLandscape(true);
    } catch {}
    if (this.state === 'pause') this.openSettings(true);
  }

  // Best-effort landscape: fullscreen + orientation lock where the browser permits it (not iOS Safari).
  async enterLandscape(force = false) {
    const coarse = matchMedia('(pointer: coarse)').matches;
    if (!coarse && !force) return;
    try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {}
    try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch {}
  }

  // ---------------------------------------------------------------- sessions
  freshSession(slot) {
    return { slot, flags: new Flags(), collectibles: { echo: [], kite: [] }, stats: { enemies: 0, deaths: 0, playTime: 0, falls: 0, motes: 0, rewound: 0 }, completed: [], replay: false };
  }

  async newGame(slot) {
    this.enterLandscape();
    this.session = this.freshSession(slot);
    await this.startChapter('ch1', { fresh: true });
  }

  async loadSlot(slot) {
    this.enterLandscape();
    let r;
    try { r = await this.save.load(slot); }
    catch (e) { this.hud.toast(e.message, 'warn'); this.slotPicker('load'); return; }
    if (!r) return;
    const d = r.data;
    this.session = { ...this.freshSession(slot), flags: new Flags(d.flags), collectibles: d.collectibles || { echo: [], kite: [] }, stats: d.stats, completed: d.completed || [] };
    await this.startChapter(d.chapter, { data: d });
    if (r.recovered) this.hud.toast('This save was damaged. Restored from its backup.', 'warn');
  }

  async startChapter(id, { data = null, fresh = false, replay = false } = {}) {
    this.menus.showMenu(false); this.menus.showPause(false); this.menus.showComplete(false);
    if (replay) {
      const base = { ...(this.session ? this.session.flags.toJSON() : {}) };
      for (const k of Object.keys(base)) if (k.startsWith(id + '_')) delete base[k]; // replay the chapter's own scenes
      this.session = { ...this.freshSession(this.session?.slot || 0), flags: new Flags(base), replay: true };
    }
    if (!this.session) this.session = this.freshSession(0);
    this.showLoading(true, 'Loading chapter');
    const chapter = await loadChapter(id);
    this.disposeLevel();
    this.chapter = chapter;
    this.core = new GravityCore(this.events);
    this.core.level = Math.max(chapter.startCore ? chapter.startCore - 1 : 0, 0);
    if (data) this.core.restore(data.core);
    this.level = new Level(chapter, this.events, this.core);
    this.env.quality = this.renderer.quality;
    this.env.build(chapter.env, chapter.bounds);
    this.view = new LevelView(this.renderer, this.level, { reduced: this.settings.reducedMotion, quality: this.renderer.quality });
    this.rewind = new Rewind(this.level, this.core);
    this.combo = { n: 0, t: 0 }; this.hitStop = 0;
    this.companion = false;
    this.applySettings();
    if (data && data.snapshot) {
      this.level.restore(data.snapshot);
      const c = this.level.checkpoint; this.level.player.respawn(c.x, c.y);
      this.level.player.health = data.health ?? this.level.player.maxHealth;
      for (const [id, s] of Object.entries(data.figures || {})) { const e = this.level.get(id); if (e) e.hidden = s; }
    }
    this.renderer.snap(this.level.player.body.x, this.level.player.body.y);
    this.hud.setObjective('', false);
    this.hud.show(true);
    this.touch.setVisible(matchMedia('(pointer: coarse)').matches || this.input.lastDevice === 'touch');
    this.audio.startMusic(chapter.music);
    this.hud.setGravState(chapter.lift > 0 ? 'LIGHTENING · WEIGHTLESS RISES' : '');
    this.showLoading(false);
    this.state = 'play';
    this.hintKey = null; this.hintT = 0; this.hud.hint('');
    this.dialogue = new DialogueRunner({ ui: this.dlgUI, audio: this.audio, flags: this.session.flags, events: this.events });
    this.levelStartTime = this.session.stats.playTime;
    this.levelDeaths = this.session.stats.deaths;
    this.levelRewound = this.session.stats.rewound || 0;
    this.moteTotal = this.level.entities.filter((e) => e.type === 'mote').length;
    this.hud.setMotes(this.motesTaken(), this.moteTotal, 0);
    if (!data || !data.snapshot) await this.titleCard(chapter);
    const g = this.facade();
    await chapter.script.start?.(g);
    if (data && data.objective !== undefined) { this.setObjective(data.objective); if (data.puzzle) this.puzzle(data.puzzle); }
    if (!data && chapter.number === 1) this.tutorial('move');
    if (!this.session.replay && (!data || !data.snapshot)) this.autosave('chapter start');
  }

  titleCard(ch) {
    return new Promise((res) => {
      const card = document.getElementById('card');
      document.getElementById('cardNum').textContent = 'CHAPTER ' + ch.number;
      document.getElementById('cardTitle').textContent = ch.title;
      document.getElementById('cardPlace').textContent = ch.place;
      card.classList.remove('hidden'); card.classList.add('in');
      this.audio.play('chapter');
      const t = this.settings.reducedMotion ? 1800 : 3000;
      setTimeout(() => { card.classList.remove('in'); card.classList.add('out'); }, t);
      setTimeout(() => { card.classList.add('hidden'); card.classList.remove('out'); res(); }, t + 600);
    });
  }

  showLoading(v, text = '') {
    const el = document.getElementById('loading');
    el.classList.toggle('show', v);
    if (text) document.getElementById('loadText').textContent = text;
  }

  motesTaken() { return this.level ? this.level.entities.filter((e) => e.type === 'mote' && e.taken).length : 0; }

  disposeLevel() {
    if (this.rewind) { this.rewind.clear(); this.rewind = null; document.body.classList.remove('rewinding'); }
    if (this.view) this.view.dispose();
    this.view = null; this.level = null; this.target = null; this.lockedTarget = null;
    this.audio.beam(false);
  }

  // ---------------------------------------------------------------- script facade
  facade() {
    const g = {
      game: this,
      get core() { return this._g.core; },
      _g: this,
      say: (key) => {
        const lines = this.chapter.dialogue[key];
        if (!lines) { console.warn('missing dialogue', key); return Promise.resolve(); }
        return this.dialogue.run(lines);
      },
      objective: (t) => this.setObjective(t),
      flag: (k, v) => { if (v === undefined) return this.session.flags.get(k); this.session.flags.set(k, v); },
      grantUpgrade: (lv) => this.grantUpgrade(lv),
      figure: (id, vis) => { const e = this.level.get(id); if (e) { e.hidden = !vis; if (vis) this.audio.play('witness'); } },
      show: (id) => { const e = this.level.get(id); if (e) e.hidden = false; },
      completeChapter: () => this.completeChapter(),
      puzzle: (id) => this.puzzle(id),
      tutorial: (k) => this.tutorial(k),
      collect: (kind, id) => this.collect(kind, id),
      companion: (v) => { this.companion = v; },
      stat: (k, n) => { this.session.stats[k] = (this.session.stats[k] || 0) + n; },
      toast: (t) => this.hud.toast(t),
      get: (id) => this.level.get(id),
    };
    return g;
  }

  setObjective(t) { this.objective = t || ''; this.hud.setObjective(this.objective); }

  puzzle(id) { if (this.hintKey !== id) { this.hintKey = id; this.hintT = 0; this.hud.hint(''); } }

  progress() { this.hintT = 0; this.hud.hint(''); }

  grantUpgrade(lv) {
    if (this.core.level >= lv) return;
    this.core.level = lv;
    const u = UPGRADES.find((x) => x.level === lv);
    this.audio.play('upgrade');
    this.hud.toast(`Gravity Core L${lv} — ${u.name}`, 'upgrade');
    if ((this.profile.bestCore || 0) < lv) { this.profile.bestCore = lv; this.saveProfile(); }
  }

  collect(kind, id) {
    const c = this.session.collectibles;
    c[kind] = c[kind] || [];
    if (!c[kind].includes(id)) { c[kind].push(id); this.audio.play('collect'); }
    if (kind === 'kite') this.unlock('kite');
    if (kind === 'echo' && c.echo.length >= 2) this.unlock('echoes');
  }

  unlock(id) {
    if (this.profile.achievements[id]) return;
    const a = ACHIEVEMENTS[id]; if (!a) return;
    this.profile.achievements[id] = Date.now();
    this.hud.toast(`Achievement — ${a.name}`, 'achieve');
    this.saveProfile();
  }

  saveProfile() { this.save.setMeta('profile', this.profile); }

  tutorial(kind) {
    const dev = this.input.lastDevice;
    const b = this.settings.bindings;
    const k = (a) => `<kbd>${keyName(b[a][0])}</kbd>`;
    const T = {
      move: { keyboard: `Move ${k('left')} ${k('right')} · Jump ${k('jump')} · Run ${k('run')}`, gamepad: 'Move <kbd>Left stick</kbd> · Jump <kbd>A</kbd> · Run <kbd>B</kbd>', touch: 'Drag on the left side to move · <b>Jump</b> on the right' },
      extract: { keyboard: `Aim at an object with the mouse. Hold <kbd>Left mouse</kbd> or ${k('extract')} to <b>take</b> its heft.`, gamepad: 'Aim with the <kbd>Right stick</kbd>. Hold <kbd>RT</kbd> to <b>take</b> heft.', touch: 'Tap an object to target it. Hold <b>Take</b> to pull its heft into the Core.' },
      rewind: { keyboard: `Made a mistake? <b>Hold</b> ${k('rewind')} to <b>rewind time</b> up to 10 seconds.`, gamepad: 'Made a mistake? <b>Hold</b> <kbd>LB</kbd> to <b>rewind time</b> up to 10 seconds.', touch: 'Made a mistake? <b>Hold</b> the <b>rewind</b> button to run time backwards.' },
      transfer: { keyboard: `Hold <kbd>Right mouse</kbd> or ${k('transfer')} to <b>give</b> stored heft to the target.`, gamepad: 'Hold <kbd>LT</kbd> to <b>give</b> stored heft to the target.', touch: 'Hold <b>Give</b> to pour stored heft into the target.' },
    };
    const html = T[kind]?.[dev] || T[kind]?.keyboard;
    this.hud.tutorial(html);
    clearTimeout(this._tutT);
    this._tutT = setTimeout(() => this.hud.tutorial(''), 9000);
    this.tutKind = kind;
  }

  // ---------------------------------------------------------------- saving
  saveData() {
    const lv = this.level;
    const figures = {};
    for (const e of lv.entities) if (e.type === 'figure' || (e.type === 'use' && e.def.hidden)) figures[e.id] = e.hidden;
    return {
      chapter: this.chapter.id, chapterTitle: this.chapter.title,
      core: this.core.serialize(), health: lv.player.health,
      flags: this.session.flags.toJSON(), collectibles: this.session.collectibles,
      stats: this.session.stats, completed: this.session.completed,
      snapshot: lv.snapshot(), objective: this.objective, puzzle: this.hintKey, figures,
    };
  }

  async autosave(reason) {
    if (!this.session || this.session.replay || !this.session.slot || !this.level) return;
    try {
      await this.save.save(this.session.slot, this.saveData());
      this.saveStatus = `Saved ${new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })} · slot ${this.session.slot}`;
      this.flashSave();
    } catch (e) { this.saveStatus = 'Save failed: ' + e.message; this.hud.toast('Could not save. Check browser storage settings.', 'warn'); }
  }

  flashSave() {
    const el = document.getElementById('hud');
    el.classList.add('saving'); setTimeout(() => el.classList.remove('saving'), 1400);
  }

  async completeChapter() {
    const ch = this.chapter;
    this.state = 'complete';
    this.audio.beam(false); this.core.end();
    const s = this.session;
    if (!s.completed.includes(ch.id)) s.completed.push(ch.id);
    if (!this.profile.completed.includes(ch.id)) this.profile.completed.push(ch.id);
    this.unlock('chapter' + ch.number);
    if (ch.number === 1 && s.stats.deaths === this.levelDeaths && (s.stats.falls || 0) === 0) this.unlock('surefooted');
    this.saveProfile();
    const idx = CHAPTERS.findIndex((c) => c.id === ch.id);
    const next = CHAPTER_INDEX[idx + 1];
    const nextBuilt = next && next.built;
    if (!s.replay && s.slot) {
      if (nextBuilt) {
        await this.save.save(s.slot, { chapter: next.id, chapterTitle: next.title, core: this.core.serialize(), health: 5, flags: s.flags.toJSON(), collectibles: s.collectibles, stats: s.stats, completed: s.completed, snapshot: null });
      } else await this.autosave('chapter complete');
    }
    const time = Math.round(s.stats.playTime - this.levelStartTime);
    const echoes = (s.collectibles.echo || []).length;
    const motes = this.motesTaken(), moteTotal = this.moteTotal || 0;
    const rewound = Math.round((s.stats.rewound || 0) - (this.levelRewound || 0));
    const rank = this.rankFor(motes, moteTotal, s.stats.deaths - this.levelDeaths);
    const best = (this.profile.ranks = this.profile.ranks || {});
    const order = 'CBAS';
    if (!best[ch.id] || order.indexOf(rank) > order.indexOf(best[ch.id])) { best[ch.id] = rank; this.saveProfile(); }
    if (moteTotal && motes >= moteTotal) this.unlock('allMotes');
    this.menus.showComplete(true, {
      number: ch.number, title: ch.title,
      rank,
      stats: [['Rank', rank + (best[ch.id] && best[ch.id] !== rank ? ` (best ${best[ch.id]})` : '')], ['Time', `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`], ['Light motes', `${motes} / ${moteTotal}`], ['Haldis echoes found', `${echoes}`], ['Respawns', String(s.stats.deaths - this.levelDeaths)], ['Time rewound', `${rewound}s`]],
      note: nextBuilt ? '' : `Next: Chapter ${next ? next.number : ''} — ${next ? next.title : ''}. This chapter is designed but not built yet, so this is the end of the current build. Your progress is saved.`,
      items: [
        nextBuilt ? { label: `Continue to Chapter ${next.number}`, primary: true, action: () => { this.menus.showComplete(false); this.startChapter(next.id, s.replay ? { replay: true } : { data: null }); } } : null,
        { label: 'Replay this chapter', action: () => { this.menus.showComplete(false); this.startChapter(ch.id, { replay: true }); } },
        { label: 'Main menu', action: () => this.toMenu() },
      ].filter(Boolean),
    });
  }

  // S: every mote and no respawns · A: 85% of motes · B: half · C: finished.
  rankFor(m, total, respawns) {
    if (!total) return 'A';
    const f = m / total;
    if (f >= 1 && respawns === 0) return 'S';
    if (f >= 0.85) return 'A';
    if (f >= 0.5) return 'B';
    return 'C';
  }

  async toMenu() {
    this.menus.showPause(false); this.menus.showComplete(false);
    this.dlgUI.hideDialogue();
    this.state = 'menu';
    this.menuScene();
    await this.refreshMainMenu();
    this.menus.showMenu(true);
  }

  // ---------------------------------------------------------------- pause
  pause() {
    if (this.state !== 'play') return;
    this.state = 'pause';
    this.core.end(); this.audio.beam(false);
    const s = this.session;
    this.menus.buildPause([
      { label: 'Resume', primary: true, action: () => this.resume() },
      { label: 'Restart from checkpoint', action: () => this.restartCheckpoint() },
      { label: 'Save game', disabled: s.replay || !s.slot, sub: s.replay ? 'Chapter replay is not saved' : '', action: async () => { await this.autosave('manual'); this.menus.setSaveStatus(this.saveStatus); } },
      { label: 'Settings', action: () => this.openSettings(true) },
      { label: 'Main menu', action: async () => { if (await this.menus.confirm('Return to the main menu? Progress since the last checkpoint will be lost.')) this.toMenu(); } },
    ], this.objective, this.saveStatus || (s.replay ? 'Replay — not saved' : 'Autosaves at every checkpoint.'));
    this.menus.showPause(true);
    this.audio.duck(true);
  }

  resume() { if (this.state !== 'pause') return; this.menus.showPause(false); this.state = 'play'; this.audio.duck(false); this.last = performance.now(); }

  async restartCheckpoint() {
    this.menus.showPause(false);
    if (this.session.slot && !this.session.replay) {
      try { const r = await this.save.load(this.session.slot); if (r && r.data.chapter === this.chapter.id) { await this.startChapter(r.data.chapter, { data: r.data }); return; } } catch {}
    }
    await this.startChapter(this.chapter.id, { replay: this.session.replay });
  }

  // ---------------------------------------------------------------- events
  wireEvents() {
    const ev = this.events, A = this.audio;
    const caption = (t) => { if (this.settings.subtitles) this.hud.toast(t, 'caption'); };
    ev.on('core-begin', ({ mode }) => { A.beam(true, mode); });
    ev.on('core-end', () => A.beam(false));
    ev.on('core-stone', ({ mode, body, stored }) => {
      A.play(mode, { n: stored });
      if (this.view && body) this.view.burst('stone', { x: body.x, y: body.y, mode });
      this.progress();
      if (mode === 'extract' && stored >= this.core.stats.capacity) { A.play('core-full'); }
      if (mode === 'extract') this.unlock('firstTheft');
      if (this.tutKind === 'extract' && mode === 'extract' || this.tutKind === 'transfer' && mode === 'transfer') { this.hud.tutorial(''); this.tutKind = null; }
      this.view && this.view.r.shake(0.04 * (this.settings.screenShake ? 1 : 0));
    });
    ev.on('core-refuse', ({ why }) => { A.play('refuse'); this.refuseFlash = { text: REFUSE_TEXT[why] || why, t: 1.4 }; });
    ev.on('core-grounded', ({ amount }) => { A.play('ground'); this.hud.toast(`Core grounded · ${amount} stone${amount === 1 ? '' : 's'} into the stake`); });
    ev.on('impact', ({ body, speed }) => {
      if (speed < 2.5 || this.impactCooldown > 0) return;
      this.impactCooldown = 0.06;
      A.play('impact', { speed, heft: body.heft });
    });
    ev.on('shock', (sh) => { const heft = sh.heft || 0; A.play('shock'); this.hitStop = Math.max(this.hitStop, 0.06); if (this.view && sh.x !== undefined) this.view.burst('shock', { x: sh.x, y: sh.y }); if (this.settings.screenShake && !this.settings.reducedMotion) this.renderer.shake(0.5 + heft * 0.08); caption('[heavy impact shockwave]'); });
    ev.on('cable-snap', () => { A.play('snap'); caption('[cable snaps]'); this.progress(); });
    ev.on('door-open', () => { A.play('door'); caption('[gate grinds open]'); });
    ev.on('door-latched', () => this.progress());
    ev.on('plate-on', () => { A.play('plate'); this.progress(); });
    ev.on('plate-off', () => A.play('plate-off'));
    ev.on('checkpoint', (c) => { this.level.checkpoint = { x: c.x, y: c.y, id: c.id }; A.play('checkpoint'); this.progress(); this.autosave('checkpoint'); });
    ev.on('player-jump', (j) => { A.play('jump'); this.view && j && this.view.burst('jump', j); });
    ev.on('player-walljump', (j) => { A.play('walljump'); this.view && this.view.burst('walljump', j); });
    ev.on('player-land', (l) => { const sp = l ? l.speed || 0 : 0; if (sp > 3) A.play('land', { speed: sp }); this.view && l && this.view.burst('land', l); });
    ev.on('mote', (m) => {
      const c = this.combo; c.n = c.t > 0 ? c.n + 1 : 1; c.t = 1.4;
      this.session.stats.motes = (this.session.stats.motes || 0) + 1;
      A.play('mote', { n: c.n });
      this.view && this.view.burst('mote', m);
      this.hud.setMotes(this.motesTaken(), this.moteTotal, c.n);
      if (c.n === 8) this.hud.toast('Chain ×8 — light-footed!');
    });
    ev.on('player-hurt', () => { A.play('hurt'); if (this.settings.screenShake && !this.settings.reducedMotion) this.renderer.shake(0.25); });
    ev.on('player-dead', () => this.respawn(true));
    // Falling is never punished: Cass is put back on the last safe ledge she stood on, at full health.
    ev.on('fell', () => {
      this.session.stats.falls = (this.session.stats.falls || 0) + 1;
      const p = this.level.player;
      p.toSafeGround(); this.core.end();
      this.renderer.snap(p.body.x, p.body.y);
      this.view && this.view.burst('respawn', { x: p.body.x, y: p.body.y });
      A.play('checkpoint');
      if (!this.profile.achievements.rewind) this.tutorial('rewind');
      this.hud.toast(this.rewind && this.rewind.seconds > 1 ? 'Back on solid ground · tip: hold Rewind to undo mistakes' : 'Back on solid ground');
    });
    ev.on('enemy-killed', (k) => { const how = k.how; A.play('drone-die'); this.hitStop = Math.max(this.hitStop, 0.09); const eb = k.enemy && k.enemy.body; if (this.view && eb) this.view.burst('kill', { x: eb.x, y: eb.y }); if (how === 'grounded' || how === 'crashed') this.unlock('grounded'); });
    ev.on('enemy-jammed', () => caption('[drone thrusters scream]'));
    ev.on('prop-returned', (e) => this.hud.toast(`${e.label} drifted away and was recovered`));
    ev.on('toast', (t) => this.hud.toast(t));
    ev.on('dialogue-start', () => { if (this.level) this.level.player.frozen = true; this.core && this.core.end(); A.duck(true); });
    ev.on('dialogue-end', () => { if (this.level) this.level.player.frozen = false; A.duck(false); });
    ev.on('trigger', (t) => this.chapter.script.trigger?.(t.id, this.facade()));
    ev.on('interact', (e) => this.chapter.script.interact?.(e, this.facade()));
    // generic per-chapter event hooks
    ev.on('*', (name, p) => { const fn = this.chapter?.script?.on?.[name]; if (fn && this.level) fn(p, this.facade()); });
  }

  respawn(full) {
    const lv = this.level, c = lv.checkpoint;
    this.session.stats.deaths++;
    lv.player.respawn(c.x, c.y);
    if (!full) lv.player.health = Math.max(1, lv.player.health);
    this.core.end();
    this.renderer.snap(c.x, c.y);
    this.rewind && this.rewind.clear();
    this.view && this.view.burst('respawn', { x: c.x, y: c.y + 0.9 });
    this.hud.toast(full ? 'Back at the last checkpoint' : 'Fell — back at the last checkpoint');
  }

  // ---------------------------------------------------------------- targeting
  candidates() {
    const lv = this.level, p = lv.player.body, range = this.core.stats.range;
    const ox = p.x, oy = p.y + 0.35;
    const out = [];
    for (const b of lv.world.bodies) {
      if (!b.gravityTarget || !b.enabled) continue;
      const nx = Math.max(b.left, Math.min(ox, b.right)), ny = Math.max(b.bottom, Math.min(oy, b.top));
      const d = Math.hypot(nx - ox, ny - oy);
      if (d > range) continue;
      const ignore = new Set([b]);
      if (lv.world.raycastSolid(ox, oy, b.x, b.y, ignore) < Math.hypot(b.x - ox, b.y - oy) - 0.3) continue;
      out.push({ b, d });
    }
    return out;
  }

  updateTarget(input) {
    if (this.core.level < 1) { this.target = null; return; }
    const lv = this.level, p = lv.player.body;
    const cands = this.candidates();
    const valid = (b) => cands.some((c) => c.b === b);
    if (this.core.mode && this.core.target && valid(this.core.target)) { this.target = this.core.target; return; }
    let pick = null;
    if (input.aimMode === 'mouse' && input.aimScreen) {
      const w = this.renderer.screenToWorld(input.aimScreen.x, input.aimScreen.y);
      this.aimWorld = w;
      let best = 1.4;
      for (const c of cands) {
        const b = c.b, dx = Math.max(b.left - w.x, 0, w.x - b.right), dy = Math.max(b.bottom - w.y, 0, w.y - b.top);
        const d = Math.hypot(dx, dy); if (d < best) { best = d; pick = b; }
      }
      this.lockedTarget = null;
    } else {
      if (input.tap) {
        const w = this.renderer.screenToWorld(input.tap.x, input.tap.y);
        let best = 2.5, tp = null;
        for (const c of cands) { const d = Math.hypot(c.b.x - w.x, c.b.y - w.y) - Math.max(c.b.w, c.b.h) / 2; if (d < best) { best = d; tp = c.b; } }
        if (tp) this.lockedTarget = tp;
      }
      if (input.cyclePressed && cands.length) {
        const sorted = cands.sort((a, b) => a.d - b.d).map((c) => c.b);
        const i = sorted.indexOf(this.lockedTarget || this.target);
        this.lockedTarget = sorted[(i + 1) % sorted.length];
        this.audio.play('ui-move');
      }
      if (this.lockedTarget && valid(this.lockedTarget)) pick = this.lockedTarget;
      else {
        this.lockedTarget = null;
        if (input.aimMode === 'stick' && input.aimStick) {
          const ax = input.aimStick.x, ay = input.aimStick.y; let best = -0.3;
          for (const c of cands) {
            const dx = c.b.x - p.x, dy = c.b.y - p.y, l = Math.hypot(dx, dy) || 1;
            const score = (dx * ax + dy * ay) / l - c.d * 0.03;
            if (score > best) { best = score; pick = c.b; }
          }
        } else if (this.settings.autoTarget) {
          const fac = lv.player.facing; let best = Infinity;
          for (const c of cands) {
            const behind = (c.b.x - p.x) * fac < -0.6;
            const score = c.d + (behind ? 4 : 0) + (c.b.tag === 'stake' ? 1.5 : 0);
            if (score < best) { best = score; pick = c.b; }
          }
        }
      }
    }
    this.target = pick;
  }

  handleCore(input) {
    const core = this.core;
    if (core.level < 1) return;
    const want = input.extract ? 'extract' : input.transfer ? 'transfer' : null;
    if (!want) { if (core.mode) core.end(); this.actionLatch = null; return; }
    const t = this.target;
    if (!t) { if (core.mode) core.end(); if (this.actionLatch !== want + ':none') { this.actionLatch = want + ':none'; this.refuseFlash = { text: 'NO TARGET IN RANGE', t: 1.2 }; this.audio.play('refuse'); } return; }
    const key = want + ':' + t.id;
    if (core.mode === want && core.target === t) return;
    if (core.mode) core.end();
    if (this.actionLatch === key) return;
    this.actionLatch = key;
    core.begin(want, t);
  }

  // ---------------------------------------------------------------- frame
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    let dt = (now - this.last) / 1000; this.last = now;
    if (dt > 0.1) dt = 0.1; if (dt <= 0) return;
    this.renderer.adapt(dt * 1000);
    const input = this.input.poll();
    if (this.state === 'menu' || this.state === 'boot') {
      this.renderer.cam.x = Math.sin(now / 9000) * 12; this.renderer.cam.y = 15 + Math.sin(now / 7000) * 2;
      this.renderer.follow(this.renderer.cam.x, this.renderer.cam.y - 2.2, 0, { reduced: true });
      this.env.update(dt, this.renderer.cam.x, this.settings.reducedMotion);
      this.renderer.render();
      return;
    }
    if (!this.level) return;
    if (input.pausePressed) { if (this.state === 'play') this.pause(); else if (this.state === 'pause') this.resume(); }
    let simDt = dt;
    if (this.hitStop > 0) { this.hitStop -= dt; simDt = this.settings.reducedMotion ? dt : dt * 0.08; }
    if (this.state === 'play') this.updatePlay(simDt, input);
    this.view.update(this.state === 'play' ? simDt : 0, { target: this.target, beamTarget: this.core.mode ? this.core.target : null, companion: this.companion, speaking: this.dialogue.speaker });
    const p = this.level.player;
    this.renderer.follow(p.body.x, p.body.y, dt, { facing: p.facing, vx: p.body.vx, vy: p.body.vy, grounded: p.body.onGround || p.state === 'wall' || !!(this.rewind && this.rewind.active), bounds: this.chapter.bounds, reduced: this.settings.reducedMotion, sensitivity: this.settings.cameraSensitivity });
    this.env.update(this.state === 'play' ? dt : 0, this.renderer.cam.x, this.settings.reducedMotion);
    this.renderer.render();
    this.updateHud(dt);
  }

  updatePlay(dt, input) {
    const s = this.session;
    s.stats.playTime += dt;
    this.impactCooldown -= dt;
    if (this.dialogue.active) {
      // dialogue owns input
      if (input.jumpPressed || input.interactPressed) this.dlgUI.advance();
      if (this.input.pressed && false) {}
      input.moveX = 0; input.jumpPressed = false; input.extract = input.transfer = false;
    }
    // Rewind: hold to run the level backwards. Mistakes are never permanent.
    const rw = this.rewind;
    if (rw && input.rewind && !this.dialogue.active) {
      if (!rw.active) { if (rw.begin()) { this.audio.play('rewind'); this.audio.beam(false); this.target = null; this.unlock('rewind'); } }
      if (rw.active) {
        const before = rw.used;
        const more = rw.step(dt);
        s.stats.rewound = (s.stats.rewound || 0) + (rw.used - before);
        this.level.player.animT -= dt;
        if (!more) { rw.end(); this.audio.play('refuse'); this.refuseFlash = null; }
        this.hud.setRewind(rw.fraction, rw.active);
        return;
      }
    } else if (rw && rw.active) { rw.end(); this.last = performance.now(); }
    if (this.combo.t > 0) { this.combo.t -= dt; if (this.combo.t <= 0) { this.combo.n = 0; this.hud.setMotes(this.motesTaken(), this.moteTotal, 0); } }
    this.updateTarget(input);
    this.handleCore(input);
    // interaction
    const near = this.dialogue.active ? null : this.level.nearbyInteractable();
    this.nearInteract = near;
    if (near && input.interactPressed) { this.audio.play('ui'); near.interact(this.level.ctx); }
    this.level.update(dt, input);
    if (rw && !this.dialogue.active) rw.record(dt);
    this.hud.setRewind(rw ? rw.fraction : 0, false);
    // hints
    if (this.hintKey && this.settings.hints && !this.dialogue.active) {
      this.hintT += dt;
      if (this.hintT > HINT_DELAY && this.chapter.hints[this.hintKey]) this.hud.hint(this.chapter.hints[this.hintKey]);
    }
    if (this.refuseFlash) { this.refuseFlash.t -= dt; if (this.refuseFlash.t <= 0) this.refuseFlash = null; }
  }

  updateHud(dt) {
    const lv = this.level, p = lv.player, core = this.core, hud = this.hud;
    hud.setHealth(Math.max(0, Math.ceil(p.health)), p.maxHealth);
    hud.setCore(core);
    hud.tickObjective(dt);
    // interact prompt
    const dev = this.input.lastDevice;
    const near = this.nearInteract;
    if (near && this.state === 'play') {
      const label = near.prompt || 'Interact';
      const key = dev === 'gamepad' ? 'X' : dev === 'touch' ? '' : keyName(this.settings.bindings.interact[0]);
      hud.setPrompt(key, label);
      this.touch.setInteract(label.split(' ').slice(0, 2).join(' '));
    } else { hud.setPrompt('', ''); this.touch.setInteract(''); }
    this.touch.setCoreLevel(core.level);
    // reticle
    const t = this.target;
    if (t && this.state === 'play' && !this.dialogue.active) {
      const a = this.renderer.worldToScreen(t.left, t.top), b = this.renderer.worldToScreen(t.right, t.bottom);
      const pad = 6;
      const rect = { x: Math.min(a.x, b.x) - pad, y: Math.min(a.y, b.y) - pad, w: Math.abs(b.x - a.x) + pad * 2, h: Math.abs(b.y - a.y) + pad * 2 };
      const name = t.name || (t.owner && t.owner.label) || 'Object';
      let action;
      if (this.refuseFlash) action = `<em class="warn">${this.refuseFlash.text}</em>`;
      else if (core.mode === 'extract') action = '<em>TAKING ▾</em>';
      else if (core.mode === 'transfer') action = '<em>GIVING ▴</em>';
      else {
        const can = [];
        if (!core.check('extract', t)) can.push(dev === 'touch' ? 'Take' : dev === 'gamepad' ? 'RT take' : 'LMB take');
        if (core.level >= 2 && !core.check('transfer', t)) can.push(dev === 'touch' ? 'Give' : dev === 'gamepad' ? 'LT give' : 'RMB give');
        const why = core.check('extract', t);
        action = can.length ? `<em>${can.join(' · ')}</em>` : `<em class="warn">${REFUSE_TEXT[why] || ''}</em>`;
      }
      const heft = t.heft === 0 ? 'WEIGHTLESS' : `${t.heft} STONE${t.heft === 1 ? '' : 'S'}`;
      hud.setReticle(rect, `<b>${name}</b><span>${heft}</span>${action}`, core.mode || (this.refuseFlash ? 'refuse' : ''));
    } else hud.setReticle(null);
  }

  // Visibility: pause and silence when the tab is hidden.
  onHidden(hidden) {
    this.audio.suspend(hidden);
    if (hidden && this.state === 'play') this.pause();
    this.last = performance.now();
  }
}
