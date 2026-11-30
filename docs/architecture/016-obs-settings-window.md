# 16. OBS overlay settings window in tab 2

* **Status:** Superseded by [017](017-simple-settings.md)
* **Date:** 2026-11-30
* **Authors:** @HardDie

---

## Context

1. P4.5 controls the overlay server (ADR 015) from the app.
   1. Enable toggle, port field, status dot.
   2. Copy-URL button; the URL shown as text.
   3. `overlay.json` saved at once (ADR 015 §4).
2. Rulka has no overlay UI; nothing to copy.
3. The port must still look like Rulka (CLAUDE.md §1.3).
4. The panel has six bookmarks (Layout-Spec "Tabs").
   1. Tabs 2–4 have no window in the module.
   2. Their icons exist but are hidden.
   3. Rulka hides every window on a click; the port ignores it.
5. ADR 013 put non-module UI into tab 5 the same way.
6. P4.6 adds a preview of the page to the same window.
7. The webviews differ in clipboard access.
   1. `navigator.clipboard` needs a secure context and permission.
   2. Wails pages are `wails://` (macOS) or `http://wails.localhost`.
   3. Wails' Go clipboard works the same on all three systems.

## Considered options

1. **Placement: tab 2 becomes the overlay window**
   1. Won.
   2. A free bookmark in Rulka's own tab row.
   3. A whole 404 × 960 window: room for the P4.6 preview.
2. **Placement: a block in tab 5**
   1. Lost.
   2. Tab 5 is full; the preview would not fit.
3. **Placement: a new button or panel outside the tab row**
   1. Lost: not in Rulka's layout.
4. **Tab icon: `iconViewersCount`**
   1. Won.
   2. Rulka's viewers-widget icon: what the stream audience sees.
5. **Tab icon: `iconLineEditor`, Rulka's hidden tab 2 icon**
   1. Lost: it means a text editor.
6. **Tab icon: none (empty bookmark)**
   1. Lost: an open tab without an icon looks broken.
7. **Clipboard: Go binding `CopyURL` via `runtime.ClipboardSetText`**
   1. Won.
   2. Native on WKWebView, WebView2 and WebKitGTK.
   3. Testable with the fake runtime.
8. **Clipboard: `navigator.clipboard.writeText`**
   1. Lost: secure-context and permission rules differ per webview.
9. **Port input: commit on Enter or blur, no clamping**
   1. Won.
   2. Each commit restarts the listener; per-keystroke would thrash.
   3. Clamping 80 to 1024 would bind a port the user never chose.
10. **Port input: `NumberField` as is (clamp per keystroke)**
    1. Lost: see option 9.
11. **Preview: iframe of the page URL with `?sound=0`**
    1. Won.
    2. Shows exactly what OBS loads: same server, page, stream.
    3. Verified in a `wails build` app on macOS (WKWebView, `wails://wails`).
       1. The iframe loaded `overlay.html` and held `/events` open.
    4. Wails v2 sets no CSP and no frame headers; neither does the server.
    5. Host `127.0.0.1:<port>` passes the server's Host check.
    6. No mixed-content block: no app origin is HTTPS.
       1. `wails://` and `http://wails.localhost` are not secure contexts.
       2. Linux and Windows: from the Wails source, not run.
12. **Preview: `WorkWindow` in the app, fed by the app's own state**
    1. Lost.
    2. Matches the page only by construction, not by test.
    3. Hides server faults: a dead page would still preview fine.
    4. Kept as the fallback if a webview blocks the iframe.

## Decision

Use options 1, 4, 7, 9 and 11.

1. Tab.
   1. `Tab2`: icon `iconViewersCount`, tooltip `PORT_TOOLTIP_OBS_TAB`.
   2. Window `obs`: `components/ObsWindow.svelte`, `data-el="ObsWindow"`.
   3. Tabs 3 and 4 stay empty bookmarks.
2. Layout, reference px inside `Windows` (404 × 960).
   1. Row 0, column 0: `ObsToggle`, `GridButton`.
      1. On: sprite `usersOn` (yellow frame); off: `usersOff` (grey).
      2. `aria-pressed` is the setting.
   2. Row 0, column 1: `CopyUrl`, `GridButton`, sprite `saveTxt`.
   3. Row 0, x 136: `ObsStatus`, a 24 px dot and the state name.
   4. y 80: `ObsPort`, 100 × 48, `contorlWindow` sliced.
      1. Its name 10 px right, 26 px, as tab 0's fields.
   5. y 144: `ObsUrl`, the URL as selectable text, 20 px.
   6. y 176: `ObsCopied`, "Copied" for 1.5 s after a copy.
   7. y 200: `ObsError`, the error text in red.
   8. From y 272 down: the P4.6 preview (§10).
