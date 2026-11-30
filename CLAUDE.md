# CLAUDE.md

Rules for agents and contributors.

## 1. Goal

1. Port one module of Rulka to Windows, Linux and macOS.
   1. The module: "Рулетка картинок" (Image Roulette).
2. Rulka is a Windows-only Unity app.
3. The port must look and behave like the original.
   1. Same layout, positions, sizes, colors, fonts, icons.
   2. Same sounds.
   3. Same defaults and setting ranges.
4. Extra feature: an HTTP page for an OBS Browser Source.
   1. It shows the same roulette as the app window.
   2. App window and OBS page stay in sync.
5. Other Rulka modules are out of scope.
6. The repo is public, licensed GPLv3.
7. Exception by owner decision (P6, ADR 017).
   1. The right panel and the settings are simplified.
   2. The work window and the OBS page still match Rulka.

## 2. Stack

1. Wails v2, Go backend, Svelte frontend.
2. Go tests: `go test ./...`.
3. Frontend unit tests: Vitest.
4. E2E tests: Playwright.
5. One `make test` runs all of them.
6. Release targets: Windows, Linux, macOS.
   1. No OS-specific code outside `internal/platform/`.
   2. Paths via `os.UserConfigDir` and `filepath`.
   3. CI builds and tests on all three.

## 3. Principles

1. KISS.
2. One module does one thing.
3. Pure logic goes into small packages with high test coverage.
4. UI components stay thin; logic lives in tested modules.
5. Go owns state; the frontend renders it.

## 4. Tests

1. Every change ships with tests.
2. Unit: pure functions, Go and TS.
3. Integration: Go packages together, HTTP server, file IO.
4. E2E: Playwright on the frontend and the OBS page.
5. Coverage target for pure packages: 90%.

## 5. Source app

1. Install path under Whisky:
   `~/Library/Containers/com.isaacmarovitz.Whisky/Bottles/3A0817B3-B52C-49B3-BEF2-659CBE97148A/drive_c/Rulka/`
2. Unity build, Mono backend.
3. Code: `Rulka_Data/Managed/Assembly-CSharp.dll`.
4. Assets: `Rulka_Data/data.unity3d`, `sharedassets0.resource`.
5. Strings: `Rulka_Data/LocalizationRU.xml`, `LocalizationEN.xml`.
6. Key classes:
   1. `ImageRouletteController`, `ImageRoulette`, `ImageCell`.
   2. `Roulette`, `RouletteCell`, `RouletteController`.
   3. `RouletteConfig`, `ImageParameters`, `RouletteRandomMode`.
   4. `ContentFiller`, `ContentViewer`, `AssetsLoader`.
   5. `RouletteArrow`, `RouletteArrowController`, `AudioPlayer`.
7. Upstream: <https://amanwaf.itch.io/rulka>, by Amanwaf.
   1. Free download, Windows only.
   2. The page states no license.
   3. Its assets are committed here anyway (owner, 2026-11-29).
   4. `NOTICE` credits Amanwaf for each one.

## 6. Reverse engineering

1. Code: REA MCP server, <https://github.com/morluto/rea>.
   1. Install: `npx rea-agents setup`, pick Claude Code.
   2. Needs Node 22.23.4+, 24.22.1+ or 26.12.1+.
   3. .NET: built-in `inspect-managed-members`; C# text from ILSpy.
   4. Fallback: `scripts/re/decompile.sh` (ILSpy only).
2. Assets: `scripts/re/assets.sh` + `assets.py`, UnityPy.
   1. REA does not read Unity asset bundles.
   2. UnityPy pinned to 1.25.4 in a venv under `re/.venv`.
   3. Always run Python with `-I`: the bundles are not ours.
   4. Audio to WAV, then mono MP3 by `ffmpeg`.
   5. TypeTreeGeneratorAPI 0.0.10 rebuilds stripped typetrees.
   6. `scripts/re/used-assets.tsv` lists the copied assets.
3. Raw output goes to `re/` and is git-ignored.
4. Only assets the port uses are copied into `frontend/src/assets/`.
5. Findings go to `docs/wiki/`.
6. `NOTICE` lists every copied asset and its source name.

## 7. Workflow

1. Work follows `docs/roadmap/`.
2. One sub-step per agent, started clean.
3. An agent reads this file and its sub-step only.
4. An agent finishes with tests green and the status row updated.
5. A sub-step that changes a decision writes or updates an ADR.
6. Commit after every finished sub-step.
   1. One commit per sub-step.
   2. Message starts with the ID: `P1.2: extract assets`.

## 8. Docs

1. `README.md`: users.
2. `docs/architecture/`: ADRs.
3. `docs/use-cases/`: user-visible scenarios.
4. `docs/wiki/`: developer notes, including RE findings.
5. `docs/roadmap/`: phases and sub-steps.
