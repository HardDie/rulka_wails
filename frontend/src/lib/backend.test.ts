import {afterEach, describe, expect, it, vi} from 'vitest'
import {IMAGE_PREFIX, STATE_EVENT, imageUrl, onState} from './backend'

describe('backend names', () => {
  it('match the Go constants', () => {
    expect(STATE_EVENT).toBe('roulette:state')
    expect(IMAGE_PREFIX).toBe('/img/')
  })

  it('builds image URLs by entry ID', () => {
    expect(imageUrl(12)).toBe('/img/12')
  })
})

describe('onState', () => {
  afterEach(() => {
    delete (window as any).runtime
  })

  it('listens to the state event until cancelled', () => {
    const off = vi.fn()
    const on = vi.fn(() => off)
    ;(window as any).runtime = {EventsOnMultiple: on}
    const cb = vi.fn()

    const cancel = onState(cb)

    expect(on).toHaveBeenCalledWith(STATE_EVENT, cb, -1)
    cancel()
    expect(off).toHaveBeenCalled()
  })
})
