import {describe, expect, it} from 'vitest'
import {borderWidthCss, CONTROL_WINDOW, COMMON_BORDER, sliceCss} from './sprites'

describe('sprites', () => {
  it('turns Unity l b r t into CSS t r b l', () => {
    expect(sliceCss(CONTROL_WINDOW.slice)).toBe('13 13 13 14')
    expect(borderWidthCss(CONTROL_WINDOW.slice)).toBe('13px 13px 13px 14px')
  })

  it('points at the bundled png', () => {
    expect(COMMON_BORDER.src).toMatch(/commonBorder\.png$/)
  })
})
