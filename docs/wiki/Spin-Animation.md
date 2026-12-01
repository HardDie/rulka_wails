# Spin animation

`frontend/src/lib/animator.ts` turns the roulette state from Go into frames; `frontend/src/lib/sound.ts` plays the module's clips on its events. Decision record: ADR 010 (`docs/architecture/010-spin-animator.md`). Motion model: ADR 005 and [Mechanics](Mechanics) §1.

## Files

| File | Role |
|------|------|
| `frontend/src/lib/animator.ts` | `Animator`: frame loop, ticks, winner event, arrow swing, cover slides |
| `frontend/src/lib/sound.ts` | `Sound` over an `AudioBackend`; `defaultAudio` (Web Audio, clips decoded once; `webAudio` `<audio>` fallback); `spinSounds` glue |
| `frontend/src/App.svelte` | Wires `watchState` → `Animator` → `RouletteStrip`, and `Sound` |
| `frontend/test/time.ts` | `FakeTime`: fake clock and frame scheduler for Vitest |
| `frontend/e2e/spin.spec.ts` | Playwright: mocked plan on Playwright's fake clock, screenshots |

## API

```ts
const sound = new Sound(defaultAudio())              // or a recording backend in tests
const anim = new Animator(spinSounds(sound, (f) => (frame = f)), clock?, frames?)
sound.startMusic()
watchState((st) => { sound.setConfig(st.config); anim.update(st) })
// frame: {offset, swing, covers}
```

* `Clock.now()`: ms on the scale of `spin.startedAt` (default `Date.now()`).
* `Frames.request/cancel`: default `requestAnimationFrame`.
* `Events`: `frame(f)`, `start(spin)`, `tick()`, `end(plan)`.
* The loop runs only while a plan, a swing or a cover slide is moving.

## Events and sounds

| Animator event | When | Sound (`Sound` method) | Default clip |
|----------------|------|------------------------|--------------|
| `start`, `spin.stop` false | A Roll plan appears | `rollStart()`: `ROLL_MUSIC_IMG`, pauses the music | none (silent) |
| `start`, `spin.stop` true | A Stop plan appears | nothing (Rulka's `StopRoll` plays no roll sound) | |
| `tick` | A cell passed the arrow line this frame | `tick()`: `ARROW_SOUND_IMG` once per active arrow | `arrowImpact` |
| `end` | First frame at or after `plan.duration` | `winner()`: stop the roll sound, `ROLL_WINNER_IMG`, then resume the music | `rouletteStop` |
| (app start) | Module shown | `startMusic()`: `BACKGROUND_MUSIC_IMG`, loop | `rollMusic` |
| (Stop button) | Click | `stopClick()`: `SOUND_BUTTON_STOP_CLICK_IMG` | `wrongGuess` |

* Volume per ID from `config.customSounds[].volume`; Rulka's global music and sound volumes do not exist in the port (1).
* A new config also changes the clips already playing (P7.1): `Sound` keeps each live voice with its ID, and `setConfig` calls `Voice.setVolume` (the `bufferAudio` gain node, or the `<audio>` volume). Saving music volume 0 silences the running loop; raising it later makes the same loop audible. The OBS page gets the config through the stream and does the same.
* `arrowsPresence` decides how many tick clips play (each active arrow plays its own, like `RouletteArrow.Trigger`).
* At most one tick per frame. At 30 fps and above Rulka never has more than one crossing per frame at default speeds; it avoids a burst after a hidden window.
* Ticks start from `strip.touched`; a new plan keeps the view's mark if it is ahead, so no cell ticks twice.

## Winner and cancel

* The view announces the winner by its own clock, so the window and the OBS page do it at the same moment.
* If Go's next state drops the spin first: with `winner` set (or within 0.1 s of the end) the view announces; otherwise the plan was cancelled (cell width change), and the arrows reset. A new `strip.gen` (rebuild) never announces.
* `plan.winner = −1` (empty list) still plays the winner sound, as `AnnounceWinner(null)` does.

## Arrow swing

`RouletteArrow.Trigger`: reset, then `maxAngle/frames` per frame for 10 frames, then back. The port maps frames to time at 60 fps: the trigger frame already shows step 1, the peak is at frame 9, rest at frame 19 (`swing(dt)`, linear between).

At full speed a cell passes every 206 / 2000 s ≈ 6 frames, so the swing restarts at about 15° and never reaches 25°. It reaches 25° only while the strip slows down. Same in Rulka.

## Cover slide (Closed mode)

`CellCover.Uncover` slides the cover by 2 × the view width over 60 frames (1 s here), and a second call slides it back. Go flips `cells[].open` (winner, click); the animator slides from the current position to the new one at 1 per second. A cell seen for the first time, or after a rebuild, shows its cover at rest. Direction: see [Roulette strip](Roulette-Strip).

## Clock skew

`startedAt` is Go's wall clock. In the app the webview reads the same clock, so `Date.now()` works. The OBS page may run on another machine: it passes `Skew.clock()` from `lib/overlay.ts`, `Date.now() + skew`, with `skew` the largest `at − Date.now()` sample of the last 60 s, taken on receipt of each `state` and `time` event (ADR 015 §12, [Overlay](Overlay)). A skew of `s` ms shifts the whole spin by `s`; the stop point and winner do not change.

## Autoplay

The Wails webview plays audio without a gesture. If a browser refuses (`play()` rejects), the clip counts as ended, and the music retries on the next pointer down (`Sound.unlock`). OBS Browser Sources allow autoplay; a plain browser tab does not. The OBS page plays sounds by default and unlocks on the first pointer down, like the window; `?sound=0` mutes it (ADR 015 §17).

## Versus the references

There is no spin video (P1.5). `e2e/spin.spec.ts` serves a Roll plan from rest at 0° and 90° and runs it on Playwright's fake clock:

* mid-spin: every cell sits where `offset(plan, t)` puts it (within one frame of travel);
* the right arrow turns (≥ 14°) between ticks; the screenshot is taken mid-swing;
* at the end the winner cell is on the field's centre line within 1 px and the arrow is at rest.

Screenshots of the port and `ref-spin-mid.png`, `ref-spin-winner.png`, `ref-rot90-spin-mid.png`, `ref-rot90-winner.png` are attached to the report. The swing angle and direction look the same; content differs (random).

## Not done yet

* Spin, Stop and timer buttons (they call the bindings and `Sound.stopClick`).
* Pausing the music when the module hides: the port has one module.
