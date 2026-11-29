import {cleanup, render} from '@testing-library/svelte'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import App from './App.svelte'
import {refState, spinState} from '../test/states'

function mockWails(state: unknown) {
  const w = window as any
  let push: (s: unknown) => void = () => {}
  w.runtime = {EventsOnMultiple: (_n: string, cb: (s: unknown) => void) => ((push = cb), () => {})}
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
