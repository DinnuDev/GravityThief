// Entry point: boots systems, registers the service worker, starts the game.
import { Renderer } from './rendering/renderer.js';
import { Input } from './controls/input.js';
import { TouchControls } from './controls/touch.js';
import { AudioEngine } from './audio/audio.js';
import { SaveSystem } from './save/save.js';
import { Hud, DialogueUI } from './ui/hud.js';
import { Menus } from './ui/menus.js';
import { Game } from './core/game.js';
import { normalizeSettings } from './settings/settings.js';

const setLoad = (p, t) => {
  document.getElementById('loadBar').style.transform = `scaleX(${p})`;
  if (t) document.getElementById('loadText').textContent = t;
};

function webglAvailable() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

async function main() {
  setLoad(0.2, 'Checking your browser');
  if (!webglAvailable()) {
    setLoad(1, 'Gravity Thief needs WebGL, which this browser has turned off or does not support.');
    return;
  }
  const canvas = document.getElementById('game');
  const save = new SaveSystem();
  await save.init();
  setLoad(0.4, 'Reading settings');
  const settings = normalizeSettings(await save.getMeta('settings'));
  setLoad(0.6, 'Starting renderer');
  const renderer = new Renderer(canvas);
  renderer._q = settings.quality; renderer.setQuality(settings.quality);
  const input = new Input(canvas);
  const touch = new TouchControls(document.getElementById('touch'));
  input.touch = touch;
  const audio = new AudioEngine();
  const hud = new Hud();
  const dlgUI = new DialogueUI(() => settings);
  const menus = new Menus({ audio });
  const game = new Game({ renderer, input, touch, audio, save, hud, dlgUI, menus, settings });
  game.applySettings();
  window.__game = game; // exposed for automated QA scripts (tests/browser.test.mjs)

  // Audio must be unlocked by a user gesture.
  const unlock = () => { audio.unlock(); game.applySettings(); };
  window.addEventListener('pointerdown', unlock, { once: false, capture: true });
  window.addEventListener('keydown', unlock, { once: false, capture: true });

  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => renderer.resize(), 200));
  if (screen.orientation) screen.orientation.addEventListener?.('change', () => renderer.resize());
  document.addEventListener('visibilitychange', () => game.onHidden(document.hidden));
  document.getElementById('pauseBtn').addEventListener('click', () => game.pause());
  // Dialogue advance via Enter / number keys for choices
  window.addEventListener('keydown', (e) => {
    if (!dlgUI.active) return;
    if (/^Digit[1-9]$/.test(e.code)) { dlgUI.pick(parseInt(e.code.slice(5), 10) - 1); e.preventDefault(); }
    else if (e.code === 'Enter') { dlgUI.advance(); e.preventDefault(); }
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') dlgUI.moveChoice(1);
    else if (e.code === 'ArrowUp' && dlgUI.choiceResolve) dlgUI.moveChoice(-1);
  });
  // Gamepad dialogue navigation (d-pad) handled by polling
  setInterval(() => {
    if (!dlgUI.active || !navigator.getGamepads) return;
    for (const gp of navigator.getGamepads()) {
      if (!gp) continue;
      const down = gp.buttons[13]?.pressed, up = gp.buttons[12]?.pressed;
      if (down && !main._d) dlgUI.moveChoice(1); if (up && !main._u) dlgUI.moveChoice(-1);
      main._d = down; main._u = up;
    }
  }, 50);
  setLoad(0.9, 'Building the city');
  await game.boot();
  setLoad(1);
  document.getElementById('loading').classList.remove('show');
  registerSW(hud);
}

function registerSW(hud) {
  try { if (!('serviceWorker' in navigator) || location.protocol === 'file:') return; } catch { return; } // sandboxed frames throw here
  navigator.serviceWorker.register('service-worker.js').then((reg) => {
    const ask = (w) => {
      hud.toast('An update is ready. It will apply next time you open the game.', 'upgrade');
      w.postMessage({ type: 'SKIP_WAITING' });
    };
    if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); });
    });
  }).catch(() => {});
}

main().catch((e) => {
  console.error(e);
  setLoad(1, 'Something went wrong while starting: ' + e.message);
});
