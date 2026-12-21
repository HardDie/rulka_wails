# 23. mise for tools and tasks instead of make

* **Status:** Accepted
* **Date:** 2026-12-21
* **Authors:** @HardDie

---

## Context

1. Tasks lived in a `Makefile`.
   1. Windows CI had to install GNU make via choco.
2. Tool versions were spread out.
   1. Go came from `go.mod` via `setup-go`.
   2. Node 24 was set in each workflow.
   3. The Wails CLI version was an env var in each workflow.
3. Local setups drifted from CI.
   1. A newer local Wails CLI bumped `go.mod`.

## Considered options

1. **mise (`mise.toml`)**
   1. Won. One file pins tools and holds tasks.
   2. Same tasks on Windows, Linux and macOS.
   3. CI uses `jdx/mise-action` with the same pins.
2. **Keep make**
   1. Lost. No tool pins; extra install on Windows.
3. **npm scripts only**
   1. Lost. Go tasks do not belong in `frontend/package.json`.

## Decision

Use option 1.

1. `mise.toml` at the repo root.
2. Tools:
   1. `go` 1.26.
   2. `node` 24.
   3. Wails CLI 2.17.1 via the `go:` backend.
3. Tasks keep the old make target names.
   1. `frontend-deps`, `test-go`, `test-ui`, `test-e2e`.
   2. `test` runs the three test tasks in order.
   3. `cover` writes Go and frontend coverage.
4. CI and release workflows:
   1. `jdx/mise-action@v5` replaces `setup-go`, `setup-node` and `go install wails`.
   2. Steps call `mise run <task>`.
5. The `Makefile` is removed.
6. Every workflow step that runs a command calls a mise task.
   1. `build`, `playwright-install`: also for local use.
   2. `ci:linux-deps`, `ci:test-go`: CI only (apt, annotations).
   3. `release:build`, `release:smoke`, `release:glibc`, `release:checksums`.
   4. Task scripts run in `bash -c` on every OS.
7. GitHub glue stays in the workflows.
   1. The version output, the package count, `gh release create`.
   2. `GOFLAGS=-tags=webkit2_41` on Linux, as a job env.
8. `update-deps` bumps dependencies to their newest versions.
   1. `update-deps-go`: `go get -u -t ./...`, then `go mod tidy`.
   2. `update-deps-ui`: `npm-check-updates -u`, then `npm install`.
   3. Majors are bumped too; run `mise run test` after.
   4. Tool pins in `[tools]` are not touched.
   5. `frontend/.ncurc.cjs` holds TypeScript to minor updates.
      1. TypeScript 7 has no JS API.
      2. `svelte-preprocess` and `svelte-check` need it.
   6. `update-deps-ui` then runs `playwright-install`.
      1. A new Playwright needs new browser builds.

## Consequences

### Positive

1. One place for tool versions, local and CI.
2. No GNU make on Windows.

### Negative and risks

1. Contributors need mise installed.
2. CI loses the npm and Go module caches of `setup-node` and `setup-go`.
   1. mise-action caches only the tools.
3. Windows tasks need Git Bash on `PATH`.

### Neutral

1. Old roadmap phase files still say `make test`; they record history.
