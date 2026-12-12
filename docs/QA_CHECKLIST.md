# QA Checklist

Evidence column: **N** = Node test (`tests/physics.test.mjs`, `tests/levels.test.mjs`), **B** = browser QA (`tests/browser.test.mjs`, headless Chrome 13x with SwiftShader WebGL), **—** = not tested yet.

| Area | Result | Evidence |
|---|---|---|
| New Game (slot pick, overwrite confirm, title card, intro) | Pass | B |
| Continue after reload (position, Core, puzzle state) | Pass | B |
| Player movement (keyboard) | Pass | B, N |
| Jumping, pit and gap jumps | Pass | B, N |
| Hold-to-rewind (Z) undoes movement; ends on release | Pass | B |
| Fall off the world → safe ledge, no health loss | Pass | B |
| Light motes collected, counter + combo | Pass | B (screenshots), N (snapshot) |
| Wall slide / wall jump | Implemented; not asserted | — |
| Collision, stacking, pushing crates | Pass | N |
| Gravity extraction (mouse-aimed) | Pass | B, N |
| Gravity transfer | Pass | N (pour, lift, drones, cable) |
| Gravity reversal / wells / anchors | Not built | — |
| Weightless rise + riding | Pass | N |
| Moving platforms (counterweight lift) | Pass | N |
| Puzzle completion: Ch1 ×4, Ch2 ×4, both optional ledges | Pass | N |
| Combat: drone overload, drone jam, crawler crush | Drones pass (N); crush and jam not asserted | N |
| Enemy AI (patrol, dive, ledge turn) | Runs without error; behaviour not asserted | — |
| Bosses | Not built | — |
| Upgrade progression L1 → L2 | Pass | B |
| Narrative choices (Dace, naming) | Choice UI exercised; flags not asserted | B |
| Endings | Not built | — |
| Save/load: autosave at checkpoint, IndexedDB | Pass | B |
| Corrupted save → backup recovery | Pass | B |
| Snapshot/restore puzzle state | Pass | N |
| Pause, settings, resume | Pass | B |
| Mobile touch joystick | Pass | B (CDP touch events, 844×390) |
| Mobile buttons (Take/Give/Jump/Use) | Rendered; not individually driven | — |
| Desktop mouse targeting | Pass | B |
| Gamepad | Not tested (no device) | — |
| Landscape-first framing | Pass | B |
| Portrait: no rotate screen, camera widens | Pass | B (390×844) |
| Fullscreen + orientation lock | Code path wrapped in try/catch; not verifiable headless | — |
| PWA service worker active | Pass | B |
| Offline boot | Pass | B |
| PWA install on device | Not tested | — |
| Browser compatibility beyond Chrome | Not tested | — |
| Console errors during QA run | None | B |
| Performance (60 fps) | Not measured on real hardware (SwiftShader is software) | — |
| Accessibility: text size, reduced motion, captions, remap | Settings apply; not asserted | — |
