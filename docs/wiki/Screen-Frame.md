# Screen frame

The empty module screen in Svelte (P3.1): work window, save button, control panel and tabs. Decision record: ADR 008 (`docs/architecture/008-canvas-scaling.md`).

## Files

| File | Role |
|------|------|
| `frontend/src/styles/tokens.css` | Fonts (`@font-face` for Wine Tahoma), page colors, frame sizes in reference px (the cell field comes from the state) |
| `frontend/src/lib/scaler.ts` | Unity Canvas Scaler rule: window size → scale and canvas size |
| `frontend/src/lib/sprites.ts` | 9-slice sprites and their borders (Unity l b r t → CSS t r b l) |
| `frontend/src/lib/tint.ts` | `Image.color` multiply: baked once into a canvas image (`tinted`), `feColorMatrix` filter until then |
| `frontend/src/lib/theme.ts` | Default theme tints and the fixed colors (panel, save button; `saveBorder(unsaved)`) |
| `frontend/src/lib/tabs.ts` | The six tabs, their icons and windows (tab 2: OBS overlay), click rule |
| `frontend/src/components/Sliced.svelte` | A sliced Unity Image filling its parent |
| `frontend/src/components/Screen.svelte` | The frame; mounted by `App.svelte` |
| `frontend/src/components/WorkWindow.svelte` | Work window: `RouletterBackground`, tinted `View/Border`, `RouletteStrip`; also mounted by the OBS page |

## How it works

* `Screen` renders a `Canvas` div sized in reference px (1920 wide; height follows the window aspect) and scales it with `transform: scale(s)`. Inside, CSS mirrors each RectTransform's anchors: `WorkWindow` is centred with a −247 px shift, `ControlPanel` hangs from the right edge and stretches vertically, `SaveButton` sits in the top-right corner.
* Elements carry `data-el` with Rulka's GameObject name; the Playwright test (`frontend/e2e/screen.spec.ts`) finds them by it and compares boxes with [Layout spec](Layout-Spec).
* Tooltips: `data-tooltip` holds the i18n key; `Tooltip.svelte` shows it while left ALT is held (see [Localization](Localization)).
* Closed tabs are clipped 10 px at the bottom (`TabMask`); the open tab is not, so it covers the panel's top edge.
* The work window is `WorkWindow.svelte` (P4.4, ADR 015 §14). `Screen` places it (centre anchors, −247 px shift) and passes `state`, `frame` and `onCellClick` from `App.svelte`; `WorkWindow` draws the background and frame tinted from `SPRITE_BACKGROUND_IMG` (default theme before the first state) and [Roulette strip](Roulette-Strip) over them. The [Overlay](Overlay) page mounts the same component without `onCellClick`, so both cannot drift. The box checks of `screen.spec.ts` are unchanged.
* The `window` snippet renders the open tab's window inside `Windows` (P3.4, P3.5).
* Tab 2 is empty in Rulka; the port gives it the icon `iconViewersCount` and the OBS overlay window (P4.5, ADR 016, [Overlay](Overlay)). Tabs 3 and 4 stay empty bookmarks.

## Versus the reference

At 1344×756 the frame lines up with `ref-idle-empty.png` within about one screen pixel (borders, tabs, save button). Cells and the arrow: see [Roulette strip](Roulette-Strip). Tab 1 and the tab 0 load buttons: see [Content panel](Content-Panel). The rest of tab 0, tab 5 and the Save button: see [Settings panel](Settings-Panel). Not ported at all: Rulka's main-menu icon column right of the panel and its theme switch. Its language buttons moved to tab 5 (ADR 013).
