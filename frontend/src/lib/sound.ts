// Module sounds: which clip plays on which event.
// The audio backend is injected, so Vitest records calls instead of playing.
import {SOUND_PREFIX, type Config} from './model'
import type {Events, Frame} from './animator'
import arrowImpact from '../assets/sounds/arrowImpact.mp3'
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
} as const
export type SoundId = (typeof SoundId)[keyof typeof SoundId]

// Default clip URL per ID; null is silent (ROLL_MUSIC_IMG has no clip).
export const DEFAULT_CLIPS: Record<SoundId, string | null> = {
  [SoundId.Arrow]: arrowImpact,
  [SoundId.Roll]: null,
  [SoundId.Winner]: rouletteStop,
  [SoundId.Music]: rollMusic,
  [SoundId.StopClick]: wrongGuess,
}

// media.SoundURL: Go serves the file the saved config names for `id`;
// `key` (the path, or its hash on the OBS page) only makes a new file a new URL.
export function soundUrl(id: string, key: string): string {
  return `${SOUND_PREFIX}${id}?v=${encodeURIComponent(key)}`
}

// The clip of each ID for a config (ADR 022): a set filePath plays the
// user's file through Go, else the default clip. ROLL_MUSIC_IMG stays silent.
export function clipsFor(c: Config, defaults: Record<SoundId, string | null> = DEFAULT_CLIPS): Record<SoundId, string | null> {
  const out = {...defaults}
  for (const s of c.customSounds ?? []) {
    const id = s.elementID as SoundId
    if (s.filePath && defaults[id] !== undefined && id !== SoundId.Roll) out[id] = soundUrl(id, s.filePath)
  }
  return out
}

// One playing clip.
export interface Voice {
  // Resolves false when the browser refused to start it (autoplay policy).
  started: Promise<boolean>
  stop(): void
  pause(): void
  resume(): void
  // Changes the volume of the playing clip at once; 0 is silent.
  setVolume(volume: number): void
  // Called once when the clip ends, is stopped or could not start.
  onEnd(cb: () => void): void
}

export interface AudioBackend {
  play(src: string, volume: number, loop: boolean): Voice
}

// A volume in 0..1; anything else (NaN, out of range) is clamped.
export function unitVolume(v: number): number {
  return v > 0 ? Math.min(v, 1) : 0
}

// HTMLAudioElement backend: one element per play.
export const webAudio: AudioBackend = {
  play(src, volume, loop) {
    const a = new Audio(src)
    a.volume = unitVolume(volume)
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
      setVolume: (v) => void (a.volume = unitVolume(v)),
      onEnd: (cb) => (done ? cb() : ends.push(cb)),
    }
  },
}

// The part of AudioContext the buffer backend uses (a fake in tests).
export interface AudioCtx {
  readonly currentTime: number
  readonly state: string
  readonly destination: AudioNode
  resume(): Promise<void>
  decodeAudioData(data: ArrayBuffer): Promise<AudioBuffer>
  createBufferSource(): AudioBufferSourceNode
  createGain(): GainNode
}

/**
 * Web Audio backend: each clip is fetched and decoded once, then every play
 * is a cheap AudioBufferSourceNode. One <audio> element per arrow tick made
 * WebKit (the macOS window) set up a media player several times a second,
 * which stalled frames mid-spin.
 * Pause keeps the clip position; resume starts a new source from it.
 */
