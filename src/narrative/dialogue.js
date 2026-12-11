// Dialogue runner: walks a script (see data/dialogue/*.js), drives the dialogue UI,
// applies narrative flags, and resolves when the conversation ends.
import { CHARACTERS } from '../../data/characters.js';

export class Flags {
  constructor(data = {}) { this.data = { ...data }; }
  get(k) { return this.data[k]; }
  set(k, v) {
    if (typeof v === 'string' && /^[+-]\d+$/.test(v)) this.data[k] = (this.data[k] || 0) + parseInt(v, 10);
    else this.data[k] = v;
  }
  add(k, n) { this.data[k] = Math.max(-3, Math.min(3, (this.data[k] || 0) + n)); }
  toJSON() { return this.data; }
}

export class DialogueRunner {
  constructor({ ui, audio, flags, events }) {
    this.ui = ui; this.audio = audio; this.flags = flags; this.events = events;
    this.queue = Promise.resolve();
    this.active = false;
    this.speaker = null;
  }

  speakerFor(s) {
    if (s === 'companion') s = this.flags.get('sorrel_named') === false ? 'unit' : (this.flags.get('sorrel_named') ? 'sorrel' : 'unit');
    return { key: s, ...(CHARACTERS[s] || { name: s, mono: '?', color: '#ccc' }) };
  }

  // Conversations are queued so scripts can fire them freely without overlap.
  run(lines) {
    const p = this.queue.then(() => this.play(lines));
    this.queue = p.catch(() => {});
    return p;
  }

  async play(lines) {
    this.active = true;
    this.events.emit('dialogue-start');
    try { await this.walk(lines); }
    finally {
      this.active = false; this.speaker = null;
      this.ui.hideDialogue();
      this.events.emit('dialogue-end');
    }
  }

  async walk(lines) {
    for (const e of lines) {
      if (e.set) for (const [k, v] of Object.entries(e.set)) this.flags.set(k, v);
      if (e.add) for (const [k, v] of Object.entries(e.add)) this.flags.add(k, v);
      if (e.sfx) this.audio.play(e.sfx);
      if (e.if !== undefined) { await this.walk(this.flags.get(e.if) ? e.then || [] : e.else || []); continue; }
      if (e.s) {
        const sp = this.speakerFor(e.s);
        this.speaker = sp.key;
        await this.ui.showLine(sp, e.t, (voice) => this.audio.blip(voice));
      }
      if (e.choice) {
        const idx = await this.ui.showChoices(e.choice.map((c) => c.t), this.speakerFor('cass'));
        const c = e.choice[idx];
        this.events.emit('choice', { text: c.t, index: idx });
        if (c.set) for (const [k, v] of Object.entries(c.set)) this.flags.set(k, v);
        await this.walk(c.then || []);
      }
    }
  }
}
