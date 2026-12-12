# GRAVITY THIEF

An original 2.5D physics adventure for desktop and mobile browsers, installable as a PWA.
The universe is losing its gravity, and someone is collecting it. You play Cass Orrin, a salvage
engineer whose stolen wrist device, the **Gravity Core**, can take the weight (*heft*) out of things and
give it to something else.

> **Build status (0.3):** Chapters 1 and 2 are complete and playable end to end, now with hold-to-rewind,
> forgiving safe-ground respawns, wall jumps, collectible light motes with combo chains and chapter ranks,
> smooth rounded character models, a richer backdrop and bloom. Chapters 3–12, the bosses
> and the five endings are fully designed in `docs/` but **not built yet**. See `docs/DEV_CHECKLIST.md`
> for exactly what works and what is outstanding.

## Run locally

No build step. Any static file server works (ES modules need `http://`, not `file://`).

```bash
cd gravity-thief
python3 -m http.server 8080        # or: npx serve .
# open http://localhost:8080
```

## Deploy

Upload the folder as-is to any static host (Netlify, GitHub Pages, Cloudflare Pages, S3, nginx).
It must be served over **HTTPS** for the service worker, install prompt and orientation lock to work.
All paths are relative, so it can live in a sub-folder.

After changing any file, regenerate the offline cache list so returning players get the update:

```bash
node tools/gen-precache.mjs     # rewrites the PRECACHE list + version in service-worker.js
node tools/make-icons.mjs       # only if you change the icon art
```

## Controls

| Action | Keyboard / mouse | Gamepad | Touch |
|---|---|---|---|
| Move / run | A D or ← → / hold Shift | Left stick / B | Drag on left side (push far to run) |
| Jump (hold for height; jump off walls) | Space, W, ↑ | A | Jump |
| **Rewind time (hold)** | Z or Backspace | LB | ⟲ rewind button |
| Aim | Mouse pointer | Right stick | Tap an object (or auto-target) |
| Take heft (extract) | Hold left mouse or Q | Hold RT | Hold **Take** |
| Give heft (transfer) | Hold right mouse or R | Hold LT | Hold **Give** |
| Next target | Tab | RB | ◎ button |
| Interact / talk | E | X | **Use** (appears when relevant) |
| Pause | Esc or P | Start | ‖ (top right) |

Keyboard bindings are remappable in Settings → Controls. Touch button size, opacity and a left-handed layout are there too.

## How the gravity works (short version)

- Everything has **heft**, counted in stones and shown as pips above it. Filled squares = heft it has; dashed squares = heft it's missing; diamonds = more than it started with.
- Taking all of something's heft makes it **weightless**. In Halvard, the Lightening lifts weightless things, strong enough to carry one person.
- Heft is **conserved**. The Core only moves it. Full rules: `docs/PHYSICS_AND_GAMEPLAY_RULES.md`.

## Project layout

```
index.html            app shell (HUD, menus, dialogue DOM)
manifest.json         PWA manifest (landscape, fullscreen)
service-worker.js     versioned offline cache
src/
  core/               game controller (state machine, loop, targeting, saving), event bus
  physics/            fixed-step AABB physics with per-body heft (pure JS, unit-tested)
  gravity/            the Gravity Core (extract / transfer / charge)
  world/              entities (plates, doors, cables, lifts, stakes…) and level runtime
  enemies/            Scrap Drone, Crawler
  player/             Cass's movement controller
  chapters/           chapter level data + scripts (ch1, ch2) and the campaign index
  narrative/          dialogue runner and narrative flags
  rendering/          three.js renderer, camera framing, models, procedural textures, environment
  controls/           keyboard/mouse/gamepad input, touch controls
  ui/                 HUD, dialogue UI, menus, settings
  audio/              procedural Web Audio (music, ambience, every Core action)
  save/               IndexedDB save slots with backup, checksum, migration
  settings/           defaults + normalisation
data/                 dialogue scripts, characters, upgrades, achievements
styles/               base, ui, game, mobile, accessibility CSS
vendor/               three.js r187 (MIT) — vendored so the game works offline
docs/                 design docs, narrative bible, rules, checklists
tests/                physics + level playthrough (Node) and real-browser QA (Chrome)
tools/                icon generator, precache generator
```

## Tests

```bash
node tests/physics.test.mjs     # physics engine unit tests
node tests/levels.test.mjs      # scripted headless playthrough of Chapters 1–2 (every puzzle)
# browser QA (needs Chrome + `npm i puppeteer-core`, and the game served on :8123):
python3 -m http.server 8123 &
node tests/browser.test.mjs     # menu, new game, input, Core, saves, reload, touch, portrait, offline
```

## Browser compatibility

| Browser | Status |
|---|---|
| Chrome / Edge (desktop, Android) | Tested in headless Chrome (WebGL via SwiftShader). Fullscreen + landscape lock work on Android when launched from a tap. |
| Firefox (desktop) | Expected to work (standard WebGL2, IndexedDB, Web Audio). Not yet tested on real hardware. |
| Safari (macOS, iOS) | Expected to work. iOS does not allow orientation lock or element fullscreen: the game stays playable by widening the camera in portrait and keeping all controls on screen. Not yet tested on real hardware. |

Requirements: WebGL (1 or 2), ES modules, IndexedDB (falls back to localStorage, then memory).

## Licence and credits

All game code, story, characters, procedural art and audio are original to this project.
three.js is © three.js authors, MIT licence (`vendor/THREE-LICENSE`).
