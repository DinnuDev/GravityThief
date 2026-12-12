// Procedural Web Audio: music drones, ambience, and distinct Gravity Core sound effects.
// Every sound is synthesised at runtime — no external assets, nothing to license.

const MODES = {
  aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 11],
};

export class AudioEngine {
  constructor() {
    this.ctx = null; this.ready = false;
    this.vol = { master: 0.8, music: 0.6, sfx: 0.8, dialogue: 0.7 };
    this.music = null; this.loops = new Map();
  }

  // Must be called from a user gesture.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain();
    this.comp = c.createDynamicsCompressor();
    this.master.connect(this.comp); this.comp.connect(c.destination);
    this.bus = {};
    for (const k of ['music', 'sfx', 'dialogue']) { const g = c.createGain(); g.connect(this.master); this.bus[k] = g; }
    // shared reverb (generated impulse)
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.impulse(2.6, 2.2);
    const rv = c.createGain(); rv.gain.value = 0.35;
    this.reverb.connect(rv); rv.connect(this.master);
    this.noiseBuf = this.makeNoise(2);
    this.ready = true;
    this.applyVolumes();
  }

  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  applyVolumes() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.bus.music.gain.setTargetAtTime(this.vol.music * 0.5, t, 0.05);
    this.bus.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.bus.dialogue.gain.setTargetAtTime(this.vol.dialogue * 0.5, t, 0.05);
  }
  suspend(v) { if (!this.ctx) return; v ? this.ctx.suspend() : this.ctx.resume(); }

  impulse(sec, decay) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec), buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return buf;
  }
  makeNoise(sec) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // --- building blocks
  tone({ f = 440, f2 = null, type = 'sine', dur = 0.2, vol = 0.3, attack = 0.005, bus = 'sfx', rev = 0.2, at = 0, detune = 0, q = null, filter = null }) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (filter) { const fl = c.createBiquadFilter(); fl.type = filter.type || 'lowpass'; fl.frequency.value = filter.f; if (q) fl.Q.value = q; o.connect(fl); node = fl; }
    node.connect(g); g.connect(this.bus[bus]);
    if (rev) { const s = c.createGain(); s.gain.value = rev; g.connect(s); s.connect(this.reverb); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise({ dur = 0.3, vol = 0.3, f = 800, f2 = null, type = 'bandpass', q = 1, bus = 'sfx', rev = 0.2, at = 0, attack = 0.005 }) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime + at;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.bus[bus]);
    if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r); r.connect(this.reverb); }
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // --- named effects
  play(name, p = {}) {
    if (!this.ready) return;
    switch (name) {
      case 'extract': { // descending "sip": weight drained out of the object
        const n = p.n || 0;
        this.tone({ f: 660 + n * 40, f2: 180, type: 'sine', dur: 0.32, vol: 0.22, rev: 0.4 });
        this.tone({ f: 1320 + n * 80, f2: 400, type: 'triangle', dur: 0.12, vol: 0.06 });
        this.noise({ dur: 0.25, vol: 0.06, f: 3000, f2: 600, q: 4 });
        break; }
      case 'transfer': { // rising sweep ending in a soft thud: weight landing
        const n = p.n || 0;
        this.tone({ f: 160 + n * 10, f2: 520, type: 'sine', dur: 0.24, vol: 0.2, rev: 0.4 });
        this.tone({ f: 70, f2: 45, type: 'sine', dur: 0.25, vol: 0.35, at: 0.2, rev: 0.1 });
        break; }
      case 'core-full': this.tone({ f: 1046, type: 'sine', dur: 1.2, vol: 0.12, rev: 0.6 }); this.tone({ f: 1568, type: 'sine', dur: 0.9, vol: 0.06, rev: 0.6, at: 0.05 }); break;
      case 'refuse': this.tone({ f: 110, type: 'square', dur: 0.18, vol: 0.08, filter: { f: 600 } }); this.tone({ f: 104, type: 'square', dur: 0.18, vol: 0.08, at: 0.1, filter: { f: 600 } }); break;
      case 'beam-start': this.tone({ f: 240, f2: 360, type: 'sine', dur: 0.15, vol: 0.08 }); break;
      case 'ground': for (let i = 0; i < 3; i++) this.tone({ f: 220 / (i + 1), f2: 50, type: 'sine', dur: 0.5, vol: 0.2, at: i * 0.07, rev: 0.5 }); this.noise({ dur: 0.6, vol: 0.08, f: 400, f2: 80, type: 'lowpass' }); break;
      case 'impact': { const v = Math.min(1, (p.speed || 4) / 12) * Math.min(1.5, 0.5 + (p.heft || 1) * 0.3);
        this.tone({ f: 90, f2: 40, type: 'sine', dur: 0.25, vol: 0.4 * v, rev: 0.15 });
        this.noise({ dur: 0.18, vol: 0.2 * v, f: 900, f2: 200, type: 'lowpass' });
        this.tone({ f: 380 + Math.random() * 200, type: 'triangle', dur: 0.3, vol: 0.05 * v, rev: 0.3, filter: { f: 2000 } }); break; }
      case 'shock': this.tone({ f: 60, f2: 25, type: 'sine', dur: 0.9, vol: 0.6, rev: 0.4 }); this.noise({ dur: 0.8, vol: 0.3, f: 1200, f2: 60, type: 'lowpass' }); break;
      case 'snap': this.noise({ dur: 0.08, vol: 0.5, f: 4000, q: 2 }); this.tone({ f: 1800, f2: 300, type: 'sawtooth', dur: 0.3, vol: 0.08, filter: { f: 3000 } }); break;
      case 'door': this.noise({ dur: 0.7, vol: 0.12, f: 300, f2: 500, type: 'bandpass', q: 6 }); this.tone({ f: 55, type: 'sawtooth', dur: 0.7, vol: 0.05, filter: { f: 200 } }); break;
      case 'plate': this.tone({ f: 523, type: 'triangle', dur: 0.15, vol: 0.12 }); this.tone({ f: 784, type: 'triangle', dur: 0.25, vol: 0.12, at: 0.08 }); break;
      case 'plate-off': this.tone({ f: 784, f2: 392, type: 'triangle', dur: 0.2, vol: 0.08 }); break;
      case 'jump': this.noise({ dur: 0.08, vol: 0.05, f: 1500, q: 1 }); break;
      case 'walljump': this.noise({ dur: 0.07, vol: 0.07, f: 2200, q: 2 }); this.tone({ f: 330, f2: 520, type: 'triangle', dur: 0.1, vol: 0.04, rev: 0 }); break;
      case 'mote': { // pentatonic chime that climbs with the combo chain
        const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
        const st = scale[Math.min(scale.length - 1, Math.max(0, (p.n || 1) - 1))];
        const f = 659 * Math.pow(2, st / 12);
        this.tone({ f, type: 'sine', dur: 0.35, vol: 0.07, rev: 0.5 }); this.tone({ f: f * 2, type: 'sine', dur: 0.2, vol: 0.025, rev: 0.5, at: 0.02 });
        break; }
      case 'rewind': this.tone({ f: 900, f2: 180, type: 'sawtooth', dur: 0.45, vol: 0.05, filter: { f: 1800 }, rev: 0.4 }); this.noise({ dur: 0.45, vol: 0.06, f: 3000, f2: 400, q: 2 }); break;
      case 'land': this.noise({ dur: 0.1, vol: Math.min(0.15, (p.speed || 5) / 60), f: 400, type: 'lowpass' }); break;
      case 'step': this.noise({ dur: 0.05, vol: 0.03, f: 700 + Math.random() * 300, q: 2, rev: 0 }); break;
      case 'hurt': this.tone({ f: 300, f2: 120, type: 'sawtooth', dur: 0.25, vol: 0.12, filter: { f: 1200 } }); break;
      case 'drone-die': this.noise({ dur: 0.5, vol: 0.3, f: 2500, f2: 200, q: 1 }); this.tone({ f: 900, f2: 60, type: 'square', dur: 0.5, vol: 0.06, filter: { f: 1500 } }); break;
      case 'checkpoint': this.tone({ f: 392, type: 'sine', dur: 0.6, vol: 0.12, rev: 0.6 }); this.tone({ f: 587, type: 'sine', dur: 0.8, vol: 0.1, rev: 0.6, at: 0.12 }); break;
      case 'ui': this.tone({ f: 880, type: 'sine', dur: 0.06, vol: 0.05, rev: 0 }); break;
      case 'ui-move': this.tone({ f: 660, type: 'sine', dur: 0.04, vol: 0.025, rev: 0 }); break;
      case 'crate-open': this.noise({ dur: 0.4, vol: 0.2, f: 600, q: 3 }); this.tone({ f: 140, f2: 90, type: 'sawtooth', dur: 0.5, vol: 0.05, filter: { f: 500 } }); break;
      case 'core-bind': this.tone({ f: 220, f2: 880, type: 'sine', dur: 1.4, vol: 0.2, rev: 0.7 }); this.tone({ f: 330, f2: 1320, type: 'sine', dur: 1.4, vol: 0.1, rev: 0.7, at: 0.1 }); break;
      case 'drone-wake': [784, 988, 1175].forEach((f, i) => this.tone({ f, type: 'sine', dur: 0.3, vol: 0.08, at: i * 0.12, rev: 0.5 })); break;
      case 'upgrade': [392, 523, 659, 784].forEach((f, i) => this.tone({ f, type: 'triangle', dur: 0.8, vol: 0.09, at: i * 0.09, rev: 0.6 })); break;
      case 'collect': [659, 988].forEach((f, i) => this.tone({ f, type: 'sine', dur: 0.5, vol: 0.1, at: i * 0.1, rev: 0.6 })); break;
      case 'witness': this.tone({ f: 233, type: 'sine', dur: 3, vol: 0.12, attack: 1, rev: 0.9, detune: 20 }); this.tone({ f: 349, type: 'sine', dur: 3, vol: 0.08, attack: 1.2, rev: 0.9, detune: -25 }); break;
      case 'chapter': [262, 392, 523].forEach((f, i) => this.tone({ f, type: 'sine', dur: 2.4, vol: 0.12, at: i * 0.25, rev: 0.8, attack: 0.1 })); break;
    }
  }

  // Dialogue "voice blip" while text reveals
  blip(voice) {
    if (!this.ready || !voice) return;
    const f = voice.base * (1 + (Math.random() - 0.5) * 0.12);
    this.tone({ f, type: voice.wave, dur: 0.06, vol: 0.05, bus: 'dialogue', rev: 0.1, detune: voice.detune || 0, filter: { f: 2400 } });
  }

  // Continuous core beam hum (start/stop)
  beam(on, mode) {
    if (!this.ready) return;
    const c = this.ctx;
    if (on && !this.beamNode) {
      const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
      o.type = 'sawtooth'; o2.type = 'sine';
      o.frequency.value = mode === 'extract' ? 110 : 82; o2.frequency.value = mode === 'extract' ? 220.7 : 164.3;
      fl.type = 'lowpass'; fl.frequency.value = 500; fl.Q.value = 6;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = mode === 'extract' ? 7 : 4; lg.gain.value = 250;
      lfo.connect(lg); lg.connect(fl.frequency);
      g.gain.value = 0.0001; g.gain.setTargetAtTime(0.07, c.currentTime, 0.05);
      o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(this.bus.sfx);
      o.start(); o2.start(); lfo.start();
      this.beamNode = { o, o2, lfo, g };
    } else if (!on && this.beamNode) {
      const b = this.beamNode; this.beamNode = null;
      b.g.gain.setTargetAtTime(0.0001, c.currentTime, 0.04);
      setTimeout(() => { try { b.o.stop(); b.o2.stop(); b.lfo.stop(); } catch {} }, 300);
    }
  }

  // --- music: evolving modal drone + sparse motif, per chapter
  startMusic(cfg) {
    if (!this.ready) return;
    this.stopMusic();
    const c = this.ctx, root = cfg.root || 110, scale = MODES[cfg.mode] || MODES.aeolian;
    const out = c.createGain(); out.gain.value = 0.0001; out.gain.setTargetAtTime(1, c.currentTime, 2);
    out.connect(this.bus.music);
    const rv = c.createGain(); rv.gain.value = 0.5; out.connect(rv); rv.connect(this.reverb);
    const nodes = [];
    // pad: root, fifth, octave with slow filter sweep
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 600; fl.Q.value = 2; fl.connect(out);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = cfg.tempo || 0.07; lg.gain.value = 400; lfo.connect(lg); lg.connect(fl.frequency); lfo.start(); nodes.push(lfo);
    for (const [ratio, type, v] of [[0.5, 'sawtooth', 0.05], [0.75, 'sawtooth', 0.03], [1, 'triangle', 0.05], [1.5, 'sine', 0.03]]) {
      for (const det of [-7, 6]) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = type; o.frequency.value = root * ratio; o.detune.value = det; g.gain.value = v;
        o.connect(g); g.connect(fl); o.start(); nodes.push(o);
      }
    }
    // wind ambience
    const ns = c.createBufferSource(); ns.buffer = this.noiseBuf; ns.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 500; nf.Q.value = 0.6;
    const ng = c.createGain(); ng.gain.value = 0.05;
    const nl = c.createOscillator(), nlg = c.createGain(); nl.frequency.value = 0.05; nlg.gain.value = 300; nl.connect(nlg); nlg.connect(nf.frequency); nl.start(); nodes.push(nl);
    ns.connect(nf); nf.connect(ng); ng.connect(out); ns.start(); nodes.push(ns);
    // sparse motif
    let step = 0;
    const timer = setInterval(() => {
      if (!this.ready || this.ctx.state !== 'running') return;
      step++;
      if (Math.random() < 0.55) {
        const deg = [0, 2, 4, 6, 4, 3, 1][step % 7] + (Math.random() < 0.2 ? 2 : 0);
        const semis = scale[deg % 7] + 12 * Math.floor(deg / 7) + 12;
        const f = root * Math.pow(2, semis / 12);
        this.tone({ f, type: 'sine', dur: 2.8, vol: 0.05, attack: 0.3, bus: 'music', rev: 0.8 });
        if (Math.random() < 0.3) this.tone({ f: f * 1.5, type: 'sine', dur: 2, vol: 0.025, attack: 0.4, bus: 'music', rev: 0.9, at: 0.6 });
      }
      if (Math.random() < 0.08) this.metalCreak();
    }, 2200);
    this.music = { out, nodes, timer };
  }
  metalCreak() {
    const f = 120 + Math.random() * 200;
    this.tone({ f, f2: f * (0.8 + Math.random() * 0.4), type: 'sawtooth', dur: 1.6, vol: 0.015, attack: 0.4, bus: 'music', rev: 0.9, filter: { f: 900 }, q: 12 });
  }
  stopMusic() {
    if (!this.music) return;
    const m = this.music; this.music = null;
    clearInterval(m.timer);
    m.out.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.6);
    setTimeout(() => { for (const n of m.nodes) try { n.stop(); } catch {} m.out.disconnect(); }, 2500);
  }
  duck(on) { if (this.music) this.music.out.gain.setTargetAtTime(on ? 0.45 : 1, this.ctx.currentTime, 0.3); }
}
