# Overlay

The HTTP server for the OBS Browser Source page (P4.2) and its state stream `/events` (P4.3). Decision record: ADR 015 (`docs/architecture/015-obs-overlay.md`). The page `overlay.html` (P4.4) and the settings UI (P4.5) come later.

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

Until P4.4 adds the second Vite entry, a running server answers `/` with 503 "overlay page not built".

## Server

`New(Options{Host, Port, Images, Page, OnStatus, Logf})` builds a stopped server; a bad host or port becomes the default. `Status()` returns `{state, host, port, url, error}` with state `stopped`, `running` or `error`.

* `Start` listens on `host:port`. Already running: no-op. A busy port gives state `error`, the message in `error`, and the error is returned. No fallback port.
* `Stop` shuts the `http.Server` down, waiting up to 2 s for open requests. Connections that never sent a request (browser preconnects) are closed at once; `Shutdown` alone would wait 5 s for them.
* `SetPort(p)`: `p` outside 1024–65535 is an error and changes nothing. Running: the new port opens first, then the old one closes; if the new port fails, the old listener stays and the error is returned. Stopped: the port is kept for the next `Start`. After a failed start: it tries the new port at once.
* `OnStatus` gets each status change, called outside the lock. P4.5 forwards it as the Wails event `overlay:status`.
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
* `data` is `PageState`: `roulette.State` without `lastFolder`, without `items[].path` and `strip.retained[].path` (the keys are absent), and with `at` first. `at` is the server clock in Unix ms, taken just before the event is written, for the page's skew estimate (ADR 015 §12). The snapshot's own `at` is not sent.
* Each client has a one-slot mailbox. `OnChange` only puts the state there; a newer state replaces a pending one, and the writer skips states not newer than the last it sent. A client that does not read never blocks the service; it gets the newest state when it reads again.
* A state is sanitized and encoded once, on first use, and the bytes are shared by every client. The stream is subscribed to the service only while at least one client is open.
* The handler joins the mailbox first, then puts the `State()` snapshot: no change between the two is lost, and the newer of the two wins.
* A stream ends when the client leaves or its request context is cancelled. Each `http.Server` gets a `BaseContext` that its `RegisterOnShutdown` hook cancels, so `Stop` and the old port of `SetPort` end their streams at once instead of waiting `ShutdownTimeout`. A write stuck on a slow client is cut by a write deadline set on cancel.
* `Options.Now` and `Options.Tick` replace the clock and the keep-alive ticker in tests.

## Settings file

`<UserConfigDir>/rulka_wails/overlay.json`:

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
* P4.2 only reads the file at startup; P4.5 saves it from the UI.

## Tests

* `handler_test.go`: routes, HEAD, 405 on every path, 403 Host table, path traversal (`..`, `%2e%2e`, `%2f`, `%5c`, double slash) returns 404, missing build.
* `server_test.go`: real listeners on free ports: start, stop, restart, busy port, port change while running / stopped / after an error, busy new port keeps the old one, invalid ports, concurrency under `-race`.
* `settings_test.go`: defaults, validation, load and save errors.
* `stream_test.go`: `Sanitize` (no paths, every other key kept), exact SSE lines, mailbox; real listener: two clients get the same events, the real service, reconnect and restart give a fresh snapshot, `Stop` and `SetPort` close streams within a second, keep-alive with a fake ticker, a non-reading client does not block 300 large changes and then gets the newest, encode errors are skipped.
* `app_test.go`: an enabled `overlay.json` starts the server with the app and `/events` streams the service; a busy port is logged and the app still starts.
