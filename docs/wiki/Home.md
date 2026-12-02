# Rulka — developer wiki

Notes on the current code of the port.

These pages do not replace the ADRs in `docs/architecture/`.

## Pages

* [Home](Home) — this page.
* [Assets](Assets) — the port's assets, their Rulka names and credits.
* [Config](Config) — settings model, defaults, limits.
* [Roulette service](Roulette-Service) — runtime state, cell stream, State JSON.
* [Screen frame](Screen-Frame) — the Svelte screen frame, its scaling and the Home page.
* [Roulette strip](Roulette-Strip) — cells, images, covers and arrows (`RouletteStrip.svelte`).
* [Spin animation](Spin-Animation) — frame loop, arrow swing, cover slide and sounds (`animator.ts`, `sound.ts`).
* [Content panel](Content-Panel) — the Images page: load buttons, the image list (`ImagesPage.svelte`).
* [Settings panel](Settings-Panel) — the Settings page, the draft and one Save (`SettingsPage.svelte`, `lib/form.ts`, `bindings/settings.go`).
* [Localization](Localization) — `lib/i18n.ts`, the language buttons, `global.json`, ALT tooltips (`Tooltip.svelte`).
* [Overlay](Overlay) — OBS page HTTP server, routes, `overlay.json` (`internal/overlay`), the OBS page of the panel.
* [Visual regression](Visual-Regression) — the work window against screenshots of Rulka (P5.2): states, limits, results.
* [Release](Release) — release workflow, packages, version stamp, smoke test, dry run (P5.4).
* [Update](Update) — self-update from GitHub releases: check, download, verify, replace, restart (P8.4).
