import {fireEvent, render} from '@testing-library/svelte'
import {describe, expect, it} from 'vitest'
import Screen from './Screen.svelte'

const el = (c: HTMLElement, name: string) => c.querySelector(`[data-el="${name}"]`) as HTMLElement

describe('Screen', () => {
  it('renders the frame parts', () => {
    const {container} = render(Screen)
    for (const name of ['Canvas', 'WorkWindow', 'RouletterBackground', 'CellsContainer', 'SaveButton', 'ControlPanel', 'Windows', 'TabController', 'TabMask']) {
      expect(el(container, name), name).not.toBeNull()
    }
    expect(container.querySelectorAll('.tab')).toHaveLength(6)
  })

  it('shows icons only on the three working tabs', () => {
    const {container} = render(Screen)
    const icons = [...container.querySelectorAll('.tab-icon')].map((i) => i.getAttribute('data-el'))
    expect(icons).toEqual(['MainTab/TabIcon', 'Tab1/TabIcon', 'CustomizationTab/TabIcon'])
  })

  it('opens tab 0 and switches on click, ignoring empty bookmarks', async () => {
    const {container} = render(Screen)
    const open = () => container.querySelector('.tab.open')?.getAttribute('data-el')
    expect(open()).toBe('MainTab')

    await fireEvent.click(el(container, 'Tab1'))
    expect(open()).toBe('Tab1')

    await fireEvent.click(el(container, 'Tab3'))
    expect(open()).toBe('Tab1')

    await fireEvent.click(el(container, 'CustomizationTab'))
    expect(open()).toBe('CustomizationTab')
  })

  it('tints the work border and leaves the bookmarks as drawn', () => {
    const {container} = render(Screen)
    expect(el(container, 'Border').querySelector('feColorMatrix')?.getAttribute('values')).toBe(
      '0.149 0 0 0 0 0 0.7137 0 0 0 0 0 0.2 0 0 0 0 0 1 0',
    )
    expect(el(container, 'MainTab').querySelector('filter')).toBeNull()
  })

  it('scales the canvas from the window size', () => {
    const {container} = render(Screen)
    // jsdom window is 1024 x 768.
    const c = el(container, 'Canvas')
    expect(parseFloat(c.style.transform.slice(6))).toBeCloseTo(1024 / 1920, 5)
    expect(c.style.width).toBe('1920px')
    expect(parseFloat(c.style.height)).toBeCloseTo(1440, 6)
  })
})
