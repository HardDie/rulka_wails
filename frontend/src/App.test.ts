import {cleanup, render} from '@testing-library/svelte'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import App from './App.svelte'
import {refState, spinState} from '../test/states'

function mockWails(state: unknown) {
  const w = window as any
  let push: (s: unknown) => void = () => {}
  w.runtime = {EventsOnMultiple: (n: string, cb: (s: unknown) => void) => (n === 'roulette:state' && (push = cb), () => {})}
  w.go = {bindings: {Roulette: {State: () => Promise.resolve(state)}}}
  return (s: unknown) => push(s)
}

describe('App', () => {
  beforeEach(() => {
    // jsdom has no media playback.
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    delete (window as any).runtime
    delete (window as any).go
  })

  it('mounts the screen in the root element', () => {
    mockWails(null)
    const {container} = render(App)
    expect(container.querySelector('main#root [data-el="Canvas"]')).not.toBeNull()
    expect(container.querySelector('[data-el="RouletteStrip"]')).toBeNull()
  })

  it('draws the strip from the first state and follows events', async () => {
    const st = refState()
    const push = mockWails(st)
    const {container} = render(App)
    await vi.waitFor(() => expect(container.querySelectorAll('[data-el="ImageCell"]')).toHaveLength(5))
    const next = {...refState(90), version: 2}
    push(next)
    await vi.waitFor(() => expect(container.querySelectorAll('[data-el="ImageCell"]')).toHaveLength(7))
  })

  it('shows the overlay settings and status from Go on the OBS page', async () => {
    mockWails(null)
    const w = window as any
    w.go.bindings.Overlay = {
      Settings: () => Promise.resolve({enabled: true, port: 4800, host: '127.0.0.1'}),
      Status: () => Promise.resolve({state: 'running', host: '127.0.0.1', port: 4800, url: 'http://127.0.0.1:4800/', error: ''}),
      SetEnabled: vi.fn(() => Promise.resolve(null)),
    }
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)!
    // Only the open page is mounted: Home first.
    expect(el('HomePage')).not.toBeNull()
    expect(el('ObsWindow')).toBeNull()
    el('NavObs').click()
    await vi.waitFor(() => expect(el('ObsUrl').textContent).toBe('http://127.0.0.1:4800/'))
    expect(el('HomePage')).toBeNull()
    expect(el('ObsStatus').dataset.state).toBe('running')
    await vi.waitFor(() => expect(el('ObsPreviewFrame').getAttribute('src')).toBe('http://127.0.0.1:4800/?sound=0'))
    el('NavHome').click()
    await vi.waitFor(() => expect(el('ObsPreviewFrame')).toBeNull())
    el('NavObs').click()
    await vi.waitFor(() => expect(el('ObsToggle').getAttribute('aria-pressed')).toBe('true'))
    el('ObsToggle').click()
    await vi.waitFor(() => expect(w.go.bindings.Overlay.SetEnabled).toHaveBeenCalledWith(false))
  })

  it('Home and Images are new pages; Settings and OBS host old windows, the plain Save only on Settings', async () => {
    mockWails(null)
    const {container} = render(App)
    const el = (n: string) => container.querySelector<HTMLElement>(`[data-el="${n}"]`)
    const pages: [string, string[], number, boolean][] = [
      ['NavHome', ['HomePage'], 0, false],
      ['NavImages', ['ImagesPage'], 0, false],
      ['NavSettings', ['CustomizationWindowPrefab', 'MainSettings'], 1, true],
      ['NavObs', ['ObsWindow'], 1, false],
    ]
    for (const [nav, wins, legacy, save] of pages) {
      el(nav)!.click()
      for (const win of wins) await vi.waitFor(() => expect(el(win), win).not.toBeNull())
      expect(container.querySelectorAll('[data-el="Windows"]'), nav).toHaveLength(legacy)
      expect(el('PlainSave') !== null, nav).toBe(save)
    }
  })

  it('starts the music and animates a spin from the state', async () => {
    const play = HTMLMediaElement.prototype.play as unknown as ReturnType<typeof vi.fn>
    const st = spinState({startedAt: Date.now() - 3000})
    mockWails(st)
    const {container, unmount} = render(App)
    await vi.waitFor(() => expect(container.querySelector('[data-el="ImageCell"]')).not.toBeNull())
    // Three seconds in, the strip has moved far past its first cells.
    const first = Number(container.querySelector<HTMLElement>('[data-el="ImageCell"]')!.dataset.cell)
    expect(first).toBeGreaterThan(5)
    const srcs = play.mock.contexts.map((a) => (a as HTMLAudioElement).src)
    expect(srcs.some((s) => /rollMusic/.test(s))).toBe(true)
    expect(srcs.some((s) => /arrowImpact/.test(s))).toBe(true)
    window.dispatchEvent(new Event('pointerdown'))
    unmount()
  })
})
