# 9. Roulette strip component

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. The strip is drawn by the app window and by the OBS page (P4).
2. Rulka's `WorkWindow` rotates by `startRotation`.
   1. Its `View` (frame) turns back, so the frame stays upright.
   2. `CellsContainer` and the arrows turn with it.
   3. Each cell's `View` turns back, so images stay upright.
3. The arrows are children of `WorkWindow`, not of the masked `CellsContainer`.
   1. At 90° and 270° the arrow overhangs the frame.
4. P3.1 put `CellsContainer` into `Screen.svelte` with CSS insets.
5. `state.field` and `config.fieldSize` define the field at runtime.

## Considered options

1. **Strip owns the rotated work frame**
   1. Won.
   2. One component draws `CellsContainer`, cells and arrows.
   3. It builds the local frame from the state and rotates it.
   4. The parent only gives it the `WorkWindow` box.
2. **Screen rotates `WorkWindow`; strip draws cells only**
   1. Lost.
   2. Arrows would need a second component or a second slot.
   3. The OBS page would need to copy Screen's rotation code.
3. **Compute screen positions per rotation in TS**
   1. Lost.
   2. Four cases of math; CSS rotation does it for free.

## Decision

Use option 1.

1. `RouletteStrip.svelte` takes `state`, `offset`, and the animator's `swing` and `covers`.
   1. No timers, no Wails imports.
   2. Types and `imageUrl` come from `lib/model.ts`.
   3. Optional `onCellClick(cell)` for Closed-mode clicks.
   4. The app passes `ToggleCover`; the OBS page omits it.
2. Geometry is in `lib/strip.ts`, pure and tested.
   1. Cell positions reuse `spin.ts` (`cellY`).
3. The local frame is `field + fieldSize`, turned by `rotate(−startRotation)`.
   1. Cell views turn by `+startRotation`, sizes swapped sideways.
4. `CellsContainer` moved from `Screen.svelte` into the strip.
   1. The `--field-*` CSS tokens are gone.
5. Images use CSS `object-fit` on the padded box.
   1. NativeSize uses the entry size after the 1600 px cap.

## Consequences

### Positive

1. The OBS page mounts the same component with the same state.
2. All four rotations match the reference captures.

### Negative and risks

1. Sub-pixel transforms at 90° and 270° may blur pixel art a little.
2. A frame without a state draws no `CellsContainer`.

### Neutral

1. P3.3 adds the arrow swing on top of these boxes (ADR 010).
