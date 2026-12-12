// Real-browser QA pass (headless Chrome via puppeteer-core).
// Usage: python3 -m http.server 8123  (in project root), then
//        CHROME=/usr/bin/google-chrome node tests/browser.test.mjs
// Needs: npm i puppeteer-core (dev only). Screenshots go to ./qa-shots/.
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const URL = process.env.URL || 'http://localhost:8123/';
const SHOTS = process.env.SHOTS || './qa-shots';
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const ok = (name) => { passed++; console.log('ok -', name); };

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
async function open(viewport) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__game && window.__game.state === 'menu', { timeout: 30000 });
  return page;
}
const G = (page, fn, ...a) => page.evaluate(fn, ...a);
async function clickText(page, text) {
  let ok = false;
  for (let i = 0; i < 25 && !ok; i++) {
    ok = await page.evaluate((t) => {
      const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && x.textContent.trim().startsWith(t));
      if (b) { b.click(); return true; } return false;
    }, text);
    if (!ok) await sleep(200);
  }
  assert.ok(ok, 'button ' + text);
}
async function drainDialogue(page, maxMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const active = await G(page, () => window.__game.dialogue && window.__game.dialogue.active);
    if (!active) { await sleep(300); if (!(await G(page, () => window.__game.dialogue.active))) return; }
    await page.keyboard.press('Enter');
    await sleep(120);
  }
  throw new Error('dialogue did not finish');
}

