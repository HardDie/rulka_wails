# P12. Roulette styles

Goal: the roulette can wear another look.

Owner decisions (2026-12-31):

1. A Switch-like look, simple and not a copy.
2. A separate page with an icon for look settings.
3. The panel itself never changes.

| ID | Sub-step | Status |
|----|----------|--------|
| P12.1 | Style page, Switch style | Done |
| P12.2 | Dark band around the Switch frame | Done |
| P12.3 | Console frame and home screen | Done |

## P12.1. Style page, Switch style

1. Goal: one choice restyles the work window and the OBS page.
2. Inputs: ADR 009, 015, 017, 024; `RouletteStrip`, `WorkWindow`.
3. Outputs:
   1. Config key `style`.
   2. `StylePage.svelte`, `iconStyle.png`.
   3. ADR 026, UC-28, wiki.
4. Tests:
   1. Go: known and unknown styles.
   2. Vitest: the page, both looks, geometry.
   3. Playwright: preview, save, reset, outline place.
5. Done when: both windows show the saved style.

## P12.2. Dark band around the Switch frame

1. Goal: on stream the frame does not merge with the scene's borders.
2. Inputs: P12.1, ADR 026.
3. Outputs: `SWITCH.margin`, `frameCut`; ADR 026 §3.7.
4. Tests: Vitest geometry; Playwright band at every rotation.
5. Done when: a dark band shows on all four sides.

## P12.3. Console frame and home screen

1. Goal: the Switch style feels like the console.
2. Inputs: P12.2, ADR 025, 026.
3. Outputs: `SwitchFrame.svelte`, `SwitchHome.svelte`, `homeState`; ADR 026 §3–§5.
4. Tests: Vitest rest, spin, title; Playwright layout at every rotation.
5. Done when: the owner approved the screenshot.
