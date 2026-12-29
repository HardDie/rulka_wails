# 15. OBS overlay

* **Status:** Accepted
* **Date:** 2026-11-30
* **Authors:** @HardDie

---

## Context

1. CLAUDE.md §1.4: an HTTP page for an OBS Browser Source.
   1. It shows the same roulette as the app window.
   2. Window and page stay in sync.
2. Go owns state (ADR 006).
   1. `Subscriber.OnChange` gets a full `State` per change.
   2. A spin is `{plan, startedAt}`; views animate it locally (ADR 005).
   3. `State.at` is the Go wall clock of the snapshot, Unix ms.
3. The window already reuses props-only pieces.
   1. `RouletteStrip` (ADR 009), `Animator` and `Sound` (ADR 010).
   2. `model.ts` holds the types without a Wails import.
   3. `backend.ts` imports the Wails runtime.
4. The work-window frame and background live in `Screen.svelte`.
   1. `RouletterBackground`, tinted `View/Border` (`COMMON_BORDER`).
   2. The page must not copy them; the two would drift.
5. `internal/media` serves `/img/{id}` (ADR 007).
   1. Only loaded IDs; 1600 px cap; 256 MB LRU.
6. ADR 003 keeps `config.json` to Rulka's module keys.
   1. ADR 004: `content.json`; ADR 013: `global.json`, Rulka keys only.
7. The page may run in another process or on another machine.
   1. ADR 010 §6: its clock needs a skew correction.
8. Full state can be large (ADR 006: up to 12 MB at extreme settings).
9. Owner decisions, 2026-11-30.
   1. The page shows the work window only, as the app's left half.
   2. Cells, images, arrows, spin, green outer frame, dark background.
   3. No panel, tabs, Save button, tooltips or list view.
   4. Background is not transparent.
   5. View only: clicks do nothing.
   6. Sounds on, the same clips and volumes as the window.
   7. Fits the source size by default; `?scale=` sets it.
   8. Window and page draw with the same Svelte component.

## Considered options

1. **Stream: Server-Sent Events, `GET /events`**
   1. Won.
   2. One-way push is all a view-only page needs.
   3. `EventSource` reconnects by itself.
   4. Plain `net/http`; no extra Go module.
2. **Stream: WebSocket**
   1. Lost.
   2. Two-way channel the page never uses.
   3. Needs a library or hand-written framing.
3. **Stream: polling `GET /state`**
   1. Lost.
   2. Late spin start, or many requests of a full state.
4. **Page: transparent background, strip only**
   1. Lost: owner wants the framed work window.
5. **Page: framed work window, as in the app**
   1. Won: owner decision.
6. **Frame: shared `WorkWindow.svelte`**
   1. Won.
   2. One component draws background, frame and strip.
   3. Window and page cannot drift.
7. **Frame: copy the markup into the overlay page**
   1. Lost: two copies drift apart.
8. **Size: fit the work window into the source (contain)**
   1. Won.
   2. Whole window always visible, any aspect.
   3. Same as Unity's Canvas Scaler in Expand mode.
9. **Size: Rulka's match-width rule (ADR 008)**
   1. Lost.
   2. A source wider than 1386:1040 would crop the bottom.
10. **Settings: own file `overlay.json`**
    1. Won.
    2. Not Rulka keys; `global.json` keeps Rulka's keys only.
    3. Saved at once, no Save click.
11. **Settings: keys in `config.json` or `global.json`**
    1. Lost: breaks ADR 003 and ADR 013.
12. **Bind: `127.0.0.1` by default, other host via the file**
    1. Won.
    2. Safe default; two-PC streams stay possible.
13. **Bind: localhost only, no override**
    1. Lost: blocks OBS on a second PC.

## Decision

Use options 1, 5, 6, 8, 10 and 12.

1. Package `internal/overlay`.
   1. No Wails import.
   2. Gets the service, the image handler and a `fs.FS` of the page.
   3. Type `Server`: `Start`, `Stop`, `SetPort`, `Status`.
2. Routes, `GET` and `HEAD` only.
   1. `/`: `overlay.html` from the embedded build.
   2. `/assets/*`: the build's assets.
   3. `/img/{id}`: the same `media` handler instance as the window.
   4. `/events`: the SSE stream.
   5. Anything else: 404; other methods: 405.
   6. No `overlay.html` in the build: `/` is 503.
   7. `/sound/{id}`: the user's sound files, as the window (ADR 022).
3. Embedding.
   1. `main.go` already embeds `frontend/dist`.
   2. It passes `fs.Sub(assets, "frontend/dist")` to the server.
   3. `index.html` is not served: it needs the Wails bridge.
