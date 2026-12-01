import {describe, expect, it} from 'vitest'
import {BUTTON_STEP, gridBox} from './contentList'

describe('buttons', () => {
  it('sit on the 68 px grid', () => {
    expect(BUTTON_STEP).toBe(68)
    expect(gridBox({col: 5, row: 0})).toEqual({left: 340, top: 0})
    expect(gridBox({col: 5, row: 1})).toEqual({left: 340, top: 68})
    expect(gridBox({col: 1, row: 0})).toEqual({left: 68, top: 0})
  })
})
