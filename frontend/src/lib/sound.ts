// Module sounds (Mechanics §10): which clip plays on which event.
// The audio backend is injected, so Vitest records calls instead of playing.
import type {Config} from './model'
import type {Events, Frame} from './animator'
import type {CommonClip} from './timer'
import arrowImpact from '../assets/sounds/arrowImpact.mp3'
import buttonClick from '../assets/sounds/buttonClick.mp3'
import timerStart from '../assets/sounds/timerStart.mp3'
import timerStop from '../assets/sounds/timerStop.mp3'
import rollMusic from '../assets/sounds/rollMusic.mp3'
import rouletteStop from '../assets/sounds/rouletteStop.mp3'
import wrongGuess from '../assets/sounds/wrongGuess.mp3'

// Rulka's sound IDs (AudioStore of the module).
export const SoundId = {
  Arrow: 'ARROW_SOUND_IMG',
  Roll: 'ROLL_MUSIC_IMG',
  Winner: 'ROLL_WINNER_IMG',
  Music: 'BACKGROUND_MUSIC_IMG',
  StopClick: 'SOUND_BUTTON_STOP_CLICK_IMG',
  // Manual timer stop (BUTTON_CLICK editor); no component plays it.
  TimerStopClick: 'SOUND_TIMER_STOP_IMG',
} as const
export type SoundId = (typeof SoundId)[keyof typeof SoundId]

// Default clip URL per ID; null is silent (ROLL_MUSIC_IMG has no clip).
export const DEFAULT_CLIPS: Record<SoundId, string | null> = {
  [SoundId.Arrow]: arrowImpact,
  [SoundId.Roll]: null,
  [SoundId.Winner]: rouletteStop,
  [SoundId.Music]: rollMusic,
  [SoundId.StopClick]: wrongGuess,
  [SoundId.TimerStopClick]: buttonClick,
}

// GlobalConfig.commonClips: the timer's fallback clips, volume 1.
export const COMMON_CLIPS: Record<CommonClip, string> = {
  TimerStart: timerStart,
  TimerStop: timerStop,
  ButtonClick: buttonClick,
}

// One playing clip.
export interface Voice {
  // Resolves false when the browser refused to start it (autoplay policy).
  started: Promise<boolean>
  stop(): void
  pause(): void
  resume(): void
  // Called once when the clip ends, is stopped or could not start.
  onEnd(cb: () => void): void
}

export interface AudioBackend {
  play(src: string, volume: number, loop: boolean): Voice
}

// HTMLAudioElement backend: one element per play.
export const webAudio: AudioBackend = {
  play(src, volume, loop) {
    const a = new Audio(src)
    a.volume = volume
    a.loop = loop
    const ends: (() => void)[] = []
    let done = false
    const end = () => {
      if (done) return
      done = true
      for (const f of ends.splice(0)) f()
    }
    a.addEventListener('ended', end)
    const started = Promise.resolve()
      .then(() => a.play())
      .then(
        () => true,
        () => (end(), false),
      )
    return {
      started,
      stop: () => (a.pause(), end()),
      pause: () => a.pause(),
      resume: () => void Promise.resolve().then(() => a.play()).catch(() => {}),
      onEnd: (cb) => (done ? cb() : ends.push(cb)),
    }
  },
}

/**
 * Sound plays the module's clips like Rulka:
 * background music loops; a roll sound pauses it; the winner sound stops
 * the roll sound and resumes the music when it ends.
 */
export class Sound {
  private volumes = new Map<string, number>()
  private arrows = [false, true]
  private music: Voice | null = null
  private musicBlocked = false
  private roll: Voice | null = null
  private disposed = false

  constructor(
    private backend: AudioBackend,
    private clips: Record<SoundId, string | null> = DEFAULT_CLIPS,
  ) {}

  // Volumes (customSounds) and active arrows (arrowsPresence).
  // User clip files (filePath) are not loaded yet: defaults play.
  setConfig(c: Config): void {
    this.volumes = new Map((c.customSounds ?? []).map((s) => [s.elementID, s.volume]))
    this.arrows = [!!c.arrowsPresence?.[0], !!c.arrowsPresence?.[1]]
  }

  // CustomAudio.PlayClipAt: null when the ID has no clip.
  play(id: SoundId, loop = false): Voice | null {
    const src = this.clips[id]
    if (this.disposed || !src) return null
    return this.backend.play(src, this.volumes.get(id) ?? 1, loop)
  }

  // GameModule.PlayMusic: module shown.
  startMusic(): void {
    if (this.music) return
    const v = this.play(SoundId.Music, true)
    this.music = v
    v?.started.then((ok) => {
      if (!ok && this.music === v) {
        this.music = null
        this.musicBlocked = true
      }
    })
  }

  // Retries music the browser blocked; call on a user gesture.
  unlock(): void {
    if (!this.musicBlocked) return
    this.musicBlocked = false
    this.startMusic()
  }

  // Roulette.Roll: the roll sound, if any and not playing; it pauses music.
  rollStart(): void {
    if (this.roll) return
    const v = this.play(SoundId.Roll)
    if (!v) return
    this.roll = v
    v.onEnd(() => {
      if (this.roll === v) this.roll = null
    })
    this.music?.pause()
  }

  // RouletteArrow.Trigger: each active arrow plays the tick.
  tick(): void {
    for (const on of this.arrows) if (on) this.play(SoundId.Arrow)
  }

  // Roulette.AnnounceWinner: stop the roll sound, play the winner sound,
  // resume the music when it ends.
  winner(): void {
    this.roll?.stop()
    this.roll = null
    const v = this.play(SoundId.Winner)
    v?.onEnd(() => this.music?.resume())
  }

  // ClickSound on the Stop button.
  stopClick(): void {
    this.play(SoundId.StopClick)
  }

  // CustomAudio.PlayCommonClip: always at volume 1.
  common(id: CommonClip): Voice | null {
    if (this.disposed) return null
    return this.backend.play(COMMON_CLIPS[id], 1, false)
  }

  dispose(): void {
    this.roll?.stop()
    this.music?.stop()
    this.roll = this.music = null
    this.disposed = true
  }
}

/**
 * Preview is the play button of each Customization sound row
 * (CustomAudioEditor.TestSound): a click plays the clip, a second click
 * stops it. Rows play independently. `changed` gets the playing IDs.
 */
export class Preview {
  private voices = new Map<string, Voice>()

  constructor(
    private sound: Sound,
    private changed: (playing: Set<string>) => void = () => {},
  ) {}

  playing(id: string): boolean {
    return this.voices.has(id)
  }

  toggle(id: SoundId): void {
    const cur = this.voices.get(id)
    if (cur) {
      cur.stop()
      return
    }
    const v = this.sound.play(id)
    if (!v) return
    this.voices.set(id, v)
    v.onEnd(() => {
      if (this.voices.get(id) !== v) return
      this.voices.delete(id)
      this.emit()
    })
    this.emit()
  }

  dispose(): void {
    for (const v of [...this.voices.values()]) v.stop()
  }

  private emit(): void {
    this.changed(new Set(this.voices.keys()))
  }
}

/** Animator events that play the spin sounds and pass frames to `frame`. */
export function spinSounds(sound: Sound, frame: (f: Frame) => void): Events {
  return {
    frame,
    start: (s) => {
      if (!s.stop) sound.rollStart()
    },
    tick: () => sound.tick(),
    end: () => sound.winner(),
  }
}
