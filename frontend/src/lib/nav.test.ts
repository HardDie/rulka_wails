import {describe, expect, it} from 'vitest'
import {ariaCurrent, go, ICON_SIZE, isPage, PAGES, START_PAGE} from './nav'
import {TABLES} from './i18n'

describe('nav', () => {
  it('has five pages in order, Home first', () => {
    expect(PAGES.map((p) => p.id)).toEqual(['home', 'images', 'settings', 'style', 'obs'])
    expect(START_PAGE).toBe('home')
    expect(new Set(PAGES.map((p) => p.el)).size).toBe(5)
  })

  it('labels every page in both languages', () => {
    for (const p of PAGES) {
      expect(TABLES.en[p.label], p.label).toBeTruthy()
      expect(TABLES.ru[p.label], p.label).toBeTruthy()
    }
    expect(PAGES.map((p) => TABLES.en[p.label])).toEqual(['Home', 'Images', 'Settings', 'Style', 'OBS'])
  })

  it('gives every page an icon (P7.4; Style: ADR 026)', () => {
    expect(PAGES.map((p) => p.icon.split('/').pop())).toEqual([
      'iconRandomizer.png',
      'iconImageViewer.png',
      'iconSettings.png',
      'iconStyle.png',
      'iconYoutubeSettings.png',
    ])
    expect(ICON_SIZE).toBe(64)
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