3. Colors.
   1. Dot running: `#25b632`, tab 1's green frame.
   2. Dot error and error text: `#c71f29`, the unsaved Save frame.
   3. Dot stopped: `#848484`, the placeholder grey.
   4. The dot is a CSS circle; Rulka has no dot sprite.
4. Port field.
   1. `components/PortField.svelte`: `NumberField`'s look.
   2. Digits only, 5 characters.
   3. Valid: 1024–65535, as `overlay.ValidPort`.
   4. Invalid text turns red (`data-invalid`) and is never sent.
   5. Enter or blur sends a valid, changed port.
   6. Then the field shows `status.port` from Go again.
5. Status.
   1. Dot and name from `status.state`: stopped, running, error.
   2. Tooltip: the error text if any, else the state name.
   3. The error text also shows under the URL.
   4. The URL is `status.url` (127.0.0.1 for 0.0.0.0, ADR 015 §7.3).
6. Binding `bindings.Overlay`.
   1. `Settings()`, `Status()`, `URL()`.
   2. `SetEnabled(on)`: save, then `Start` or `Stop`.
      1. A start failure is returned; the setting stays on.
   3. `SetPort(p)`: out of range changes nothing.
      1. Else `Server.SetPort`; the port it now has is saved.
   4. `CopyURL()`: the URL to the clipboard, returned.
   5. One mutex orders changes; the file matches the last one.
   6. `Runtime` gets `ClipboardSetText`.
7. Events.
   1. `overlay:status`, `bindings.OverlayStatusEvent`.
   2. Payload: `overlay.Status`.
   3. `bindings.OverlayStatus(rt)` is the server's `OnStatus`.
8. Frontend.
   1. `lib/obs.ts`: types, limits, buttons, `parsePort`, `commitPort`.
   2. `lib/backend.ts`: `obs.watch`, `settings`, `setEnabled`, `setPort`, `copyUrl`.
   3. `App.svelte` flips the toggle at once, then re-reads `Settings()`.
   4. `TestFrontendOverlayLimits` checks the limits and defaults in `obs.ts`.
9. Strings.
   1. Port-only keys in `frontend/src/i18n/port.json`, prefix `PORT_`.
   2. `make re-strings` does not write that file.
   3. `lib/i18n.ts` merges it over Rulka's tables.
10. Preview (P4.6).
    1. `components/ObsPreview.svelte`, `data-el="ObsPreview"`.
    2. Box: y 272, 404 wide, 404 · 1040 / 1386 high (`PREVIEW`).
       1. The work window's aspect: the page's fit fills it exactly.
       2. Same picture as a 1386 × 1040 OBS source, scaled.
    3. `previewUrl(status, open)` in `lib/obs.ts`.
       1. `status.url` with `sound=0`; http(s) only.
       2. Only while `running` and tab 2 is open; else null.
    4. URL: `ObsPreviewFrame`, an iframe; no clicks, no focus.
    5. Null: `ObsPreviewOff`, a grey `View/Border` frame and text.
       1. Key `PORT_OBS_PREVIEW_OFF`; iframe title `PORT_OBS_PREVIEW`.
    6. `App.svelte` passes `open`; a hidden tab 2 unloads the iframe.

## Consequences

### Positive

1. The module keeps Rulka's tab row, sprites, fonts and grid.
2. The preview of P4.6 has a whole window below the controls.
3. Copy works the same on all three systems.
4. A typo in the port never restarts the server.

### Negative and risks

1. Tab 2 now differs from Rulka, where it is empty.
2. `usersOn` / `usersOff` are borrowed from another Rulka module.
3. Port-only strings are not Rulka's translations.
4. The toggle is set before Go answers.
   1. A save error is not shown; the call rejects and is dropped.
5. The iframe preview is verified in a built app on macOS only.
   1. WebView2 and WebKitGTK: assumed from source, not run.
   2. If one blocks it, switch to option 12.

### Neutral

1. Tabs 3 and 4 stay empty, as in Rulka.
2. The host stays file-only (ADR 015 §7.1).
3. The preview is one more `/events` client while tab 2 is open.
