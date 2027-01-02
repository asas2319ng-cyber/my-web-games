# LIVING WORLD — Permanent Engineering & Design Rules

These rules are mandatory for every agent, contributor, and future development phase (Phase 0–14) in the `living-world` repository. Never violate them.

## 1. Strict TypeScript & Code Hygiene
- TypeScript Strict Mode (`strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitReturns: true`) must always pass with **0 errors** (`npx tsc --noEmit`).
- **Never use `any`** unless strictly unavoidable at an untyped external boundary (and even then prefer `unknown` + Zod validation).
- Keep functions small, single-purpose, and intention-revealing following Clean Code principles.
- Use path alias `@/` mapped to `src/`.

## 2. 100% Decoupled Simulation Architecture
- **Strict Separation:** All simulation, world generation, economy, AI, combat math, magic rules, clock, RNG, and event logic (`src/core/`, `src/world/`, `src/sim/`) must have **zero imports** from React, DOM APIs (`window`, `document`), or HTML5 Canvas rendering code.
- Headless simulation must run deterministically inside Node/Vitest without a browser.
- UI (`src/app/`) and Canvas renderer (`src/render/`) subscribe to simulation snapshots/events via Zustand stores or typed adapters—never mutate simulation internals directly from JSX event handlers.

## 3. Deterministic Randomness (`SeededRNG` Only)
- **Never call `Math.random()`** anywhere in simulation, world generation, loot tables, AI decisions, weather, or combat calculations.
- Always use `SeededRNG` (`src/core/random/SeededRNG.ts`) and derive isolated sub-streams via `rng.fork(salt)` so saves and replays remain 100% deterministic.

## 4. No Speed-Up Rule (Fixed 1x Pace)
- **Never add speed-up buttons, multipliers, or keyboard shortcuts** (`2x`, `4x`, `8x`, Fast-Forward, Skip Time) in the game UI or production controls.
- `SimulationClock` supports only two runtime states: `RUNNING` and `PAUSED`.
- Fast headless day advancement (`advanceDayHeadless()`) is permitted **exclusively** inside automated Vitest suites / headless simulation benchmarks and must never be exposed as a player speed-up button.

## 5. 28-Day Season Calendar Rule
- Every season is **always exactly 28 days** (`Day 1` through `Day 28`).
- Season order is fixed: `Spring -> Summer -> Autumn -> Winter` (`112 days / year`).
- Day cycle runs from `06:00` to `02:00`, with late-night warnings at `00:00` and `01:00`, forced pass-out at `02:00`, overnight pass processing (`ON_OVERNIGHT_PASS`), and morning wake at `06:00` (`ON_MORNING_WAKE`).

## 6. Real-Time Action Combat Only
- **Never build turn-based combat** (no turn queues, ATB menus, or pause-and-pick battle screens).
- All combat must be real-time top-down action: live directional melee swings, real-time spellcasting, projectiles, hitboxes, stamina/mana resource flow, and dodge mechanics.

## 7. 3-Ring Chunk Streaming Rule
- **Never load or render the entire world's tiles or sprites into HTML5 Canvas at once.**
- Always stream terrain and entities using the 3-Ring Chunk Streaming model:
  1. Active Visual & Physics Ring (viewport + margin)
  2. Active Simulation Ring (nearby chunks)
  3. Buffer / Preload Ring (outer halo, dehydrating chunks beyond Ring 3)

## 8. Late-Game Calamity Guard
- **Great Calamities must have 0% probability during Years 1–4.**
- Only starting in **Year 5+** may rare Great Calamities roll, and they must always be preceded by observable multi-day/multi-week omens before striking.

## 9. Safe Tab-Hide & Screen-Lock Pause
- Whenever the browser tab is hidden (`visibilitychange` / `document.hidden === true`) or the window loses focus on iPad/mobile lock, the simulation clock **must automatically pause immediately** so the player never passes out or loses progress while away.

## 10. Pre-Commit Verification Gate
Before committing any phase or feature:
1. `npx tsc --noEmit` passes with 0 errors.
2. `npm test` (Vitest) passes 100%.
3. `npm run build` succeeds cleanly.
4. Browser verification confirms 0 console errors, Canvas and UI render visibly (no black screen), and no speed-up controls exist.
5. `DEVELOPMENT_STATUS.md` is updated to reflect real repository state.
