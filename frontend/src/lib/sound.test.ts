import {afterEach, describe, expect, it, vi} from 'vitest'
import {clipsFor, soundUrl, bufferAudio, defaultAudio, unitVolume, type AudioCtx, DEFAULT_CLIPS, Sound, SoundId, spinSounds, webAudio, type AudioBackend, type Voice} from './sound'
import {Animator} from './animator'
import {initialTouched, touched, type Plan} from './spin'
import {planMax, refState, spinState} from '../../test/states'
import {FakeTime} from '../../test/time'

interface Call {
  src: string
  volume: number
  loop: boolean
  at: number
  voice: FakeVoice
}

class FakeVoice implements Voice {
  state: 'playing' | 'paused' | 'stopped' = 'playing'
  started: Promise<boolean>
  private ends: (() => void)[] = []
  constructor(
    ok = true,
    public volume = 1,
  ) {
    this.started = Promise.resolve(ok)
  }
  setVolume = (v: number) => {
    this.volume = v
  }
  stop = () => {
    this.state = 'stopped'
    this.end()
  }
  pause = () => {
    this.state = 'paused'
  }
  resume = () => {
    this.state = 'playing'
  }
  onEnd = (cb: () => void) => void this.ends.push(cb)
  end() {
    for (const f of this.ends.splice(0)) f()
  }
}

// Records every play; `blocked` makes the next plays fail to start.
function recorder(time?: FakeTime) {
  const calls: Call[] = []
  const r = {
    calls,
    blocked: false,
    backend: {
      play(src, volume, loop) {
        const voice = new FakeVoice(!r.blocked, volume)
        calls.push({src, volume, loop, at: time?.t ?? 0, voice})
        return voice
      },
    } as AudioBackend,
    of: (id: SoundId) => calls.filter((c) => c.src === DEFAULT_CLIPS[id]),
  }
  return r
}

const CLIPS = {...DEFAULT_CLIPS, [SoundId.Roll]: 'roll.mp3'}

describe('Sound', () => {
  it('maps the IDs to the default clips', () => {
    expect(DEFAULT_CLIPS[SoundId.Arrow]).toMatch(/arrowImpact/)
    expect(DEFAULT_CLIPS[SoundId.Winner]).toMatch(/rouletteStop/)
    expect(DEFAULT_CLIPS[SoundId.Music]).toMatch(/rollMusic/)
    expect(DEFAULT_CLIPS[SoundId.StopClick]).toMatch(/wrongGuess/)
    expect(DEFAULT_CLIPS[SoundId.Roll]).toBeNull()
  })

  it('plays one tick per active arrow at the configured volume', () => {
    const r = recorder()
    const s = new Sound(r.backend)
    const c = refState().config
    s.setConfig(c)
    s.tick()
    expect(r.calls).toHaveLength(1) // default: right arrow only
    c.arrowsPresence = [true, true]
    c.customSounds = c.customSounds.map((x) => (x.elementID === SoundId.Arrow ? {...x, volume: 0.25} : x))
    s.setConfig(c)
    s.tick()
    expect(r.calls.slice(1).map((x) => x.volume)).toEqual([0.25, 0.25])
    c.arrowsPresence = [false, false]
    s.setConfig(c)
    s.tick()
    expect(r.calls).toHaveLength(3)
  })

  it('loops the music once and leaves it alone without a roll sound', async () => {
    const r = recorder()
    const s = new Sound(r.backend)
    s.startMusic()
    s.startMusic()
    expect(r.of(SoundId.Music)).toHaveLength(1)
    expect(r.calls[0].loop).toBe(true)
    s.rollStart() // ROLL_MUSIC_IMG is silent by default
    expect(r.calls).toHaveLength(1)
    expect(r.calls[0].voice.state).toBe('playing')
  })

  it('pauses the music for a roll sound and resumes after the winner sound', () => {
    const r = recorder()
    const s = new Sound(r.backend, CLIPS)
    s.startMusic()
    s.rollStart()
    s.rollStart() // already playing
    const [music, roll] = r.calls.map((c) => c.voice)
    expect(r.calls.map((c) => c.src)).toEqual([DEFAULT_CLIPS[SoundId.Music], 'roll.mp3'])
    expect(music.state).toBe('paused')
    s.winner()
    expect(roll.state).toBe('stopped')
    const win = r.of(SoundId.Winner)[0].voice
    expect(music.state).toBe('paused')
    win.end()
    expect(music.state).toBe('playing')
    // A roll sound that ended by itself does not block the next one.
    s.rollStart()
    r.calls[r.calls.length - 1].voice.end()
    s.rollStart()
    expect(r.calls.filter((c) => c.src === 'roll.mp3')).toHaveLength(3)
  })

  it('retries blocked music on unlock', async () => {
    const r = recorder()
    r.blocked = true
    const s = new Sound(r.backend)
    s.unlock() // nothing pending
    s.startMusic()
    await Promise.resolve()
    await Promise.resolve()
    r.blocked = false
    s.unlock()
    s.unlock()
    expect(r.of(SoundId.Music)).toHaveLength(2)
  })

  it('plays the stop click and goes quiet after dispose', () => {
    const r = recorder()
    const s = new Sound(r.backend, CLIPS)
    s.stopClick()
    expect(r.of(SoundId.StopClick)).toHaveLength(1)
    s.startMusic()
    s.rollStart()
    s.dispose()
    expect(r.calls.slice(1).map((c) => c.voice.state)).toEqual(['stopped', 'stopped'])
    s.tick()
    s.winner()
    expect(r.calls).toHaveLength(3)
  })
})