try {
  // ------------------------------------------------ desktop
  const page = await open({ width: 1280, height: 720 });
  await page.screenshot({ path: `${SHOTS}/01-menu.png` });
  ok('main menu renders');

  await clickText(page, 'New Game');
  await sleep(300);
  await clickText(page, 'Slot 1');
  await sleep(200);
  if (await G(page, () => document.getElementById('confirm').classList.contains('show'))) { await page.click('#confirmYes'); }
  await page.waitForFunction(() => window.__game.state === 'play', { timeout: 20000 });
  await sleep(1500);
  await page.screenshot({ path: `${SHOTS}/02-title-card.png` });
  await sleep(2600);
  await page.waitForFunction(() => window.__game.dialogue.active, { timeout: 10000 });
  await page.screenshot({ path: `${SHOTS}/03-dialogue.png` });
  ok('new game starts chapter 1 with title card and intro dialogue');
  await drainDialogue(page);

  // movement with real key events
  const x0 = await G(page, () => window.__game.level.player.body.x);
  await page.keyboard.down('KeyD'); await sleep(1200); await page.keyboard.up('KeyD');
  const x1 = await G(page, () => window.__game.level.player.body.x);
  assert.ok(x1 > x0 + 3, `player moved right (${x0.toFixed(1)} → ${x1.toFixed(1)})`);
  await page.keyboard.down('Space'); await sleep(80);
  const yJ = await G(page, () => window.__game.level.player.body.vy);
  await page.keyboard.up('Space');
  assert.ok(yJ > 3, 'jump impulse ' + yJ.toFixed(2));
  await sleep(1200);
  await page.screenshot({ path: `${SHOTS}/04-gameplay.png` });
  ok('keyboard movement and jumping work');

  // rewind: walk right, then hold Z and expect to be carried back
  const rx0 = await G(page, () => window.__game.level.player.body.x);
  await page.keyboard.down('KeyD'); await sleep(1000); await page.keyboard.up('KeyD'); await sleep(200);
  const rx1 = await G(page, () => window.__game.level.player.body.x);
  await page.keyboard.down('KeyZ'); await sleep(700);
  const rwActive = await G(page, () => window.__game.rewind.active && document.body.classList.contains('rewinding'));
  await page.screenshot({ path: `${SHOTS}/04b-rewind.png` });
  await sleep(500); await page.keyboard.up('KeyZ'); await sleep(200);
  const rx2 = await G(page, () => window.__game.level.player.body.x);
  assert.ok(rwActive, 'rewind state active while Z held');
  assert.ok(rx1 > rx0 + 2 && rx2 < rx1 - 1.5, `rewind carried player back (${rx0.toFixed(1)} → ${rx1.toFixed(1)} → ${rx2.toFixed(1)})`);
  assert.ok(!(await G(page, () => window.__game.rewind.active)), 'rewind ends on release');
  ok('hold-to-rewind undoes recent movement');

  // falling off the world returns the player to safe ground with no health loss
  const hp0 = await G(page, () => window.__game.level.player.health);
  await G(page, () => { const g = window.__game; g.level.player.body.y = g.chapter.bounds.minY - 5; });
  await sleep(400);
  const after = await G(page, () => { const g = window.__game, p = g.level.player; return { y: p.body.y, hp: p.health, min: g.chapter.bounds.minY }; });
  assert.ok(after.y > after.min + 1 && after.hp === hp0, `safe-ground respawn (y ${after.y.toFixed(1)}, hp ${after.hp}/${hp0})`);
  ok('falls return to the last safe ledge without damage');

  // Get to the Core crate (teleport for test speed), interact with E, take the Core
  await G(page, () => { const p = window.__game.level.player.body; p.x = 37.2; p.y = 3.9; p.vx = p.vy = 0; window.__game.renderer.snap(p.x, p.y); });
  await sleep(600);
  const near = await G(page, () => window.__game.nearInteract && window.__game.nearInteract.id);
  assert.equal(near, 'coreCrate');
  await page.screenshot({ path: `${SHOTS}/05-interact-prompt.png` });
  await page.keyboard.press('KeyE');
  await sleep(500);
  await drainDialogue(page);
  assert.equal(await G(page, () => window.__game.core.level), 1);
  ok('interacting with the scrap crate grants the Gravity Core');

  // Aim at the practice crate with the mouse and hold the left button
  await G(page, () => { const p = window.__game.level.player.body; p.x = 43.5; p.y = 3.9; p.vx = p.vy = 0; window.__game.level.player.facing = 1; });
  await sleep(900);
  const scr = await G(page, () => { const b = window.__game.level.get('practice').body; return window.__game.renderer.worldToScreen(b.x, b.y); });
  await page.mouse.move(scr.x, scr.y);
  await sleep(300);
  const tgt = await G(page, () => window.__game.target && window.__game.target.owner && window.__game.target.owner.id);
  assert.equal(tgt, 'practice', 'mouse targets the practice crate');
  await page.screenshot({ path: `${SHOTS}/06-reticle.png` });
  await page.mouse.down();
  await sleep(700);
  await page.screenshot({ path: `${SHOTS}/07-extracting.png` });
  await page.mouse.up();
  const heft = await G(page, () => window.__game.level.get('practice').body.heft);
  const stored = await G(page, () => window.__game.core.stored);
  assert.equal(heft, 0); assert.equal(stored, 1);
  await sleep(1500);
  const risen = await G(page, () => window.__game.level.get('practice').body.y);
  assert.ok(risen > 4.5, 'weightless crate rose to ' + risen.toFixed(2));
  await page.screenshot({ path: `${SHOTS}/08-weightless.png` });
  ok('mouse-aimed extraction empties the crate and it rises');

  // Checkpoint autosave
  await G(page, () => { const p = window.__game.level.player.body; p.x = 61.5; p.y = 3.9; p.vx = 0; });
  await sleep(800);
  const saved = await G(page, async () => { const r = await window.__game.save.load(1); return r && r.data.snapshot.checkpoint.id; });
  assert.equal(saved, 'cp_gate');
  ok('checkpoint autosaves to IndexedDB');

  // Pause menu
  await page.keyboard.press('Escape');
  await sleep(300);
  assert.equal(await G(page, () => window.__game.state), 'pause');
  await page.screenshot({ path: `${SHOTS}/09-pause.png` });
  await clickText(page, 'Settings');
  await sleep(200);
  await page.screenshot({ path: `${SHOTS}/10-settings.png` });
  await page.click('[data-pback]');
  await clickText(page, 'Resume');
  await sleep(200);
  assert.equal(await G(page, () => window.__game.state), 'play');
  ok('pause, settings and resume');

  // Reload: Continue must resume from the checkpoint
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'menu', { timeout: 30000 });
  await clickText(page, 'Continue');
  await page.waitForFunction(() => window.__game.state === 'play', { timeout: 20000 });
  await sleep(600);
  const pos = await G(page, () => ({ x: window.__game.level.player.body.x, core: window.__game.core.level, practice: window.__game.level.get('practice').body.heft }));
  assert.ok(Math.abs(pos.x - 61.5) < 1, 'resumed at checkpoint x=' + pos.x);
  assert.equal(pos.core, 1); assert.equal(pos.practice, 0);
  ok('Continue resumes after reload with Core and puzzle state intact');

  // Corrupt-save recovery: damage slot 1, load must fall back to backup
  const rec = await G(page, async () => {
    const s = window.__game.save; const kv = s.kv;
    const rec = await kv.get('slot1'); rec.json = rec.json.slice(0, -20); await kv.set('slot1', rec);
    const r = await s.load(1); return r && r.recovered;
  });
  assert.equal(rec, true);
  ok('corrupted save recovers from backup');

  // Jump to chapter 2 via the script facade and test transfer on the plate
  await G(page, () => { window.__game.startChapter('ch2', { replay: true }); });
  await page.waitForFunction(() => window.__game.state === 'play' && window.__game.chapter.id === 'ch2', { timeout: 20000 });
  await sleep(4000);
  await drainDialogue(page, 60000);
  await sleep(600);
  await drainDialogue(page, 20000);
  assert.equal(await G(page, () => window.__game.core.level), 2);
  await page.screenshot({ path: `${SHOTS}/11-ch2.png` });
  ok('chapter 2 loads; naming choice and Transfer upgrade granted');

  // ------------------------------------------------ mobile landscape with touch
  const m = await open({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2, isLandscape: true });
  await m.screenshot({ path: `${SHOTS}/12-mobile-menu.png` });
  await m.evaluate(() => { window.__game.newGame(3); });
  await m.waitForFunction(() => window.__game.state === 'play', { timeout: 20000 });
  await sleep(4000);
  await drainDialogue(m);
  const touchVisible = await m.evaluate(() => !document.getElementById('touch').classList.contains('hidden'));
  assert.ok(touchVisible, 'touch controls visible');
  // drive the joystick with a real touch
  const bx = await m.evaluate(() => window.__game.level.player.body.x);
  const cdp = await m.target().createCDPSession();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 300, id: 1 }] });
  for (let i = 0; i < 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120 + i * 12, y: 300, id: 1 }] }); await sleep(30); }
  await sleep(900);
  await m.screenshot({ path: `${SHOTS}/13-mobile-play.png` });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const ax = await m.evaluate(() => window.__game.level.player.body.x);
  assert.ok(ax > bx + 1, `touch joystick moved player (${bx.toFixed(1)} → ${ax.toFixed(1)})`);
  ok('mobile landscape: touch joystick drives the player');

  // ------------------------------------------------ portrait fallback (no rotate screen)
  await m.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await sleep(800);
  await m.screenshot({ path: `${SHOTS}/14-portrait.png` });
  const portrait = await m.evaluate(() => ({ portrait: window.__game.renderer.portrait, rotateMsg: /rotate/i.test(document.body.innerText) }));
  assert.ok(portrait.portrait && !portrait.rotateMsg, 'portrait adapts without a rotate prompt');
  ok('portrait viewport stays playable, no rotate-device screen');

  // ------------------------------------------------ offline (service worker)
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  assert.ok(sw, 'service worker active');
  await sleep(1500);
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'menu', { timeout: 30000 });
  await page.screenshot({ path: `${SHOTS}/15-offline-menu.png` });
  await page.setOfflineMode(false);
  ok('game boots offline from the service worker cache');

  const real = errors.filter((e) => !/favicon|ERR_INTERNET_DISCONNECTED|net::/.test(e));
  if (real.length) { console.log('Console errors:\n' + real.join('\n')); }
  assert.equal(real.length, 0, 'no runtime errors');
  ok('no runtime errors in console');
} finally {
  await browser.close();
}
console.log(`${passed} browser checks passed`);
