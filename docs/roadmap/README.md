# Roadmap

## 1. Phases

| ID | Phase | File | Status |
|----|-------|------|--------|
| P0 | Bootstrap | [phase-0-bootstrap.md](phase-0-bootstrap.md) | Done |
| P1 | Reverse engineering | [phase-1-reverse-engineering.md](phase-1-reverse-engineering.md) | Done |
| P2 | Core logic (Go) | [phase-2-core.md](phase-2-core.md) | Done |
| P3 | Desktop UI (Svelte) | [phase-3-desktop-ui.md](phase-3-desktop-ui.md) | Done |
| P4 | OBS overlay | [phase-4-obs-overlay.md](phase-4-obs-overlay.md) | Done |
| P5 | Polish and release | [phase-5-release.md](phase-5-release.md) | Done |
| P6 | Simple settings | [phase-6-simple-settings.md](phase-6-simple-settings.md) | Done |
| P7 | Review fixes | [phase-7-review-fixes.md](phase-7-review-fixes.md) | Done |
| P8 | Name, look and updates | [phase-8-rulka-update.md](phase-8-rulka-update.md) | Done |
| P9 | Sound files | [phase-9-sound-files.md](phase-9-sound-files.md) | Done |
| P10 | Live settings preview | [phase-10-live-preview.md](phase-10-live-preview.md) | Done |
| P11 | OBS source size | [phase-11-obs-source-size.md](phase-11-obs-source-size.md) | Done |
| P12 | Roulette styles | [phase-12-styles.md](phase-12-styles.md) | Done |

## 2. Order

1. P0, then P1.
2. P2 needs P1.4 (config) and P1.6 (mechanics notes).
3. P3 needs P1.2, P1.3 and P2.
4. P4 needs P2 and P3.2.
5. P5 runs last.
6. P6 needs P4; it runs before P5.
7. P7 needs P6; it runs before P5.
8. P8 needs P5 (release builds).
9. P9 needs P6 (the Settings page).
10. P10 needs P6 and P9.
11. P11 needs P4 and P6.
12. P12 needs P6 and P10.

## 3. Sub-step format

1. Each sub-step has:
   1. Goal.
   2. Inputs: files and earlier sub-steps it needs.
   3. Outputs: files it creates.
   4. Tests: unit, integration, e2e.
   5. Done when.
2. A sub-step is small enough for one agent session.

## 4. Agent protocol

1. Start a clean agent per sub-step.
2. Prompt: "Do sub-step PN.M from `docs/roadmap/`. Follow `CLAUDE.md`."
3. The agent:
   1. Reads `CLAUDE.md` and the sub-step.
   2. Does the work.
   3. Runs `mise run test`.
   4. Sets the sub-step status to Done in the phase file.
   5. Commits once: `PN.M: short summary`.
   6. Never starts the next sub-step itself.
4. The phase row turns Done when all its sub-steps are Done.

## 5. Statuses

1. Todo.
2. In progress.
3. Done.
4. Blocked: reason in the sub-step.
