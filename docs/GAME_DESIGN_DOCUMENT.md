# GRAVITY THIEF — Game Design Document

Companion documents: `NARRATIVE_BIBLE.md` (story, characters, endings), `PHYSICS_AND_GAMEPLAY_RULES.md` (the mechanical contract), `DEV_CHECKLIST.md` (what exists), `CONTINUITY.md` (what has been written so far).

## 1. Pillars

1. **One mechanic, endless uses.** Everything with heft is a tool: a crate is a step, a counterweight, a projectile, a shield, a key.
2. **Weight is conserved.** You never create gravity; you move it. Every solution is a redistribution, so puzzles are readable and fair.
3. **A personal story inside a cosmic one.** Cass wants to know whether she killed her brother. The universe's fate is the backdrop to that question until the two become the same question.
4. **Respect the player's time and hands.** No grinding, no waiting timers, generous checkpoints, full touch support, landscape-first.

## 2. Core loop

Explore a section → read the heft of things (pips) → form a theory ("if that slab were heavier the cable would snap") → move weight → watch physics play out → the world changes → new space to explore. Combat is the same loop under time pressure.

## 3. Presentation

- **2.5D**: orthographic-feeling perspective camera (narrow FOV 35°) looking at the X/Y gameplay plane. Foreground props at z ≈ +2, gameplay at z = 0, parallax city layers at z = −15 to −120.
- **Art direction — "Industrial Dusk"**: warm sodium-amber light against cold teal shadow. Rust, enamel, concrete, chalk markings. The Core's colour is a pale cyan-white; heft markers use shape (pips, brackets) first and colour second.
- Typography: a condensed display face built from system fonts (`"Bahnschrift", "DIN Alternate", "Roboto Condensed", "Arial Narrow"`) for headings; humanist sans for body. No glowing borders, no gradients-for-decoration.

## 4. Controls

| Action | Keyboard/mouse | Gamepad (standard) | Touch |
|---|---|---|---|
| Move | A/D or ←/→ | Left stick / d-pad | Floating joystick (left zone) |
| Run | Shift (hold) | B / stick push past 85% | Joystick pushed past 85% |
| Jump | Space / W / ↑ | A | Jump button |
| Aim / target | Mouse | Right stick | Tap an object; or auto-target |
| Extract | Left mouse (hold) / Q | RT | Extract button (hold) |
| Transfer | Right mouse (hold) / R | LT | Transfer button (hold) |
| Cycle target | Tab | RB | Cycle button |
| Interact / talk | E | X | Context button (appears when relevant) |
| Pause | Esc / P | Start | Pause icon (top-right) |

All keyboard bindings are remappable (Settings → Controls). Touch button size and opacity are adjustable; left-handed layout mirrors the touch controls.

## 5. Gravity Core progression

| Lv | Name | Unlocks | First used | Example new verb |
|---|---|---|---|---|
| 1 | Basic Extraction | Pull heft from small objects (≤3) | Ch 1 | Float a jammed crate out of a gate |
| 2 | Transfer | Push stored heft into objects | Ch 2 | Overload a cable; sink a counterweight; ground a drone |
| 3 | Anchor | Pin a body in space (2 at once) | Ch 4 | Make a floating log a fixed step in mid-air |
| 4 | Reverse | Negative heft (falls upward) | Ch 5 | Turn an enemy slug back on its turret; ceiling-walk crates |
| 5 | Well | Place a 4 s attractor point | Ch 7 | Gather loose debris into a bridge; pull enemies off ledges |
| 6 | Multi-target | Split a transfer across up to 3 bodies | Ch 9 | Balance three scales simultaneously |
| 7 | Overload | Dump all stored heft at once into a shock (costs 1 health) | Ch 11 | Break Keel shielding; boss staggers |

Capacity grows +1 at levels 2, 3, 5, 7 (3 → 7). Extraction limit grows at 2, 4, 6.

## 6. Puzzle design principles

- Every puzzle states its goal visibly (a door with a plate showing `0/3`, a cabin hanging by a straining cable).
- Every puzzle can be solved with the stones available in that room: the room is a closed heft budget. Level validation tests check that budget (`tests/levels.test.mjs`).
- Introduce → test → twist → combine. A component is shown safely before it is required under pressure.
- No pixel-perfect jumps on the critical path.

### Chapter 1 puzzles (implemented)
1. **Crate stair** — push a crate under a ledge. (movement)
2. **Jammed gate** — a 2-stone crate sits in a gate channel; extract its heft, it floats up out of the channel, walk under. (extraction)
3. **Floating step** — a slab on the ground; extract it and it drifts up against a low ceiling-girder, then serves as a step to an upper walkway. (extraction as platform-making)
4. **The rising cabin** — Foreman Dace's cabin is pinned by a beam; extract heft from the beam's two counter-blocks so it lifts. Then reach the cabin. (multi-step)

