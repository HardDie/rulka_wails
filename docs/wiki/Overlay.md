# Overlay

The HTTP server for the OBS Browser Source page (P4.2), its state stream `/events` (P4.3) and the page `overlay.html` (P4.4). Decision record: ADR 015 (`docs/architecture/015-obs-overlay.md`). Scenarios: UC-19 (view in OBS), UC-20 (set up from the app), UC-21 (preview in the app). The OBS page of the app's panel (P6.6): ADR 017 §11 and [OBS page in the app](#obs-page-in-the-app) below.

## Files

| File | Role |
|------|------|
| `internal/overlay/handler.go` | `Handler(images, page, events)`: routes, method and Host checks; `HostAllowed` |
| `internal/overlay/server.go` | `Server`: `Start`, `Stop`, `SetPort`, `Status`; `PageURL` |
| `internal/overlay/stream.go` | `Stream`: `GET /events` SSE, per-client mailbox, event format |
| `internal/overlay/sanitize.go` | `Sanitize`: `roulette.State` to `PageState` without paths, `lastFolder` and `at` |
| `internal/overlay/settings.go` | `overlay.json`: `Settings`, `Default`, `Load`, `Save`, `DefaultPath` |
| `app.go` | Loads `overlay.json`, builds the server with the window's image handler and the service as `Source`, starts it if enabled, stops it on shutdown |
| `main.go` | Passes `fs.Sub(assets, "frontend/dist")` as the page files |
| `internal/overlay/e2eserver` | Test-only command for Playwright: the real server plus a control API (below) and the app bridge ([E2E](E2E)) |
| `frontend/overlay.html`, `src/overlay.ts` | Second Vite entry; mounts `Overlay.svelte` |
| `frontend/src/Overlay.svelte` | The page: `WorkWindow`, scale, animator, sounds |
| `frontend/src/components/WorkWindow.svelte` | Background, frame and `RouletteStrip`; shared with the app window ([Screen frame](Screen-Frame)) |
| `frontend/src/lib/overlay.ts` | Pure helpers: `pageScale`, `placeWindow`, `soundOn`, `Skew`, `followStream` |
| `bindings/overlay.go` | `bindings.Overlay`: `Status`, `URL`, `CopyURL`; `OverlayStatus(rt)` sends `overlay:status` |
| `bindings/settings.go` | `Settings.Save` applies `enabled` and `port` with the rest of the form and writes `overlay.json` (P6.5, ADR 017 §7) |
| `frontend/src/components/ObsPage.svelte` | The panel's OBS page: Enabled, Port, status, URL, Copy, preview (P6.6) |
| `frontend/src/lib/obs.ts` | Pure: status type and defaults, status label, preview aspect and URL |
| `frontend/src/components/ObsPreview.svelte` | The "Preview" card: the page in an iframe, or a placeholder (P4.6) |

The package has no Wails import.

## Routes

Every request first passes two checks:

* `Host` must be an IP literal or `localhost` (any case, any port). Anything else is 403; this blocks DNS rebinding.
* The method must be `GET` or `HEAD`. Anything else is 405 with `Allow: GET, HEAD`, on every path.

| Path | Response |
|------|----------|
| `/` | `overlay.html` from the build, `Cache-Control: no-cache`; 503 if the build has no `overlay.html` yet |
| `/assets/*` | A regular file under `assets/` of the build; folders and missing files 404, no listing, no redirect |
| `/img/{id}` | `{id}` all digits: passed to the `media` handler, the same instance as the window's (1600 px cap, LRU) |
| `/events` | The state stream (below); 404 if the server has no `Source` |
| anything else | 404, including `/index.html` (it needs the Wails bridge) |

The router is a plain `switch` on the path, not `http.ServeMux`: the mux answers `..` paths with a 301 to the cleaned path, while the overlay answers 404. Names go through `fs.ValidPath`, so `..`, `.`, empty elements and backslashes are refused. All responses carry `X-Content-Type-Options: nosniff`; no CORS headers.

A build without `overlay.html` (an old `dist/`) answers `/` with 503 "overlay page not built"; `npm run build` emits it.