// A config whose module sounds all have `v`, except `over` per ID.
function volumes(v: number, over: Partial<Record<SoundId, number>> = {}) {
  const c = refState().config
  c.arrowsPresence = [true, true]
  c.customSounds = Object.values(SoundId).map((id) => ({elementID: id, filePath: '', showElement: false, volume: over[id] ?? v}))
  return c
}

describe('Sound volumes (P7.1)', () => {
  it('a running voice follows a new volume; an ended one is left alone', () => {
    const r = recorder()
    const s = new Sound(r.backend, CLIPS)
    s.setConfig(volumes(1))
    s.startMusic()
    s.tick()
    const music = r.of(SoundId.Music)[0].voice
    const [tick, done] = r.of(SoundId.Arrow).map((c) => c.voice)
    done.end()
    s.setConfig(volumes(0.5, {[SoundId.Music]: 0.2}))
    expect(music.volume).toBe(0.2)
    expect(tick.volume).toBe(0.5)
    expect(done.volume).toBe(1)
  })

  it('volume 0 silences new and running clips, also paused music', () => {
    const r = recorder()
    const s = new Sound(r.backend, CLIPS)
    s.setConfig(volumes(1))
    s.startMusic()
    s.rollStart() // pauses the music
    const [music, roll] = r.calls.map((c) => c.voice)
    s.setConfig(volumes(0))
    expect([music.volume, roll.volume]).toEqual([0, 0])
    s.tick()
    s.winner()
    s.stopClick()
    expect(r.calls.slice(2).map((c) => c.volume)).toEqual([0, 0, 0, 0])
    // The music resumes silent after the winner sound.
    r.of(SoundId.Winner)[0].voice.end()
    expect(music.state).toBe('playing')
    expect(music.volume).toBe(0)
  })

  it('music started at volume 0 stays silent and becomes audible when raised', () => {
    const r = recorder()
    const s = new Sound(r.backend)
    s.setConfig(volumes(1, {[SoundId.Music]: 0}))
    s.startMusic()
    const music = r.of(SoundId.Music)[0]
    expect(music.volume).toBe(0)
    s.setConfig(volumes(1, {[SoundId.Music]: 0}))
    expect(music.voice.volume).toBe(0)
    s.setConfig(volumes(1, {[SoundId.Music]: 0.6}))
    expect(music.voice.volume).toBe(0.6)
    expect(r.of(SoundId.Music)).toHaveLength(1) // the same loop, not a new one
  })

  it('nothing changes after dispose', () => {
    const r = recorder()
    const s = new Sound(r.backend)
    s.startMusic()
    const music = r.of(SoundId.Music)[0].voice
    s.setConfig(volumes(0))
    s.dispose()
    s.setConfig(volumes(0.5))
    expect(music.volume).toBe(0)
  })

  it('clamps volumes to 0..1', () => {
    expect([unitVolume(-1), unitVolume(0), unitVolume(0.3), unitVolume(1), unitVolume(2), unitVolume(NaN)]).toEqual([0, 0, 0.3, 1, 1, 0])
  })
})

