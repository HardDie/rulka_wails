# P12. Roulette styles

Goal: the roulette can wear another look.

Owner decisions (2026-12-31):

1. A Switch-like look, simple and not a copy.
2. A separate page with an icon for look settings.
3. The panel itself never changes.

| ID | Sub-step | Status |
|----|----------|--------|
| P12.1 | Style page, Switch style | Done |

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
