// Player settings with defaults, persisted by the save module.
import { DEFAULT_BINDINGS } from '../controls/input.js';

export const DEFAULT_SETTINGS = {
  master: 0.8, music: 0.6, sfx: 0.8, dialogue: 0.7,
  brightness: 1, quality: 'auto', textSize: 1, reducedMotion: false, subtitles: true, screenShake: true,
  cameraSensitivity: 1,
  bindings: DEFAULT_BINDINGS,
  touchSize: 1, touchOpacity: 0.75, leftHanded: false, haptics: true,
  hints: true, assist: false, autoTarget: true,
};

export function normalizeSettings(s) {
  const out = structuredClone(DEFAULT_SETTINGS);
  if (s && typeof s === 'object') {
    for (const k of Object.keys(out)) if (k in s && typeof s[k] === typeof out[k]) out[k] = s[k];
    if (s.bindings) for (const a of Object.keys(DEFAULT_BINDINGS)) if (Array.isArray(s.bindings[a]) && s.bindings[a].length) out.bindings[a] = s.bindings[a].slice(0, 3);
  }
  if (typeof matchMedia !== 'undefined' && !s && matchMedia('(prefers-reduced-motion: reduce)').matches) out.reducedMotion = true;
  return out;
}
