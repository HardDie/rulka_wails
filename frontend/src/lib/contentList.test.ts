import {describe, expect, it} from 'vitest'
import {BUTTON_STEP, contentTop, drag, gridBox, handle, settle, VIEW_H, wheel} from './contentList'

// Content heights of 2, 3 and 10 rows of the old list (120 px rows, 5 px apart).
const listHeight = (n: number) => ({2: 245, 3: 370, 10: 1245})[n]!

describe('scroll (Unity ScrollRect, centre pivot)', () => {
  it('centres a short list and pins it there', () => {
    expect(settle(300, listHeight(3))).toBe(0)
    expect(contentTop(0, listHeight(3))).toBe((VIEW_H - 370) / 2)
  })

  it('starts a long list centred: the reference shows row 2 on top', () => {
    const h = listHeight(10)
    expect(contentTop(0, h)).toBe(-117.5)
  })

  it('clamps a long list to its ends', () => {
    const h = listHeight(10) // 117.5 either way
    expect(settle(-500, h)).toBe(-117.5)
    expect(settle(500, h)).toBe(117.5)
    expect(contentTop(-117.5, h)).toBe(0)
    expect(contentTop(117.5, h)).toBe(VIEW_H - h)
  })

  it('wheel down moves the list up', () => {
    const h = listHeight(10)
    expect(wheel(0, 50, h)).toBe(50)
    expect(wheel(100, 50, h)).toBe(117.5)
    expect(wheel(0, 50, listHeight(2))).toBe(0)
  })
})

describe('scrollbar handle', () => {
  it('fills the track when everything fits', () => {
    expect(handle(0, 0, 754)).toEqual({top: 0, height: 754})
    expect(handle(0, listHeight(3), VIEW_H)).toEqual({top: 0, height: VIEW_H})
  })

  it('sizes and places the handle by view / content', () => {
    const h = listHeight(10)
    const slide = VIEW_H - 20
    const size = VIEW_H / h
    const mid = handle(0, h, VIEW_H)
    expect(mid.height).toBeCloseTo(size * slide + 20)
    expect(mid.top).toBeCloseTo(((1 - size) * slide) / 2)
    expect(handle(-117.5, h, VIEW_H).top).toBe(0)
    expect(handle(117.5, h, VIEW_H).top).toBeCloseTo((1 - size) * slide)
  })

  it('dragging the handle scrolls the list', () => {
    const h = listHeight(10)
    const free = (1 - VIEW_H / h) * (VIEW_H - 20)
    expect(drag(0, free / 4, h, VIEW_H)).toBeCloseTo(58.75)
    expect(drag(0, 1e4, h, VIEW_H)).toBe(117.5)
    expect(drag(0, 30, listHeight(2), VIEW_H)).toBe(0)
  })
})

describe('buttons', () => {
  it('sit on the 68 px grid', () => {
    expect(BUTTON_STEP).toBe(68)
    expect(gridBox({col: 5, row: 0})).toEqual({left: 340, top: 0})
    expect(gridBox({col: 5, row: 1})).toEqual({left: 340, top: 68})
    expect(gridBox({col: 1, row: 0})).toEqual({left: 68, top: 0})
  })
})
