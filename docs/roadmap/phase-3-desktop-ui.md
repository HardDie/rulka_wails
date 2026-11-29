# P3. Desktop UI (Svelte)

Goal: the module screen, visually identical to Rulka.

Components render state; logic stays in `frontend/src/lib/` or Go.

| ID | Sub-step | Status |
|----|----------|--------|
| P3.1 | Design tokens and screen frame | Done |
| P3.2 | Roulette strip | Done |
| P3.3 | Spin animation and sounds | Done |
| P3.4 | Content panel | Done |
| P3.5 | Settings panel | Done |
| P3.6 | Winner flow | Done |
| P3.7 | Localization | Done |
| P3.8 | Auto-roll timer | Done |

## P3.1. Design tokens and screen frame

1. Goal: CSS tokens and the empty screen layout.
2. Inputs: P1.2, P1.3.
3. Outputs:
   1. `frontend/src/styles/tokens.css`: colors, fonts, sizes.
   2. `Screen.svelte`: panels at spec positions.
   3. Scaling from the Unity reference resolution.
4. Tests: Playwright checks element boxes against `Layout-Spec.md`.
5. Done when: boxes match within 1 px.

## P3.2. Roulette strip

1. Goal: `RouletteStrip.svelte` draws cells, arrows, mark.
2. Inputs: P3.1, P2.5, P1.6 §6, §8.
3. Outputs:
   1. Cells sized from config.
   2. Images placed by the fit rule.
   3. Arrows per `arrowsPresence`.
   4. Prop `offset` only; no timers inside.
4. Tests:
   1. Vitest: render with fixture state.
   2. Playwright: screenshot vs P1.5 idle reference.
5. Done when: reusable by the OBS page as is.

## P3.3. Spin animation and sounds

1. Goal: animate the strip from a spin plan.
2. Inputs: P3.2, P2.4.
3. Outputs:
   1. `lib/animator.ts`: `requestAnimationFrame` + `spin.ts`.
   2. `lib/sound.ts`: plays clips on events from P1.6 §9.
4. Tests:
   1. Vitest with a fake clock: final offset equals plan.
   2. Vitest: sound events fire at the right ticks.
5. Done when: spin looks like the P1.5 video.

## P3.4. Content panel

1. Goal: load folder, add file, list, remove items.
2. Inputs: P2.7.
3. Outputs: `ContentPanel.svelte` matching the original viewer.
4. Tests:
   1. Vitest: list rendering.
   2. Playwright with mocked bindings: load and remove.
5. Done when: matches the P1.5 reference.

## P3.5. Settings panel

1. Goal: every module setting editable.
2. Inputs: P2.7, P1.4.
3. Outputs: `SettingsPanel.svelte`.
   1. Cell width, height, gap.
   2. Speed, acceleration, even-move time, deceleration.
   3. Random mode, cell mode.
   4. Image fill, filtering, padding.
   5. Arrows.
   6. Built as Rulka's windows: `MainWindow.svelte`, `CustomizationWindow.svelte`.
4. Tests: Playwright: change a value, state updates, value persists.
5. Done when: ranges and defaults match `Config.md`.

## P3.6. Winner flow

1. Goal: show the winner and allow deleting it.
2. Inputs: P3.3, P2.6.
3. Outputs: winner highlight and the delete action.
4. Tests: Playwright: spin, delete winner, list shrinks.
5. Done when: matches `DeleteWinnerRelatedContent` behavior.

## P3.7. Localization

1. Goal: RU and EN UI.
2. Inputs: P1.7.
3. Outputs: `lib/i18n.ts`, language switch in settings.
4. Tests: Vitest: missing key falls back to the key name.
5. Done when: no hard-coded UI strings remain.

## P3.8. Auto-roll timer

1. Goal: the `TriggerTimer` and `Period` controls work as in Rulka.
2. Inputs: P3.5, P2.6, P1.6 §9.
3. Outputs:
   1. `internal/autoroll`: the timer logic, pure.
   2. The roulette service ticks it each second; a period hit calls `Spin`.
   3. Timer state in `State`; bindings for play/pause, stop, direction, fields.
   4. `lib/timer.ts`: field editing, display, sounds.
4. Tests:
   1. Go unit and integration with a fake clock.
   2. Vitest: field parsing and formatting, sound events.
   3. Playwright: set period, start, fake clock advances, `Spin` called.
5. Done when: matches `CustomTimer` and `TriggerTimer` behavior.
