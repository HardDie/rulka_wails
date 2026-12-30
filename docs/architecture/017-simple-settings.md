# 17. Simple settings: plain panel, draft and one Save

* **Status:** Accepted
* **Date:** 2026-11-30
* **Authors:** @HardDie

---

## Context

1. Owner decisions of 2026-11-30 (`docs/roadmap/phase-6-simple-settings.md`).
   1. The work window stays as Rulka draws it.
   2. The right panel becomes a plain panel with text controls.
   3. Pages: Home, Images, Settings, OBS.
   4. Settings are grouped; checkboxes and radios, not icons.
   5. Each field has a label and a short hint.
   6. Edits are a draft until "Save changes".
   7. Save applies and writes to disk at once.
   8. Removed: colors and themes, own sprite and sound files.
   9. Removed: arrow size and position, Alternate cell mode.
2. Today the panel copies Rulka (ADR 011, 012, 013, 016).
   1. Six icon tabs; 64 px sprite buttons; ALT tooltips.
   2. Every keystroke applies at once (ADR 012).
   3. A red top-right Save button writes `config.json`.
   4. Language and overlay save at once, with no Save (ADR 013, 016).
3. ADR 012 has a known race.
   1. Each edit starts from the last state Go sent.
   2. Two fast edits to different fields can undo each other.
4. Reference for the save model: `HardDie/ytmemchat_wails`, `ConfigPane.svelte`.
   1. Settings grouped into cards.
   2. Label and hint per field; toggles and selects.
   3. Edits stay a draft.
   4. A sticky "Save changes" applies and persists in one call.
5. The work window and the OBS page share `WorkWindow.svelte` (ADR 015).
6. `config.json` keeps Rulka's keys (ADR 003).
7. Geometry: the canvas is 1920 reference px wide (ADR 008).
   1. Work window: x 20–1406, 1386 × 1040, centred vertically.
   2. Old panel: x 1420–1855, top 70, bottom 20; Save button at the corner.

## Considered options

1. **Panel: plain CSS in reference px, inside the scaled canvas**
   1. Won.
   2. One scale for the whole window, as ADR 008.
   3. The work window keeps its place and size.
2. **Panel: outside the canvas, in screen px**
   1. Lost.
   2. The canvas would have to shrink; the work window would move.
3. **Panel: keep Rulka's tabs and sprites, add text labels**
   1. Lost: owner wants plain text controls.
4. **Images: list inside the panel, native scroll**
   1. Won.
   2. The roulette stays visible while the list is edited.
   3. No custom scroll model or sprite scrollbars.
5. **Images: list over the work window, like Rulka's viewer**
   1. Lost.
   2. Hides the roulette; needs ADR 011's centred scroll model.
6. **Save: draft in the frontend, one Go `Save` call**
   1. Won.
   2. Like the reference pane.
   3. No per-keystroke traffic, so no race.
7. **Save: keep live apply, plus a Save button**
   1. Lost: owner wants a draft; keeps the ADR 012 race.
8. **Save: draft held in Go**
   1. Lost.
   2. Two configs in the state; the OBS page needs neither.
9. **Save: one button per group**
   1. Lost: more buttons, partial saves.
10. **Unsaved flag: draft differs from the last saved form, in the frontend**
    1. Won.
    2. Go applies only what it saves, so Go has nothing unsaved.
    3. Only the app window edits; the OBS page has no Save.
11. **Unsaved flag: keep `State.unsaved` in Go**
    1. Lost: always false after this change.
12. **Removed fields: keep the keys, force defaults in `Clamp`**
    1. Won.
    2. The file still decodes as Rulka's module JSON.
    3. Work window and OBS page draw what the UI can set.
13. **Removed fields: drop the keys**
    1. Lost.
    2. Rulka would fill them with constructor defaults.
    3. Those differ: arrow 0.4 / 0.75 / 0.35, not 0.5 / 0.85 / 0.6.
14. **Removed fields: keep stored values, hide the controls**
    1. Lost: views would draw colors no control can change.

## Decision

Use options 1, 4, 6, 10 and 12.

1. Work window.
   1. Unchanged: place, size, look, sprites, tints (ADR 008, 009).
   2. `WorkWindow.svelte` stays shared with the OBS page (ADR 015).
   3. Cell clicks in Closed mode still call `ToggleCover`.
2. Panel box.
   1. `data-el="Panel"`, in reference px inside the canvas.
   2. `right: 20px; width: 480px; top: 20px; bottom: 20px`.
   3. So x 1420–1900; at 16:9 its top and bottom match the work window.
   4. Removed: `ControlPanel` sprite, `TabController`, `SaveButton`.
   5. Removed: ALT tooltips; hints replace them.
   6. A 1 px border, transparent since P8.3 (ADR 020).
      1. Nav y 21–85; the page y 85–1059, 478 px wide.
