# 7. Wails bindings

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. P2.7 exposes `internal/roulette` to the Svelte frontend.
2. The frontend needs:
   1. Actions: load, spin, stop, delete winner, settings.
   2. Every new `State`, pushed.
   3. Native folder and file pickers.
   4. The image bytes of loaded entries.
3. The webview cannot read local files by path.
4. The OBS page (P4) needs the same images over HTTP.
5. Tests must run without a Wails window.

## Considered options

1. **Images: AssetServer `Handler` serving `/img/{id}`**
   1. Won.
   2. Plain `<img src="/img/12">` in the window.
   3. Only IDs the service knows are served; no path reaches the disk.
   4. The same `http.Handler` mounts in the OBS server.
2. **Images: a binding returning base64 data URLs**
   1. Lost.
   2. Large images go through JSON, one call per image.
   3. The OBS page would need another path anyway.
3. **Images: serve files by absolute path**
   1. Lost.
   2. Any file on disk would be readable by the page.
4. **Runtime: call `wails/runtime` directly in bindings**
   1. Lost.
   2. It needs a live Wails context; tests would need a window.
5. **Runtime: small `Runtime` interface**
   1. Won.
   2. Tests pass a fake; the app passes `WailsRuntime`.

## Decision

Use options 1 and 5.

1. Package `bindings`, struct `Roulette`.
   1. One thin method per service action.
   2. `State()` gives the first snapshot.
   3. `OpenFolder()` and `OpenFile()` run the pickers.
2. Events.
   1. Name: `roulette:state`, `bindings.StateEvent`.
   2. Payload: the full `roulette.State`.
   3. `bindings.Forward` subscribes; the app calls it on startup.
3. Runtime.
   1. Interface: `EventsEmit`, `OpenDirectoryDialog`, `OpenFileDialog`.
   2. `WailsRuntime` gets its context in `OnStartup`.
   3. Before that, events are dropped and dialogs fail.
   4. `ClipboardSetText` too, for the overlay URL (ADR 016).
4. Pickers.
   1. They open in the last folder, if it still exists.
   2. Titles as in Rulka: "Select Folder", "Select Image".
   3. File filter: `*.png;*.jpg`.
   4. Cancel calls `Service.Clear()`: the list empties, as in Rulka.
   5. During a load, no picker opens; the result says `busy`.
   6. A picker that returns during a load is ignored the same way.
5. Images.
   1. Package `internal/media`, `Handler(lookup)`.
   2. `GET /img/{id}` serves the file of entry `id`.
   3. `Service.Entry(id)` is the lookup.
   4. Unknown IDs, other paths and non-files give 404.
   5. `wails dev`: a Vite plugin answers `/img/` with 404.
      1. Else Vite's SPA fallback sends `index.html` to `<img>`.
      2. Wails then asks the Go `Handler`.
   6. Images over 1600 px are sent scaled down, as Rulka shows them.
      1. Full-size photos stalled the spin in WebKit (decode on scroll-in).
      2. Scaled bytes stay in a 256 MB LRU, keyed by path, size and mtime.
      3. JPEG stays JPEG; anything else becomes PNG, alpha kept.
6. Frontend names.
   1. `frontend/src/lib/backend.ts` repeats the event name; `model.ts` the prefix.
   2. A Go test checks they match.
7. Generated `frontend/wailsjs/go/` is committed.
   1. The type check imports it.
8. Struct `Global` binds `internal/global`: the UI language (ADR 013).
9. Struct `Overlay` binds the overlay server and `overlay.json` (ADR 016).
   1. Event `overlay:status`, `bindings.OverlayStatusEvent`.
10. Changed by [ADR 017](017-simple-settings.md), from P6.5.
    1. Struct `Settings`: `Get` and `Save` of one form.
    2. Live setters go: `UpdateConfig`, `Rotate`, `SetCellCount`, `SaveConfig`.
    3. `Overlay` keeps `Status`, `URL`, `CopyURL`; `Global` goes.
11. Struct `Update` binds the self-updater ([ADR 021](021-self-update.md)).
    1. Event `update:status`, `bindings.UpdateStatusEvent`.
    2. `WailsRuntime.Quit` closes the app for a restart.

## Consequences

### Positive

1. Bindings are tested with a fake runtime, a real service and temp files.
2. One image handler for the window and the OBS page.
3. Image bytes never pass through JSON.

### Negative and risks

1. Images over 1600 px are scaled in Go on first request.
   1. Costs CPU once per image; the LRU keeps the result.
2. Rulka empties the list view before the dialog opens.
   1. The port keeps it until the dialog is cancelled.
   2. The dialog is modal, so the difference is hardly visible.
3. Every state change sends the full state over the Wails bridge.

### Neutral

1. Last folder is saved after each load, not on shutdown.
2. Shutdown stops events and the spin timer.
