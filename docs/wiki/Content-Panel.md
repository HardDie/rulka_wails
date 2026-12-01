# Content panel

The Images page of the panel (P6.4); since P7.2 it is the only place that loads images (ADR 018). Decision record: ADR 017 §6 (`docs/architecture/017-simple-settings.md`). It replaced Rulka's tab 1 window (`ContentViewerWindow`) and its `Viewer` list over the work window (P3.4, ADR 011, now superseded).

## Files

| File | Role |
|------|------|
| `frontend/src/components/ImagesPage.svelte` | The Images page: load card, the list, the empty text |
| `frontend/src/lib/home.ts` | Pure rules: `imageCount`, `canLoad`, `canClear`, `thumbRendering` |
| `frontend/src/lib/backend.ts` | `content.openFile/openFolder/remove/clear` call the bindings |

## How it works

* `App.svelte` renders `ImagesPage` on the Images page with the roulette state and the four content actions. Only the open page is mounted, so the list starts at the top after a page switch.
* Card `ImagesLoad` ("Image list"): `ImagesLoadFolder` → `OpenFolder`, `ImagesLoadImage` → `OpenFile`, `ImagesClear` → `Clear`, then the count (`ImagesCount`). Load buttons wait for a running load; Clear also needs a non-empty list.
* Below it, `ImageList` is an `<ol>` with `overflow-y: auto` that fills the rest of the page: native scroll, top-aligned, and the card stays in view while it scrolls. The page itself does not scroll.
* Rows (`ImageRow`, `data-id` = entry ID) come from `state.items`: number (1-based, `ImageNumber`), thumbnail (`ImageThumb`, 112×63, `object-fit: contain`, `imageUrl(id)`), name (`ImageName`, ellipsis, full name as `title`), and a text "Remove" button (`ImageRemove`) → `Remove(i)`. Go owns the list; the page only renders the next state event, so numbers follow after a removal.
* Thumbnails follow image filtering (`imageParameters.filtation`): `image-rendering` `auto` when on, `pixelated` when off, like the cells.
* Thumbnails are `loading="lazy"` and `decoding="async"`. P3.4 saw lazy images hang while the old list was mounted but hidden; now only the open page is mounted, and `images.spec.ts` checks that the first and, after scrolling, the 300th thumbnail load. The server caps `/img/{id}` at 1600 px.
* 300 rows render and scroll without windowing; none was added.
* Since P8.3 (ADR 020) the list has no frame of its own; each row is a Rulka list row: `commonBorder` tinted `#133b17` (Rulka's `ContentElementView`), 4 px apart.
* An empty list shows one line, `ImagesEmpty` ("No images loaded").
* Text: `PORT_IMAGES_*` in `port.json`; the load buttons and the count label reuse `PORT_HOME_*`.

## Load results

* Rulka shows no message for a busy load (it ignores the click) or for files that fail to decode (dropped silently). The port shows nothing either; `LoadResult` is dropped.
* Rulka shows a loading cursor (`CursorManager.StartLoading`) while images load. The port sets `cursor: progress` on the page while `state.loading` is true.
* A cancelled picker clears the list (bindings call `Clear()`), as in Rulka (UC-06). The e2e mock does the same when `window.__wailsPickerCancel` is set.

## Dropped: saved lists

Rulka's `ContentViewer` is a `DataStore<ContentList>` that saves named lists (`FileName`, the list's save button, `StoreWindow`). The port never had a backend for it; P3.4 drew the controls inert. They went with the old window in P6.4.

## Tests

* Vitest: `ImagesPage.test.ts`, `lib/home.test.ts`.
* Playwright: `frontend/e2e/images.spec.ts` (load, remove, clear, picker cancel, the work window stays uncovered, a 300-row list scrolls inside the panel). Set `IMAGES_SHOT` to a PNG path for a 1920×1080 screenshot with ten images.
