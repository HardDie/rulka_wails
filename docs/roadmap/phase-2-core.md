# P2. Core logic (Go)

Goal: all roulette logic as pure, tested Go packages.

Every package: no Wails import, injectable RNG and clock, 90% coverage.

| ID | Sub-step | Status |
|----|----------|--------|
| P2.1 | Config package | Done |
| P2.2 | Content library | Done |
| P2.3 | Random modes | Done |
| P2.4 | Spin planner | Done |
| P2.5 | Image fit | Done |
| P2.6 | Roulette service | Done |
| P2.7 | Wails bindings | Done |

## P2.1. Config package

1. Goal: `internal/config` with load, save, defaults, clamps.
2. Inputs: P1.4.
3. Outputs:
   1. Structs matching `Config.md`.
   2. JSON file under `os.UserConfigDir()`, same on all three OSes.
   3. Missing or broken file falls back to defaults.
4. Tests:
   1. Unit: defaults, clamps, round-trip.
   2. Integration: save and load in a temp dir.
5. Done when: coverage ≥ 90%.

## P2.2. Content library

1. Goal: `internal/content` lists images from a folder or a file.
2. Inputs: P1.6 §10.
3. Outputs:
   1. Scan folder, filter by supported formats.
   2. Add single file.
   3. Remove item.
   4. Remember the last folder.
4. Tests:
   1. Unit: filtering, ordering.
   2. Integration: temp folder with real image files.
5. Done when: coverage ≥ 90%.

## P2.3. Random modes

1. Goal: `internal/random` implements the four `RouletteRandomMode`s.
2. Inputs: P1.6 §3, §4, §5.
3. Outputs:
   1. A filler that yields the next items for cells.
   2. Reset and delete-element behavior as in `ContentFiller`.
4. Tests: unit, seeded RNG, one table test per mode.
5. Done when: behavior matches `Mechanics.md`.

## P2.4. Spin planner

1. Goal: `internal/spin` turns config + seed into a spin plan.
2. Inputs: P1.6 §1, §2.
3. Outputs:
   1. Plan: winner index, phases, durations, final offset.
   2. A pure `Offset(plan, t)` function.
   3. Same formula ported to `frontend/src/lib/spin.ts`.
4. Tests:
   1. Unit Go: plan stops on the winner.
   2. Unit TS: same fixtures give the same offsets as Go.
5. Done when: Go and TS fixtures match within 0.5 px.

## P2.5. Image fit

1. Goal: `internal/fit` computes image rect inside a cell.
2. Inputs: P1.6 §7, `ImageCell.cs`.
3. Outputs: NativeSize, PreserveAspect, Full with padding.
4. Tests: unit table tests incl. rotated cells.
5. Done when: coverage 100%.

## P2.6. Roulette service

1. Goal: `internal/roulette` owns runtime state.
2. Inputs: P2.1 to P2.5.
3. Outputs:
   1. State: items, visible cells, spinning flag, last winner.
   2. Actions: load, spin, delete winner, update config.
   3. Change events through a small subscriber interface.
4. Tests:
   1. Unit with fakes.
   2. Integration with real config and content packages.
5. Done when: coverage ≥ 90%.

## P2.7. Wails bindings

1. Goal: expose the service to the frontend.
2. Inputs: P2.6.
3. Outputs:
   1. `bindings/roulette.go`: thin methods only.
   2. State pushed to the frontend with Wails events.
   3. Native folder and file pickers.
4. Tests: integration test of bindings with a fake runtime.
5. Done when: generated TS bindings compile.
