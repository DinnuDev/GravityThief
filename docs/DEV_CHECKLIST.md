# Development Checklist

Legend: ✅ done and tested · 🟡 done, partially tested · ⬜ not started. "Tested" means covered by `tests/` or verified in the browser QA run; see `QA_CHECKLIST.md` for evidence.

_Last checkpoint: build 0.2 (2026-12-11)._

## Phase 1 — Design ✅
- ✅ Game design document (`GAME_DESIGN_DOCUMENT.md`) — pillars, controls, upgrade progression, puzzle principles, UI/UX spec, asset list, roadmap
- ✅ Narrative bible (`NARRATIVE_BIBLE.md`) — universe, history, timeline, factions, 9 characters, 12-chapter breakdown, flags, 5 endings
- ✅ Physics and gameplay rules (`PHYSICS_AND_GAMEPLAY_RULES.md`)
- ✅ Continuity doc (`CONTINUITY.md`)

## Phase 2 — Playable foundation ✅
- ✅ Project bootstrap: vanilla ES modules, vendored three.js r187, no build step
- ✅ Rendering: 2.5D perspective scene, procedural textures and models, parallax city, rising fragments, dust, shadows (quality tiers)
- ✅ Physics: fixed 60 Hz step, AABB rigid bodies, heft-based gravity, friction scaled by load, kinematic carry, stacking, weight-through-stacks, raycasts, gravity fields (class exists; no zero-g level uses it yet)
- ✅ Player: walk/run, variable jump, coyote time, jump buffer, pushing, riding floating objects, damage, respawn
- ✅ Camera: follow with look-ahead, bounds clamp, shake (off under reduced motion), landscape-first framing, portrait widening
- ✅ Gravity Core: extract, transfer, capacity, extraction limit, charge + regen, recoil, refusals with reasons
- ✅ Main menu with live 3D background; landscape-first layout

## Phase 3 — Core systems
- ✅ Puzzle framework: pressure plates, latching doors, hung slabs with cable limits, counterweight lifts, ballast stakes, triggers, checkpoints
- ✅ Impact shock and crush rules
- ✅ Enemies: Scrap Drone (hover, dive, overweight crash, weightless jam), Crawler (patrol, ledge turn, crush, float)
- ✅ Dialogue runner with choices, flags, per-speaker voice blips; queued conversations
- ✅ Narrative flags saved per slot
- ✅ Objectives + delayed puzzle hints (Assist setting)
- ✅ Save/load: IndexedDB, 3 slots, rolling backup, checksum, migration v1→v2, corrupt recovery, localStorage/memory fallback
- ✅ Touch controls: floating joystick, Take/Give/Jump/Cycle/Use buttons, tap-to-target, size/opacity/left-handed
- ✅ Settings: audio ×4, brightness, quality, text size, reduced motion, captions, shake, camera speed, key remapping, touch options, hints, assist, auto-target
- 🟡 Gamepad: standard mapping implemented (move, jump, run, triggers, right-stick aim, RB cycle, Start, d-pad in dialogue). Not tested with a physical pad.
- 🟡 Inventory/equipment: collectibles (echoes, kite) and Core level tracked; no inventory screen yet
- ✅ Achievements (7) stored in a cross-slot profile
- ⬜ Anchor (L3), Reverse (L4), Well (L5), Multi (L6), Overload (L7) abilities — specified, not implemented

## Phase 4 — Campaign
- ✅ Chapter 1 — The Falling City (4 puzzles, optional kite + echo, Witness scene, Dace rescue with 3-way choice)
- ✅ Chapter 2 — The First Theft (pour, counterweight lift, drone yard, cable snap; optional tether memory + echo; Sorrel naming choice; Pim scene if kite found)
- ⬜ Chapters 3–12 — designed in the narrative bible, not built

## Phase 5 — Bosses and endings ⬜
- ⬜ 8 bosses designed (GDD §8), none built
- ⬜ 5 endings designed (bible §7), none built
- ⬜ New Game Plus

## Phase 6 — Polish
- ✅ Procedural audio: chapter music, wind, creaks, distinct extract/transfer/full/refuse/ground/impact/shock/snap/door/plate sounds, core beam hum
- ✅ Adaptive resolution + visibility pause
- 🟡 Animation is procedural and simple (limb swing); no authored animation

## Phase 7 — QA and delivery
- ✅ Node tests: physics (7), level playthrough (27 steps)
- ✅ Browser QA: 14 checks in headless Chrome
- ✅ PWA: manifest, icons, versioned service worker, offline boot verified
- ⬜ Real-device testing (iOS Safari, Android Chrome, Firefox) — not done
- ⬜ PWA install prompt verified on a device — not done

## Next exact implementation step
1. Implement **Anchor (L3)** in `src/gravity/core.js` (`body.anchored` already exists in physics) plus a zero-gravity `GravityField` level test.
2. Build **Chapter 3 — The Salvage Station** (`src/chapters/ch3.js`, `data/dialogue/ch3.js`, env `orison` in `rendering/environment.js`) using `lift: 0` and zero-g fields; add it to `chapters/index.js` (`built: true`) and `tests/levels.test.mjs`.
3. Boss framework (`src/bosses/`) and **The Breaker** encounter.
