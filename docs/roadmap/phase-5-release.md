# P5. Polish and release

Goal: tested builds for Windows, Linux and macOS.

| ID | Sub-step | Status |
|----|----------|--------|
| P5.1 | Full e2e scenario | Done |
| P5.2 | Visual regression | Done |
| P5.3 | Use cases | Done |
| P5.4 | Release builds | Done |
| P5.5 | README | Done |

## P5.1. Full e2e scenario

1. Goal: one Playwright run of the whole flow.
2. Inputs: P3, P4.
3. Outputs: load folder, spin, delete winner, OBS page in sync.
4. Tests: the scenario itself, in CI on all three OSes.
5. Done when: stable over 10 runs.

## P5.2. Visual regression

1. Goal: compare the port with Rulka.
2. Inputs: P1.5.
3. Outputs: Playwright screenshot tests per reference state.
4. Tests: pixel diff below an agreed threshold.
5. Done when: all reference states pass.
6. Scope: only the work window is compared with Rulka (ADR 017).
7. Result: `frontend/e2e/visual.spec.ts`.
   1. Eleven reference states, limits per state.
   2. Panel-only captures are skipped.
   3. Limits and results: `docs/wiki/Visual-Regression.md`.

## P5.3. Use cases

1. Goal: user-visible behavior documented.
2. Inputs: all phases.
3. Outputs: `docs/use-cases/image-roulette/uc-NN-*.md`.
   1. Load images.
   2. Spin.
   3. Delete winner.
   4. Change settings.
   5. Show on OBS.
4. Tests: none.
5. Done when: `INDEX.md` lists them all.
6. Areas: the existing `desktop-ui/` and `obs-overlay/` folders.
   1. `image-roulette/` in item 3 predates them; it is not used.
   2. Files and IDs stay put, so links stay stable.
7. Check: `usecases_doc_test.go`, INDEX rows against the files.

## P5.4. Release builds

1. Goal: a package per OS on each tag.
2. Inputs: P0.5.
3. Outputs: `.github/workflows/release.yml`.
   1. Windows: `.exe` (NSIS installer optional).
   2. Linux: binary in a `.tar.gz`.
   3. macOS: universal `.app` in a `.zip`.
   4. App icon from Rulka assets.
   5. `LICENSE` and `NOTICE` inside each package.
4. Tests: smoke test of each built app in CI.
5. Done when: a tag produces three packages on GitHub Releases.
6. Released `v0.1.0` on 2026-12-01 from commit `c37cf00`.
   1. <https://github.com/HardDie/rulka_wails/releases/tag/v0.1.0>
   2. Three packages and `SHA256SUMS`; checksums verified.
   3. Each package holds the app, `LICENSE` and `NOTICE`.

## P5.5. README

1. Goal: users can install and stream with it.
2. Inputs: P5.4.
3. Outputs: README.
   1. Install per OS.
   2. OBS Browser Source setup.
   3. Credit to Rulka and Amanwaf.
4. Tests: none.
5. Done when: links work.