// volumes(1) with a file on each ID of `files`.
function files(f: Partial<Record<SoundId, string>>) {
  const c = volumes(1)
  for (const s of c.customSounds) s.filePath = f[s.elementID as SoundId] ?? ''
  return c
}

describe('Sound files (ADR 022)', () => {
  it('soundUrl: the ID under /sound/, the key as an escaped query', () => {
    expect(soundUrl('ARROW_SOUND_IMG', 'C:\\a b.mp3')).toBe('/sound/ARROW_SOUND_IMG?v=C%3A%5Ca%20b.mp3')
  })

  it('clipsFor: a file plays through Go, the rest keep the defaults; roll stays silent', () => {
    const c = files({[SoundId.Arrow]: '/t.mp3', [SoundId.Roll]: '/r.mp3'})
    c.customSounds.push({elementID: 'OTHER_IMG', filePath: '/x.mp3', showElement: false, volume: 1})
    const got = clipsFor(c)
    expect(got[SoundId.Arrow]).toBe(soundUrl(SoundId.Arrow, '/t.mp3'))
    expect(got[SoundId.Music]).toBe(DEFAULT_CLIPS[SoundId.Music])
    expect(got[SoundId.Roll]).toBeNull()
    expect(Object.keys(got)).toEqual(Object.keys(DEFAULT_CLIPS))
    expect(clipsFor({...c, customSounds: undefined} as any)).toEqual(DEFAULT_CLIPS)
  })

  it('a later event plays the new file; a reset plays the default again', () => {
    const r = recorder()
    const s = new Sound(r.backend, CLIPS)
    s.setConfig(files({[SoundId.Winner]: '/w.ogg'}))
    s.winner()
    expect(r.calls.at(-1)!.src).toBe(soundUrl(SoundId.Winner, '/w.ogg'))
    s.setConfig(files({}))
    s.winner()
    expect(r.calls.at(-1)!.src).toBe(CLIPS[SoundId.Winner])
  })

  it('a new music file replaces the running loop at its volume', () => {
    const r = recorder()
    const s = new Sound(r.backend, CLIPS)
    s.setConfig(volumes(0.5))
    s.startMusic()
    const old = r.calls[0].voice
    const c = files({[SoundId.Music]: '/m.mp3'})
    c.customSounds.find((x) => x.elementID === SoundId.Music)!.volume = 0.3
    s.setConfig(c)
    expect(old.state).toBe('stopped')
    const now = r.calls.at(-1)!
    expect(now).toMatchObject({src: soundUrl(SoundId.Music, '/m.mp3'), volume: 0.3, loop: true})
    expect(now.voice.state).toBe('playing')
    // The same file again: the loop goes on.
    s.setConfig(c)
    expect(r.calls).toHaveLength(2)
  })

  it('a new music file during a roll starts paused and resumes after the winner', () => {
    const r = recorder()
    const s = new Sound(r.backend, CLIPS)
    s.setConfig(volumes(1))
    s.startMusic()
    s.rollStart()
    s.setConfig(files({[SoundId.Music]: '/m.mp3'}))
    const music = r.calls.at(-1)!
    expect(music.src).toBe(soundUrl(SoundId.Music, '/m.mp3'))
    expect(music.voice.state).toBe('paused')
    s.winner()
    r.of(SoundId.Winner)[0].voice.end()
    expect(music.voice.state).toBe('playing')
  })

  it('no music yet: a new file only changes what startMusic plays', () => {
    const r = recorder()
    const s = new Sound(r.backend, CLIPS)
    s.setConfig(files({[SoundId.Music]: '/m.mp3'}))
    expect(r.calls).toHaveLength(0)
    s.startMusic()
    expect(r.calls[0].src).toBe(soundUrl(SoundId.Music, '/m.mp3'))
  })
})

