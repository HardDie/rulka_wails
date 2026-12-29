import {cleanup, render} from '@testing-library/svelte'
import {afterEach, describe, expect, it, vi} from 'vitest'
import {tick} from 'svelte'
import Overlay from './Overlay.svelte'
import type {AudioBackend, Voice} from './lib/sound'
import type {EventSourceLike} from './lib/overlay'
import {refState, spinState} from '../test/states'

class Source implements EventSourceLike {
  readyState = 1
  onopen: ((ev: Event) => void) | null = null
  onerror: ((ev: Event) => void) | null = null
  closed = false
  private cbs = new Map<string, (ev: MessageEvent) => void>()
  addEventListener(type: string, cb: (ev: MessageEvent) => void) {
    this.cbs.set(type, cb)
  }
  close() {
    this.closed = true
  }
  emit(type: string, data: unknown) {
    this.cbs.get(type)?.(new MessageEvent(type, {data: JSON.stringify(data)}))
  }
}

function audio() {
  const played: string[] = []
  // Each voice's current volume, in play order.
  const volumes: number[] = []
  const voice = (i: number): Voice => ({
    started: Promise.resolve(true),
    stop() {},
    pause() {},
    resume() {},
    setVolume: (v) => void (volumes[i] = v),
    onEnd() {},
  })
  const backend: AudioBackend = {play: (src, v) => (played.push(src), volumes.push(v), voice(volumes.length - 1))}
  return {played, volumes, make: vi.fn(() => backend)}
}

function mountOverlay(search = '') {
  const sources: Source[] = []
  const urls: string[] = []
  const a = audio()
  const view = render(Overlay, {
    search,
    stream: {open: (u) => (urls.push(u), sources.push(new Source()), sources[sources.length - 1])},
    audio: a.make,
  })
  return {...view, sources, urls, audio: a}
}

const one = (c: HTMLElement, name: string) => c.querySelector(`[data-el="${name}"]`) as HTMLElement

describe('Overlay', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('shows the work window only, fitted and centred, and follows /events', async () => {
    const {container, sources, urls} = mountOverlay()
    expect(urls).toEqual(['/events'])
    expect(one(container, 'WorkWindow')).not.toBeNull()
    for (const name of ['Panel', 'PanelNav', 'SaveBar', 'RouletteStrip']) expect(one(container, name), name).toBeNull()
    // jsdom window: 1024 x 768.
    const place = one(container, 'OverlayWindow')
    const s = Math.min(1024 / 1386, 768 / 1040)
    expect(parseFloat(place.style.transform.slice(6))).toBeCloseTo(s, 5)
    // The window widens to the viewport's aspect: no bar at the left (ADR 025).
    expect(parseFloat(place.style.left)).toBeCloseTo(0, 3)
    expect(parseFloat(one(container, 'WorkWindow').style.width)).toBeCloseTo(1024 / s, 1)

    sources[0].emit('state', refState())
    await tick()
    expect([...container.querySelectorAll<HTMLElement>('[data-el="ImageCell"]')].map((c) => c.dataset.item)).toEqual(['4', '2', '1', '5', '8'])
    expect(one(container, 'CellHit')).toBeNull()
  })

  it('takes ?scale= and warns on a bad one', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const {container} = mountOverlay('?scale=0.5')
    expect(one(container, 'OverlayWindow').style.transform).toBe('scale(0.5)')
    expect(warn).not.toHaveBeenCalled()
    cleanup()
    mountOverlay('?scale=nope')
    expect(warn).toHaveBeenCalledOnce()
  })

  it('animates a spin on the server clock and plays its sounds', async () => {
    const {container, sources, audio: a} = mountOverlay()
    expect(a.make).toHaveBeenCalledOnce()
    // Server clock 5 s ahead; the spin started 3 s ago on that clock.
    const server = Date.now() + 5000
    sources[0].emit('time', {at: server})
    sources[0].emit('state', {...spinState({startedAt: server - 3000}), at: server})
    await tick()
    const first = Number(one(container, 'ImageCell').dataset.cell)
    expect(first).toBeGreaterThan(5)
    expect(a.played.some((s) => /rollMusic/.test(s))).toBe(true)
    expect(a.played.some((s) => /arrowImpact/.test(s))).toBe(true)
    window.dispatchEvent(new Event('pointerdown'))
  })

  it('without the skew the same spin has not started yet', async () => {
    const {container, sources} = mountOverlay('?sound=0')
    const server = Date.now() + 5000
    sources[0].emit('state', {...spinState({startedAt: server - 3000}), at: Date.now()})
    await tick()
    expect(Number(one(container, 'ImageCell').dataset.cell)).toBe(0)
  })

  it('a volume from the stream applies to the playing music (P7.1)', () => {
    const {sources, audio: a} = mountOverlay()
    const music = a.played.findIndex((s) => /rollMusic/.test(s))
    expect(music).toBe(0)
    const withMusic = (v: number) => {
      const st = refState()
      st.config.customSounds = st.config.customSounds.map((x) => (x.elementID === 'BACKGROUND_MUSIC_IMG' ? {...x, volume: v} : x))
      return st
    }
    sources[0].emit('state', withMusic(0))
    expect(a.volumes[music]).toBe(0)
    sources[0].emit('state', withMusic(0.4))
    expect(a.volumes[music]).toBe(0.4)
    expect(a.played.filter((s) => /rollMusic/.test(s))).toHaveLength(1)
  })

  it('?sound=0 makes no audio', () => {
    const {audio: a} = mountOverlay('?sound=0')
    expect(a.make).not.toHaveBeenCalled()
    expect(a.played).toEqual([])
  })

  it('closes the stream on unmount', () => {
    const {sources, unmount} = mountOverlay()
    unmount()
    expect(sources[0].closed).toBe(true)
  })
})
