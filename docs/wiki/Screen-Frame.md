# Screen frame

The module screen in Svelte: Rulka's work window and the port's plain panel with text navigation and the Home page. Decision records: ADR 008 (`docs/architecture/008-canvas-scaling.md`, scaling) and ADR 017 (`docs/architecture/017-simple-settings.md`, panel). The work window came in P3.1; the panel shell in P6.2; the Home page in P6.3; the Settings page in P6.5; the OBS page in P6.6.

## Files

| File | Role |
|------|------|
| `frontend/src/styles/tokens.css` | Fonts (`@font-face` for Wine Tahoma), page colors, work window sizes in reference px, panel geometry, the `--ui-*` style tokens |
| `frontend/src/lib/scaler.ts` | Unity Canvas Scaler rule: window size → scale and canvas size |
| `frontend/src/lib/sprites.ts` | 9-slice sprites and their borders (Unity l b r t → CSS t r b l) |
| `frontend/src/lib/tint.ts` | `Image.color` multiply: baked once into a canvas image (`tinted`), `feColorMatrix` filter until then |
| `frontend/src/lib/theme.ts` | Fixed tints of the work window (colors are not configurable, ADR 017 §12) |
| `frontend/src/lib/nav.ts` | The four panel pages, their i18n labels and `data-el`, the start page and the click rule |
| `frontend/src/components/Sliced.svelte` | A sliced Unity Image filling its parent |
| `frontend/src/components/Screen.svelte` | Canvas, work window, panel box, nav row and the open page; mounted by `App.svelte` |
| `frontend/src/components/WorkWindow.svelte` | Work window: `RouletterBackground`, tinted `View/Border`, `RouletteStrip`; also mounted by the OBS page |
| `frontend/src/components/HomePage.svelte` | Home: Images, Roulette and Auto-roll timer cards (P6.3) |
| `frontend/src/components/ImagesPage.svelte` | Images: load card and the image list inside the panel (P6.4; [Content panel](Content-Panel)) |
| `frontend/src/lib/home.ts` | Home rules: image count, last folder, which buttons are enabled |
| `frontend/src/components/UiCard.svelte`, `UiButton.svelte`, `UiField.svelte` | Plain style parts: card with title, text button, field with label and hint; for every new page |
| `frontend/src/components/TimerInput.svelte` | Four timer fields (d, h, m, s) in the plain style; logic in `lib/timer.ts` |
| `frontend/src/components/SettingsPage.svelte` | Settings: the eight cards of the form (P6.5; [Settings panel](Settings-Panel)) |
| `frontend/src/components/SaveBar.svelte`, `LeaveDialog.svelte` | The Save bar of Settings and OBS, below the scrolling form; the Save / Discard / Stay dialog over the panel |
| `frontend/src/components/UiNumber.svelte`, `UiRadio.svelte`, `UiCheck.svelte` | Plain style form controls (P6.5) |
| `frontend/src/components/ObsPage.svelte` | OBS: settings, status and preview cards (P6.6; [Overlay](Overlay#obs-page-in-the-app)) |

## How it works

* `Screen` renders a `Canvas` div sized in reference px (1920 wide; height follows the window aspect) and scales it with `transform: scale(s)`. Inside, CSS mirrors each RectTransform's anchors: `WorkWindow` is centred with a −247 px shift.
* Elements carry `data-el`; the Playwright test (`frontend/e2e/screen.spec.ts`) finds them by it and compares boxes. Work window boxes come from [Layout spec](Layout-Spec) and did not change in P6.
* The work window is `WorkWindow.svelte` (P4.4, ADR 015 §14). `Screen` places it (centre anchors, −247 px shift) and passes `state`, `frame` and `onCellClick` from `App.svelte`; `WorkWindow` draws the background and frame in the fixed `SPRITE_BACKGROUND_IMG` colors of `lib/theme.ts` and [Roulette strip](Roulette-Strip) over them. The [Overlay](Overlay) page mounts the same component without `onCellClick`, so both cannot drift.
* The panel (`data-el="Panel"`) is plain CSS in reference px inside the canvas: `right 20, width 480, top 20, bottom 20`, so x 1420–1900 and y 20–1060 at 16:9, the same top and bottom as the work window. It has a 1 px `--ui-line` border and `--ui-radius` corners. Rulka's `ControlPanel` sprite, the six icon tabs and the top-right Save button are gone.
* `PanelNav` is one row of four text buttons, 64 px high (its bottom line included): Home, Images, Settings, OBS (`PORT_NAV_*` in `port.json`). The open one has `aria-current="page"`, white text and a 4 px `--ui-accent` underline; the others are `--ui-muted`. Labels follow the language at once.
* `PanelPage` fills the rest (y 85–1059, 478 wide) and scrolls (`overflow-y: auto`). `Screen` renders the `panel` snippet for the open page inside a `{#key}`, so only that page is mounted; switching drops the others' local state.
* Page state lives in `Screen` (`page`, bindable); the rules are in `lib/nav.ts` (`go` ignores unknown pages).
* Since P6.5 `App.svelte` owns `page` and passes `onNavigate`: a nav click asks it first, so leaving Settings or OBS with unsaved edits opens the leave dialog ([Settings panel](Settings-Panel#leaving-a-page)). The `dialog` snippet renders over the panel.

## Home page

P6.3 (ADR 017 §5). `HomePage.svelte` fills `PanelPage` (`min-height: 100%`, `--ui-gap` padding) with three `UiCard`s. At 16:9 they fit without scrolling.

| Card | Controls | Calls |
|------|----------|-------|
| `HomeImages` | `LoadFolder`, `LoadImage`; `ImageCount`; `LastFolder` (ellipsis, full path as `title`, "None yet" before a load) | `OpenFolder`, `OpenFile` |
| `HomeRoulette` | `Roll` (primary), `Stop`, `DeleteWinner`, `Shuffle` | `Spin`, `Stop` (after the stop click), `DeleteWinner`, `Regenerate` |
| `HomeTimer` | `TimerClock`; `TimerToggle` (Start / Pause), `TimerStop`; `TimerUp` / `TimerDown`; `TimerPeriod` with its hint | `SetTimerClock`, `TimerToggle`, `TimerStop`, `TimerSwitchDirection`, `SetTimerPeriod` |

* `App.svelte` passes the state and the same actions the old `MainWindow` had. `stop()` plays `SOUND_BUTTON_STOP_CLICK_IMG` first; Delete winner plays nothing. Timer sounds stay in `App.svelte` (`TimerSounds`).
* Disabled: load buttons and Roll while `state.loading`; Delete winner while `state.winner` is empty (`lib/home.ts`). Go clears the winner on a spin and after a delete.
* Direction: the current way has `aria-pressed="true"` and an accent frame; a click on the other button calls `TimerSwitchDirection`, a click on the current one does nothing.
* `TimerInput` keeps `TimerFields`' rules: two digits, every keystroke sends all four fields, the typed text stays while focused, Go's value on blur. Each field has its unit after it (`PORT_TIMER_DAYS` …).
* `UiButton` is text only (`white-space: nowrap`): primary = accent fill, pressed = accent frame, disabled = 40 % opacity. The "Delete winner" row sizes buttons by their text (`.row.fit`), since the Russian label is long.
* Text: `PORT_HOME_*` and `PORT_TIMER_*` in `port.json`.

## Pages and the Save bar

Since P6.6 every page is a plain-style page; no old Rulka window is hosted (ADR 017 §13.1).

| Page | Component | Save bar |
|------|-----------|----------|
| Home | `HomePage` | no |
| Images | `ImagesPage` ([Content panel](Content-Panel)) | no |
| Settings | `SettingsPage` ([Settings panel](Settings-Panel)) | yes |
| OBS | `ObsPage` ([Overlay](Overlay#obs-page-in-the-app)) | yes |

* Every page lives in the page's flow; nothing is placed against the panel, so nothing covers the work window.
* `LegacyWindow` and the `--legacy-*` tokens (Rulka's `Windows` rect, x 1435, y 85, 404 × 960) went in P6.6; `lib/nav.ts` and `Screen` never used that rect.
* On Settings and OBS, `App.svelte` wraps the page and the bar in a `.form` column of the page's full height: the page scrolls in `FormScroll`, the bar sits below it at the panel bottom and never scrolls (P7.1).
* No `position: sticky` there: under the canvas `transform: scale()` WebKit (the macOS and Linux webviews) placed a sticky bar mid-form at scale < 1 and below the panel at scale > 1. `e2e/savebar.spec.ts` checks the bar box at 16:9, 16:10, 4:3 and 21:9 in Chromium and WebKit (Playwright project `webkit`).
* The panel has no ALT tooltips; only the work window's image cells keep theirs.

## Versus the reference

At 1344×756 the work window lines up with `ref-idle-empty.png` within about one screen pixel. Cells and the arrow: see [Roulette strip](Roulette-Strip). The panel no longer copies Rulka (ADR 017). The old list's `ref-list-tab.png` check went with it in P6.4; the customization window's `ref-settings-customization.png` check went with it in P6.5.
