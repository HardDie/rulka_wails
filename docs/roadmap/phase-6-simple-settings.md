# P6. Simple settings

Goal: daily use on one screen; setup on a separate settings page.

Owner decisions (2026-11-30):

1. The roulette work window stays as Rulka draws it.
2. The right panel becomes a plain panel with text controls.
   1. Home: choose images, run the roulette.
   2. Images, Settings and OBS are separate pages.
3. Settings are grouped by topic.
   1. Checkboxes and one-of-many selects, not icons.
   2. Each field has a label and a short hint.
4. Edits are a draft until "Save changes".
   1. Like `HardDie/ytmemchat_wails`, `ConfigPane.svelte`.
   2. Save applies and writes to disk at once.
5. Removed:
   1. Colors and themes.
   2. Own sprite and sound files.
   3. Arrow size and position.
   4. Alternate cell mode.

| ID | Sub-step | Status |
|----|----------|--------|
| P6.1 | ADR and goal update | Done |
| P6.2 | Panel shell and navigation | Done |
| P6.3 | Home page | Done |
| P6.4 | Images page | Done |
| P6.5 | Settings page and save model | Todo |
| P6.6 | OBS page | Todo |
| P6.7 | Remove dropped features | Todo |

## P6.1. ADR and goal update

1. Goal: record the decisions above before coding.
2. Inputs: ADR 008, 011, 012, 013, 016; `CLAUDE.md` §1.
3. Outputs:
   1. ADR `NNN-simple-settings.md`, Accepted.
      1. Panel layout and navigation.
      2. Draft and save model, for all settings.
      3. Groups and fields of the Settings page.
      4. The removed features and their config fields.
   2. ADRs it reverses become `Superseded by`.
   3. `CLAUDE.md` §1: append the exception for the panel.
   4. P5.2 scope note: only the work window matches Rulka.
4. Tests: none.
5. Done when: Accepted and `CLAUDE.md` updated.

## P6.2. Panel shell and navigation

1. Goal: the right panel with text navigation.
2. Inputs: P6.1, `Screen.svelte`, `tabs.ts`.
3. Outputs:
   1. Pages: Home, Images, Settings, OBS.
   2. The work window keeps its place and size.
   3. One plain style: tokens, buttons, fields, cards.
   4. Text from `i18n`; no icon-only buttons.
4. Tests:
   1. Vitest: navigation state.
   2. Playwright: each page opens; work window boxes unchanged.
5. Done when: the old six-tab panel is gone.

## P6.3. Home page

1. Goal: what a streamer needs every time.
2. Inputs: P6.2, bindings `Roulette`.
3. Outputs:
   1. Load folder, Load image.
   2. Image count and last folder.
   3. Roll, Stop, Delete winner.
   4. Auto-roll timer: clock, period, start, stop, direction.
4. Tests: Playwright: load, roll, stop, delete winner.
5. Done when: no setting is needed on Home.

## P6.4. Images page

1. Goal: see and edit the loaded list.
2. Inputs: P6.2, P3.4.
3. Outputs:
   1. List: number, name, thumbnail, remove.
   2. Load folder, Load image, Clear.
4. Tests: Playwright: load, remove, clear.
5. Done when: the old list tab is gone.

## P6.5. Settings page and save model

1. Goal: every kept setting on one grouped form.
2. Inputs: P6.1, `Config.md`, ADR 003, 012, 013.
3. Outputs:
   1. Groups:
      1. Spin: speed, acceleration, deceleration, spin time.
      2. Cells: width, height, gap, count, rotation, mode.
      3. Choosing images: random mode.
      4. Image in cell: fill, smoothing, padding.
      5. Arrows: left, right.
      6. Field: padding.
      7. Sounds: four volumes.
      8. Language.
   2. Selects and radios with plain names, not icons.
   3. Draft until "Save changes"; a sticky save bar.
   4. Leaving with unsaved edits asks to save or discard.
   5. Go applies and saves one form in one call.
      1. Fixes the edit race in ADR 012.
4. Tests:
   1. Go: one call applies and saves; bad values clamp.
   2. Vitest: draft, dirty state, validation.
   3. Playwright: edit, save, reload, value persists.
5. Done when: ranges and defaults still match `Config.md`.

## P6.6. OBS page

1. Goal: the overlay controls in the new style.
2. Inputs: P6.5, ADR 015, 016.
3. Outputs:
   1. Enable, port: part of the same save model.
   2. Status, URL, Copy.
   3. Preview below.
4. Tests: Playwright: enable, save, URL shown; preview.
5. Done when: the old tab 2 window is gone.

## P6.7. Remove dropped features

1. Goal: no code or assets left for removed features.
2. Inputs: P6.1.
3. Outputs:
   1. Customization window, theme and tint editors removed.
   2. Alternate mode: a stored value loads as Default.
   3. Arrow geometry and colors: Rulka defaults always.
   4. Unused assets removed; `NOTICE` and `Assets.md` updated.
   5. Use cases and wiki updated.
4. Tests: Go: old config files still load.
5. Done when: `make test` green and no dead code.
