# 1. Wails v2 + Svelte stack

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. We port Rulka's Image Roulette module from Unity.
2. Targets: Windows, Linux, macOS.
3. The UI must match the original pixel for pixel.
4. The same roulette must also render in an OBS Browser Source.
5. The repo is public under GPLv3.

## Considered options

1. **Wails v2 + Svelte**
   1. Won.
   2. Go backend, web frontend, one small binary.
   3. Uses the OS webview; no bundled browser.
   4. The web UI can also be served over HTTP for OBS.
2. **Electron**
   1. Lost.
   2. Bundles Chromium; large binary and memory.
   3. Backend would be Node, not Go.
3. **Native Go GUI (Fyne, Gio)**
   1. Lost.
   2. Hard to match a Unity UI exactly.
   3. No reuse for the OBS page.
4. **Godot or Unity**
   1. Lost.
   2. Heavy for one module.
   3. OBS page would need a separate web build.

## Decision

Use option 1.

1. Wails v2, Go backend, Svelte + TypeScript frontend.
2. Go owns state.
   1. The frontend renders state from Go.
   2. The frontend sends user actions to Go.
3. Test layers:
   1. Go: `go test ./...`, unit and integration.
   2. Frontend unit: Vitest.
   3. E2E: Playwright on `vite dev` with mocked Wails bindings.
   4. `mise run test` runs all of them (ADR 023).
4. Targets: Windows, Linux, macOS.
   1. OS-specific code only in `internal/platform/`.
   2. CI builds and tests on all three.

## Consequences

### Positive

1. One codebase for three OSes.
2. App window and OBS page can share Svelte components.
3. Pure Go logic is easy to test.

### Negative and risks

1. Webviews differ per OS.
   1. macOS: WebKit.
   2. Windows: WebView2.
   3. Linux: WebKitGTK.
2. Rendering may differ slightly between them.
3. Linux builds need GTK and WebKitGTK dev packages.

### Neutral

1. Wails v3 is not used; v2 is the stable line.
