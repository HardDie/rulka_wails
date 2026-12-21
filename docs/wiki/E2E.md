# E2E

Playwright runs in `frontend/` (`mise run test-e2e`, `frontend/playwright.config.ts`). Three kinds of runs share one config:

| Project | Specs | App window | Go |
|---------|-------|------------|----|
| `chromium`, `webkit` | `chromium`: every spec except the two below; `webkit`: `savebar.spec.ts` and `look.spec.ts` (P8.3), not on Windows | Vite with the Wails mock (`e2e/wails-mock.ts`, `e2e/fixtures.ts`) | none |
| `overlay` | `overlay-server.spec.ts` | the OBS page from the real overlay server; the in-app preview on the mock | `internal/overlay/e2eserver` with its control API ([Overlay](Overlay#e2e-harness)) |
| `flow` | `flow.spec.ts` (P5.1) | Vite on a bridge session of real Go (`e2e/wails-bridge.ts`) | the same command with `-bridge` |

## Rulka look (P8.3)

`look.spec.ts` checks the panel's Rulka look (ADR 020) at 1920 × 1080 in Chromium and WebKit: the blue frame and the bookmark tabs (the open tab above the frame), the sprite behind each control (`border-image-source`), every key control inside the panel or the scrolling form with no two overlapping, real inputs under the drawn check boxes and radios, keyboard focus on the box, and the red ring of an invalid field. It attaches screenshots of Home, Images, Settings (top, Arrows, bottom), OBS and the leave dialog; `LOOK_SHOTS=<dir>` also saves them. Nothing is compared to pixel baselines, so it runs the same on Linux, macOS and Windows.

## Full flow (P5.1)

`flow.spec.ts` is one scenario at 1920 × 1080: load a folder on the Images page, turn the OBS page on (Enabled, the port, Save), open the OBS page from the session's overlay server, Roll from Home, then Delete winner. After each step it checks the app window and the OBS page against Go's state (`Roulette.State` read through the bridge):

1. Load: Go read ten PNGs from a temp folder; `lastFolder` is that folder; the Images list shows Go's names; every strip `<img>` decodes.
2. OBS on: status `running`, the URL with the session's port.
3. Same strip on both pages: every cell's index, entry ID and whether it shows an image.
4. Spin: both pages rest with Go's winner cell and item on the centre line; the strips match again.
5. Delete winner: Go has nine items without the winner's name; on both pages the winner cell is empty and every other cell is unchanged; the Images list and count follow.

No sleeps: every wait polls Go's state or the DOM. No page errors on either page.

## Bridge

`go run ./internal/overlay/e2eserver ... -bridge 47472` adds a third listener (`bridge.go`). Each `POST /session` builds a fresh app the way `app.go` does: a `roulette.Service` (the fast spin config), the real `bindings.Roulette`, `bindings.Settings` and `bindings.Overlay`, an `overlay.Server` (off, on a free port) and `bindings.Forward`. Its files live in a temp folder: ten PNGs in `pictures/`, `config.json`, `global.json` and `overlay.json` in `config/`. `DELETE /session/{id}` stops it and removes the folder; each test has its own session, so runs in parallel and `--repeat-each` do not share state.

| Route | Role |
|-------|------|
| `POST /session` | New session: `{id, folder, overlayPort}` |
| `DELETE /session/{id}` | Stop and remove it |
| `POST /s/{id}/call/{struct}/{method}` | A binding call; body is the JSON args array; answer `{result}` or `{result, error}` |
| `GET /s/{id}/events` | Runtime events (`EventsEmit`) as SSE: `{name, data}` |
| `GET /s/{id}/img/{n}` | The session's image handler (`media.Handler`) |

`call` works like the Wails IPC: each JSON argument decodes into the method's parameter type; a non-nil last `error` rejects the promise with its text; the first other result is the value. Any origin may call the bridge, since the page comes from the Vite port. It is test only: not built into the app, and the overlay server still has no write route (ADR 015 §8.1).

`e2e/wails-bridge.ts` is the page side, installed with `addInitScript` before the app's scripts. `window.go.bindings.{Roulette,Settings,Overlay}` are proxies that POST to `/call`; `window.runtime.EventsOnMultiple` subscribes to the SSE stream; other runtime functions do nothing. Calls wait for the stream's `open`, and the server registers the client before it sends headers, so no event after a call is lost. `window.__bridgeCalls` lists the calls. The spec routes the window's `/img/{id}` to the session's `/img/{n}`, as the Wails asset server passes it to `app.Images`.

### Real and stand-in

| Real | Stand-in |
|------|----------|
| The whole frontend from Vite, the Go service, content loading and PNG decoding, the bindings package, `Settings.Save` writing files and starting the overlay server, `/events`, `overlay.html` from `npm run build` | The Wails IPC (HTTP and SSE), the folder picker (answers the session's folder), the clipboard, the Wails asset server (a Playwright route to the same handler) |

## Tests

* `internal/overlay/e2eserver/bridge_test.go`: `call` (values, errors, missing methods, wrong args); a session over `httptest`: CORS, events before and after `OpenFolder`, the image, `Settings.Save` turning the overlay on (its page answers), a bad port's error text, 404s, `DELETE` stopping the server.

## Run

* `mise run test-e2e`: every project.
* `cd frontend && npx playwright test --project=flow`: the scenario only; add `--repeat-each=10` for the stability check.
* Ports: `frontend/e2e/ports.ts`.
