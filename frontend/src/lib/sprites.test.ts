import {describe, expect, it} from 'vitest'
import {borderWidthCss, COMMON_BORDER, sliceCss} from './sprites'

describe('sprites', () => {
  it('turns Unity l b r t into CSS t r b l', () => {
    const s = {l: 14, b: 13, r: 13, t: 13}
    expect(sliceCss(s)).toBe('13 13 13 14')
    expect(borderWidthCss(s)).toBe('13px 13px 13px 14px')
  })

  it('points at the bundled png', () => {
    expect(COMMON_BORDER.src).toMatch(/commonBorder\.png$/)
  })
})