4. Settings file.
   1. Path: `<UserConfigDir>/Rulka/overlay.json`.
   2. Format: `{"enabled": false, "port": 4747, "host": "127.0.0.1"}`.
   3. Missing or broken file: defaults; broken is logged.
   4. Port outside 1024–65535: default port.
   5. `host` must be an IP literal; else `127.0.0.1`.
   6. Saved at once on a change; temp file, then rename.
   7. Code: `internal/overlay`, `Load` / `Save`.
   8. The app saves it from `bindings.Overlay` (ADR 016).
5. Port.
   1. Default 4747: fixed, so the OBS URL stays the same.
   2. No random port and no fallback to another port.
   3. A busy port gives status `error` with the message.
6. Lifecycle.
   1. App startup: start if `enabled`; a failure is logged, not fatal.
   2. `SetPort`: listen on the new port first, then stop the old.
   3. New port fails: old listener keeps running, error returned.
   4. `Stop` closes every SSE stream, then `http.Server.Shutdown`.
   5. App shutdown stops the server.
   6. `bindings.Overlay` exposes status, enable and port (P4.5).
   7. Status changes go to the window as Wails event `overlay:status`.
   8. `Stop` closes connections that never sent a request.
      1. Browsers preconnect; `Shutdown` would wait 5 s for them.
   9. After a failed start, `SetPort` tries the new port at once.
   10. Shutdown cancels every request context of that listener.
       1. Streams end at once, on `Stop` and on the old port of `SetPort`.
   11. New port fails while running: status stays Running, `error` has the message.
       1. A later good start or port change clears it.
   12. A connection reported new after `Stop` began is closed at once.
       1. Else `Shutdown` waits for it; a rare race in tests.
   13. The window shows the status in tab 2 (ADR 016).
       1. `bindings.Overlay` also has `CopyURL` (Wails clipboard).
7. Host binding.
   1. The UI never edits `host`; only the file does.
   2. `0.0.0.0` or a LAN IP is allowed and logged as a warning.
   3. The copy-URL button shows `127.0.0.1` for an unspecified host.
8. Security.
   1. No write endpoints; nothing on the page changes state.
   2. `/img/` serves only loaded IDs (ADR 007).
   3. No CORS headers: the page is same-origin.
   4. `Host` header must be an IP literal or `localhost`.
      1. Else 403; this blocks DNS rebinding.
   5. The stream drops paths: `items[].path`, `retained[].path`, `lastFolder`.
      1. Names stay; the page needs no file paths.
      2. The keys are left out, not sent empty.
      3. Code: `overlay.Sanitize`, type `PageState`.
      4. `config.customSounds[].filePath` is a hash, `FileKey` (ADR 022).
9. State stream.
   1. `Content-Type: text/event-stream`, `Cache-Control: no-store`.
   2. First line `retry: 1000`.
   3. On connect: event `state` with the current snapshot.
   4. Then event `state` on every service change.
   5. Event `time` every 15 s: `{"at": <Go ms>}`; also a keep-alive.
   6. No other event types.
      1. Spin, winner and config are fields of `state` (ADR 006).
   7. No `id:` or replay: a snapshot is complete.
   8. `retry: 1000` is a block of its own, before the first event.
   9. `data` is one line of JSON; `at` is its first key.
   10. `HEAD /events`: headers only, no stream.
   11. Code: `overlay.Stream`; the server builds it from `Options.Source`.
10. Slow clients.
    1. Each client has a one-slot mailbox; a newer state replaces it.
    2. `OnChange` never blocks on a client.
    3. A full state per message makes dropping safe.
    4. A client skips a state not newer than the last one it sent.
    5. Each state is encoded once and shared by all clients.
    6. The stream subscribes while at least one client is open.
11. Late and reconnecting clients.
    1. The snapshot carries `spin.plan` and `spin.startedAt`.
    2. The animator jumps to `offset(plan, now − startedAt)`.
    3. Ticks start from `strip.touched`; at most one per frame.
    4. The roll clip starts from its beginning at join.
    5. On every `EventSource` open the page accepts the first state.
       1. Versions restart with the app; `newer()` alone would reject.
    6. The browser gives up on a non-stream reply (e.g. 503).
       1. The page then opens a new `EventSource` after 1 s.
    7. Code: `followStream` in `lib/overlay.ts`.
12. Clock skew.
    1. The server sets `at` to its now just before it writes an event.
       1. The snapshot's own `at` is not streamed.
    2. Sample: `at − Date.now()` when the event arrives.
    3. Estimate: the largest sample of the last 60 s.
       1. Largest means least network delay.
    4. Page clock: `Date.now() + skew`, passed to `Animator`.
    5. The window keeps `Date.now()` (same machine as Go).
