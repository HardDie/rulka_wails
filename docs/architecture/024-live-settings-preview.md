# 24. Live settings preview, reset on leave

* **Status:** Accepted
* **Date:** 2026-12-21
* **Authors:** @HardDie

---

## Context

1. Owner decision of 2026-12-21.
   1. A settings edit shows at once in the work window and on the OBS page.
   2. Only "Save changes" writes it.
   3. Leaving the page without Save drops the edit.
   4. The windows then show the saved values again.
2. ADR 017 §7 made edits a pure draft.
   1. Nothing reached Go before Save.
   2. Its negative 2: no preview while typing.
3. ADR 017 dropped live apply because of the ADR 012 race.
   1. Each edit sent one field, built from the last state.
   2. Two fast edits could undo each other.
4. The draft model stays: `base`, `draft`, `dirty`, `errors`.
5. Owner also chose: no leave dialog.
   1. Any page switch drops unsaved edits.
   2. Settings to OBS and back too.

## Considered options

1. **Go `Preview(config)` and `Discard()`; Go keeps the saved config**
   1. Won.
   2. Each preview sends the whole draft config: no field race.
   3. Go owns what is saved; `Get` never returns a preview.
   4. The OBS page follows, since it draws Go's state.
2. **Frontend-only preview: draw the draft in the window**
   1. Lost. The OBS page would not follow; window and page drift.
3. **Preview by `Save` without writing files**
   1. Lost. `Save` also moves the OBS server and the language.
4. **Keep the leave dialog; Discard reverts the preview**
   1. Lost. Owner wants a silent reset.

## Decision

Use option 1.

1. Binding `bindings.Settings`.
   1. `saved`: the config last loaded or saved.
   2. `Get()`: the saved form, never a preview.
   3. `Preview(c config.Config)`: `Service.ApplyConfig(c)`; no file.
   4. `Discard() Form`: applies `saved` again; returns the saved form.
   5. `Save`: as ADR 017 §7.3; then `saved` is the applied config.
   6. One mutex orders all four.
2. What previews.
   1. The whole config: spin, cells, image, arrows, field, sounds.
   2. The UI language: the frontend sets it from the draft.
   3. Not the OBS `enabled` and `port`: they apply on Save only.
3. Frontend calls (`lib/live.ts`).
   1. Preview, Discard and Save run one at a time, in call order.
   2. A waiting preview is replaced by the newest one.
   3. Discard and Save drop a waiting preview.
   4. So a late preview never undoes a Discard or a Save.
4. When the frontend previews (`App.svelte`).
   1. On every draft change, if no field is red.
   2. A red field sends nothing; the last valid preview stays.
5. Leaving a page (`resetsOnLeave` in `lib/form.ts`).
   1. From Settings, Style or OBS, to any other page, with a dirty draft.
   2. The draft becomes `base`; `Discard` is called.
   3. The Save error text is cleared.
   4. The leave dialog is removed.
6. Closing the app.
   1. Nothing asks; no file was written.
   2. The next start loads the saved files.

## Consequences

### Positive

1. The streamer sees an edit before saving it.
2. The OBS page and the window stay in sync while editing.
3. No field race: each call carries the whole config.
4. Less UI: no dialog, no `dialog` snippet in `Screen`.

### Negative and risks

1. Leaving the page drops edits without asking.
2. A cell height or gap preview refills the strip on each keystroke.
3. A reset refills it again; the cell images may differ.
4. More calls to Go while typing; previews coalesce.

### Neutral

1. The OBS server still moves only on Save.
2. ADR 017 §7.6 and its negative 2 are superseded by this ADR.
