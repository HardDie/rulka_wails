# 5. Closed-form spin motion

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. Rulka moves the strip once per frame.
   1. `Roulette.ControlSpeed` steps the speed by `a·Time.deltaTime`.
   2. `MoveCells` moves the strip by `speed·Time.deltaTime`.
2. So Rulka's stop point depends on the frame rate.
   1. The last Accelerate frame overshoots `moveSpeed`.
   2. Decelerate turns that overshoot into extra distance.
   3. At defaults: about +33 px at 60 fps, +76 px at 144 fps, +367 px at 30 fps.
3. The port draws the strip twice.
   1. The app window and the OBS page.
   2. They may run at different frame rates.
   3. Both must show the same strip at the same moment.
4. P2.4 asks for a pure `Offset(plan, t)`, same in Go and TS.
5. The winner is the cell at the centre when Decelerate ends.
   1. Content is random, so a shift of a cell or two is not visible.

## Considered options

1. **Closed form of the same rules**
   1. Won.
   2. Each phase has constant acceleration: offset is a quadratic in t.
   3. Exact for any t, any frame rate, in Go and TS alike.
   4. It is the limit of Rulka's loop as `dt → 0`.
2. **Fixed-step replay at 60 fps**
   1. Lost.
   2. Matches Rulka only at exactly 60 fps.
   3. Needs Unity's float32 and coroutine order to match.
   4. `Offset(t)` must replay frames or keep a table.
3. **Step per rendered frame, like Rulka**
   1. Lost.
   2. Window and OBS page would drift apart.
   3. Not a pure function of t.

## Decision

Use option 1.

1. Code: `internal/spin` and `frontend/src/lib/spin.ts`.
2. A `Plan` is a list of segments: phase, start, duration, offset, speed, accel.
3. Phases:
   1. Accelerate: from the current speed to `moveSpeed`; none if already there.
   2. Rolling: `evenMoveTimer` at constant speed.
   3. Decelerate: `speed / deceleration` seconds down to 0.
   4. Snap: 0.5 s at `−y / 0.5`, so the winner lands on `y = 0`.
4. `acceleration == 0` sets the speed to `moveSpeed` at once.
5. `Roll` while moving restarts from the current state.
6. `Stop` runs only Decelerate and Snap.
7. The winner is picked with `Central` when Decelerate ends.
8. Deceleration below 1 is raised to 1; Rulka would never stop.
9. Frame loop:
   1. Go stores the plan and its start time.
   2. Each frame: `t = now − start`, `offset(plan, t)`.
   3. Cell i is drawn at `y = top − i·step + offset`.
   4. Arrow ticks: `ticks(layout, prev, offset)` per frame.
10. Go and TS share `internal/spin/testdata/fixtures.json`.
    1. A Go test fails when the file is stale.
    2. TS must match Go within 0.5 px.

## Consequences

### Positive

1. Window and OBS page show the same strip at any frame rate.
2. One small formula, easy to test in both languages.
3. The winner is known when the spin starts.

### Negative and risks

1. Stop point differs from Rulka's by up to `v·dt·(3 + a/d)`.
   1. That is a few cells at 30 fps, under half a cell at 60 fps.
   2. A test replays Rulka's frame loop and checks this bound.
2. The winner snap is exact; Rulka's may be off by one frame of travel.

### Neutral

1. The plan needs no RNG: Rulka's motion has no randomness.
2. Content randomness stays in `internal/random`.
