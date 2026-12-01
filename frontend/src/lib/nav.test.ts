import {describe, expect, it} from 'vitest'
import {ariaCurrent, go, ICON_SIZE, iconSize, isPage, OBS_SIZE, PAGES, START_PAGE} from './nav'
import {TABLES} from './i18n'

describe('nav', () => {
  it('has four pages in order, Home first', () => {
    expect(PAGES.map((p) => p.id)).toEqual(['home', 'images', 'settings', 'obs'])
    expect(START_PAGE).toBe('home')
    expect(new Set(PAGES.map((p) => p.el)).size).toBe(4)
  })

  it('labels every page in both languages', () => {
    for (const p of PAGES) {
      expect(TABLES.en[p.label], p.label).toBeTruthy()
      expect(TABLES.ru[p.label], p.label).toBeTruthy()
    }
    expect(PAGES.map((p) => TABLES.en[p.label])).toEqual(['Home', 'Images', 'Settings', 'OBS'])
  })

  it('gives every page its icon (P7.4)', () => {
    expect(PAGES.map((p) => p.icon.split('/').pop())).toEqual([
      'iconImageRoulette.png',
      'iconImageViewer.png',
      'iconSettings.png',
      'obs-logo.svg',
    ])
    expect(PAGES.map((p) => p.pixel)).toEqual([true, true, true, false])
    expect(PAGES.map(iconSize)).toEqual([ICON_SIZE, ICON_SIZE, ICON_SIZE, OBS_SIZE])
    expect(ICON_SIZE).toBe(64)
    expect(OBS_SIZE).toBeLessThan(ICON_SIZE)
  })

  it('opens a known page', () => {
    expect(go('home', 'images')).toBe('images')
    expect(go('images', 'settings')).toBe('settings')
    expect(go('settings', 'obs')).toBe('obs')
    expect(go('obs', 'home')).toBe('home')
    expect(go('home', 'home')).toBe('home')
  })

  it('keeps the current page for unknown values', () => {
    for (const x of ['', 'main', 'Home', 3, null, undefined]) {
      expect(go('settings', x)).toBe('settings')
    }
    expect(isPage('obs')).toBe(true)
    expect(isPage('tab2')).toBe(false)
  })

  it('marks only the open page as current', () => {
    expect(ariaCurrent('images', 'images')).toBe('page')
    expect(ariaCurrent('images', 'home')).toBeUndefined()
  })
})