describe('spin sounds', () => {
  it('plays a tick per crossed cell and the winner sound at the end', () => {
    const time = new FakeTime()
    const r = recorder(time)
    const s = new Sound(r.backend, CLIPS)
    const st = spinState({startedAt: time.t})
    st.config.arrowsPresence = [true, true]
    s.setConfig(st.config)
    const frames: number[] = []
    const anim = new Animator(spinSounds(s, (f) => frames.push(f.offset)), time, time)
    anim.update(st)
    // A stop plan does not start the roll sound again.
    anim.update({...st, spin: {...st.spin!, stop: true, startedAt: time.t}} as typeof st)
    time.runAll(60)

    const plan = st.spin!.plan as unknown as Plan
    const crossed = touched(st.layout, planMax(plan)) - initialTouched(st.layout)
    expect(r.of(SoundId.Arrow)).toHaveLength(2 * crossed)
    expect(r.calls.filter((c) => c.src === 'roll.mp3')).toHaveLength(1)
    const win = r.of(SoundId.Winner)
    expect(win).toHaveLength(1)
    const end = st.spin!.startedAt + plan.duration * 1000
    expect(win[0].at).toBeGreaterThanOrEqual(end)
    expect(win[0].at).toBeLessThan(end + 1000 / 60)
    expect(frames[frames.length - 1]).toBe(plan.final)
  })
})

describe('webAudio', () => {
  afterEach(() => vi.restoreAllMocks())

  it('plays an audio element and reports its end once', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const v = webAudio.play('/a.mp3', 0.5, true)
    expect(await v.started).toBe(true)
    expect(play).toHaveBeenCalledTimes(1)
    const el = play.mock.contexts[0] as HTMLAudioElement
    expect(el.volume).toBe(0.5)
    expect(el.loop).toBe(true)
    v.pause()
    v.resume()
    await Promise.resolve()
    expect(play).toHaveBeenCalledTimes(2)
    const ended = vi.fn()
    v.onEnd(ended)
    el.dispatchEvent(new Event('ended'))
    v.stop()
    expect(ended).toHaveBeenCalledTimes(1)
    expect(pause).toHaveBeenCalledTimes(2)
    const late = vi.fn()
    v.onEnd(late)
    expect(late).toHaveBeenCalledTimes(1)
  })

  it('sets the volume of a playing element; 0 is silent', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const v = webAudio.play('/music.mp3', 0, true)
    await v.started
    const el = play.mock.contexts[0] as HTMLAudioElement
    expect(el.volume).toBe(0)
    v.setVolume(0.6)
    expect(el.volume).toBe(0.6)
    v.pause()
    v.setVolume(0)
    v.resume()
    expect(el.volume).toBe(0)
    v.setVolume(2)
    expect(el.volume).toBe(1)
  })

  it('ends a clip the browser refuses to play', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('NotAllowedError'))
    const v = webAudio.play('/a.mp3', 1, false)
    const ended = vi.fn()
    v.onEnd(ended)
    expect(await v.started).toBe(false)
    expect(ended).toHaveBeenCalledTimes(1)
    v.resume()
    await Promise.resolve()
  })
})

// A fake AudioContext: sources record start/stop; time is set by the test.
function fakeCtx(state = 'running') {
  const sources: {offset: number; loop: boolean; stopped: boolean; node: AudioBufferSourceNode; out: unknown}[] = []
  const gains: {gain: {value: number}}[] = []
  const ctx = {
    currentTime: 0,
    state,
    destination: {} as AudioNode,
    resume: vi.fn(async () => {}),
    decodeAudioData: vi.fn(async () => ({duration: 2}) as AudioBuffer),
    createGain: () => {
      const g = {gain: {value: 1}, connect() {}, disconnect: vi.fn()}
      gains.push(g)
      return g as unknown as GainNode
    },
    createBufferSource: () => {
      const rec = {offset: -1, loop: false, stopped: false, node: null as unknown as AudioBufferSourceNode, out: null as unknown}
      const node = {
        buffer: null,
        loop: false,
        onended: null as null | (() => void),
        connect: (to: unknown) => void (rec.out = to),
        start: (_: number, off: number) => ((rec.offset = off), (rec.loop = node.loop)),
        stop: () => (rec.stopped = true),
      }
      rec.node = node as unknown as AudioBufferSourceNode
      sources.push(rec)
      return rec.node
    },
  }
  return {ctx: ctx as AudioCtx & {currentTime: number; state: string}, sources, gains}
}

