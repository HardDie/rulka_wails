# 10. Spin animator and sounds

* **Status:** Accepted
* **Date:** 2026-11-29
* **Authors:** @HardDie

---

## Context

1. Go sends the spin as a plan plus `startedAt` (ADR 005, ADR 006).
2. The view must turn that into frames.
   1. Strip offset, arrow swing, Closed-mode cover slide.
   2. Arrow tick, winner and roll sounds.
3. The app window and the OBS page (P4) both need this.
4. Rulka counts the arrow swing and cover slide in frames.
   1. Arrow: 10 frames out, 10 back, ±25°.
   2. Cover: 60 frames, 2 × view width.
5. Go announces the winner by a timer.
   1. Its state event arrives a little after the plan's end.
6. Tests must run without real time or real audio.

## Considered options

1. **One animator class per view, clock and frames injected**
   1. Won.
   2. Pure TS, no Wails, no DOM besides `requestAnimationFrame`.
   3. Sounds hang on its events; the audio backend is injected.
2. **Animate in Svelte with `$effect` and timers**
   1. Lost.
   2. Logic in components; hard to test with a fake clock.
3. **Go pushes every frame or every tick**
   1. Lost.
   2. Event flood; window and OBS page jitter apart.

## Decision

Use option 1.

1. `frontend/src/lib/animator.ts`: class `Animator`.
   1. `update(state)` on every state; frames run while something moves.
   2. Offset: `offset(plan, (now − startedAt) / 1000)`.
   3. Ticks: `ticks(layout, prev, offset)`, `prev` from `strip.touched`.
   4. At most one tick event per frame.
2. The winner event fires on the first frame at or after `plan.duration`.
   1. If the spin state disappears earlier, it fires when a `winner` is set.
   2. Or when the plan is within 0.1 s of its end.
   3. Otherwise the plan was cancelled: no winner, arrows reset.
   4. A new `strip.gen` never announces a winner.
3. Frame-counted animations run at 60 fps in time.
   1. Arrow swing: linear, first step on the trigger frame, rest after 19 frames.
   2. Cover slide: 1 s for a full slide; a reverse starts from where it is.
4. `RouletteStrip` takes optional `swing` and `covers` props.
5. `frontend/src/lib/sound.ts`: class `Sound` over an `AudioBackend`.
   1. `defaultAudio`: Web Audio, each clip decoded once.
   2. Clips by Rulka sound ID; volumes from `config.customSounds`.
   3. `spinSounds(sound, frame)` maps animator events to sounds.
   4. `webAudio` (one `<audio>` per play) only without Web Audio.
      1. One element per arrow tick stalled frames in WebKit.
   5. A new config changes the volume of clips already playing (P7.1).
      1. `Voice.setVolume`: the `bufferAudio` gain or the element volume.
      2. `Sound` keeps each live voice with its ID until it ends.
      3. `setConfig` sets every live voice to its ID's volume.
      4. So a Save, or the OBS stream, changes the playing music at once.
      5. Volume 0 is silent; volumes are clamped to 0–1.
      6. No common clips since P7.2: the timer is gone (ADR 018).
6. Clock: `now()` in ms on the `startedAt` scale.
   1. App: `Date.now()`, the same machine clock as Go.
   2. OBS (P4): pass a clock corrected by the skew, e.g. from `state.at`.

## Consequences

### Positive

1. The OBS page reuses `Animator`, `Sound` and `RouletteStrip` as is.
2. Vitest drives whole spins with a fake clock and a recording backend.
3. The stop point and the tick count do not depend on the frame rate.

### Negative and risks

1. At low frame rates several crossings make one tick sound.
   1. Rulka plays one per crossing; at 30+ fps that is never more than one.
2. A hidden window skips frames; on return the winner sound may come late.
3. Blocked autoplay: music retries on the first pointer down.
4. The cover slide distance assumes Unity world units equal reference px.

### Neutral

1. User clip files (`customSounds[].filePath`) play through Go (ADR 022).
2. The Stop button sound is `Sound.stopClick()`; the button comes later.
