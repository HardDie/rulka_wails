import {describe, expect, it} from 'vitest'
import {RULKA_SCALER, scaleCanvas} from './scaler'

describe('scaleCanvas', () => {
  it('keeps the reference resolution at scale 1', () => {
    expect(scaleCanvas(1920, 1080)).toEqual({scale: 1, width: 1920, height: 1080})
  })

  it('scales the reference captures by 0.7', () => {
    const c = scaleCanvas(1344, 756)
    expect(c.scale).toBeCloseTo(0.7, 10)
    expect(c.width).toBeCloseTo(1920, 9)
    expect(c.height).toBeCloseTo(1080, 9)
  })

  it('matches width: canvas is always 1920 wide, height follows the aspect', () => {
    const c = scaleCanvas(1920, 1200)
    expect(c.scale).toBe(1)
    expect(c.width).toBe(1920)
    expect(c.height).toBe(1200)

    const d = scaleCanvas(960, 800)
    expect(d.scale).toBe(0.5)
    expect(d.height).toBe(1600)
  })

  it('matches height when match = 1', () => {
    const c = scaleCanvas(1000, 540, {...RULKA_SCALER, match: 1})
    expect(c.scale).toBe(0.5)
    expect(c.width).toBe(2000)
    expect(c.height).toBe(1080)
  })

  it('blends width and height in log space for match = 0.5', () => {
    // Width says 2, height says 0.5: geometric mean is 1.
    const c = scaleCanvas(3840, 540, {...RULKA_SCALER, match: 0.5})
    expect(c.scale).toBeCloseTo(1, 12)
  })

  it('falls back to the reference size for an empty screen', () => {
    for (const [w, h] of [[0, 0], [0, 1080], [1920, -1], [NaN, 1080]]) {
      expect(scaleCanvas(w, h)).toEqual({scale: 1, width: 1920, height: 1080})
    }
  })
})
