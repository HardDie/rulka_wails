# P4. OBS overlay

Goal: an HTTP page for an OBS Browser Source.

It shows the same roulette as the app window, in sync.

| ID | Sub-step | Status |
|----|----------|--------|
| P4.1 | ADR for the overlay | Todo |
| P4.2 | HTTP server | Todo |
| P4.3 | State stream | Todo |
| P4.4 | Overlay page | Todo |
| P4.5 | Overlay settings in the app | Todo |
| P4.6 | In-app preview | Todo |

## P4.1. ADR for the overlay

1. Goal: record the design before coding.
2. Inputs: P2.6, P3.2.
3. Outputs: ADR `NNN-obs-overlay.md`.
   1. Go embeds an HTTP server, `127.0.0.1` by default.
   2. Server-Sent Events push state and spin plans.
   3. Both window and page animate the same plan locally.
4. Tests: none.
5. Done when: Accepted.

## P4.2. HTTP server

1. Goal: `internal/overlay` serves the page and images.
2. Inputs: P4.1.
3. Outputs:
   1. `GET /` overlay HTML (embedded build).
   2. `GET /img/{id}` image bytes; only loaded items.
   3. Start, stop, port change at runtime.
4. Tests:
   1. Unit: handlers with `httptest`.
   2. Integration: real listener on a free port.
   3. Security: path traversal returns 404.
5. Done when: coverage ≥ 90%.

## P4.3. State stream

1. Goal: `GET /events` SSE of roulette state.
2. Inputs: P4.2, P2.6.
3. Outputs:
   1. Snapshot on connect.
   2. Events: state, spin, winner, config.
   3. Spin event carries a start time so late clients catch up.
4. Tests: integration: two clients get the same events.
5. Done when: reconnect resumes from a snapshot.

## P4.4. Overlay page

1. Goal: second Vite entry `overlay.html`.
2. Inputs: P3.2, P3.3, P4.3.
3. Outputs:
   1. Reuses `RouletteStrip` and `animator`.
   2. Transparent background, no panels.
   3. Optional sounds, off by default.
4. Tests:
   1. Playwright against the real Go server.
   2. Spin from the API; page stops on the same winner.
5. Done when: page and window stop on the same item.

## P4.5. Overlay settings in the app

1. Goal: control the server from the UI.
2. Inputs: P4.2, P3.5.
3. Outputs:
   1. Enable toggle, port field, status dot.
   2. Copy-URL button.
   3. Saved in config.
4. Tests: Playwright: toggle on, URL responds.
5. Done when: use case for OBS setup is written.

## P4.6. In-app preview

1. Goal: see the OBS page inside the app.
2. Inputs: P4.4.
3. Outputs: a preview pane with an iframe of the overlay URL.
4. Tests: Playwright: preview shows the strip.
5. Done when: preview matches OBS output.