describe('bufferAudio', () => {
  it('decodes a clip once and plays every request from the buffer', async () => {
    const {ctx, sources} = fakeCtx()
    const load = vi.fn(async () => new ArrayBuffer(1))
    const b = bufferAudio(ctx, load)
    expect(await b.play('/tick.mp3', 0.5, false).started).toBe(true)
    expect(await b.play('/tick.mp3', 0.5, false).started).toBe(true)
    expect(load).toHaveBeenCalledTimes(1)
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1)
    expect(sources.map((s) => s.offset)).toEqual([0, 0])
  })

  it('reports the natural end once, also to late listeners', async () => {
    const {ctx, sources} = fakeCtx()
    const v = bufferAudio(ctx, async () => new ArrayBuffer(1)).play('/a.mp3', 1, false)
    await v.started
    const ended = vi.fn()
    v.onEnd(ended)
    sources[0].node.onended!(new Event('ended'))
    v.stop()
    expect(ended).toHaveBeenCalledTimes(1)
    const late = vi.fn()
    v.onEnd(late)
    expect(late).toHaveBeenCalledTimes(1)
  })

  it('pauses at the clip position and resumes from it', async () => {
    const {ctx, sources} = fakeCtx()
    const v = bufferAudio(ctx, async () => new ArrayBuffer(1)).play('/music.mp3', 1, true)
    await v.started
    expect(sources[0].loop).toBe(true)
    ctx.currentTime = 5 // 2.5 loops of a 2 s clip
    v.pause()
    v.pause()
    expect(sources[0].stopped).toBe(true)
    ctx.currentTime = 9
    v.resume()
    v.resume()
    expect(sources).toHaveLength(2)
    expect(sources[1].offset).toBe(1)
    const ended = vi.fn()
    v.onEnd(ended)
    sources[0].node.onended?.(new Event('ended'))
    expect(ended).not.toHaveBeenCalled()
  })

  it('a running voice follows a new volume through its gain; 0 is silent', async () => {
    const {ctx, sources, gains} = fakeCtx()
    const v = bufferAudio(ctx, async () => new ArrayBuffer(1)).play('/music.mp3', 0, true)
    expect(gains[0].gain.value).toBe(0)
    await v.started
    expect(sources[0].out).toBe(gains[0])
    v.setVolume(0.7)
    expect(gains[0].gain.value).toBe(0.7)
    // Pause and resume keep the gain: the new source plays through it.
    ctx.currentTime = 1
    v.pause()
    v.setVolume(0)
    v.resume()
    expect(sources[1].out).toBe(gains[0])
    expect(gains[0].gain.value).toBe(0)
    v.setVolume(5)
    expect(gains[0].gain.value).toBe(1)
    expect(gains).toHaveLength(1)
  })

  it('does not start a clip paused before it was decoded', async () => {
    const {ctx, sources} = fakeCtx()
    const v = bufferAudio(ctx, async () => new ArrayBuffer(1)).play('/a.mp3', 1, false)
    v.pause()
    expect(await v.started).toBe(true)
    expect(sources).toHaveLength(0)
    v.resume()
    expect(sources[0].offset).toBe(0)
  })

  it('ends a clip stopped before it was decoded', async () => {
    const {ctx, sources} = fakeCtx()
    const v = bufferAudio(ctx, async () => new ArrayBuffer(1)).play('/a.mp3', 1, false)
    v.stop()
    expect(await v.started).toBe(false)
    expect(sources).toHaveLength(0)
  })

  it('reports a blocked context (autoplay) and a broken clip as not started', async () => {
    const blocked = fakeCtx('suspended')
    const v = bufferAudio(blocked.ctx, async () => new ArrayBuffer(1)).play('/a.mp3', 1, false)
    const ended = vi.fn()
    v.onEnd(ended)
    expect(await v.started).toBe(false)
    expect(blocked.ctx.resume).toHaveBeenCalled()
    expect(ended).toHaveBeenCalledTimes(1)

    const {ctx} = fakeCtx()
    const load = vi.fn(async () => Promise.reject(new Error('404')))
    const b = bufferAudio(ctx, load)
    expect(await b.play('/missing.mp3', 1, false).started).toBe(false)
    expect(await b.play('/missing.mp3', 1, false).started).toBe(false)
    expect(load).toHaveBeenCalledTimes(2)
  })
})

describe('defaultAudio', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uses <audio> elements without Web Audio (jsdom)', () => {
    expect(defaultAudio()).toBe(webAudio)
  })

  it('uses Web Audio when the browser has it', () => {
    vi.stubGlobal('AudioContext', function () {
      return fakeCtx().ctx
    })
    expect(defaultAudio()).not.toBe(webAudio)
  })
})
