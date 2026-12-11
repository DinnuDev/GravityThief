// Minimal event bus shared by gameplay, audio, UI and narrative.
export class Events {
  constructor() { this.map = new Map(); }
  on(name, fn) {
    if (!this.map.has(name)) this.map.set(name, new Set());
    this.map.get(name).add(fn);
    return () => this.map.get(name).delete(fn);
  }
  emit(name, payload) {
    const set = this.map.get(name);
    if (set) for (const fn of [...set]) fn(payload);
    const any = this.map.get('*');
    if (any) for (const fn of [...any]) fn(name, payload);
  }
  clear() { this.map.clear(); }
}
