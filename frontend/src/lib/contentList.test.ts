import {describe, expect, it} from 'vitest'
import {
  BUTTON_STEP, contentTop, drag, gridBox, handle, listHeight, MAIN_LOAD_BUTTONS, nextScroll, rowNumber, rowTop,
  settle, VIEW_H, VIEWER_BUTTONS, wheel,
} from './contentList'

describe('list geometry', () => {
  it('stacks 120 px rows 5 px apart', () => {
    expect(listHeight(0)).toBe(0)
    expect(listHeight(1)).toBe(120)
    expect(listHeight(10)).toBe(1245)
    expect(rowTop(0)).toBe(0)
    expect(rowTop(3)).toBe(375)
  })

  it('numbers rows from 1', () => {
    expect(rowNumber(0)).toBe('1')
    expect(rowNumber(9)).toBe('10')
  })
})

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

  it('a load starts centred; a removal keeps the place, then settles', () => {
    expect(nextScroll([], [1, 2, 3], 80)).toBe(0)
    expect(nextScroll([1, 2], [3, 4], 80)).toBe(0)
    const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    expect(nextScroll(ten, ten.slice(1), 50)).toBe(50) // margin 55 for 9 rows
    expect(nextScroll(ten, ten.slice(1), 100)).toBe(55)
    expect(nextScroll(ten, ten.slice(2), 100)).toBe(0)
    expect(nextScroll(ten, ten, -30)).toBe(-30)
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
    expect(gridBox(VIEWER_BUTTONS.clear)).toEqual({left: 340, top: 0})
    expect(gridBox(VIEWER_BUTTONS.save)).toEqual({left: 340, top: 68})
    expect(gridBox(MAIN_LOAD_BUTTONS.folder)).toEqual({left: 68, top: 0})
  })

  it('carry Rulka tooltips', () => {
    expect(MAIN_LOAD_BUTTONS.file.tooltip).toBe('TOOLTIP_LOAD_IMAGE')
    expect(MAIN_LOAD_BUTTONS.folder.tooltip).toBe('TOOLTIP_LOAD_FOLDER')
    expect(VIEWER_BUTTONS.file.tooltip).toBe('TOOLTIP_OPEN')
    expect(VIEWER_BUTTONS.folder.tooltip).toBe('TOOLTIP_SAVE')
    expect(VIEWER_BUTTONS.clear.tooltip).toBe('TOOLTIP_CLEAR')
    expect(VIEWER_BUTTONS.save.tooltip).toBe('TOOLTIP_SAVE_LIST')
  })
})
