# P8. Name, look and updates

Goal: the app is "Rulka", looks like Rulka and updates itself.

Owner decisions (2026-12-01):

1. Linux: no static build.
   1. GTK and WebKitGTK cannot be linked statically.
   2. The v0.1.0 binary needs glibc 2.34 and WebKitGTK 4.1.
   3. README states the real minimum; CI proves Debian 12.
2. The app name is "Rulka".
   1. Window title, executable, macOS bundle, packages.
   2. Settings folder `Rulka`; the old `rulka_wails` is not migrated.
3. The panel uses Rulka's look with text controls.
   1. Rulka frame sprites, colors and pixel Tahoma.
   2. Labels stay text, not icons.
4. Home shows the app version in its bottom-right corner.
5. An Update button sits left of the version.
   1. It opens an update panel sliding up from the Home bottom.
   2. The user can close it.
   3. Check, download with a progress bar, restart with the new app.
   4. Modelled on `HardDie/ytmemchat_wails` (`bindings/update`).
6. The first start takes the OS language (2026-12-02).
   1. Russian OS language: Russian; any other: English.
   2. Saved at once; the user's choice still wins later.

| ID | Sub-step | Status |
|----|----------|--------|
| P8.1 | Linux compatibility | Done |
| P8.2 | Rename to Rulka | Done |
| P8.3 | Rulka look for the panel | Done |
| P8.4 | Updater backend | Done |
| P8.5 | Version and update panel | Done |
| P8.6 | Language from the system | Done |

## P8.1. Linux compatibility

1. Goal: users know which Linux runs the app.
2. Inputs: ADR 019, `release.yml`, `smoke.sh`, README.
3. Outputs:
   1. README: glibc 2.34+, GTK 3, WebKitGTK 4.1, libsoup 3.
   2. Release workflow: smoke test in a `debian:12` container.
   3. A check of the highest `GLIBC_` symbol in the binary.
4. Tests: the container smoke test on the dry-run branch.
5. Done when: the Debian 12 smoke test passes.

## P8.2. Rename to Rulka

1. Goal: the app is called "Rulka" everywhere a user sees it.
2. Inputs: `wails.json`, `main.go`, `build/`, ADR 003, 019.
3. Outputs:
   1. Window title, `Rulka.exe`, `Rulka.app`, Linux `rulka`.
   2. Package names `rulka-<ver>-<os>-<arch>`.
   3. Settings folder `Rulka`; no migration.
   4. README, wiki, ADRs, use cases updated.
4. Tests: suites updated; smoke test finds the new names.
5. Done when: no user-visible "rulka_wails" is left.

## P8.3. Rulka look for the panel

1. Goal: the panel looks like part of Rulka.
2. Inputs: ADR 017, `Layout-Spec.md`, `re/assets/`, P1.5 captures.
3. Outputs:
   1. Panel, cards, buttons, inputs, checkboxes, radios.
   2. Rulka 9-slice frames and colors, pixel Tahoma.
   3. Text labels kept; the layout of P6/P7 kept.
   4. Sprites via `used-assets.tsv`; `NOTICE`, `Assets.md`.
4. Tests: Playwright boxes and screenshots of each page.
5. Done when: every page uses the Rulka look.

## P8.4. Updater backend

1. Goal: the app can replace itself with a newer release.
2. Inputs: ADR 019, ytmemchat's updater.
3. Outputs:
   1. Check GitHub's latest release; compare versions.
   2. Download the package for this OS with progress.
   3. Verify it against `SHA256SUMS`.
   4. Replace the app and restart it.
      1. Windows: the running exe is renamed first.
      2. macOS: the whole `.app` bundle is replaced.
      3. Linux: the binary is replaced.
   5. A `dev` build never updates.
   6. Bindings and progress events for P8.5.
4. Tests:
   1. Go: version compare, asset pick, checksum, replace.
   2. Integration: a fake release server.
5. Done when: a test release replaces the app on each OS.

## P8.5. Version and update panel

1. Goal: the user sees the version and can update.
2. Inputs: P8.3, P8.4.
3. Outputs:
   1. Home bottom-right: `v<version>`.
   2. Update button left of it.
   3. Update panel slides up from the Home bottom; closable.
   4. States: checking, up to date, available, downloading, error.
   5. A progress bar while downloading; then Restart.
4. Tests: Vitest states; Playwright with a mocked updater.
5. Done when: use case for updating is written.

## P8.6. Language from the system

1. Goal: the first start is in the user's OS language.
2. Inputs: ADR 013, 017, `internal/global`, `internal/platform`.
3. Outputs:
   1. `platform.Locale()`: the OS language tag, per OS.
   2. `global.FromLocale`: Russian gives RU, the rest EN.
   3. `global.Open` writes `global.json` on the first start.
   4. Broken file or unknown value: the OS language.
   5. ADR 017 §16, UC-15, wiki Localization.
4. Tests:
   1. Go: tag table, first-start write, kept file, broken file.
   2. Platform: env and `AppleLanguages` parsing; `Locale()` on the runner.
   3. App: first start per locale, then a start with another locale.
5. Done when: a missing `global.json` is created in the OS language.