export function bufferAudio(
  ctx: AudioCtx = new AudioContext(),
  load: (src: string) => Promise<ArrayBuffer> = (src) => fetch(src).then((r) => r.arrayBuffer()),
): AudioBackend {
  const buffers = new Map<string, Promise<AudioBuffer>>()
  const buffer = (src: string) => {
    let b = buffers.get(src)
    if (!b) {
      b = load(src).then((d) => ctx.decodeAudioData(d))
      buffers.set(src, b)
      b.catch(() => buffers.delete(src))
    }
    return b
  }
  return {
    play(src, volume, loop) {
      const gain = ctx.createGain()
      gain.gain.value = unitVolume(volume)
      gain.connect(ctx.destination)
      const ends: (() => void)[] = []
      let done = false
      let paused = false
      let node: AudioBufferSourceNode | null = null
      let buf: AudioBuffer | null = null
      let startAt = 0 // ctx time of clip position 0
      let pos = 0 // clip position kept while paused
      const end = () => {
        if (done) return
        done = true
        gain.disconnect()
        for (const f of ends.splice(0)) f()
      }
      const halt = () => {
        if (!node) return
        node.onended = null
        try {
          node.stop()
        } catch {
          // never started
        }
        node = null
      }
      const start = (from: number) => {
        const n = ctx.createBufferSource()
        n.buffer = buf
        n.loop = loop
        n.connect(gain)
        n.onended = () => {
          if (node === n) end()
        }
        startAt = ctx.currentTime - from
        n.start(0, from)
        node = n
      }
      const started = buffer(src)
        .then(async (b) => {
          buf = b
          if (ctx.state !== 'running') await ctx.resume().catch(() => {})
          if (ctx.state !== 'running') return end(), false
          if (done) return false
          if (!paused) start(0)
          return true
        })
        .catch(() => (end(), false))
      return {
        started,
        stop: () => (halt(), end()),
        pause: () => {
          if (paused || done) return
          paused = true
          if (node && buf) pos = (ctx.currentTime - startAt) % buf.duration
          halt()
        },
        resume: () => {
          if (!paused || done) return
          paused = false
          if (buf) start(pos)
        },
        // The gain outlives pause and resume, so a paused clip keeps it too.
        setVolume: (v) => void (gain.gain.value = unitVolume(v)),
        onEnd: (cb) => (done ? cb() : ends.push(cb)),
      }
    },
  }
}

// Web Audio where the browser has it; <audio> elements otherwise.
export function defaultAudio(): AudioBackend {
  return typeof AudioContext === 'function' ? bufferAudio(new AudioContext()) : webAudio
}

/**
 * Sound plays the module's clips like Rulka:
 * background music loops; a roll sound pauses it; the winner sound stops
 * the roll sound and resumes the music when it ends.
 */
export class Sound {
  private volumes = new Map<string, number>()
  // Clips of the module that have not ended, with their ID: setConfig
  // changes their volume (a Save while the music plays, P7.1).
  private live = new Map<Voice, SoundId>()
  private arrows = [false, true]
  private music: Voice | null = null
  private musicBlocked = false
  private musicPaused = false
  private roll: Voice | null = null
  private disposed = false
  private clips: Record<SoundId, string | null>

  constructor(
    private backend: AudioBackend,
    private defaults: Record<SoundId, string | null> = DEFAULT_CLIPS,
  ) {
    this.clips = {...defaults}
  }

  // Volumes and files (customSounds) and active arrows (arrowsPresence).
  // New volumes apply to the clips already playing, as well as to later ones.
  // A new music file replaces the running loop; other new files play
  // from their next event (ADR 022).
  setConfig(c: Config): void {
    this.volumes = new Map((c.customSounds ?? []).map((s) => [s.elementID, s.volume]))
    this.arrows = [!!c.arrowsPresence?.[0], !!c.arrowsPresence?.[1]]
    for (const [v, id] of this.live) v.setVolume(this.volume(id))
    const old = this.clips[SoundId.Music]
    this.clips = clipsFor(c, this.defaults)
    if (this.music && this.clips[SoundId.Music] !== old) {
      const paused = this.musicPaused
      this.music.stop()
      this.music = null
      this.startMusic()
      if (paused) this.pauseMusic()
    }
  }

  private pauseMusic(): void {
    this.musicPaused = true
    this.music?.pause()
  }

  private resumeMusic(): void {
    this.musicPaused = false
    this.music?.resume()
  }

  private volume(id: SoundId): number {
    return this.volumes.get(id) ?? 1
  }

  // CustomAudio.PlayClipAt: null when the ID has no clip.
  play(id: SoundId, loop = false): Voice | null {
    const src = this.clips[id]
    if (this.disposed || !src) return null
    const v = this.backend.play(src, this.volume(id), loop)
    this.live.set(v, id)
    v.onEnd(() => this.live.delete(v))
    return v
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
    this.pauseMusic()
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
    v?.onEnd(() => this.resumeMusic())
  }

  // ClickSound on the Stop button.
  stopClick(): void {
    this.play(SoundId.StopClick)
  }

  dispose(): void {
    this.roll?.stop()
    this.music?.stop()
    this.roll = this.music = null
    this.live.clear()
    this.disposed = true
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
