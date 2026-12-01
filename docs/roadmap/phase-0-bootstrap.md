# P0. Bootstrap

Goal: an empty Wails + Svelte app with all test runners wired.

| ID | Sub-step | Status |
|----|----------|--------|
| P0.1 | Wails scaffold | Done |
| P0.2 | Test runners and `make test` | Done |
| P0.3 | Docs skeleton and ADR 001 | Done |
| P0.4 | License and NOTICE | Done |
| P0.5 | CI on three OSes | Done |

## P0.1. Wails scaffold

1. Goal: `wails dev` opens a blank window.
2. Inputs: none.
3. Outputs:
   1. `wails init -t svelte-ts` in the repo root.
   2. Go module `rulka_wails`.
   3. Window title "Rulka Image Roulette".
4. Tests: one Go unit test for `App` startup.
5. Done when: `wails build` works on the dev machine.

## P0.2. Test runners and `make test`

1. Goal: one command runs every test layer.
2. Inputs: P0.1.
3. Outputs:
   1. Vitest config and one sample test.
   2. Playwright config.
      1. Runs against `vite dev` with mocked Wails bindings.
      2. One smoke test: the page loads.
   3. `Makefile` targets: `test-go`, `test-ui`, `test-e2e`, `test`, `cover`.
4. Tests: the sample tests themselves.
5. Done when: `make test` is green.

## P0.3. Docs skeleton and ADR 001

1. Goal: doc folders exist and the stack is recorded.
2. Inputs: P0.1.
3. Outputs:
   1. `docs/architecture/INDEX.md`, `docs/use-cases/INDEX.md`.
   2. `docs/wiki/Home.md`, `_Sidebar.md`, `_Footer.md`.
   3. ADR `001-wails-svelte-stack.md`.
      1. Wails v2 + Svelte.
      2. Go owns state; the frontend renders.
      3. Test layers from `CLAUDE.md`.
      4. Targets: Windows, Linux, macOS.
4. Tests: none.
5. Done when: files exist and links work.

## P0.4. License and NOTICE

1. Goal: the repo is ready to be public.
2. Inputs: P0.1.
3. Outputs:
   1. `LICENSE`: full GPLv3 text.
   2. `NOTICE`: third-party items.
      1. Rulka by Amanwaf, link, "no license stated".
      2. Go and npm dependencies with their licenses.
      3. P1.2 appends each copied asset.
4. Tests: none.
5. Done when: every dependency is listed.

## P0.5. CI on three OSes

1. Goal: every push is built and tested on all targets.
2. Inputs: P0.2.
3. Outputs: `.github/workflows/ci.yml`.
   1. Matrix: `ubuntu-latest`, `windows-latest`, `macos-latest`.
   2. Linux installs `libgtk-3-dev` and `libwebkit2gtk-4.1-dev`.
   3. Steps: `make test`, then `wails build`.
   4. Build output kept as a CI artifact.
4. Tests: the workflow itself.
5. Done when: all three jobs are green.
6. First green run: 2026-12-01, commit `dff89f5`.
   1. Linux `go test` needs `-tags webkit2_41`, as the build.
   2. Failures show as annotations; job logs need admin rights.
   3. The WebKit Playwright project skips Windows (WebView2 app).
