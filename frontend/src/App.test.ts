import {render} from '@testing-library/svelte'
import {afterEach, describe, expect, it, vi} from 'vitest'
import App from './App.svelte'
import {refState} from '../test/states'

function mockWails(state: unknown) {
  const w = window as any
  let push: (s: unknown) => void = () => {}
  w.runtime = {EventsOnMultiple: (_n: string, cb: (s: unknown) => void) => ((push = cb), () => {})}
  w.go = {bindings: {Roulette: {State: () => Promise.resolve(state)}}}
  return (s: unknown) => push(s)
}

describe('App', () => {
  afterEach(() => {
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
})
