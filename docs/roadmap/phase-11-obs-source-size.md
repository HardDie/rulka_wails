# P11. OBS source size

Goal: the OBS page fills 16:9 and 4:3 sources.

Owner decisions (2026-12-29):

1. The page follows the source size; no query variable (ADR 025).
2. A "Size" card on the OBS page shows the numbers for OBS.
3. Sideways, the cells reach both ends of a 16:9 source.

| ID | Sub-step | Status |
|----|----------|--------|
| P11.1 | Fill the source, Size card, side cells | Done |

## P11.1. Fill the source, Size card, side cells

1. Goal: no bars at 16:9; the app's centre cell and winner stay.
2. Inputs: ADR 006, 015, 017, `lib/overlay.ts`, `internal/roulette`.
3. Outputs:
   1. `pageWidth` and `widen`; `WorkWindow` takes `width`.
   2. `SideMargin` cells at both ends of a sideways strip.
   3. Card "Size"; the preview takes its shape.
   4. ADR 025; UC-19, 20, 21; wiki; README.
4. Tests:
   1. Go: margin covered, images kept, delete, clear.
   2. Vitest: width, widening, presets, the card.
   3. Playwright: 16:9, 4:3, sideways spin, preview shapes.
5. Done when: a 16:9 source has no bars at any rotation.