3. Navigation.
   1. `data-el="PanelNav"`: one row of five buttons, 64 px high; icons since P7.4 (§3.10).
   2. Home, Images, Settings, OBS; start page Home.
   3. The current page has `aria-current="page"`; its tab joins the frame (ADR 020).
   4. Below it, `data-el="PanelPage"`: the open page, `overflow-y: auto`.
   5. Only the open page is mounted.
   6. Pure rules in `lib/nav.ts` (replaces `lib/tabs.ts`).
   7. Labels: `PORT_NAV_HOME`, `_IMAGES`, `_SETTINGS`, `_OBS` in `port.json`.
      1. RU: Главная, Картинки, Настройки, OBS.
   8. Nav buttons: `data-el` `NavHome`, `NavImages`, `NavSettings`, `NavObs`.
   9. The page is `{#key}`-ed on the open page; switching unmounts the last one.
   10. Icon nav (owner decision 2026-12-01, P7.4).
       1. Buttons show an icon, no text.
       2. Home `iconRandomizer`, Images `iconImageViewer`, Settings `iconSettings`.
       3. OBS: Rulka's `iconYoutubeSettings`.
       4. `PORT_NAV_*` is each button's `aria-label` and hover `title`.
       5. Rulka icons: 64 × 64 sprites, `image-rendering: pixelated`.
       6. Nav icons are Rulka sprites, but Style (ADR 026); no vector logo.
       7. Open page: full opacity; its tab joins the frame (ADR 020).
       8. Other buttons: 0.7 opacity until hovered.
       9. `lib/nav.ts`: `icon`, `pixel`, `iconSize`.
       10. App icon: Rulka's own, from `Rulka.exe` (`build/appicon.png`).
       11. Icons changed (owner decision 2026-12-02).
           1. Home: `iconImageRoulette` read as an image list.
           2. OBS: the OBS logo did not match Rulka's look.
4. Visual style.
   1. Tokens in `styles/tokens.css`, prefix `--ui-`.
   2. Font: `--font-ui` (Tahoma, then Wine Tahoma; ADR 002).
   3. Rulka's frame sprites since P8.3 (ADR 020); icons only in the nav (§3.10).
   4. Cards: one per group, title, then fields.
   5. Buttons: text only, except the nav (§3.10); primary is the olive plate (ADR 020).
   6. Fields: label, control, hint below in the muted color.
   7. Focus: 2 px accent outline.

   | Token | Value | Use |
   |-------|-------|-----|
   | `--ui-bg` | `#121212` | Panel background, as `--color-bg` |
   | `--ui-text` | `#ffffff` | Text |
   | `--ui-muted` | `#a0a0a0` | Hints |
   | `--ui-accent` | `#26b633` | Primary button, current page, checks; Rulka's frame green |
   | `--ui-danger` | `#c71f29` | Errors, invalid fields |
   | `--ui-gap` | `16px` | Padding and gaps |
   | `--ui-font` | `22px` | Labels, buttons |
   | `--ui-font-small` | `18px` | Hints, errors |
   | `--ui-font-title` | `26px` | Card titles, nav |

   8. Frames and colors of every control: [ADR 020](020-rulka-look.md) (P8.3).
      1. `--ui-card`, `--ui-line`, `--ui-radius`, `--ui-on-accent` went.

5. Home page (P6.3).
   1. Card "Images": removed in P7.2 ([ADR 018](018-short-home.md)).
      1. Loading, count and Clear are on the Images page only.
   2. Card "Roulette": Roll (primary), Stop, Delete winner, Shuffle.
      1. Delete winner is disabled without a winner.
      2. Shuffle is `Regenerate`: refill the cells.
      3. Stop plays the stop click, as now.
      4. Roll is disabled while `state.loading`.
   3. Card "Auto-roll timer": removed in P7.2 (ADR 018).
      1. The timer is gone end to end; ADR 014 is superseded.
   4. No setting on Home; Rotate moves to Settings.
   5. Built in P6.3 as `HomePage.svelte`, `data-el="HomePage"`.
      1. Card: `HomeRoulette` (since P7.2).
      2. Buttons: `Roll`, `Stop`, `DeleteWinner`, `Shuffle`.
      3. Timer parts: removed in P7.2 (ADR 018).
      4. Strings: `PORT_HOME_*` in `port.json`.
   6. Timer direction buttons: removed in P7.2 (ADR 018).
   7. Timer field units: removed in P7.2 (ADR 018).
   8. Delete winner waits for the next winner after a delete.
      1. Rulka allowed a second click on the empty centre cell; it did nothing.
      2. Go still accepts the call (UC-13).
   9. Pure rules in `lib/home.ts`: count, enabled buttons.
   10. Shared parts for P6.4–P6.6: `UiCard`, `UiButton`, `UiField`.
   11. At 16:9 the card fits the page without scrolling.
   12. Bottom right: the version and an Update button (P8.5).
       1. The update panel slides up over the page bottom.
       2. States and calls: [ADR 021](021-self-update.md) §10.
