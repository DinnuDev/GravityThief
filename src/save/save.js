// IndexedDB save system: 3 slots, each with a rolling backup, versioned records,
// checksum validation, migration, and a localStorage fallback when IndexedDB is unavailable.

export const SAVE_VERSION = 2;
const DB_NAME = 'gravity-thief';
const STORE = 'kv';

// FNV-1a over the JSON payload — detects truncation and corruption.
export function checksum(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}

// Migrations: index = from-version. Each returns data at version+1.
const MIGRATIONS = {
  1: (d) => ({ ...d, collectibles: d.collectibles || {}, stats: d.stats || { enemies: 0, deaths: 0, playTime: d.playTime || 0 } }),
};

export function migrate(data, fromVersion) {
  let v = fromVersion, d = data;
  while (v < SAVE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error('No migration from v' + v);
    d = m(d); v++;
  }
  return d;
}

export function wrap(data) {
  const json = JSON.stringify(data);
  return { version: SAVE_VERSION, savedAt: Date.now(), sum: checksum(json), json };
}

export function unwrap(rec) {
  if (!rec || typeof rec.json !== 'string') throw new Error('missing');
  if (checksum(rec.json) !== rec.sum) throw new Error('checksum');
  const data = JSON.parse(rec.json);
  return rec.version < SAVE_VERSION ? migrate(data, rec.version) : data;
}

class MemoryKV { constructor() { this.m = new Map(); } async get(k) { return this.m.get(k); } async set(k, v) { this.m.set(k, v); } async del(k) { this.m.delete(k); } }

class LocalKV {
  async get(k) { const s = localStorage.getItem('gt:' + k); return s ? JSON.parse(s) : undefined; }
  async set(k, v) { localStorage.setItem('gt:' + k, JSON.stringify(v)); }
  async del(k) { localStorage.removeItem('gt:' + k); }
}

class IdbKV {
  constructor(db) { this.db = db; }
  static open() {
    return new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => res(new IdbKV(req.result));
      req.onerror = () => rej(req.error);
      req.onblocked = () => rej(new Error('blocked'));
    });
  }
  tx(mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(STORE, mode);
      const r = fn(t.objectStore(STORE));
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  get(k) { return this.tx('readonly', (s) => s.get(k)); }
  set(k, v) { return this.tx('readwrite', (s) => s.put(v, k)); }
  del(k) { return this.tx('readwrite', (s) => s.delete(k)); }
}

export class SaveSystem {
  constructor() { this.kv = null; this.backend = 'none'; }

  async init() {
    try {
      if (typeof indexedDB === 'undefined') throw new Error('no idb');
      this.kv = await IdbKV.open(); this.backend = 'indexeddb';
    } catch {
      try { localStorage.setItem('gt:probe', '1'); localStorage.removeItem('gt:probe'); this.kv = new LocalKV(); this.backend = 'localstorage'; }
      catch { this.kv = new MemoryKV(); this.backend = 'memory'; }
    }
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch {}
    return this.backend;
  }

  // Writes slot, moving the previous good record to the backup key first.
  async save(slot, data) {
    const key = 'slot' + slot;
    const prev = await this.kv.get(key);
    if (prev) { try { unwrap(prev); await this.kv.set(key + ':bak', prev); } catch { /* don't back up a damaged record */ } }
    const rec = wrap(data);
    await this.kv.set(key, rec);
    // verify the write round-trips
    const check = await this.kv.get(key);
    unwrap(check);
    return rec.savedAt;
  }

  // Returns { data, savedAt, recovered } or null. Throws only if both record and backup are damaged.
  async load(slot) {
    const key = 'slot' + slot;
    const rec = await this.kv.get(key);
    if (!rec) return null;
    try { return { data: unwrap(rec), savedAt: rec.savedAt, recovered: false }; }
    catch (e) {
      const bak = await this.kv.get(key + ':bak');
      if (bak) {
        try { const data = unwrap(bak); await this.kv.set(key, bak); return { data, savedAt: bak.savedAt, recovered: true }; } catch {}
      }
      const err = new Error('Save slot ' + slot + ' is damaged and has no usable backup.');
      err.corrupt = true; throw err;
    }
  }

  async summary(slot) {
    try {
      const r = await this.load(slot);
      if (!r) return { slot, empty: true };
      const d = r.data;
      return { slot, empty: false, chapter: d.chapter, chapterTitle: d.chapterTitle, savedAt: r.savedAt, playTime: d.stats?.playTime || 0, recovered: r.recovered };
    } catch (e) { return { slot, corrupt: true }; }
  }

  async remove(slot) { await this.kv.del('slot' + slot); await this.kv.del('slot' + slot + ':bak'); }

  async getMeta(key) { try { return await this.kv.get('meta:' + key); } catch { return undefined; } }
  async setMeta(key, v) { try { await this.kv.set('meta:' + key, v); } catch {} }
}
