# 18. Short Home: no loading, no auto-roll timer

* **Status:** Accepted
* **Date:** 2026-12-01
* **Authors:** @HardDie

---

## Context

1. Owner decisions of 2026-12-01 (`docs/roadmap/phase-7-review-fixes.md`).
   1. Home has no image loading; the Images page has it.
   2. The auto-roll timer is removed.
2. ADR 017 §5 gave Home three cards.
   1. Images: Load folder, Load image, count, last folder.
   2. Roulette: Roll, Stop, Delete winner, Shuffle.
   3. Auto-roll timer (ADR 014).
3. The Images page (ADR 017 §6) already loads, counts and clears.
4. ADR 014 put the timer in Go.
   1. Package `internal/autoroll`, ticked by the roulette service.
   2. `State.autoRoll`; five `Roulette` timer bindings.
   3. The app window and the OBS page played its common clips.
5. Timer values were never saved (ADR 014 §6).
   1. `config.json`, `content.json`, `global.json` have no timer keys.

## Considered options

1. **Remove the timer end to end**
   1. Won.
   2. Owner decision; no dead code, state field or clips stay.
2. **Hide the timer card, keep the Go timer**
   1. Lost: dead code and a state field nothing sets.
3. **Load only on the Images page**
   1. Won.
   2. Owner decision; one place for one action.
4. **Home keeps the load buttons next to Images**
   1. Lost: two places for one action.

## Decision

Use options 1 and 3: Home shows only the Roulette card.

1. Home.
   1. One card `HomeRoulette`: Roll, Stop, Delete winner, Shuffle.
   2. Removed: card `HomeImages`, `LoadFolder`, `LoadImage`.
   3. Removed: `ImageCount`, `LastFolder`.
   4. Loading, count and Clear stay on the Images page.
   5. `lib/home.ts` lost `lastFolder`; the Images page uses the rest.
2. Timer, Go.
   1. Removed: `internal/autoroll`, `internal/roulette/autoroll.go`.
   2. Removed: `State.autoRoll`, `bindings/autoroll.go`.
   3. `Service.Close` cancels only the spin end.
3. Timer, frontend.
   1. Removed: card `HomeTimer`, `TimerInput.svelte`, `lib/timer.ts`.
   2. Removed: `timer` in `lib/backend.ts`, `Sound.common`, `COMMON_CLIPS`.
   3. Removed: `SoundId.TimerStopClick` (`SOUND_TIMER_STOP_IMG`).
   4. Removed: timer sounds in `App.svelte` and `Overlay.svelte`.
   5. Removed: `PORT_TIMER_*`, `PORT_HOME_IMAGES`, `_LAST_FOLDER`, `_NO_FOLDER`.
   6. Rulka's `en.json` and `ru.json` keep their timer keys (ADR 017 §13.4).
4. Assets.
   1. Removed: `buttonClick.mp3`, `timerStart.mp3`, `timerStop.mp3`.
   2. `NOTICE`, `used-assets.tsv` and wiki Assets follow.
5. Stored files: unchanged; nothing to migrate.
6. Test `TestNoAutoRollTimer` fails on timer names in Go or frontend source.
7. Supersedes [ADR 014](014-auto-roll-timer.md).

## Consequences

### Positive

1. Home is one short card.
2. Less code: one Go package, one binding file, one component.
3. One state event less per second; no timer clips to ship.

### Negative and risks

1. Rulka's auto-roll is gone (Mechanics §9); the port lacks it.
2. Loading needs a switch to the Images page.

### Neutral

1. The OBS page draws the same work window; it lost only the timer clips.
2. `State.lastFolder` stays: the picker and `content.json` use it.