## Server

`New(Options{Host, Port, Images, Page, OnStatus, Logf})` builds a stopped server; a bad host or port becomes the default. `Status()` returns `{state, host, port, url, error}` with state `stopped`, `running` or `error`.

* `Start` listens on `host:port`. Already running: no-op. A busy port gives state `error`, the message in `error`, and the error is returned. No fallback port.
* `Stop` shuts the `http.Server` down, waiting up to 2 s for open requests. Connections that never sent a request (browser preconnects) are closed at once; `Shutdown` alone would wait 5 s for them. A connection accepted just before the listener closed may report `StateNew` after that sweep; it is closed when it does.
* `SetPort(p)`: `p` outside 1024–65535 is an error and changes nothing. Running: the new port opens first, then the old one closes; if the new port fails, the old listener stays, the error is returned and the status stays `running` with the message in `error` (cleared by the next good start or port change). Stopped: the port is kept for the next `Start`. After a failed start: it tries the new port at once.
* `OnStatus` gets each status change, called outside the lock. `app.go` passes `bindings.OverlayStatus(rt)`, which forwards it as the Wails event `overlay:status`.
* `PageURL(host, port)` is the URL for OBS; `0.0.0.0` or `::` show `127.0.0.1`.
* A host that is not loopback is logged as a warning on start: the page is reachable from the network.

## State stream

`GET /events` answers `Content-Type: text/event-stream`, `Cache-Control: no-store`. `HEAD` gets the headers only. The stream looks like this:

```
retry: 1000

event: state
data: {"at":1700000000123.456,"version":7,"items":[{"id":1,"name":"cat","width":800,"height":600}],...}

event: time
data: {"at":1700000015123.456}

```

* On connect: `retry: 1000`, then one `state` with the current snapshot. Then a `state` per service change and a `time` every 15 s (`KeepAlive`).
* `data` is `PageState`: `roulette.State` without `lastFolder`, without `items[].path` and `strip.retained[].path` (the keys are absent), with each `config.customSounds[].filePath` replaced by `FileKey(path)` (a short hash), and with `at` first. `at` is the server clock in Unix ms, taken just before the event is written, for the page's skew estimate (ADR 015 §12). The snapshot's own `at` is not sent.
* Each client has a one-slot mailbox. `OnChange` only puts the state there; a newer state replaces a pending one, and the writer skips states not newer than the last it sent. A client that does not read never blocks the service; it gets the newest state when it reads again.
* A state is sanitized and encoded once, on first use, and the bytes are shared by every client. The stream is subscribed to the service only while at least one client is open.
* The handler joins the mailbox first, then puts the `State()` snapshot: no change between the two is lost, and the newer of the two wins.
* A stream ends when the client leaves or its request context is cancelled. Each `http.Server` gets a `BaseContext` that its `RegisterOnShutdown` hook cancels, so `Stop` and the old port of `SetPort` end their streams at once instead of waiting `ShutdownTimeout`. A write stuck on a slow client is cut by a write deadline set on cancel.
* `Options.Now` and `Options.Tick` replace the clock and the keep-alive ticker in tests.

## Page

`npm run build` has two inputs (`vite.config.ts`): `index.html` for the app and `overlay.html` for OBS. Both land in `frontend/dist/` and reference `/assets/*`; the server serves `/` from `overlay.html` and `/assets/*` from the same folder. Shared code (strip, animator, sounds) is one chunk. `wails build` embeds both pages; the window never loads `overlay.html`.

The page imports neither `backend.ts` nor `wailsjs/` (except erased type imports); `src/overlay.test.ts` walks the import graph from `src/overlay.ts` and fails if it reaches them.