13. Frontend.
    1. Second Vite entry `frontend/overlay.html`, `src/overlay.ts`.
    2. Root `src/Overlay.svelte`.
    3. Reuses `WorkWindow`, `RouletteStrip`, `Animator`, `Sound`, `model.ts`.
    4. No `wailsjs/runtime` or `backend.ts` import; a test checks it.
    5. `newer()` moves from `backend.ts` to `model.ts`.
    6. Pure helpers in `lib/overlay.ts`: stream client, skew, scale.
    7. `model.ts`: `Entry.path` and `lastFolder` are optional.
       1. The stream leaves them out; the window still gets them.
    8. `vite.config.ts` has two inputs: `index.html`, `overlay.html`.
       1. Shared code is one chunk under `/assets/`.
    9. Test harness: `internal/overlay/e2eserver`, a test-only command.
       1. Real service, generated images, the built `frontend/dist`.
       2. Its control API (`/state`, `/spin`) has its own port.
       3. The overlay server keeps its read-only routes.
       4. Playwright project `overlay` starts it after `npm run build`.
14. Shared work window.
    1. `components/WorkWindow.svelte`: background, frame, `RouletteStrip`.
    2. Props only, no Wails.
    3. `Screen.svelte` mounts it; so does `Overlay.svelte`.
    4. Extracted in P4.4; the window's e2e boxes must not move.
    5. Props: `state`, `frame`, `onCellClick`.
       1. It takes the background tint from `state.config`.
       2. `Screen` passes them on; its `cells` snippet is gone.
15. Page content.
    1. Only `WorkWindow`, 1040 reference px high, 1386 or wider (ADR 025).
    2. `RouletteStrip` without `onCellClick`: clicks do nothing.
    3. Closed-mode covers follow `cells[].open` from the app.
    4. No `Tooltip`, no i18n text.
    5. Page background outside the window: `--color-bg`, opaque.
16. Size and `?scale=`.
    1. Scale is screen px per reference px.
    2. Default: `min(W / width, H / 1040)`, W × H the page viewport.
    3. `?scale=<n>`: n parsed as a JS number.
    4. Valid: finite and `0 < n ≤ 10`.
    5. Invalid or missing: the default fit; a console warning if invalid.
    6. The window is centred both ways in the viewport.
    7. Overflow is clipped; no scrollbars.
    8. Exact fit with `?scale=n`: source size `1386·n × 1040·n`.
   9. Without `?scale=` the window widens to the source ([ADR 025](025-obs-source-size.md)).
17. Sounds.
    1. Same `Sound` clips and `customSounds` volumes as the window.
    2. Background music, roll, ticks and winner, as in the app.
    3. OBS Browser Source (CEF) allows autoplay: sound starts at once.
    4. A plain browser tab may block audio.
       1. `Sound.unlock` on the first `pointerdown`, as in the app.
       2. That listener changes no state.
    5. `?sound=0` mutes the page; the in-app preview (P4.6) uses it.
    6. No timer clips: the auto-roll timer is gone (ADR 018).
    7. The preview is an iframe of the page in tab 2 (ADR 016 §10).
       1. Host `127.0.0.1` passes §8.4; no frame headers are sent.
18. Changed by [ADR 017](017-simple-settings.md), from P6.6.
    1. `overlay.json` is written by "Save changes", not at once (§4.6).
    2. Status and preview move from tab 2 to the OBS page (§6.13, §17.7).

## Consequences

### Positive

1. Window and page share the strip, frame, motion and sounds.
2. A page opened mid-spin catches up from one snapshot.
3. No extra Go module; SSE is plain `net/http`.
4. The OBS URL stays the same across restarts.
5. A second PC can show the page by editing one file.

### Negative and risks

1. Full state per change to each client.
   1. Up to 12 MB at extreme settings; fine on localhost.
   2. On a LAN this may lag; the mailbox drops stale states.
2. Sound twice if OBS also captures desktop audio.
   1. The user mutes one of them; the use case says so.
3. A late joiner hears the roll clip from its start, not mid-clip.
4. Skew estimate is off by the smallest network delay seen.
   1. About 1 ms on localhost.
5. A LAN bind exposes images and names to that network.
6. `wails dev` serves the page from the last `npm run build`.

### Neutral

1. Overlay settings live in a fourth small file.
2. The fit rule is not Rulka's match-width rule; the window keeps that.
3. OBS "Shutdown source when not visible" reconnects with a snapshot.