### Chapter 2 puzzles (implemented)
1. **Pour** — plate needs 3; three 1-stone crates are on a shelf you cannot reach, but you can extract them from range and pour into the one crate on the plate. (transfer)
2. **Counterweight lift** — two pans; overload the near pan to raise the far one, then ride. (counterweight)
3. **Drone yard** — drones guard a ledge; ground them by transfer, or jam them by extraction. (combat)
4. **Snap** — overload a hung slab past its cable limit; it drops onto a plate and the yard gate opens. (chain reaction)
5. **Kite and ledger (optional)** — hidden ledge reached by floating a crate as a stepping stone.

## 7. Enemy archetypes (campaign)
Scrap Drone (hover), Crawler (ground), Teller Agent (shielded humanoid; shield is a heft field — overload it), Lanternback (neutral fauna), Warden Turret (fires heft slugs), Tether Wasp (zero-g swarm), Ballast Golem (heavy; immune to extraction until anchored).

## 8. Bosses (planned; each introduces a new use of the Core)
1. **The Breaker** (Ch 3) — weight its arm so it can't lift; then lighten it so it drifts out of its rail.
2. **The Rootmother** (Ch 4) — cut anchors so the colony drifts into the sun-gap.
3. **Warden Array** (Ch 5) — reverse slugs.
4. **The Auctioneer** (Ch 7) — balance-floor heft duel.
5. **The Plumb** (Ch 9) — destroy, or level it (non-violent).
6. **Teller Nine** (Ch 10) — duel that ends by choice.
7. **The Collector Engine** (Ch 11) — overload.
8. **The Under's Tide** (Ch 12) — arena gravity rewrites every phase.

## 9. UI/UX specification

- **Main menu**: live 3D background of floating Halvard fragments rising past the camera; logo (wordmark with the "A" of GRAVITY hanging slightly lower than its neighbours); vertical list: Continue (if a save exists), New Game, Chapter Select (if any chapter complete), Upgrade Archive, Settings, Credits.
- **HUD**: top-left health segments and Core gauge (stored stones as pips + a thin charge bar + a text state such as `STORED 2/3`); top-centre objective (one line, fades after 6 s, re-shown on change or on pause); bottom-centre context prompt; target reticle with label (`STEEL CRATE · 2/4 STONES · EXTRACT`).
- **Dialogue**: bottom band, speaker name + monogram, text reveals at reading speed (tap/click to complete, again to advance), choices listed as numbered buttons. Always subtitled.
- **Pause**: Resume, Restart checkpoint, Save game, Settings, Main menu, and the last-save time.
- **Settings tabs**: Audio (master, music, SFX, dialogue), Display (brightness, quality, text size, reduced motion, subtitles, fullscreen), Controls (bindings, camera sensitivity, touch size/opacity, left-handed), Assist (puzzle hints, assist mode).
- Spacing scale 4/8/12/16/24/32/48. Corners 2 px. One accent (Core cyan), one warning (sodium amber), one danger (oxide red); always paired with an icon/shape.

## 10. Landscape-first mobile
- On first user gesture (Start), request fullscreen then `screen.orientation.lock('landscape')`; both wrapped in try/catch. Unsupported (iOS Safari) is normal and silent.
- If the viewport is portrait anyway, the camera widens its vertical framing so the same horizontal slice of the level stays visible, the HUD compresses, and touch controls move to the bottom band. There is no rotate-your-device screen.
- `viewport-fit=cover` + `env(safe-area-inset-*)` padding on every HUD edge. Adaptive pixel ratio drops resolution when frame time > 20 ms for 2 s.

## 11. Audio direction
Fully procedural Web Audio (no licensed assets needed): per-chapter drone pads in different modes, filtered-noise wind, metallic creak synthesis, and a distinct sound per Core action — extract = falling filtered sweep with a "sip" click; transfer = rising sweep with a thud; full store = soft bell; "too heavy" = dull buzz; impact shock = low boom with noise tail. Dialogue uses a soft per-character "voice blip" timbre while text reveals (no voice acting).

## 12. Save system
IndexedDB (`gravity-thief` db): three slots, each with a rolling backup. Records carry `version` and a checksum. Loader migrates old versions, falls back to backup if the checksum fails, and reports "Slot 2 was damaged; restored from backup" if it had to. Autosave at checkpoints; manual save from pause. Settings saved separately. localStorage fallback if IndexedDB is unavailable (private mode).

## 13. Asset list (procedural unless stated)
- Geometry: unit box, rounded crate, girder (box + rivets texture), cable (thin cylinder), player rig (boxes/capsules), Sorrel drone, drone, crawler, door, plates, lift pans, chalk-mark decals.
- Textures (canvas-generated at runtime): crate stencil, concrete, rust plate, hazard stripes, heft pip sprites, chalk glyphs.
- Icons: PWA icons 192/512 + maskable (generated by `tools/make-icons.mjs`).
- Audio: all synthesised.

## 14. Roadmap
See `DEV_CHECKLIST.md` for live status. Order: foundation (done) → Ch 1–2 (done) → Anchor/zero-g + Ch 3 + Breaker boss → Ch 4–5 + Reverse → market/factions Ch 6–7 → Ch 8–9 + Plumb → Ch 10–12 + endings → polish/QA.