* **Layout.** Only `WorkWindow`, `width` × 1040 reference px, in a box with `transform: scale(s)` from its top-left corner, placed at `((W − width·s) / 2, (H − 1040 s) / 2)`. `pageWidth` gives the width: `1040 · W / H`, clamped to 1386–2586; 1386 with a valid `?scale=` (ADR 025). `widen` grows only the state's cell area, so cells, arrows and motion keep their size and centre. The rest of the viewport is `--color-bg`; overflow is clipped. `data-el="OverlayWindow"` is the scaled box.
* **Scale.** `?scale=n`: `Number(n)`, valid when finite and `0 < n ≤ 10`. Otherwise the fit `min(W / width, H / 1040)`, and a console warning if the parameter was present.
* **Stream.** `followStream('/events')`: on every `open` the next `state` is taken as is (the app may have restarted with lower versions); later states must pass `newer()` from `model.ts`. `EventSource` reconnects by itself after `retry: 1000`; when it gives up (readyState `CLOSED`, e.g. the server answered 503), the client opens a new one after 1 s.
* **Clock.** Every `state` and `time` event's `at` goes to `Skew.add`: sample `at − Date.now()`; the estimate is the largest sample of the last 60 s (least network delay), 0 before the first. The `Animator` gets `Skew.clock()`: `Date.now() + skew`. A page joining mid-spin draws `offset(plan, now − startedAt)` at once.
* **Clicks.** `RouletteStrip` gets no `onCellClick`: no `CellHit` buttons, nothing changes state.
* **Sounds.** `Sound` with `defaultAudio()` (Web Audio), the same clips, own files from `/sound/{id}` (ADR 022) and `customSounds` volumes; `spinSounds` for roll, ticks and winner; background music from the start. A `pointerdown` calls `Sound.unlock` for a browser tab that blocked autoplay. `?sound=0`: no `Sound` at all.
* **Not on the page.** Tooltips, i18n text, fonts in use, the panel, the Save button.

## Settings file

`<UserConfigDir>/Rulka/overlay.json`:

```json
{
  "enabled": false,
  "port": 4747,
  "host": "127.0.0.1"
}
```

* Missing file: defaults. Broken file: defaults, and the error is logged by `app.go`.
* Fields left out keep their defaults. A port outside 1024–65535 becomes 4747; a host that is not an IP literal becomes `127.0.0.1`.
* `Save` writes a temp file and renames it, as `global.json` does.
* The app reads it at startup. `Settings.Save` writes it with the rest of the form (P6.5); the host is never written from the UI.

## OBS page in the app

The panel's OBS page (P6.6, ADR 017 §11). Panel parts (`UiCard`, `UiCheck`, `UiNumber`, `UiButton`) in Rulka's look since P8.3 (ADR 020). Four cards, top to bottom:

