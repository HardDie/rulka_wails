import {describe, expect, it} from 'vitest'
import {BOOKMARK, borderWidthCss, COMMON_BORDER, sliceCss} from './sprites'

describe('sprites', () => {
  it('turns Unity l b r t into CSS t r b l', () => {
    expect(sliceCss(BOOKMARK.slice)).toBe('15 14 12 14')
    expect(borderWidthCss(BOOKMARK.slice)).toBe('15px 14px 12px 14px')
  })

  it('points at the bundled png', () => {
    expect(COMMON_BORDER.src).toMatch(/commonBorder\.png$/)
  })
})
