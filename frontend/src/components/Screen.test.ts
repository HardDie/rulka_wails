import {fireEvent, render} from '@testing-library/svelte'
import {createRawSnippet} from 'svelte'
import {describe, expect, it} from 'vitest'
import Screen from './Screen.svelte'
import type {PageId} from '../lib/nav'

const el = (c: HTMLElement, name: string) => c.querySelector(`[data-el="${name}"]`) as HTMLElement

// A page body that names the page it was rendered for.
const panel = createRawSnippet((page: () => PageId) => ({render: () => `<p data-el="Body">${page()}</p>`}))

describe('Screen', () => {
  it('renders the work window and the panel', () => {
    const {container} = render(Screen)
    for (const name of ['Canvas', 'WorkWindow', 'RouletterBackground', 'Panel', 'PanelNav', 'PanelPage']) {
      expect(el(container, name), name).not.toBeNull()
    }
    for (const name of ['SaveButton', 'ControlPanel', 'TabController', 'PanelBorder']) {
      expect(el(container, name), name).toBeNull()
    }
  })

  it('has four icon nav buttons with accessible names, no text (P7.4)', () => {
    const {container} = render(Screen)
    const buttons = [...el(container, 'PanelNav').querySelectorAll('button')]
    expect(buttons.map((b) => b.dataset.el)).toEqual(['NavHome', 'NavImages', 'NavSettings', 'NavObs'])
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Главная', 'Картинки', 'Настройки', 'OBS'])
    expect(buttons.map((b) => b.title)).toEqual(['Главная', 'Картинки', 'Настройки', 'OBS'])
    expect(buttons.map((b) => b.textContent!.trim())).toEqual(['', '', '', ''])
    const imgs = buttons.map((b) => b.querySelector('img')!)
    expect(imgs.map((i) => i.alt)).toEqual(['', '', '', ''])
    expect(imgs.map((i) => i.classList.contains('pixel'))).toEqual([true, true, true, false])
    expect(imgs.map((i) => i.getAttribute('width'))).toEqual(['64', '64', '64', '40'])
  })

  it('opens Home and mounts only the open page', async () => {
    const {container} = render(Screen, {panel})
    const current = () => [...container.querySelectorAll('[aria-current="page"]')].map((b) => b.getAttribute('data-el'))
    expect(current()).toEqual(['NavHome'])
    expect(el(container, 'PanelPage').dataset.page).toBe('home')
    expect(container.querySelectorAll('[data-el="Body"]')).toHaveLength(1)
    expect(el(container, 'Body').textContent).toBe('home')

    for (const [name, id] of [['NavImages', 'images'], ['NavSettings', 'settings'], ['NavObs', 'obs'], ['NavHome', 'home']]) {
      await fireEvent.click(el(container, name))
      expect(current()).toEqual([name])
      expect(container.querySelectorAll('[data-el="Body"]')).toHaveLength(1)
      expect(el(container, 'Body').textContent).toBe(id)
    }
  })

  it('tints the work border', () => {
    const {container} = render(Screen)
    expect(el(container, 'Border').querySelector('feColorMatrix')?.getAttribute('values')).toBe(
      '0.149 0 0 0 0 0 0.7137 0 0 0 0 0 0.2 0 0 0 0 0 1 0',
    )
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
