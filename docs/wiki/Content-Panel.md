# Content panel

Tab 1 of the control panel (`ContentViewerWindow`) and the two load buttons of tab 0 (P3.4). Decision record: ADR 011 (`docs/architecture/011-content-list-scroll.md`).

## Files

| File | Role |
|------|------|
| `frontend/src/lib/contentList.ts` | Row geometry, the Unity scroll rule, scrollbar handle, button grid and button table |
| `frontend/src/components/ContentPanel.svelte` | The tab 1 window and the `Viewer` list over the work area |
| `frontend/src/components/HomePage.svelte` | Since P6.3 Home's "Load folder" and "Load image" replace tab 0's `OpenFolderButton` and `OpenFileButton` ([Screen frame](Screen-Frame#home-page)) |
| `frontend/src/components/GridButton.svelte` | A 64×64 icon button on the 68 px window grid |
| `frontend/src/components/Scrollbar.svelte` | A Unity vertical scrollbar: sliced track and handle, drag in reference px |
| `frontend/src/lib/backend.ts` | `content.openFile/openFolder/remove/clear` call the bindings |

## How it works

* Since P6.2 `App.svelte` hosts tab 0 on the Home page and tab 1 on the Images page ([Screen frame](Screen-Frame#p62-stop-gap)). Only the open page is mounted, so the list starts at the top after a page switch.
* `Viewer` sits inside `ContentViewerWindow` but is placed over `WorkWindow` (centre anchors, pos −924.5,25), so it covers the roulette only while tab 1 is open.
* Rows come from `state.items`: number (1-based), name, thumbnail (`imageUrl(id)`, `object-fit: contain` in 250×90), remove button → `Remove(i)`. Go owns the list; the panel only renders the next state event.
* Thumbnails follow image filtering (`imageParameters.filtation`) like the cells.
* Buttons: tab 1 `OpenFileButton` → `OpenFile`, `SaveFileButton` (Rulka's name; it opens a folder) → `OpenFolder`, `ClearButton` → `Clear`. Tab 0 `OpenFileButton`/`OpenFolderButton` call the same bindings.
* `data-el` keeps Rulka's names. The list's save button is `ContentViewerWindow/SaveButton`, since the screen has its own `SaveButton`.

## Scrolling

Rulka's list `Content` has its pivot at its centre, so Unity grows and shrinks it around the view's centre:

* A list shorter than the view sits vertically centred.
* A fresh load shows the middle of a long list. With ten images the top shows row 2, as in `ref-list-tab.png`.
* Removing a row keeps the centre where it was, then the elastic ScrollRect pulls the ends back in.
* `settle`, `nextScroll`, `handle`, `drag` and `wheel` in `contentList.ts` model this; the view and track heights are measured, since they stretch with the window.
* The wheel scrolls by the browser's pixel delta. Rulka's sensitivity is 1 and its wheel did not reach the list under Wine, so this is not matched.

## Load results

* Rulka shows no message for a busy load (it ignores the click) or for files that fail to decode (dropped silently). The port shows nothing either; `LoadResult` is dropped.
* Rulka shows a loading cursor (`CursorManager.StartLoading`) while images load. The port sets `cursor: progress` on the page while `state.loading` is true.
* A cancelled picker clears the list (bindings call `Clear()`), as in Rulka.

## Deferred: saved lists

`ContentViewer` is a `DataStore<ContentList>`: it saves the list as `images\<name>.json` plus PNG copies, lists the saved ones as `TextFileButton` rows in `StoreWindow`, and loads the favourite one on start. P2 has no backend for this, so these controls are drawn at their spec places but do nothing:

* `FileName` input (18 chars, placeholder "...").
* `ContentViewerWindow/SaveButton` (`SaveFile(0)`), marked `data-inert`.
* `StoreWindow`: empty view and a full-height scrollbar handle.

## Versus the reference

At 1344×756 with the ten reference images, `frontend/e2e/content.spec.ts` matches `ref-list-tab.png` within 3 screen px: row outlines, thumbnails of rows 2 and 3, the remove button, the green handle (y 90–666) and the store scrollbar. Visible differences: the save-settings border is blue (the reference has an unsaved change, red); Rulka's main-menu column and theme switch are not ported.