6. Images page (P6.4).
   1. Buttons: Load folder, Load image, Clear.
   2. Then the image count.
   3. List inside the page, native scroll, top-aligned.
   4. Row: number, thumbnail, name, "Remove" button.
      1. Thumbnail 112 × 63, `object-fit: contain`, `/img/{id}`.
      2. Thumbnail smoothing follows the saved `filtation`.
      3. Long names end with an ellipsis; full name as title.
   5. Empty list: one line of text.
   6. The scroll place is lost on a page switch.
   7. Built in P6.4 as `ImagesPage.svelte`, `data-el="ImagesPage"`.
      1. Card `ImagesLoad`: `ImagesLoadFolder`, `ImagesLoadImage`, `ImagesClear`, `ImagesCount`.
      2. List `ImageList`; rows `ImageRow` with `ImageNumber`, `ImageThumb`, `ImageName`, `ImageRemove`.
      3. Empty text `ImagesEmpty`.
      4. Strings: `PORT_IMAGES_*` in `port.json`; load and count reuse `PORT_HOME_*`.
   8. Only the list scrolls; the card stays in view.
   9. Clear is disabled on an empty list; all three wait for a running load.
   10. Thumbnails use `loading="lazy"` and `decoding="async"`.
       1. Only the open page is mounted, so they load (P3.4's hang is gone).
       2. 300 rows render without windowing.
7. Draft and save model, for every setting.
   1. One form, Go `bindings.Form`, TS `Form` in `lib/form.ts`.
      1. `config`: the whole `config.Config`.
      2. `language`: `"ru"` or `"en"`.
      3. `overlay`: `{enabled, port}`.
   2. Binding `bindings.Settings`.
      1. `Get() Form`: what Go holds now.
      2. `Save(Form) (Form, error)`: validate, apply, write, return.
      3. One mutex orders calls.
   3. `Save` steps.
      1. Unknown language or port outside 1024–65535: error, nothing changes.
      2. Config: `Clamp()`, which also forces the removed fields (§11).
      3. Apply config: `Service.ApplyConfig(c)`, one update, one state.
      4. Apply language: `global.Store`.
      5. Apply overlay: port, then start or stop (ADR 015 §6).
      6. A busy port is not a `Save` error; it shows in the OBS status.
      7. The saved port is the one the server has (as ADR 016).
      8. Write `config.json`, `global.json`, `overlay.json`.
      9. All three every time; each temp file, then rename.
      10. Return the form Go now holds; a write error is the error.
   4. Frontend state.
      1. `base`: the last form from `Get` or `Save`.
      2. `draft`: a copy the Settings and OBS pages edit.
      3. Both are `$state` in `App.svelte`; logic is pure in `lib/form.ts`.
      4. `dirty`: draft differs from base, deep compare.
      5. `errors`: per-field validation of the draft.
      6. State events never touch the draft.
   5. Save bar.
      1. `data-el="SaveBar"`, sticky at the bottom of Settings and OBS.
      2. Text "Unsaved changes" while dirty.
      3. "Save changes" enabled when dirty, valid and not saving.
      4. Success: base and draft become the returned form.
      5. Error: the text shows in the bar; draft stays; Save retries.
      6. Not sticky since P7.1; the bar does not scroll.
         1. `App.svelte`: a `.form` column, `height: 100%` of the page.
         2. `data-el="FormScroll"` scrolls the form; the bar is below it.
         3. So the bar ends at the panel bottom at any aspect.
         4. Bug: `position: sticky` under the canvas `scale()` (ADR 008).
         5. WebKit placed it mid-form at scale < 1, below the panel at > 1.
         6. Test: `savebar.spec.ts`, Chromium and WebKit, five viewports.
   6. Leaving with a dirty draft.
      1. Settings and OBS share one draft.
      2. Superseded by [ADR 024](024-live-settings-preview.md): any page switch drops it.
      3. No dialog asks (removed by ADR 024).
      4. The draft becomes base; Go applies the saved config again.
      5. Closing the app does not ask; the draft is lost.
   7. Bindings removed in P6.5.
      1. `Roulette`: `UpdateConfig`, `Rotate`, `SetCellCount`, `SaveConfig`.
      2. `Overlay`: `Settings`, `SetEnabled`, `SetPort`.
      3. `Global` as a whole; `Settings.Get` gives the language.
   8. Bindings kept.
      1. `Roulette`: `State`, `OpenFolder`, `OpenFile`, `Remove`, `Clear`.
      2. `Roulette`: `Spin`, `Stop`, `DeleteWinner`, `Regenerate`, `ToggleCover`.
      3. `Roulette` timer methods: removed in P7.2 (ADR 018).
      4. `Overlay`: `Status`, `URL`, `CopyURL`; event `overlay:status`.
   9. Go service.
      1. `ApplyConfig(c) config.Config` replaces `UpdateConfig`, `Rotate`, `SetCellCount`.
      2. `SaveConfig`, `Options.SaveConfig` and `State.unsaved` go.
      3. The binding writes the files; the service does no config IO.
   10. Language and overlay now follow Save.
       1. Before: a click saved at once (ADR 013, 016).
       2. The UI language shows at once; Save keeps it (ADR 024).
   11. The ADR 012 race is gone.
       1. No call per keystroke; one call carries the whole form.
       2. Go applies it under one lock.
   12. Built in P6.5.
       1. Parts: `SettingsPage`, `SaveBar`, `LeaveDialog`; `UiNumber`, `UiRadio`, `UiCheck`.
       2. `global.Store.SetLanguage` sets the language and writes `global.json`.
       3. `SettingsPaths` holds the other two files.
       4. Every write error is joined into one; the form is still applied.
       5. A failed Save keeps `base`; the draft stays dirty, so Save retries.
       6. The OBS page has the Save bar from P6.5.
       7. Until P6.6 the old `ObsWindow`'s toggle and port edit the draft.
       8. An invalid typed cell count stays in `draft.cellCount` and blocks Save.
       9. The leave dialog was removed by ADR 024.
       10. `Screen` takes `onNavigate`; `App.svelte` owns the open page.
       11. No volume preview: the page has no play buttons; `Preview` went.
8. Number fields.
   1. `<input type="text" inputmode="numeric">`, digits only.
   2. Empty or out of range: red border, error "Allowed: min–max".
   3. The draft keeps the typed number; no clamping in the frontend.
   4. Save is disabled while any field is invalid.
   5. Go still clamps every value (defence).
   6. Limits in `lib/form.ts`; `TestFrontendLimits` checks them against Go.
9. Cell count and height.
   1. Count is not stored (wiki Config); the form derives it.
   2. `lib/form.ts` mirrors `FieldSize`, `CellsCount`, `WithCellsCount`.
   3. Editing count rewrites the draft height.
   4. Editing height or gap changes the shown count.
   5. Editing rotation or field padding recounts, as Go does.
      1. The count at the new field, then the height for that count.
   6. Go repeats the same recount on apply; the result is the same.
   7. Vitest: 5 × 196 at defaults; 7 × 187 at 90°.
10. Settings page groups and fields (P6.5).
    1. Defaults and ranges from wiki Config; strings in `port.json`.
    2. Keys: `PORT_SET_<NAME>`, hint `PORT_SET_<NAME>_HINT`.
    3. Group titles: `PORT_SET_GROUP_<NAME>`.
    4. Option names: `PORT_SET_<NAME>_<VALUE>`.
    5. Control: num = number field, cb = checkbox, radio = radio group.

    | Group (EN / RU) | Field | Config | Control | Range | Default |
    |-----------------|-------|--------|---------|-------|---------|
    | Spin / Вращение | Speed / Скорость | `moveSpeed` | num | 1–9999 | 2000 |
    | | Acceleration / Разгон | `acceleration` | num | 0–9999 | 800 |
    | | Deceleration / Торможение | `decceleration` | num | 1–9999 | 300 |
    | | Spin time / Время вращения | `evenMoveTimer` | num | 0–999 | 2 |
    | Cells / Ячейки | Cell width / Ширина ячейки | `cellWidth` | num | 1–1600 | 1000 |
    | | Cell height / Высота ячейки | `cellHeight` | num | 1–900 | 196 |
    | | Gap / Промежуток | `cellGap` | num | 0–1600 | 10 |
    | | Cell count / Число ячеек | derived | num | 1–99 | 5 |
    | | Rotation / Поворот | `startRotation` | radio | 0°, 90°, 180°, 270° | 0° |
    | | Cell mode / Режим ячеек | `cellMode` | radio | Open 0, Closed 2 | Open |
    | Choosing images / Выбор картинок | Order / Порядок | `allowDuplicates` | radio | 0–3 | 1 |
    | Image in cell / Картинка в ячейке | Size / Размер | `imageParameters.imageFill` | radio | 0–2 | 1 |
    | | Smooth scaling / Сглаживание | `imageParameters.filtation` | cb | | off |
    | | Padding left, right / Отступ слева, справа | `imageParameters.padding` | num ×2 | 0–500 | 15 |
    | | Padding top, bottom / Отступ сверху, снизу | `imageParameters.padding` | num ×2 | 0–250 | 15 |
    | Arrows / Стрелки | Left arrow / Левая стрелка | `arrowsPresence[0]` | cb | | off |
    | | Right arrow / Правая стрелка | `arrowsPresence[1]` | cb | | on |
    | | Arrow size / Размер стрелок | `arrowConfig.cellCoverage` | num % | 1–100 | 50 |
    | Field / Поле | Padding left, right / Отступ слева, справа | `fieldSize` | num ×2 | 0–800 | 10 |
    | | Padding top, bottom / Отступ сверху, снизу | `fieldSize` | num ×2 | 0–500 | 10 |
    | Sounds / Звуки | Background music / Фоновая музыка | `BACKGROUND_MUSIC_IMG` | num % | 0–100 | 100 |
    | | Arrow tick / Щелчок стрелки | `ARROW_SOUND_IMG` | num % | 0–100 | 100 |
    | | Winner / Победитель | `ROLL_WINNER_IMG` | num % | 0–100 | 100 |
    | | Stop button / Кнопка «Стоп» | `SOUND_BUTTON_STOP_CLICK_IMG` | num % | 0–100 | 100 |
    | Language / Язык | Language / Язык | `global.json` | radio | Русский, English | OS language (§16) |

    6. Hints, EN / RU.

    | Field | EN hint | RU hint |
    |-------|---------|---------|
    | Speed | Full speed of the strip, px per second. | Полная скорость ленты, пикселей в секунду. |
    | Acceleration | Speed gained per second. 0: full speed at once. | Прирост скорости за секунду. 0 — сразу полная. |
    | Deceleration | Speed lost per second while stopping. | Потеря скорости за секунду при остановке. |
    | Spin time | Seconds at full speed before braking. | Секунды на полной скорости до торможения. |
    | Cell width | In px. Less than 100 is drawn as 100. | В пикселях. Меньше 100 рисуется как 100. |
    | Cell height | In px. Less than 30 is drawn as 30. Changes the count. | В пикселях. Меньше 30 рисуется как 30. Меняет число ячеек. |
    | Gap | Space between cells, px. | Расстояние между ячейками, пикселей. |
    | Cell count | Cells in the field. Changes the cell height. | Ячеек в поле. Меняет высоту ячейки. |
    | Rotation | Turns the roulette. The cell count is recounted, as in Rulka. | Поворачивает рулетку. Число ячеек пересчитывается, как в Rulka. |
    | Cell mode | Closed: images stay hidden until the winner opens or you click a cell. | Закрытые: картинки скрыты, пока не выпадет победитель или вы не нажмёте на ячейку. |
    | Order | The hint of the chosen option, below. | Подсказка выбранного варианта, ниже. |
    | Size | The hint of the chosen option, below. | Подсказка выбранного варианта, ниже. |
    | Smooth scaling | Off: sharp pixels, for pixel art. | Выкл.: чёткие пиксели, для пиксель-арта. |
    | Image padding | Space between the image and the cell edge, px. | Расстояние от картинки до края ячейки, пикселей. |
    | Arrows | Mark the winner line; they turn with the roulette. | Отмечают линию победителя; поворачиваются с рулеткой. |
    | Arrow size | Arrow height in percent of the cell height. | Высота стрелки в процентах от высоты ячейки. |
    | Field padding | Space between the window edge and the cells, px. Changes the cell height. | Расстояние от края окна до ячеек, пикселей. Меняет высоту ячейки. |
    | Sounds | Volume in percent; the OBS page uses it too. | Громкость в процентах; страница OBS тоже её использует. |
    | Language | Shows at once; save to keep it. | Видно сразу; сохраните, чтобы оставить. |

    7. Options, EN / RU, with hints.

    | Field | Value | EN | RU | EN hint | RU hint |
    |-------|-------|----|----|---------|---------|
    | Cell mode | 0 | Open | Открытые | | |
    | Cell mode | 2 | Closed | Закрытые | | |
    | Order | 0 | Fully random | Полностью случайно | Any image any time; repeats allowed. | Любая картинка в любой момент, повторы возможны. |
    | Order | 1 | No repeats on screen | Без повторов на экране | An image is never shown twice at once. | Картинка не видна дважды одновременно. |
    | Order | 2 | Shuffled list | Перемешанный список | Each image once per pass, then a new shuffle. | Каждая картинка раз за круг, потом новое перемешивание. |
    | Order | 3 | Fixed shuffled list | Постоянный перемешанный список | One shuffled order, repeated. | Один перемешанный порядок по кругу. |
    | Size | 0 | Native size | Исходный размер | As is if it fits, else fitted. | Как есть, если влезает, иначе вписать. |
    | Size | 1 | Fit | Вписать | Inside the cell, proportions kept. | В ячейку, с сохранением пропорций. |
    | Size | 2 | Stretch | Растянуть | Fills the cell; proportions change. | Заполняет ячейку, пропорции меняются. |

    8. Volumes: the form shows percent; the config stores 0–1.
    9. A missing sound entry is added on save, as `withVolume` does.
    10. Language names are not translated: "Русский", "English".
    11. Built in P6.5.
        1. Number fields' `data-el` is the field id: `moveSpeed`, `fieldTop`, `volume:<sound ID>`.
        2. Two-input rows show one range text below the row.
        3. Arrows and Sounds show their group hint once.
           1. Arrows: after the checkboxes; Arrow size has its own hint.
           2. Sounds: after the last field.
        4. Also `PORT_SET_ALLOWED`, `PORT_SAVE_INVALID`, `PORT_SAVE_FAILED`, `PORT_LEAVE_*`.
        5. Volumes show a "%" after the field.
11. OBS page (P6.6).
    1. Card "OBS page": Enabled (cb, default off), Port (num, 1024–65535, 4747).
       1. Both are part of the same draft and Save.
       2. Port hint: "The URL in OBS changes with it."
       3. The port is never clamped; out of range blocks Save.
    2. Card "Status": dot and name, URL (selectable), "Copy URL" button.
       1. Status and URL show the applied settings, not the draft.
       2. Copy stays live: Go clipboard via `CopyURL` (ADR 016 option 7).
       3. "Copied" for 1.5 s; the error text in `--ui-danger`.
    3. Card "Preview": iframe of the page with `sound=0` (ADR 016 option 11).
       1. Full card width, the chosen source's aspect (ADR 025).
       2. Only while running and the OBS page is open.
       3. Else a placeholder text.
    4. Host stays file-only (ADR 015 §7).
    5. Built in P6.6 as `ObsPage.svelte`, `data-el="ObsPage"`.
       1. Cards: `ObsSettings`, `ObsStatusCard`, `ObsPreviewCard`.
       2. Fields: checkbox `ObsEnabled`, number `port` in row `portField`.
       3. Status: `ObsStatus` (`data-state`), `ObsUrl`, `ObsError`.
       4. Copy: button `ObsCopy`, note `ObsCopied`.
       5. Preview: `ObsPreview`, `ObsPreviewFrame`, placeholder `ObsPreviewOff`.
       6. Strings: `PORT_OBS_*` in `port.json`.
    6. Port label sits left of the field, on one row.
    7. One card hint replaces the port hint.
       1. "Applies after saving. A new port changes the URL in OBS."
    8. Dot and state name share a row with the URL.
       1. The error text goes below that row.
    9. Two short hints under Copy (UC-20).
       1. The source size moved to card "Size" (ADR 025).
       2. Sounds twice: `?sound=0`.
    10. Dot colors are tokens.
        1. Stopped `--ui-muted`, running `--ui-accent`, error `--ui-danger`.
    11. Placeholder: Rulka's `contorlWindow` frame (ADR 020), muted text.
    12. At 16:9 all cards but the preview fit above the Save bar.
    13. The iframe exists only while the page is open.
        1. `previewUrl(status)` lost its `open` flag.
    14. Port range: only `LIMITS.port` in `lib/form.ts`.
        1. `TestFrontendOverlayLimits` checks only the status defaults in `obs.ts`.
12. Removed features and their config fields.
    1. Keys stay in `config.json` (ADR 003); values are forced in `Clamp()`.
    2. Load, apply and save all pass `Clamp()`, so all three get them.

    | Feature | Field | Forced value |
    |---------|-------|--------------|
    | Colors and themes | `customSprites` (colors, text params) | `DefaultSprites()` |
    | Own sprite files | `customSprites[].filePath` | `""` |
    | Own sound files | `customSounds[].filePath` | Back in ADR 022 |
    | Arrow position | `arrowConfig` pivot, attach, `isOn` | 0.85, 0.6, false |
    | Alternate cell mode | `cellMode` 1 | 0 Default |

    3. `cellMode` 3 already becomes 0; 2 (Closed) stays.
    4. Theme buttons (`.rcf`) were inert; they go with tab 5.
    5. A Rulka theme's colors are lost on the next Save.
    6. Go test: an old file with colors, Alternate, arrow position loads as defaults.
    7. Built in P6.7.
       1. Any `cellMode` but 2 becomes 0: Alternate, 3 and out of range.
       2. Sounds keep `showElement` and unknown IDs; `filePath` follows ADR 022.
       3. Test: `TestDecodeForcesRemovedFeatures` in `internal/config`.
       4. Gone from Go: the arrow position and color limits, `clampColor`, `Config.Sprite`.
       5. Gone from `internal/roulette`: `Cell.odd` and the Alternate counter.
    8. The frontend no longer reads `customSprites`.
       1. Tints are the constants of `lib/theme.ts`.
       2. The arrows' default tint is white: no arrow tint code.
       3. Cells and the frame still bake their green tint (`Sliced`).
    9. Arrow size is back (owner decision 2026-12-01, P7.3).
       1. Field "Arrow size" in group Arrows, percent of the cell height.
       2. Range 1–100 %, default 50, as Rulka's `ArrowSize` field.
    10. Own sound files are back (owner decision 2026-12-21, ADR 022).
       3. `Clamp()` keeps `cellCoverage`, clamped to 0.01–1.
       4. Pivot, attach point and `isOn` stay forced.
       5. The app window and the OBS page draw the stored size.
    11. Looks are back as whole styles (owner decision 2026-12-31, [ADR 026](026-roulette-styles.md)).
       1. `customSprites` stays forced; the port's `style` key picks the look.
       2. A fifth page, Style, sits between Settings and OBS.
13. Code and assets removed.
    1. Each sub-step deletes what it replaces.
       1. P6.2: `Screen`'s tabs, panel sprite, Save button; `lib/tabs.ts`.
       2. P6.2 may host the old windows in the new pages until P6.3–P6.6.
       3. Until P6.5, the Settings page has a plain Save calling `SaveConfig`.
       4. P6.4: `ContentPanel.svelte`, `Scrollbar.svelte`, `lib/contentList.ts`.
       5. P6.5: `MainWindow` settings, `NumberField`, `lib/settings.ts`.
       6. P6.5: the Go and binding removals of §7.7 and §7.9.
       7. P6.6: `ObsWindow.svelte`, `PortField.svelte`, sprite parts of `lib/obs.ts`.
       8. P6.2 hosts each old window in `LegacyWindow.svelte`.
          1. At Rulka's `Windows` rect: x 1435, y 85, 404 × 960.
          2. Old windows and their box tests stay unchanged.
          3. Placed against the panel, not the scrolling page.
          4. So the list's `Viewer` still covers the work window.
          5. Home: `MainWindow`; Images: `ContentPanel`.
          6. Settings: `CustomizationWindow`; OBS: `ObsWindow`.
       9. The plain Save is `PlainSave.svelte`, at the panel's bottom right.
          1. On Home too: `MainWindow` still has number fields.
          2. Text `PORT_SAVE_CHANGES`; `PORT_UNSAVED_CHANGES` while unsaved.
       10. ALT tooltips stay while old windows are hosted; P6.7 sweeps them.
       11. P6.2 also removed `saveBorder`, `SAVE_BORDER`, `SAVE_FILL`, `PANEL_BORDER`, `BOOKMARK`.
           1. Their assets stay until P6.7 (§13.3).
       12. `PORT_TOOLTIP_OBS_TAB` went with the tab.
       13. P6.3: Home no longer hosts `MainWindow`; no `PlainSave` on Home.
       14. Until P6.5, `MainWindow`'s settings part is `MainSettings.svelte`.
           1. On Settings, below `CustomizationWindow`; the page scrolls.
           2. Both in `LegacyWindow` with `flow`: in the page's flow.
           3. The first box still starts at x 1435, y 85.
           4. One row: Rotate, cell mode, random mode, image fill, filtration.
           5. Then the eight number fields, 84 px down.
           6. `CustomizationWindow`'s two lists keep the wheel (`preventDefault`).
       15. P6.3 removed `TimerFields.svelte`, `MAIN_LOAD_BUTTONS`, `MAIN_BUTTONS`.
           1. Also `playIcon` and `directionIcon` of `lib/timer.ts`.
           2. Rotate's button spec is now `ROTATE` in `lib/settings.ts`.
           3. Their icons stay until P6.7.
       16. The tab 0 check against `ref-idle-10-images.png` went with `MainWindow`.
       17. P6.4 removed `ContentPanel.svelte`; Images hosts no old window.
           1. `Scrollbar.svelte` and `lib/contentList.ts` stay: old settings and OBS windows use them.
           2. P6.4 dropped the list parts of `contentList.ts`; the rest goes in P6.5–P6.7.
           3. Also gone: `SLIDER_*_GREEN`, `ROW_BORDER`, `LIST_NAME_BORDER`.
           4. `content.spec.ts` and its `ref-list-tab.png` check went; `images.spec.ts` replaces it.
       18. P6.5 removed `MainSettings`, `NumberField`, `PlainSave`, `lib/settings.ts`.
           1. Also `CustomizationWindow` and `lib/customization.ts`: they used `NumberField`.
           2. Then unused: `Scrollbar`, `TintedImage`, the scroll rule of `contentList.ts`.
           3. Also `Preview` (sound.ts), `SLIDER_SHELL`, `SLIDER_FILL`, `DEFAULT_SPRITE`, `DEFAULT_SOUND`, `ObsSettings`.
           4. `LegacyWindow` lost `flow` and `height`; only OBS uses it.
           5. The `ref-settings-customization.png` check went with the window.
           6. Their sprites and icons stay until P6.7.
       19. P6.6 removed `ObsWindow`, `PortField`, `LegacyWindow`.
           1. Also `GridButton` and `lib/contentList.ts`: only `ObsWindow` used them.
           2. Also `CONTROL_WINDOW` (sprites.ts) and the fixed colors of `theme.ts`.
           3. Also the `--legacy-*` tokens; nothing uses Rulka's `Windows` rect.
           4. `lib/obs.ts` lost buttons, port parsing, dot colors and `PREVIEW`.
           5. `PORT_TOOLTIP_OBS_*` went; the panel has no tooltips.
           6. `Tooltip` stays for the image cells' names.
           7. The ALT tooltip e2e test moved to an image cell.
           8. Their sprites and icons stay until P6.7.
    2. P6.7 sweeps the rest.
       1. `CustomizationWindow.svelte`, `lib/customization.ts` (gone early, in P6.5).
       2. `GridButton`, `TintedImage`, `Tooltip`, `lib/tooltip.ts` if unused.
       3. Panel parts of `lib/theme.ts` and `lib/sprites.ts`.
    3. Assets: one stays only if the work window, OBS page or sounds import it.
       1. Expected to go: all of `assets/icons/`.
       2. Expected to go: sprites `commonBorderBookmark`, `contorlWindow`, `InputFieldBackground`, `digitsOff`, `handle`, `slider*`.
       3. `NOTICE` and wiki Assets follow.
    4. Rulka's `ru.json` and `en.json` stay as generated; unused keys are harmless.
    5. Done in P6.7.
       1. `GridButton` and `TintedImage` went earlier (P6.5, P6.6).
       2. `Tooltip` and `lib/tooltip.ts` stay: the image cells use them.
       3. `lib/theme.ts` stays: the fixed work window colors.
       4. `lib/sprites.ts` keeps only `COMMON_BORDER`.
       5. 63 assets went: all 53 icons and 10 sprites.
       6. Sprites: §13.3.2's list, `sliderFill`, `sliderShell*`, `cellBorder`.
       7. `cellBorder` was never drawn: Rulka's rule 1 uses `commonBorder`.
       8. Kept: 2 fonts, 7 sounds, `arrowLeft`, `arrowNew`, `commonBorder`.
       9. No `PORT_*` key was unused; none went.
       10. `TestAssetsAreReferenced` fails on an asset no source references.
       11. P7.4 brought `assets/icons/` back for the nav icons (§3.10).
14. Storage, unchanged.
    1. `config.json` (ADR 003), `content.json` (ADR 004).
    2. `global.json`: `{"currentLanguage": 0|1}`; first start from the OS (§16).
    3. `overlay.json` (ADR 015 §4); now written by `Settings.Save`.
15. Docs per sub-step.
    1. Each P6 sub-step updates the use cases it changes.
    2. Affected: UC-01, UC-09–UC-12, UC-15, UC-16, UC-20.
    3. Wiki: Settings-Panel, Screen-Frame, Content-Panel, Overlay, Config.
16. First-start language from the OS (P8.6, owner, 2026-12-02).
    1. Replaces Rulka's fixed RU default (ADR 013 §2.2.3, §2.2.4).
    2. First start: `global.json` is missing.
       1. OS language Russian, any region: RU.
       2. Anything else, or unknown: EN.
       3. `global.json` is written at once.
       4. Later starts keep it, even if the OS language changes.
    3. Existing file: its language wins, as before.
    4. Broken file or unknown value: the OS language.
       1. A broken file is logged and not rewritten.
       2. The next Save replaces it.
    5. Pure mapping: `global.FromLocale(tag)`; table tests.
    6. Detection: `platform.Locale()`, a tag like `ru-RU` or `""`.
       1. Linux: `LC_ALL`, `LC_MESSAGES`, `LANG`; `C`, `POSIX` skipped.
       2. macOS: the same variables, then `AppleLanguages`, then `AppleLocale`.
       3. macOS reads them by `defaults read -g`, 2 s timeout.
       4. Windows: first of `GetUserPreferredUILanguages`.
    7. The frontend is unchanged; `Settings.Get` gives the language.
       1. Before Go answers, the first frame is still Russian.
    8. The e2e bridge starts its sessions in RU, not the OS language.

## Consequences

### Positive

1. Daily controls on one page; setup out of the way.
2. Every field says what it does, in both languages.
3. One Save, one call: no race, no half-saved state.
4. The work window and OBS page still match Rulka.
5. Less code: no sprite controls, no custom scroll, no theme editors.

### Negative and risks

1. The panel no longer looked like Rulka; P8.3 restored the look (ADR 020).
2. Superseded by ADR 024: edits preview live; Save keeps them.
3. Rulka themes lose colors, files and arrow position on the next Save.
4. Closing the app with a dirty draft drops it silently.
5. Text in reference px gets small in small windows.
   1. 18 px hints are 12 screen px at 1280 × 720.
6. Many new `PORT_` strings; not Rulka's translations.

### Neutral

1. The auto-roll timer is removed (ADR 018).
2. Tints stay baked per sprite; their colors are now constant.
3. The OBS page is unchanged.
