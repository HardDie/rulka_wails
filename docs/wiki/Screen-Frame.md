# Screen frame

The module screen in Svelte: Rulka's work window and the port's plain panel with text navigation. Decision records: ADR 008 (`docs/architecture/008-canvas-scaling.md`, scaling) and ADR 017 (`docs/architecture/017-simple-settings.md`, panel). The work window came in P3.1; the panel shell in P6.2.

## Files

| File | Role |
|------|------|
| `frontend/src/styles/tokens.css` | Fonts (`@font-face` for Wine Tahoma), page colors, work window sizes in reference px, panel geometry, the `--ui-*` style tokens |
| `frontend/src/lib/scaler.ts` | Unity Canvas Scaler rule: window size → scale and canvas size |
| `frontend/src/lib/sprites.ts` | 9-slice sprites and their borders (Unity l b r t → CSS t r b l) |
| `frontend/src/lib/tint.ts` | `Image.color` multiply: baked once into a canvas image (`tinted`), `feColorMatrix` filter until then |
| `frontend/src/lib/theme.ts` | Default theme tints and the fixed colors of the old windows |
| `frontend/src/lib/nav.ts` | The four panel pages, their i18n labels and `data-el`, the start page and the click rule |
| `frontend/src/components/Sliced.svelte` | A sliced Unity Image filling its parent |
| `frontend/src/components/Screen.svelte` | Canvas, work window, panel box, nav row and the open page; mounted by `App.svelte` |
| `frontend/src/components/WorkWindow.svelte` | Work window: `RouletterBackground`, tinted `View/Border`, `RouletteStrip`; also mounted by the OBS page |
| `frontend/src/components/LegacyWindow.svelte` | P6.2 stop-gap: hosts an old Rulka-style window at Rulka's `Windows` rect |
| `frontend/src/components/PlainSave.svelte` | P6.2 stop-gap: a text "Save changes" button calling `SaveConfig` |

## How it works

* `Screen` renders a `Canvas` div sized in reference px (1920 wide; height follows the window aspect) and scales it with `transform: scale(s)`. Inside, CSS mirrors each RectTransform's anchors: `WorkWindow` is centred with a −247 px shift.
* Elements carry `data-el`; the Playwright test (`frontend/e2e/screen.spec.ts`) finds them by it and compares boxes. Work window boxes come from [Layout spec](Layout-Spec) and did not change in P6.
* The work window is `WorkWindow.svelte` (P4.4, ADR 015 §14). `Screen` places it (centre anchors, −247 px shift) and passes `state`, `frame` and `onCellClick` from `App.svelte`; `WorkWindow` draws the background and frame tinted from `SPRITE_BACKGROUND_IMG` (default theme before the first state) and [Roulette strip](Roulette-Strip) over them. The [Overlay](Overlay) page mounts the same component without `onCellClick`, so both cannot drift.
* The panel (`data-el="Panel"`) is plain CSS in reference px inside the canvas: `right 20, width 480, top 20, bottom 20`, so x 1420–1900 and y 20–1060 at 16:9, the same top and bottom as the work window. It has a 1 px `--ui-line` border and `--ui-radius` corners. Rulka's `ControlPanel` sprite, the six icon tabs and the top-right Save button are gone.
* `PanelNav` is one row of four text buttons, 64 px high (its bottom line included): Home, Images, Settings, OBS (`PORT_NAV_*` in `port.json`). The open one has `aria-current="page"`, white text and a 4 px `--ui-accent` underline; the others are `--ui-muted`. Labels follow the language at once.
* `PanelPage` fills the rest (y 85–1059, 478 wide) and scrolls (`overflow-y: auto`). `Screen` renders the `panel` snippet for the open page inside a `{#key}`, so only that page is mounted; switching drops the others' local state.
* Page state lives in `Screen` (`page`, bindable); the rules are in `lib/nav.ts` (`go` ignores unknown pages).

## P6.2 stop-gap

Until P6.3–P6.6 build the real pages, each page hosts the old window (ADR 017 §13.1):

| Page | Hosted window | Plain Save |
|------|---------------|------------|
| Home | `MainWindow` (load, roll, timer and the eight number fields) | yes |
| Images | `ContentPanel` (its `Viewer` still covers the work window) | no |
| Settings | `CustomizationWindow` (sprites, arrows, padding, sounds, language) | yes |
| OBS | `ObsWindow` with its preview | no |

* `LegacyWindow` puts the window at Rulka's `Windows` rect (x 1435, y 85, 404 × 960). So every old window keeps its layout and its spec-box tests.
* It is positioned against the panel, not against the scrolling `PanelPage` (which is not positioned). An absolute box whose containing block lies outside a scroll container is not clipped by it, so the content list's `Viewer` still reaches over the work window.
* `PlainSave` sits at the panel's bottom right (`--ui-gap` inset): "Save changes", accent filled with "Unsaved changes" while `state.unsaved`. It replaces the old top-right Save button and calls the same `SaveConfig`. It is on Home too, because Home still holds number fields.
* ALT tooltips still work inside the hosted windows; the nav and `PlainSave` have none.

## Versus the reference

At 1344×756 the work window lines up with `ref-idle-empty.png` within about one screen pixel. Cells and the arrow: see [Roulette strip](Roulette-Strip). The panel no longer copies Rulka (ADR 017); the hosted old windows still match their references: see [Content panel](Content-Panel) and [Settings panel](Settings-Panel).
