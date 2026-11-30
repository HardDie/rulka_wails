# Rulka Image Roulette — developer wiki

Notes on the current code and on reverse-engineering findings from the original Rulka.

These pages do not replace the ADRs in `docs/architecture/`.

## Pages

* [Home](Home) — this page.
* [Reverse engineering](Reverse-Engineering) — tools and how to rerun them.
* [Assets](Assets) — extracted assets, sound IDs, fonts.
* [Layout spec](Layout-Spec) — geometry, colors, fonts of the module screen.
* [Config](Config) — settings model, defaults, limits, storage.
* [Mechanics](Mechanics) — spin, winner, random modes, content list, sounds.
* [Strings](Strings) — RU and EN UI strings.
* [Reference captures](Reference-Captures) — screenshots of the original module.
* [Roulette service](Roulette-Service) — runtime state, cell stream, State JSON.
* [Screen frame](Screen-Frame) — the Svelte screen frame, its scaling and the Home page.
* [Roulette strip](Roulette-Strip) — cells, images, covers and arrows (`RouletteStrip.svelte`).
* [Spin animation](Spin-Animation) — frame loop, arrow swing, cover slide and sounds (`animator.ts`, `sound.ts`).
* [Content panel](Content-Panel) — tab 1 image list, load buttons, list scrolling (`ContentPanel.svelte`).
* [Settings panel](Settings-Panel) — tab 0 settings, tab 5 customization, Save button (`MainSettings.svelte`, `CustomizationWindow.svelte`).
* [Localization](Localization) — `lib/i18n.ts`, the language buttons, `global.json`, ALT tooltips (`Tooltip.svelte`).
* [Overlay](Overlay) — OBS page HTTP server, routes, `overlay.json` (`internal/overlay`), settings window in tab 2.
