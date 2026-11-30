import {describe, expect, it} from 'vitest'
import {clickTab, START_TAB, TABS} from './tabs'

describe('tabs', () => {
  it('has six bookmarks, four with a window', () => {
    expect(TABS).toHaveLength(6)
    expect(TABS.filter((t) => t.window).map((t) => t.name)).toEqual(['MainTab', 'Tab1', 'Tab2', 'CustomizationTab'])
    expect(TABS[2].window).toBe('obs')
    expect(START_TAB).toBe(0)
  })

  it('opens a tab with a window', () => {
    expect(clickTab(0, 1)).toBe(1)
    expect(clickTab(1, 5)).toBe(5)
    expect(clickTab(5, 2)).toBe(2)
    expect(clickTab(5, 0)).toBe(0)
  })

  it('keeps the current tab for empty bookmarks and bad indexes', () => {
    for (const i of [3, 4, 6, -1]) {
      expect(clickTab(1, i)).toBe(1)
    }
  })
})