| Card `data-el` | Contents |
|----------------|----------|
| `ObsSettings` | `ObsEnabled` checkbox; `portField` row: label "Port", then `port` (`UiNumber`); `port/Error` "Allowed: 1024–65535"; one hint `ObsSettingsHint` |
| `ObsStatusCard` | Row `ObsStatusRow`: `ObsStatus` (dot and state name, `data-state`) and `ObsUrl`; `ObsError`; `ObsCopy` button and `ObsCopied`; hint `ObsSoundHint` |
| `ObsSizeCard` | `ObsShape` radios (16:9, 4:3, Custom), `ObsSizeHint`, `sourceWidth` and `sourceHeight` (text, or `UiNumber` for Custom), `ObsSize/Error` |
| `ObsPreviewCard` | `ObsPreview` ([Preview](#preview) below) |

The page scrolls above the Save bar, which stays at the panel bottom ([Screen frame](Screen-Frame#pages-and-the-save-bar)). At 1920 × 1080 the first three cards fit above it and the preview scrolls into view, in RU and EN (`obs.spec.ts`).

* **Enabled and Port.** Draft fields (`withOverlay`, `PORT` of `lib/form.ts`); the Save bar sends the form ([Settings panel](Settings-Panel#save-model)). `Settings.Save` sets the port, then starts or stops the server, then writes `overlay.json`. A start failure (busy port) is not a Save error: it shows as status `error`; the setting stays on, so the next app start tries again.
* **Port field.** Digits only, never clamped. Empty or outside 1024–65535 (`LIMITS.port`): red border, the range text, Save disabled. Go saves the port the server has afterwards: a busy new port while running keeps the old one, and the field shows it after Save.
* **Status and URL.** The applied server, not the draft. `obs.watch` takes `Status()` once, then every `overlay:status` event; an event that arrives first wins over the late snapshot. Dot: a 14 px square with a 2 px black edge (P8.3); stopped `--ui-muted`, running `--ui-accent`, error `--ui-danger`. `status.url`: `0.0.0.0` and `::` show `127.0.0.1` (`PageURL`); selectable.
* **Copy URL.** Go's `CopyURL` (Wails clipboard); "Copied" for 1.5 s when it resolves; nothing on failure.
* **Size.** A helper, not a setting (ADR 025): it shows the numbers for the OBS source and shapes the preview. State lives in `ObsPage`; presets, limits and `previewSize` in `lib/obs.ts`.
* **Hint.** Sounds twice: `?sound=0` (UC-20).
* **Strings.** `PORT_OBS_*` keys in `frontend/src/i18n/port.json`. No tooltips.
* `TestFrontendOverlayLimits` (`app_test.go`) checks the status defaults in `obs.ts`; `TestFrontendLimits` the port range in `form.ts`; `TestFrontendNames` `OVERLAY_STATUS_EVENT`.
* Before P6.6 this was ADR 016's Rulka-style window in tab 2 (`ObsWindow`, `PortField`, grid buttons with `usersOn` / `usersOff` / `saveTxt`).

## Preview

The "Preview" card shows the OBS page itself (P4.6, ADR 017 §11.3, UC-21).

| `data-el` | Box | What |
|-----------|-----|------|
| `ObsPreview` | card width × the chosen aspect | The pane: the "Size" card's aspect at the card's inner width, at most 600 px high (390 px at 1920 wide since P8.3: the card has a 14 px Rulka ring and 4 px padding a side) |
| `ObsPreviewFrame` | the pane | `<iframe>` of `previewUrl(status)`: `status.url` with `sound=0`; `pointer-events: none`, `tabindex=-1` |
| `ObsPreviewOff` | the pane | Placeholder: Rulka's `contorlWindow` frame (P8.3), muted text `PORT_OBS_PREVIEW_OFF` |

* **When.** `previewUrl` returns the URL only for state `running` (an `error` text with it is fine: the old port still serves). Only the open panel page is mounted, so the iframe and its `/events` stream go away on any other page.
* **Size.** The page fills the iframe viewport as it fills an OBS source of that aspect, scaled. No `?scale=` is passed. The app's own canvas scale applies on top, as for every window.
* **Why an iframe works in the built app.** The app page is `wails://wails/` on macOS and Linux and `http://wails.localhost/` on Windows (Wails v2.17.1 `internal/frontend/desktop/*/frontend.go`). None is a secure context, so an `http://127.0.0.1` frame is not mixed content. Wails sets no CSP or frame headers; the overlay server sends no `X-Frame-Options`, and its Host check passes `127.0.0.1:<port>`. ATS does not cover IP-literal hosts. Checked in a `wails build` on macOS (P4.6): with an enabled `overlay.json` under a temp `HOME` and the OBS controls open, the WebKit networking process loaded the page and kept `/events` open (a 15 s `time` event went out on it). Linux and Windows were not run.
* **Fallback.** If a webview blocks the iframe, render `WorkWindow` from the app's own state at the same box (ADR 016 option 12).

## Tests

* `handler_test.go`: routes, HEAD, 405 on every path, 403 Host table, path traversal (`..`, `%2e%2e`, `%2f`, `%5c`, double slash) returns 404, missing build.
* `server_test.go`: real listeners on free ports: start, stop, restart, busy port, port change while running / stopped / after an error, busy new port keeps the old one, invalid ports, concurrency under `-race`.
* `settings_test.go`: defaults, validation, load and save errors.
* `stream_test.go`: `Sanitize` (no paths, every other key kept), exact SSE lines, mailbox; real listener: two clients get the same events, the real service, reconnect and restart give a fresh snapshot, `Stop` and `SetPort` close streams within a second, keep-alive with a fake ticker, a non-reading client does not block 300 large changes and then gets the newest, encode errors are skipped.
* `frontend/src/lib/overlay.test.ts`: scale parse and fit, centring, `?sound=`, skew (largest sample, 60 s window), stream client (snapshot, newer-only, accept after reopen with restarted versions, reopen after `CLOSED`, close).
* `frontend/src/Overlay.test.ts`: the page with a fake stream and audio: no panel, fit, `?scale=`, a spin on a skewed clock, sounds, `?sound=0`. `src/components/WorkWindow.test.ts`: frame, tint, strip, clicks only with `onCellClick`. `src/overlay.test.ts`: import graph.
* `frontend/e2e/overlay-server.spec.ts` (Playwright project `overlay`): against the real Go server (below). Boxes of `WorkWindow`, `View`, `RouletterBackground`, `Border`, `CellsContainer` equal the app's (from `screen.spec.ts`) moved to the window corner, at 1386 × 1040, at `?scale=0.5` (centred) and fitted into 1080 × 1920; 1920 × 1080 and 1440 × 1080 are filled; sideways at 16:9 the cells reach both ends and stop on the Go winner; screenshots `overlay-1386x1040.png` and `overlay-scale-0.5.png` are attached to the report. A spin through the control API: the page, and a second page opened mid-spin, stop with the Go winner's cell and item on the centre line.
* `app_test.go`: an enabled `overlay.json` starts the server with the app and `/events` streams the service; a busy port is logged and the app still starts; `OverlayUI` turns the app's server on, its statuses reach the runtime, `overlay.json` follows and the next run starts from it.
* `bindings/overlay_test.go`: copy URL with `0.0.0.0`, clipboard errors.
* `bindings/settings_test.go` (P6.5): fake runtime, real server on a free port: Save with enabled on, the URL answers 200, off again; port change while running moves the page; bad ports change nothing; a busy port gives `error` but no Save error, a free one starts it, a busy new port while running keeps the old; write errors; concurrent saves leave the files equal to memory.
* `frontend/src/lib/obs.test.ts`, `src/components/ObsPage.test.ts`, `backend.test.ts` (`obs`), `App.test.ts` (the OBS page from Go).
* `frontend/e2e/obs.spec.ts` (Wails mock, no real listener; the page URL answers a stub): the four cards, the first three above the Save bar at 16:9, the Size card, enable + Save and reload, invalid port blocks Save, port change moves URL and preview, Copy URL, unsaved edits dropped on leave, busy port; the preview pane box, placeholder when stopped or failed, iframe `src` with `sound=0` while running, unloaded on other pages. `OBS_SHOT=<png>` saves a 1920 × 1080 screenshot.
* `frontend/e2e/overlay-server.spec.ts`, "in-app preview": the mocked app from Vite with its status on the real Go server's port; the iframe shows the strip, its `WorkWindow` fills the pane (the Preview card) at 16:9 and 4:3, and after a spin the preview and a separate OBS page stop on the Go winner.
* `src/lib/obs.test.ts` (`PREVIEW_ASPECT`, `previewUrl`), `src/components/ObsPage.test.ts` (iframe or placeholder), `App.test.ts` (iframe on the OBS page). "The URL responds" is covered by `bindings/settings_test.go`, since the mocked app starts no server.

## E2E harness

`go run ./internal/overlay/e2eserver -dist frontend/dist -port 47470 -control 47471` writes ten PNGs to a temp folder, loads them into a `roulette.Service` (seeded RNG, a fast spin of about 2 s), and starts `overlay.Server` with `os.DirFS(dist)` as the page. A second listener on `-control` answers `GET /state` (the full state) `POST /spin` (`Service.Spin`) and `POST /rotate?deg=N` (`startRotation`). It is not part of the app; the overlay server itself still has no write route. Playwright's second `webServer` runs `npm run build` and then this command, so `mise run test-e2e` always tests a fresh `overlay.html`. Ports are in `frontend/e2e/ports.ts`.

With `-bridge 47472` the same command also serves app sessions for the app window on real Go: the full flow of P5.1 (`flow.spec.ts`, Playwright project `flow`). See [E2E](E2E).
