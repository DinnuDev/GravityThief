# Physics and Gameplay Rules

This is the contract between level design and code. If code and this file disagree, one of them is a bug.

## 1. Simulation

- 2.5D: all gameplay happens on the X/Y plane (x right, y up, metres). Rendering is 3D (Three.js) for depth, light and parallax only.
- Fixed timestep: **1/60 s**, at most 5 substeps per rendered frame (excess time is dropped so a slow device slows down instead of exploding).
- Bodies are **axis-aligned boxes** (no rotation). This is deliberate: rotation makes stacking and pressure-plate puzzles unpredictable on mobile timesteps.
- Body kinds: `static` (never moves), `dynamic` (forces + collisions), `kinematic` (moved by script: doors, lifts, cabins; carries whatever rests on it).
- Collision: AABB overlap, resolved along the axis of least penetration, split by inverse mass, 4 solver iterations per step. Static/kinematic bodies have infinite mass.
- Friction: Coulomb-ish damping of tangential velocity relative to the supporting surface (`μ` per body, combined as `max`). Restitution combined as `min`, applied only above 2 m/s impact speed.
- Speed limits: |v| ≤ 30 m/s on each axis. Floating bodies use linear damping 1.2/s.
- Bodies with `decor: true` are never simulated.

## 2. Heft (gravitational charge)

- Every dynamic body has **heft** `h` in **stones** (integer). Mass `m` is separate and never changes.
- Gravitational acceleration: `a = G · dir · clamp(h / m, -3, 3)` with `G = 24 m/s²` and `dir = (0,-1)` unless a **gravity field** overrides it.
- `h = 0` → the body floats (drifts, damped). Hit it and it keeps moving.
- `h > m` → the body is "overweighted": it falls faster, presses harder, and breaks fragile things.
- `h < 0` → reversed (falls upward). Requires the Reverse upgrade (Core level 4). Not available in Chapters 1–2.
- **Conservation**: heft is never created or destroyed by the Core. It only moves between bodies and the Core's store. (Level 7 Overload is the one exception, and it costs health.)
- **Weight on a surface** = the sum of positive heft of every body resting on it, directly or through a stack. Pressure plates, scales and cables read this.

## 3. The Gravity Core

| Stat | L1 | L2 | notes |
|---|---|---|---|
| Capacity (stones stored) | 3 | 4 | +1 per later level |
| Range | 9 m | 10 m | line of sight to statics required |
| Extraction limit | bodies with base heft ≤ 3 | ≤ 4 | "too heavy" feedback otherwise |
| Transfer | — | yes | up to the target's `maxHeft` |
| Flow rate | 1 stone / 0.28 s while held | same | |
| Charge | 100, costs 6 per stone, regenerates 35/s after 0.4 s idle | | never blocks for more than ~1 s |

- Extract: hold the extract control on a target. One stone moves per tick. The target pops gently upward when it reaches 0 (recoil).
- Transfer: hold transfer on a target. One stone per tick. A downward recoil impulse is applied to the target.
- A target must be `gravityTarget: true` (crates, slabs, enemies, hung platforms). Terrain is not a target.
- **Impact shock**: a body with `h ≥ 3` landing at ≥ 7 m/s produces a shockwave: radial impulse to dynamic bodies within 3 m, 1 damage to enemies within 2.2 m, camera shake (disabled under Reduced Motion).
- **Crush**: a body with `h ≥ 2` falling at ≥ 4 m/s onto an enemy destroys it.

## 4. Puzzle components

| Component | Rule |
|---|---|
| Pressure plate | Active while weight on it ≥ `threshold`. Shows `current/threshold` as pips. Drives one or more doors. |
| Door | Kinematic; slides open over 0.6 s while any linked plate/trigger is active (or latches if `latch: true`). |
| Hung slab (cable) | Held in place while `h ≤ cableLimit`. When `h > cableLimit` the cable snaps (permanent) and the slab becomes dynamic. |
| Counterweight lift | Two kinematic pans. Offset target = clamp((wA − wB) · 0.9 m, −range, +range). The heavier pan sinks. Pans move at ≤ 2.5 m/s. |
| Gravity field | Rectangle that overrides gravity direction/scale (zero-g zones are fields with scale 0). |
| Checkpoint | Saves on touch (autosave). Respawn point after falling or death. |
| Hazard (kill volume) | Falling below the level or into slag: lose 1 health, respawn at checkpoint. |

## 5. Player

- Box 0.8 × 1.7 m, mass 1, heft 1. Walk 7.2 m/s, run 10 m/s, ground accel 75 m/s² (decel 90), air accel 42 m/s².
- Jump: 10.8 m/s impulse, variable height (release early → cut), coyote time 0.12 s, jump buffer 0.14 s. Apex hang while jump is held near the top; stronger gravity when falling; terminal speed 22 m/s.
- Wall slide (max 2.6 m/s down) when pressing into a wall in the air; wall jump 7.5 m/s out, 10.2 m/s up, 0.16 s steering lock. You can't climb a single wall: the next wall jump must be off a different wall until you land.
- Can push dynamic bodies; push force respects their mass and floor friction. Floating crates are easy to push.
- Can stand on any body, including floating ones (floating bodies sink slightly under her heft because she weighs 1 stone: this is how "stepping stones" behave).
- Health: 5. Damage gives 1 s invulnerability and knockback. Death → respawn at last checkpoint with full health; nothing is lost.
- Falling out of the level costs nothing: Cass is put back on the last static ground she stood on (sampled every 0.25 s, ≥0.6 m from edges).
- Rewind: hold to run physical time backwards (up to 10 s, 1.5× speed). Bodies, puzzle parts, enemies and the Core's stored heft and charge are restored. Dialogue, triggers, motes and checkpoints are not, so scenes never replay and pickups stay collected.

## 6. Enemies (Chapters 1–2)

| Enemy | Base heft | Behaviour | Gravity interactions |
|---|---|---|---|
| Scrap Drone | 1 | Hovers; thrusters cancel up to 2 stones. Patrols; dives at player within 6 m. Contact damage 1. | Give it 3+ stones → falls, breaks on impact. Take its 1 stone → thrusters overpower, it shoots up and jams against the ceiling (stunned 4 s). |
| Crawler | 2 | Walks a ledge; turns at edges/walls. Contact damage 1. | Extract its heft → floats helplessly. Drop anything with h ≥ 2 on it → crushed. |

## 7. Accessibility constraints on puzzles

- Heft is always shown as **pips** (filled/empty) plus a number, never only colour.
- Floating objects get dashed corner brackets in addition to a colour tint.
- Every puzzle has a hint line (Settings → Assist → Puzzle hints) that appears after 45 s without progress.
- Assist mode: double Core charge regeneration, 50% damage.
